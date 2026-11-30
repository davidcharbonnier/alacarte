//! Item images: `POST|DELETE /api/items/:type/:id/image`. Same routes, limits, messages and
//! URLs as the Go API (`legacy/api-go/controllers/imageController.go`). `rules.rs` and
//! `process.rs` are pure, `db.rs` is the SQL, `storage.rs` the S3 adapter.

pub mod db;
pub mod process;
pub mod rules;
pub mod storage;

use axum::{
    Extension, Json,
    extract::{FromRequest, Multipart, Path, Request, State, multipart::MultipartError},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::Serialize;
use tokio::sync::Semaphore;
use utoipa::ToSchema;
use uuid::Uuid;

use crate::{
    AppState,
    auth::CurrentUser,
    error::{ApiError, ErrorBody},
    users::{Message, User},
};
pub use storage::Images;

/// Request body cap of the upload route: room for a rejected oversize file to be measured
/// (Go reads whatever is sent) without letting a client stream forever.
pub const MAX_REQUEST: usize = 64 * 1024 * 1024;

// A decoded 8000x8000 image is hundreds of MB: only one is in memory at a time.
static PROCESSING: Semaphore = Semaphore::const_new(1);

/// An `ApiError` whose message is built at runtime (the validation messages carry numbers).
pub struct Failure(StatusCode, String);

impl From<ApiError> for Failure {
    fn from(e: ApiError) -> Self {
        Self(e.0, e.1.into())
    }
}

impl IntoResponse for Failure {
    fn into_response(self) -> Response {
        (self.0, Json(ErrorBody { error: self.1 })).into_response()
    }
}

fn bad_request(message: impl Into<String>) -> Failure {
    Failure(StatusCode::BAD_REQUEST, message.into())
}

#[derive(Serialize, ToSchema)]
pub struct Uploaded {
    pub message: &'static str,
    pub image_url: String,
}

/// Multipart body of the upload (documentation only).
#[derive(ToSchema)]
pub struct UploadForm {
    /// JPEG, PNG or WebP, up to 5 MiB, 100 to 8000 px per side.
    #[schema(value_type = String, format = Binary)]
    #[allow(dead_code)]
    image: Vec<u8>,
}

/// The item must exist under that schema and belong to the caller (owner only: admins get no bypass, like Go).
async fn own_item(
    s: &AppState,
    user: &User,
    schema_type: &str,
    id: &str,
) -> Result<(i64, db::ItemRef), Failure> {
    let id =
        rules::parse_item_id(id).ok_or(ApiError(StatusCode::BAD_REQUEST, "Invalid item ID"))?;
    let id = i64::from(id);
    let item = db::find_item(&s.pool, schema_type, id)
        .await
        .map_err(ApiError::internal("Failed to load item"))?
        .ok_or(ApiError(StatusCode::NOT_FOUND, "Item not found"))?;
    if item.user_id != user.id {
        return Err(ApiError(
            StatusCode::FORBIDDEN,
            "You can only manage images for your own items",
        )
        .into());
    }
    Ok((id, item))
}

fn read_error(e: MultipartError) -> Failure {
    if e.status() == StatusCode::PAYLOAD_TOO_LARGE {
        return Failure(
            e.status(),
            format!(
                "file too large: more than {MAX_REQUEST} bytes (max: {} bytes)",
                rules::MAX_BYTES
            ),
        );
    }
    bad_request("No image provided")
}

/// The `image` file part, checked in Go's order: extension, size, content type.
async fn read_image(req: Request) -> Result<Vec<u8>, Failure> {
    let mut form = Multipart::from_request(req, &())
        .await
        .map_err(|_| bad_request("No image provided"))?;
    loop {
        let Some(mut field) = form.next_field().await.map_err(read_error)? else {
            return Err(bad_request("No image provided"));
        };
        let Some(filename) = field
            .file_name()
            .filter(|f| !f.is_empty() && field.name() == Some("image"))
        else {
            continue;
        };
        rules::validate_extension(filename).map_err(bad_request)?;
        // Keep at most one chunk over the limit: the rest is only counted, for the message.
        let (mut data, mut size) = (Vec::new(), 0);
        while let Some(chunk) = field.chunk().await.map_err(read_error)? {
            size += chunk.len();
            if data.len() <= rules::MAX_BYTES {
                data.extend_from_slice(&chunk);
            }
        }
        rules::validate_size(size).map_err(bad_request)?;
        rules::validate_content(&data).map_err(bad_request)?;
        return Ok(data);
    }
}

#[utoipa::path(post, path = "/api/items/{type}/{id}/image", security(("bearer" = [])),
    params(("type" = String, Path, description = "Schema name"), ("id" = u32, Path, description = "Item id")),
    request_body(content = UploadForm, content_type = "multipart/form-data"),
    responses((status = 200, description = "Stored as JPEG (max 1200 px); replaces any previous image", body = Uploaded),
              (status = 400, description = "Bad id or upload", body = ErrorBody),
              (status = 401, body = ErrorBody),
              (status = 403, description = "Not the item owner", body = ErrorBody),
              (status = 404, body = ErrorBody),
              (status = 413, description = "Request body over 64 MiB", body = ErrorBody),
              (status = 500, body = ErrorBody)))]
pub async fn upload_image(
    State(s): State<AppState>,
    Extension(CurrentUser(user)): Extension<CurrentUser>,
    Path((schema_type, id)): Path<(String, String)>,
    req: Request,
) -> Result<Json<Uploaded>, Failure> {
    let (id, item) = own_item(&s, &user, &schema_type, &id).await?;
    let data = read_image(req).await?;
    let permit = PROCESSING
        .acquire()
        .await
        .expect("semaphore is never closed");
    // The permit moves into the task, so it is held until the decode really ends.
    let jpeg = tokio::task::spawn_blocking(move || {
        let _permit = permit;
        process::process(&data)
    })
    .await
    .map_err(|e| {
        tracing::error!(error = %e, "image processing panicked");
        ApiError(StatusCode::INTERNAL_SERVER_ERROR, "Failed to process image")
    })?
    .map_err(bad_request)?;

    let key = rules::object_key(&schema_type, &Uuid::new_v4().to_string());
    let image_url = s.images.put(&key, jpeg).await.map_err(|e| {
        tracing::error!(error = %e, "failed to upload to storage");
        ApiError(StatusCode::INTERNAL_SERVER_ERROR, "Failed to upload image")
    })?;

    if let Err(e) = db::set_image_url(&s.pool, id, Some(&image_url)).await {
        tracing::error!(error = %e, "failed to save image url");
        if let Err(e) = s.images.delete(&key).await {
            tracing::error!(error = %e, "failed to clean up new image");
        }
        return Err(ApiError(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Failed to update database",
        )
        .into());
    }

    // Only now drop the old file: a failure above leaves the previous image intact.
    if let Some(old) = item.image_url.filter(|u| !u.is_empty())
        && let Err(e) = s.images.delete(rules::key_from_url(&old)).await
    {
        tracing::error!(error = %e, "failed to delete old image");
    }
    Ok(Json(Uploaded {
        message: "Image uploaded successfully",
        image_url,
    }))
}

#[utoipa::path(delete, path = "/api/items/{type}/{id}/image", security(("bearer" = [])),
    params(("type" = String, Path, description = "Schema name"), ("id" = u32, Path, description = "Item id")),
    responses((status = 200, body = Message),
              (status = 400, description = "Bad id, or the item has no image", body = ErrorBody),
              (status = 401, body = ErrorBody),
              (status = 403, description = "Not the item owner", body = ErrorBody),
              (status = 404, body = ErrorBody),
              (status = 500, body = ErrorBody)))]
pub async fn delete_image(
    State(s): State<AppState>,
    Extension(CurrentUser(user)): Extension<CurrentUser>,
    Path((schema_type, id)): Path<(String, String)>,
) -> Result<Json<Message>, Failure> {
    let (id, item) = own_item(&s, &user, &schema_type, &id).await?;
    let url = item
        .image_url
        .filter(|u| !u.is_empty())
        .ok_or(ApiError(StatusCode::BAD_REQUEST, "Item has no image"))?;
    s.images
        .delete(rules::key_from_url(&url))
        .await
        .map_err(|e| {
            tracing::error!(error = %e, "failed to delete image");
            ApiError(StatusCode::INTERNAL_SERVER_ERROR, "Failed to delete image")
        })?;
    db::set_image_url(&s.pool, id, None)
        .await
        .map_err(ApiError::internal("Failed to update database"))?;
    Ok(Json(Message {
        message: "Image deleted successfully",
    }))
}
