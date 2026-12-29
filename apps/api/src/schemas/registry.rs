//! The schema registry's data model: what the rest of the API knows about an item type.
//! Pure (no I/O, no sqlx types in signatures). `db.rs` loads these from Postgres on every
//! request: no in-process cache, so several API instances never serve a stale schema.
//! JSON columns stay raw text, like Go's `ItemTypeField`: each rule parses what it uses.

use serde::Deserialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use sqlx::FromRow;

/// Locales every schema text must carry: fixed in code, like `@alacarte/i18n`'s `languages`.
pub const LOCALES: [&str; 2] = ["fr", "en"];

/// The English text of a stored locale map (`{"fr": ..., "en": ...}`): what server messages use.
/// Empty when the map is unreadable.
pub fn en(map: &Value) -> String {
    map.get("en")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .into()
}

/// An option as stored in a field's `options`: a slug the items store, and its labels.
#[derive(Deserialize)]
pub struct Choice {
    pub value: String,
    pub label: Value,
}

/// `field_type` values the API accepts (Go `FieldType.Valid`).
pub const FIELD_TYPES: [&str; 6] = ["text", "textarea", "number", "select", "checkbox", "enum"];

#[derive(Clone, Debug, FromRow)]
pub struct Field {
    pub id: i64,
    pub key: String,
    /// jsonb text of the label map.
    pub label: String,
    pub field_type: String,
    pub required: bool,
    pub order: i64,
    /// Key of one of the schema's `groups`.
    pub group: Option<String>,
    /// JSON object (`{"minLength":2,...}`), see `engine`.
    pub validation: Option<String>,
    pub display: Option<String>,
    /// JSON array of `{value, label}` (`Choice`).
    pub options: Option<String>,
}

impl Field {
    pub fn label_en(&self) -> String {
        en(&serde_json::from_str(&self.label).unwrap_or_default())
    }
}

#[derive(Clone, Debug)]
pub struct Schema {
    pub id: i64,
    pub name: String,
    /// jsonb text of the locale maps.
    pub display_name: String,
    pub plural_name: String,
    /// jsonb text of `[{key, label}]`.
    pub groups: String,
    pub icon: String,
    pub color: String,
    pub is_active: bool,
    /// Raw `unique_fields` column text (jsonb text, empty when NULL).
    pub unique_fields: String,
    /// Ordered by `order`.
    pub fields: Vec<Field>,
}

impl Schema {
    /// The column as a list, like Go's `json.Unmarshal` into a nil `[]string`: `None` for
    /// empty, `null` or broken JSON.
    pub fn stored_unique_fields(&self) -> Option<Vec<String>> {
        serde_json::from_str::<Option<Vec<String>>>(&self.unique_fields)
            .ok()
            .flatten()
    }

    /// The unique fields in force: the stored keys that are fields of the schema. No item can
    /// send another one, which would turn the duplicate check off (issue #345).
    pub fn unique_field_names(&self) -> Option<Vec<String>> {
        let mut keys = self.stored_unique_fields()?;
        keys.retain(|key| self.fields.iter().any(|f| f.key == *key));
        Some(keys)
    }
}

#[derive(Clone, Debug, FromRow)]
pub struct Version {
    pub id: i64,
    pub schema_id: i64,
    pub version: i64,
    /// Raw jsonb texts of the snapshot, exactly as stored (the ETag is computed over them).
    pub display_name: String,
    pub plural_name: String,
    pub groups: String,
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

/// ETag of a schema version: sha256 over
/// `"<schema_id>-<version>-<display_name>-<plural_name>-<groups>-<fields>-<icon>-<color>"`, hex,
/// each text as stored. Icon and colour are in it so a client revalidating a cached detail sees
/// them change (migration `0004` rewrites them without a new version).
pub fn version_hash(schema: &Schema, v: &Version) -> String {
    let data = format!(
        "{}-{}-{}-{}-{}-{}-{}-{}",
        v.schema_id,
        v.version,
        v.display_name,
        v.plural_name,
        v.groups,
        v.fields,
        schema.icon,
        schema.color
    );
    Sha256::digest(data.as_bytes())
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}
