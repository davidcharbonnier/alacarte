//! The schema registry's data model: what the rest of the API knows about an item type.
//! Pure (no I/O, no sqlx types in signatures). `db.rs` loads these from Postgres on every
//! request: no in-process cache, so several API instances never serve a stale schema.
//! JSON columns stay raw text, like Go's `ItemTypeField`: each rule parses what it uses.

use sha2::{Digest, Sha256};
use sqlx::FromRow;

/// `field_type` values the API accepts (Go `FieldType.Valid`).
pub const FIELD_TYPES: [&str; 6] = ["text", "textarea", "number", "select", "checkbox", "enum"];

#[derive(Clone, Debug, FromRow)]
pub struct Field {
    pub id: i64,
    pub key: String,
    pub label: String,
    pub field_type: String,
    pub required: bool,
    pub order: i64,
    pub group: Option<String>,
    /// JSON object (`{"minLength":2,...}`), see `engine`.
    pub validation: Option<String>,
    pub display: Option<String>,
    /// JSON array of strings.
    pub options: Option<String>,
}

#[derive(Clone, Debug)]
pub struct Schema {
    pub id: i64,
    pub name: String,
    pub display_name: String,
    pub plural_name: String,
    pub icon: String,
    pub color: String,
    pub is_active: bool,
    /// Raw `unique_fields` column text (jsonb text, empty when NULL).
    pub unique_fields: String,
    /// Ordered by `order`.
    pub fields: Vec<Field>,
}

impl Schema {
    /// Go's `json.Unmarshal` into a nil `[]string`: `None` for empty, `null` or broken JSON.
    pub fn unique_field_names(&self) -> Option<Vec<String>> {
        serde_json::from_str::<Option<Vec<String>>>(&self.unique_fields)
            .ok()
            .flatten()
    }
}

#[derive(Clone, Debug, FromRow)]
pub struct Version {
    pub id: i64,
    pub schema_id: i64,
    pub version: i64,
    /// Raw `fields` column text, exactly as stored (the ETag is computed over it).
    pub fields: String,
    pub is_active: bool,
    pub created_at: chrono::DateTime<chrono::Utc>,
    pub updated_at: chrono::DateTime<chrono::Utc>,
}

/// The current version: the highest active one (Go loads `version DESC LIMIT 1`).
pub fn active_version(versions: &[Version]) -> Option<&Version> {
    versions
        .iter()
        .filter(|v| v.is_active)
        .max_by_key(|v| v.version)
}

/// ETag of a schema version: sha256 over `"<schema_id>-<version>-<fields text>-<icon>-<color>"`,
/// hex. Icon and colour are in it so a client revalidating a cached detail sees them change
/// (migration `0004` rewrites them without a new version).
pub fn version_hash(schema: &Schema, v: &Version) -> String {
    let data = format!(
        "{}-{}-{}-{}-{}",
        v.schema_id, v.version, v.fields, schema.icon, schema.color
    );
    Sha256::digest(data.as_bytes())
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}
