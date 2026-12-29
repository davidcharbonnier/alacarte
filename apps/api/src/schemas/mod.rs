//! Schema endpoints: the public read side and the admin write side. Pure rules live in
//! `rules.rs` and `engine.rs` (item validation, used by the item routes), the data model in
//! `registry.rs`, SQL in `db.rs`; handlers only glue them to HTTP.

pub mod db;
pub mod engine;
pub mod registry;
pub mod rules;

use axum::{
    Json,
    body::Bytes,
    extract::{Path, Query, State},
    http::{HeaderMap, HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use utoipa::{IntoParams, ToSchema};

use crate::items::rules::{self as item_rules, typed};
use crate::{
    AppState,
    error::{ApiError, ErrorBody, parse_json},
    users::Message,
};
use registry::{Schema, Version, active_version, version_hash};
use rules::{CreateBody, FieldIn, GroupOut, LocalizedText, OptionOut, Texts, UpdateBody};

/// An error with a message built at run time (`Invalid field type 'x' for field 'k'`).
pub struct Fail(StatusCode, String);

impl Fail {
    fn new(status: StatusCode, message: impl Into<String>) -> Self {
        Self(status, message.into())
    }
}

impl From<ApiError> for Fail {
    fn from(ApiError(status, message): ApiError) -> Self {
        Self::new(status, message)
    }
}

impl IntoResponse for Fail {
    fn into_response(self) -> Response {
        (self.0, Json(ErrorBody { error: self.1 })).into_response()
    }
}

/// Logs the database error and answers with the Go message.
fn fail(status: StatusCode, message: impl Into<String>) -> impl FnOnce(sqlx::Error) -> Fail {
    let message = message.into();
    move |e| {
        tracing::error!(error = %e, "{message}");
        Fail::new(status, message)
    }
}

const BAD_REQUEST: StatusCode = StatusCode::BAD_REQUEST;

fn invalid_body() -> Fail {
    Fail::new(BAD_REQUEST, "Invalid request body")
}

fn not_found() -> Fail {
    Fail::new(StatusCode::NOT_FOUND, "Schema not found")
}

async fn find_or_404(s: &AppState, name: &str) -> Result<Schema, Fail> {
    let found = db::find(&s.pool, name)
        .await
        .map_err(ApiError::internal("Failed to load schema"))?;
    found.ok_or_else(not_found)
}

// --- Response types ---

#[derive(Serialize, ToSchema)]
pub struct FieldOut {
    pub key: String,
    #[schema(value_type = LocalizedText)]
    pub label: Value,
    pub field_type: String,
    pub required: bool,
    pub order: i64,
    pub options: Vec<OptionOut>,
    /// The stored rules (`minLength`, `min`, `pattern`...), `[]` when none.
    #[schema(value_type = Value)]
    pub validation: Value,
    /// Display hints, `{}` when none.
    #[schema(value_type = Value)]
    pub display: Value,
    /// Key of one of the schema's `groups`.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    pub group: Option<String>,
}

fn fields_out(schema: &Schema) -> Vec<FieldOut> {
    schema
        .fields
        .iter()
        .map(|f| FieldOut {
            key: f.key.clone(),
            label: rules::text_out(&f.label),
            field_type: f.field_type.clone(),
            required: f.required,
            order: f.order,
            options: rules::options_out(f.options.as_deref()),
            validation: rules::json_out(f.validation.as_deref(), json!([])),
            display: rules::json_out(f.display.as_deref(), json!({})),
            group: f.group.clone(),
        })
        .collect()
}

#[derive(Serialize, ToSchema)]
pub struct SchemaSummary {
    pub id: i64,
    pub name: String,
    #[schema(value_type = LocalizedText)]
    pub display_name: Value,
    #[schema(value_type = LocalizedText)]
    pub plural_name: Value,
    pub groups: Vec<GroupOut>,
    pub icon: String,
    pub color: String,
    pub is_active: bool,
    pub unique_fields: Vec<String>,
    pub fields: Vec<FieldOut>,
    /// Only with `include_counts=true`.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    pub item_count: Option<i64>,
}

#[derive(Serialize, ToSchema)]
pub struct SchemaList {
    /// `null` when there is no schema to list.
    pub schemas: Option<Vec<SchemaSummary>>,
}

#[derive(Serialize, ToSchema)]
pub struct VersionOut {
    pub id: i64,
    pub schema_id: i64,
    pub version: i64,
    #[schema(value_type = LocalizedText)]
    pub display_name: Value,
    #[schema(value_type = LocalizedText)]
    pub plural_name: Value,
    pub groups: Vec<GroupOut>,
    /// The normalised field definitions: an array, or `null` when there were none.
    #[schema(value_type = Option<Vec<FieldIn>>)]
    pub fields: Value,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Serialize, ToSchema)]
pub struct SchemaDetail {
    pub name: String,
    #[schema(value_type = LocalizedText)]
    pub display_name: Value,
    #[schema(value_type = LocalizedText)]
    pub plural_name: Value,
    pub groups: Vec<GroupOut>,
    pub icon: String,
    pub color: String,
    pub is_active: bool,
    /// `null` when the column is empty.
    pub unique_fields: Option<Vec<String>>,
    /// Active version number, 0 when there is none.
    pub version: i64,
    /// ETag: sha256 of the active version, empty when there is none.
    pub version_hash: String,
    pub item_count: i64,
    pub fields: Vec<FieldOut>,
    pub versions: Vec<VersionOut>,
}

fn detail_of(schema: &Schema, versions: &[Version], item_count: i64) -> SchemaDetail {
    let active = active_version(versions);
    SchemaDetail {
        name: schema.name.clone(),
        display_name: rules::text_out(&schema.display_name),
        plural_name: rules::text_out(&schema.plural_name),
        groups: rules::groups_out(&schema.groups),
        icon: schema.icon.clone(),
        color: schema.color.clone(),
        is_active: schema.is_active,
        unique_fields: schema.unique_field_names(),
        version: active.map_or(0, |v| v.version),
        version_hash: active.map(|v| version_hash(schema, v)).unwrap_or_default(),
        item_count,
        fields: fields_out(schema),
        versions: versions
            .iter()
            .map(|v| VersionOut {
                id: v.id,
                schema_id: v.schema_id,
                version: v.version,
                display_name: rules::text_out(&v.display_name),
                plural_name: rules::text_out(&v.plural_name),
                groups: rules::groups_out(&v.groups),
                fields: rules::version_fields_out(v),
                is_active: v.is_active,
                created_at: v.created_at,
                updated_at: v.updated_at,
            })
            .collect(),
    }
}

async fn load_detail(s: &AppState, schema: &Schema) -> Result<SchemaDetail, Fail> {
    let load = ApiError::internal("Failed to load schema");
    let versions = db::versions(&s.pool, schema.id).await.map_err(load)?;
    let count = db::item_count(&s.pool, schema.id)
        .await
        .map_err(ApiError::internal("Failed to load schema"))?;
    Ok(detail_of(schema, &versions, count))
}

/// The row as Go serializes the GORM struct: `gorm.Model`'s `ID`/`CreatedAt`/... first (its
/// `ID` is never filled in, so always 0), then the snake_case columns. `unique_fields` is the
/// JSON text, not an array.
#[derive(Serialize, ToSchema)]
pub struct Created {
    #[serde(rename = "ID")]
    pub model_id: i64,
    #[serde(rename = "CreatedAt")]
    pub created_at: DateTime<Utc>,
    #[serde(rename = "UpdatedAt")]
    pub updated_at: DateTime<Utc>,
    #[serde(rename = "DeletedAt")]
    pub deleted_at: Option<DateTime<Utc>>,
    pub id: i64,
    pub name: String,
    #[schema(value_type = LocalizedText)]
    pub display_name: Value,
    #[schema(value_type = LocalizedText)]
    pub plural_name: Value,
    pub groups: Vec<GroupOut>,
    pub icon: String,
    pub color: String,
    pub is_active: bool,
    pub unique_fields: String,
}

#[derive(Serialize, ToSchema)]
pub struct SchemaUpdated {
    pub message: &'static str,
    pub updated: bool,
    pub schema: SchemaDetail,
}

#[derive(Serialize, ToSchema)]
pub struct VersionDetail {
    pub version: i64,
    #[schema(value_type = LocalizedText)]
    pub display_name: Value,
    #[schema(value_type = LocalizedText)]
    pub plural_name: Value,
    pub groups: Vec<GroupOut>,
    #[schema(value_type = Option<Vec<FieldIn>>)]
    pub fields: Value,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
}

// --- Public read side ---

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct ListQuery {
    /// `true` adds `item_count` to every schema.
    include_counts: Option<String>,
    /// `true` also lists inactive schemas.
    include_inactive: Option<String>,
}

#[utoipa::path(get, path = "/api/schemas", params(ListQuery),
    responses((status = 200, body = SchemaList)))]
pub async fn list(
    State(s): State<AppState>,
    Query(q): Query<ListQuery>,
) -> Result<Json<SchemaList>, Fail> {
    let load = || ApiError::internal("Failed to list schemas");
    let counts = if q.include_counts.as_deref() == Some("true") {
        Some(db::item_counts(&s.pool).await.map_err(load())?)
    } else {
        None
    };
    let include_inactive = q.include_inactive.as_deref() == Some("true");
    let schemas: Vec<_> = db::list(&s.pool)
        .await
        .map_err(load())?
        .iter()
        .filter(|sc| include_inactive || sc.is_active)
        .map(|sc| SchemaSummary {
            id: sc.id,
            name: sc.name.clone(),
            display_name: rules::text_out(&sc.display_name),
            plural_name: rules::text_out(&sc.plural_name),
            groups: rules::groups_out(&sc.groups),
            icon: sc.icon.clone(),
            color: sc.color.clone(),
            is_active: sc.is_active,
            unique_fields: sc.unique_field_names().unwrap_or_default(),
            fields: fields_out(sc),
            item_count: counts.as_ref().map(|c| c.get(&sc.id).copied().unwrap_or(0)),
        })
        .collect();
    Ok(Json(SchemaList {
        schemas: (!schemas.is_empty()).then_some(schemas),
    }))
}

#[utoipa::path(get, path = "/api/schemas/{type}",
    params(("type" = String, Path, description = "Schema name")),
    responses((status = 200, body = SchemaDetail, headers(("ETag" = String), ("Cache-Control" = String))),
              (status = 304, description = "`If-None-Match` equals the current `version_hash`"),
              (status = 404, body = ErrorBody)))]
pub async fn detail(
    State(s): State<AppState>,
    Path(name): Path<String>,
    headers: HeaderMap,
) -> Result<Response, Fail> {
    let schema = find_or_404(&s, &name).await?;
    let detail = load_detail(&s, &schema).await?;
    let etag = headers
        .get(header::IF_NONE_MATCH)
        .and_then(|v| v.to_str().ok());
    if etag.is_some_and(|e| !e.is_empty() && e == detail.version_hash) {
        return Ok(StatusCode::NOT_MODIFIED.into_response());
    }
    let hash = HeaderValue::from_str(&detail.version_hash)
        .ok()
        .filter(|h| !h.is_empty());
    let mut res = Json(detail).into_response();
    if let Some(hash) = hash {
        res.headers_mut().insert(header::ETAG, hash);
    }
    res.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=300"),
    );
    Ok(res)
}

// --- Admin write side ---

#[utoipa::path(post, path = "/admin/schemas", security(("bearer" = [])), request_body = CreateBody,
    responses((status = 200, body = Created),
              (status = 400, description = "Invalid body, missing names, duplicate name, icon or colour outside the token lists, bad field type, or a unique field that is not one of the fields sent", body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody),
              (status = 409, description = "The name is held by a deleted schema", body = ErrorBody)))]
pub async fn create(State(s): State<AppState>, body: Bytes) -> Result<Json<Created>, Fail> {
    let body = parse_json::<Option<CreateBody>>(&body)
        .ok_or_else(invalid_body)?
        .unwrap_or_default();
    let text = |v: &Option<String>| v.clone().unwrap_or_default();
    let bad = |m: String| Fail::new(BAD_REQUEST, m);
    let unique_fields = match body.unique_fields.as_deref() {
        Some(u) if !u.is_empty() => serde_json::to_string(u).expect("strings always serialize"),
        _ => "[]".into(),
    };
    let groups = rules::new_groups(body.groups.as_deref().unwrap_or_default()).map_err(bad)?;
    let new = Schema {
        id: 0,
        name: text(&body.name),
        display_name: String::new(),
        plural_name: String::new(),
        groups: Value::Array(groups.clone()).to_string(),
        icon: text(&body.icon),
        color: text(&body.color),
        is_active: true,
        unique_fields,
        fields: vec![],
    };
    let absent = |v: &Option<Value>| v.as_ref().is_none_or(Value::is_null);
    if new.name.is_empty() || absent(&body.display_name) || absent(&body.plural_name) {
        return Err(Fail::new(
            BAD_REQUEST,
            "name, display_name, and plural_name are required",
        ));
    }
    let new = Schema {
        display_name: rules::localized(body.display_name.as_ref(), "display_name")
            .map_err(bad)?
            .to_string(),
        plural_name: rules::localized(body.plural_name.as_ref(), "plural_name")
            .map_err(bad)?
            .to_string(),
        ..new
    };
    rules::check_tokens(&new.icon, &new.color, false).map_err(bad)?;
    let sent = body.fields.as_deref().unwrap_or_default();
    let sent = rules::use_group_keys(sent, body.groups.as_deref().unwrap_or_default(), &groups);
    let normalized = rules::normalize_fields(&sent, &groups).map_err(bad)?;
    let new_fields = rules::new_fields(&normalized);
    let unique = body.unique_fields.as_deref().unwrap_or_default();
    rules::check_unique_fields(unique, &new_fields).map_err(bad)?;
    let taken = db::name_taken(&s.pool, &new.name)
        .await
        .map_err(ApiError::internal("Failed to create schema"))?;
    if taken {
        return Err(Fail::new(
            BAD_REQUEST,
            "Schema with this name already exists",
        ));
    }

    let mut tx = s
        .pool
        .begin()
        .await
        .map_err(ApiError::internal("Failed to create schema"))?;
    let (id, created_at, updated_at) = db::insert_schema(&mut tx, &new).await.map_err(|e| {
        if db::is_unique_violation(&e) {
            return Fail::new(
                StatusCode::CONFLICT,
                "A schema with this name already exists",
            );
        }
        fail(BAD_REQUEST, "Failed to create schema")(e)
    })?;
    for field in new_fields {
        db::insert_field(&mut tx, id, &field).await.map_err(fail(
            BAD_REQUEST,
            format!("Failed to create field: {}", field.key),
        ))?;
    }
    let fields = body.fields.as_ref().map(|_| normalized.as_slice());
    let snapshot = db::Snapshot {
        display_name: &new.display_name,
        plural_name: &new.plural_name,
        groups: &new.groups,
        fields: &rules::version_fields(fields),
    };
    db::insert_version(&mut tx, id, 1, &snapshot)
        .await
        .map_err(fail(BAD_REQUEST, "Failed to create schema version"))?;
    tx.commit()
        .await
        .map_err(fail(BAD_REQUEST, "Failed to commit transaction"))?;

    Ok(Json(Created {
        model_id: 0,
        created_at,
        updated_at,
        deleted_at: None,
        id,
        name: new.name,
        display_name: rules::text_out(&new.display_name),
        plural_name: rules::text_out(&new.plural_name),
        groups: rules::groups_out(&new.groups),
        icon: new.icon,
        color: new.color,
        is_active: true,
        unique_fields: new.unique_fields,
    }))
}

#[utoipa::path(put, path = "/admin/schemas/{type}", security(("bearer" = [])), request_body = UpdateBody,
    params(("type" = String, Path, description = "Schema name")),
    responses((status = 200, body = SchemaUpdated),
              (status = 400, description = "Invalid body, icon or colour outside the token lists, bad field type, a missing replacement or default, an update that would leave no unique field without asking for none, or one that would make items duplicates (they are named, nothing is saved)", body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody),
              (status = 404, body = ErrorBody)))]
pub async fn update(
    State(s): State<AppState>,
    Path(name): Path<String>,
    body: Bytes,
) -> Result<Json<SchemaUpdated>, Fail> {
    let known = find_or_404(&s, &name).await?;
    let body = parse_json::<Option<UpdateBody>>(&body)
        .ok_or_else(invalid_body)?
        .unwrap_or_default();
    let id = known.id;
    let bad = |m: String| Fail::new(BAD_REQUEST, m);
    rules::check_tokens(
        body.icon.as_deref().unwrap_or_default(),
        body.color.as_deref().unwrap_or_default(),
        true,
    )
    .map_err(bad)?;
    let texts = Texts {
        display_name: rules::localized_opt(&body.display_name, "display_name").map_err(bad)?,
        plural_name: rules::localized_opt(&body.plural_name, "plural_name").map_err(bad)?,
        groups: body
            .groups
            .as_deref()
            .map(rules::new_groups)
            .transpose()
            .map_err(bad)?,
    };

    let load = || ApiError::internal("Failed to load schema");
    let mut tx = s.pool.begin().await.map_err(load())?;
    db::lock(&mut tx, id).await.map_err(load())?;
    // Read under the lock: the changes and the re-typed keys are worked out against the
    // schema as the writes before this one left it.
    let current = db::find_on(&mut tx, &name)
        .await
        .map_err(load())?
        .ok_or_else(not_found)?;
    let mut changes = rules::changes(&current, &body, &texts);
    let groups = texts
        .groups
        .clone()
        .unwrap_or_else(|| serde_json::from_str(&current.groups).unwrap_or_default());
    let sent = body.fields.as_deref();
    // The kept fields, checked against the groups the schema has after this update.
    let normalized = match sent {
        Some(sent) => {
            let raw_groups = body.groups.as_deref().unwrap_or_default();
            let sent = rules::use_group_keys(sent, raw_groups, &groups);
            Some(rules::normalize_fields(&sent, &groups).map_err(bad)?)
        }
        None => None,
    };
    if sent.is_none() && texts.groups.is_some() {
        let keys: Vec<_> = groups.iter().filter_map(|g| g["key"].as_str()).collect();
        if let Some(f) = current
            .fields
            .iter()
            .find(|f| f.group.as_deref().is_some_and(|g| !keys.contains(&g)))
        {
            return Err(bad(format!(
                "Group '{}' is still used by field '{}'",
                f.group.as_deref().unwrap_or_default(),
                f.key
            )));
        }
    }
    let versions = db::versions(&mut *tx, id).await.map_err(load())?;
    let active = active_version(&versions);
    // Same fields as the active version: nothing to write. An empty list drops every field.
    let fields_changed = normalized
        .as_ref()
        .is_some_and(|n| !active.is_some_and(|v| rules::same_fields(n, &v.fields)));
    let new_fields = normalized
        .as_deref()
        .map(rules::new_fields)
        .unwrap_or_default();
    // A deleted field leaves the unique fields with it.
    if fields_changed || body.unique_fields.is_some() {
        // A schema without fields shows no unique field, so the `[]` a client sends back with
        // its settings is not a choice.
        let echoed = sent.is_none() && current.fields.is_empty();
        let unique = body.unique_fields.as_deref();
        let unique = unique.filter(|u| !(echoed && u.is_empty()));
        let keys: Vec<&str> = if fields_changed {
            new_fields.iter().map(|f| f.key.as_str()).collect()
        } else {
            current.fields.iter().map(|f| f.key.as_str()).collect()
        };
        let kept = rules::kept_unique_fields(&current, unique, &keys).map_err(bad)?;
        let stored = current.stored_unique_fields().unwrap_or_default();
        let asked = unique.is_some() && changes.unique_fields.is_some();
        changes.unique_fields = (asked || kept != stored)
            .then(|| serde_json::to_string(&kept).expect("strings always serialize"));
    }
    // Only these rewrite item values or change what makes two of them duplicates.
    let checked = fields_changed || changes.unique_fields.is_some();
    let before = if checked {
        db::live_items(&mut tx, id).await.map_err(load())?
    } else {
        Vec::new()
    };
    if changes.any() {
        db::update_metadata(&mut tx, id, &changes)
            .await
            .map_err(fail(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Failed to update schema",
            ))?;
    }
    if changes.snapshot() || fields_changed {
        let version = db::next_version(&mut tx, id)
            .await
            .map_err(fail(BAD_REQUEST, "Failed to create schema version"))?;
        let fields = match &normalized {
            Some(n) => rules::version_fields(Some(n)),
            None => active.map_or_else(|| "null".into(), |v| v.fields.clone()),
        };
        let snapshot = db::Snapshot {
            display_name: changes
                .display_name
                .as_ref()
                .unwrap_or(&current.display_name),
            plural_name: changes.plural_name.as_ref().unwrap_or(&current.plural_name),
            groups: changes.groups.as_ref().unwrap_or(&current.groups),
            fields: &fields,
        };
        db::insert_version(&mut tx, id, version, &snapshot)
            .await
            .map_err(fail(BAD_REQUEST, "Failed to create schema version"))?;
    }
    if fields_changed {
        for field in &new_fields {
            db::upsert_field(&mut tx, id, field).await.map_err(fail(
                BAD_REQUEST,
                format!("Failed to create field: {}", field.key),
            ))?;
            let retyped = current
                .fields
                .iter()
                .any(|f| f.key == field.key && f.field_type != field.field_type);
            if retyped {
                db::retype_values(&mut tx, id, &field.key, &field.field_type)
                    .await
                    .map_err(ApiError::internal("Failed to retype item values"))?;
            }
        }
        let keep: Vec<String> = new_fields.iter().map(|f| f.key.clone()).collect();
        db::retire_fields_except(&mut tx, id, &keep)
            .await
            .map_err(fail(BAD_REQUEST, "Failed to delete orphaned fields"))?;
        replace_removed_options(&mut tx, &current, &new_fields, &body).await?;
        fill_defaults(&mut tx, &name, &current, &new_fields, &body).await?;
    }
    if checked {
        // An error drops the transaction: nothing above is kept.
        refuse_new_duplicates(&mut tx, &name, &current, &before).await?;
    }
    tx.commit()
        .await
        .map_err(fail(BAD_REQUEST, "Failed to commit transaction"))?;

    let updated_schema = find_or_404(&s, &name).await?;
    let message = if fields_changed {
        "Schema updated successfully"
    } else if changes.any() {
        "Settings updated"
    } else {
        "No changes to save"
    };
    Ok(Json(SchemaUpdated {
        message,
        updated: fields_changed || changes.any(),
        schema: load_detail(&s, &updated_schema).await?,
    }))
}

/// Refuses the update written in `tx` so far when it leaves items duplicates of each other
/// that were not before (no unique index backs the check). Also brings the `name` column up to
/// the `name` values the update rewrote, which is what the check compares.
async fn refuse_new_duplicates(
    tx: &mut sqlx::PgConnection,
    name: &str,
    current: &Schema,
    before: &[item_rules::Stored],
) -> Result<(), Fail> {
    let fail_db = || ApiError::internal("Failed to check duplicates");
    let updated = db::find_on(tx, name)
        .await
        .map_err(fail_db())?
        .ok_or_else(not_found)?;
    let mut after = db::live_items(tx, current.id).await.map_err(fail_db())?;
    for (item_id, new_name) in item_rules::rename_rewritten(before, &mut after) {
        // `items.name` is `varchar(255)`; a field without `maxLength` lets a longer default by.
        if new_name.chars().count() > 255 {
            return Err(Fail::new(
                BAD_REQUEST,
                "Nothing was saved: an item name must be at most 255 characters",
            ));
        }
        db::set_name(tx, item_id, &new_name)
            .await
            .map_err(fail_db())?;
    }
    let groups = item_rules::new_duplicates(current, before, &updated, &after);
    if groups.is_empty() {
        return Ok(());
    }
    Err(Fail::new(
        BAD_REQUEST,
        item_rules::duplicates_message(&updated, &groups),
    ))
}

/// Rewrites the items of renamed options, then those that store an option the update removes:
/// each used slug needs a replacement (another option of the field, or `null` to clear a field that is not
/// required).
async fn replace_removed_options(
    tx: &mut sqlx::PgConnection,
    current: &Schema,
    new: &[rules::NewField],
    body: &UpdateBody,
) -> Result<(), Fail> {
    let fail_db = || ApiError::internal("Failed to replace removed options");
    // Renames first: an item of a renamed option is no longer on a removed one.
    let none = Default::default();
    let renames = body.renames.as_ref().unwrap_or(&none);
    for (key, from, to) in
        rules::check_renames(current, new, renames).map_err(|m| Fail::new(BAD_REQUEST, m))?
    {
        db::replace_option(tx, current.id, &key, &from, Some(&to))
            .await
            .map_err(fail_db())?;
    }
    for (key, gone) in rules::removed_options(current, new) {
        let field = new.iter().find(|f| f.key == key).expect("kept field");
        let kept = rules::option_values(field.options.as_deref());
        for slug in db::used_options(tx, current.id, &key, &gone)
            .await
            .map_err(fail_db())?
        {
            let to = body
                .replacements
                .as_ref()
                .and_then(|r| r.get(&key)?.get(&slug));
            let to = match to {
                Some(Some(to)) if kept.contains(to) => Some(to.as_str()),
                Some(Some(to)) => {
                    return Err(Fail::new(
                        BAD_REQUEST,
                        format!("Replacement '{to}' is not an option of field '{key}'"),
                    ));
                }
                Some(None) if !field.required => None,
                _ => {
                    return Err(Fail::new(
                        BAD_REQUEST,
                        format!(
                            "Option '{slug}' of field '{key}' is used by items: send a replacement option{}",
                            if field.required { "" } else { " or null" }
                        ),
                    ));
                }
            };
            db::replace_option(tx, current.id, &key, &slug, to)
                .await
                .map_err(fail_db())?;
        }
    }
    Ok(())
}

/// Writes the default of every field that becomes required to the items without a value; the
/// default must pass the field's own rules.
async fn fill_defaults(
    tx: &mut sqlx::PgConnection,
    name: &str,
    current: &Schema,
    new: &[rules::NewField],
    body: &UpdateBody,
) -> Result<(), Fail> {
    let fail_db = || ApiError::internal("Failed to fill default values");
    let required = rules::newly_required(current, new);
    if required.is_empty() {
        return Ok(());
    }
    let schema = db::find_on(tx, name)
        .await
        .map_err(fail_db())?
        .ok_or_else(not_found)?;
    // Defaults are checked even on an inactive schema.
    let active = Schema {
        is_active: true,
        ..schema.clone()
    };
    for key in required {
        let field = schema
            .fields
            .iter()
            .find(|f| f.key == key)
            .expect("kept field");
        if key == "name" {
            db::restore_names(tx, schema.id, &field.field_type)
                .await
                .map_err(fail_db())?;
        }
        if db::missing_count(tx, schema.id, &key)
            .await
            .map_err(fail_db())?
            == 0
        {
            continue;
        }
        let Some(default) = body.defaults.as_ref().and_then(|d| d.get(&key)) else {
            return Err(Fail::new(
                BAD_REQUEST,
                format!(
                    "Field '{key}' becomes required: send a default value for the items without one"
                ),
            ));
        };
        let input = serde_json::Map::from_iter([(key.clone(), default.clone())]);
        if let Some(e) = engine::validate_update(name, Some(&active), &input).first() {
            return Err(Fail::new(
                BAD_REQUEST,
                format!("Invalid default for field '{key}': {}", e.message),
            ));
        }
        let value = typed(&field.field_type, &engine::value_text(default));
        db::fill_default(tx, schema.id, &key, &value.to_string())
            .await
            .map_err(fail_db())?;
    }
    Ok(())
}

#[utoipa::path(delete, path = "/admin/schemas/{type}", security(("bearer" = [])),
    params(("type" = String, Path, description = "Schema name")),
    responses((status = 200, body = Message),
              (status = 400, description = "The schema still has items", body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody),
              (status = 404, body = ErrorBody)))]
pub async fn delete(
    State(s): State<AppState>,
    Path(name): Path<String>,
) -> Result<Json<Message>, Fail> {
    let schema = find_or_404(&s, &name).await?;
    let mut tx = s
        .pool
        .begin()
        .await
        .map_err(ApiError::internal("Failed to delete schema"))?;
    // The count is read under the lock: no item create can land between it and the delete.
    db::lock(&mut tx, schema.id)
        .await
        .map_err(ApiError::internal("Failed to delete schema"))?;
    let items = db::item_count(&mut *tx, schema.id)
        .await
        .map_err(ApiError::internal("Failed to delete schema"))?;
    if items > 0 {
        return Err(Fail::new(
            BAD_REQUEST,
            "Cannot delete schema with existing items. Delete items first or deactivate the schema.",
        ));
    }
    db::soft_delete(&mut tx, schema.id)
        .await
        .map_err(fail(BAD_REQUEST, "Failed to delete schema"))?;
    tx.commit()
        .await
        .map_err(fail(BAD_REQUEST, "Failed to commit transaction"))?;
    Ok(Json(Message {
        message: "Schema deleted successfully",
    }))
}

#[utoipa::path(get, path = "/admin/schemas/{type}/versions/{version}", security(("bearer" = [])),
    params(("type" = String, Path, description = "Schema name"), ("version" = String, Path, description = "Version number")),
    responses((status = 200, body = VersionDetail),
              (status = 400, description = "Version is not a number", body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody),
              (status = 404, description = "Unknown schema or version", body = ErrorBody)))]
pub async fn version(
    State(s): State<AppState>,
    Path((name, version)): Path<(String, String)>,
) -> Result<Json<VersionDetail>, Fail> {
    let number: i64 = version
        .parse()
        .map_err(|_| Fail::new(BAD_REQUEST, "Invalid version number"))?;
    let schema = find_or_404(&s, &name).await?;
    let found = db::find_version(&s.pool, schema.id, number)
        .await
        .map_err(ApiError::internal("Failed to load schema"))?;
    let v = found.ok_or_else(|| Fail::new(StatusCode::NOT_FOUND, "Schema version not found"))?;
    Ok(Json(VersionDetail {
        version: v.version,
        display_name: rules::text_out(&v.display_name),
        plural_name: rules::text_out(&v.plural_name),
        groups: rules::groups_out(&v.groups),
        fields: rules::version_fields_out(&v),
        is_active: v.is_active,
        created_at: v.created_at,
    }))
}
