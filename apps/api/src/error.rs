use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::Serialize;
use utoipa::ToSchema;

/// Error body shared by every route, same shape as the Go API: `{"error": "..."}`.
#[derive(Serialize, ToSchema)]
pub struct ErrorBody {
    pub error: String,
}

pub struct ApiError(pub StatusCode, pub &'static str);

impl ApiError {
    pub const UNAUTHORIZED: Self = Self(StatusCode::UNAUTHORIZED, "Authentication required");

    /// 500 with the Go message; the cause goes to the log, not to the client.
    pub fn internal(message: &'static str) -> impl FnOnce(sqlx::Error) -> Self {
        move |e| {
            tracing::error!(error = %e, "{message}");
            Self(StatusCode::INTERNAL_SERVER_ERROR, message)
        }
    }
}

/// An `ApiError` whose message is built at runtime (it carries numbers or names).
pub struct Failure(pub StatusCode, pub String);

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

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let body = ErrorBody {
            error: self.1.into(),
        };
        (self.0, Json(body)).into_response()
    }
}

/// Like Gin's `ShouldBindJSON`: parses the body as JSON whatever the `Content-Type` says.
pub fn parse_json<T: serde::de::DeserializeOwned>(body: &[u8]) -> Option<T> {
    serde_json::from_slice(body).ok()
}
