//! Pure schema rules: request bodies, field construction, change detection, response
//! normalisation. No I/O and no sqlx types: `db.rs` and the handlers do the I/O around these.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use utoipa::ToSchema;

use super::registry::{FIELD_TYPES, Schema, Version};

/// A field as the client sent it. Go decodes `null` into an empty map, so `None` is empty.
type RawField = Option<Map<String, Value>>;

/// Documentation only: a field definition of a create or update body. An absent key is empty;
/// `order` is ignored, the position in the list is the order.
#[derive(ToSchema)]
#[allow(dead_code)]
pub struct FieldIn {
    key: Option<String>,
    label: Option<String>,
    field_type: Option<String>,
    required: Option<bool>,
    order: Option<i64>,
    group: Option<String>,
    options: Option<Vec<OptionOut>>,
    #[schema(value_type = Option<Value>)]
    validation: Option<Value>,
    #[schema(value_type = Option<Value>)]
    display: Option<Value>,
}

/// Body of `POST /admin/schemas`. Absent and `null` values are empty, like Go's zero values.
#[derive(Default, Deserialize, ToSchema)]
pub struct CreateBody {
    pub name: Option<String>,
    pub display_name: Option<String>,
    pub plural_name: Option<String>,
    /// Lucide icon name from `packages/tokens/icons.json`; required.
    pub icon: Option<String>,
    /// Colour token name from `packages/tokens/type-colors.json`; required.
    pub color: Option<String>,
    pub unique_fields: Option<Vec<String>>,
    #[schema(value_type = Option<Vec<FieldIn>>)]
    pub fields: Option<Vec<RawField>>,
}

/// Body of `PUT /admin/schemas/{type}`. `fields: null` and absent mean "unchanged"; `[]`
/// removes every field.
#[derive(Default, Deserialize, ToSchema)]
pub struct UpdateBody {
    pub display_name: Option<String>,
    pub plural_name: Option<String>,
    /// Lucide icon name from `packages/tokens/icons.json`; empty or absent = unchanged.
    pub icon: Option<String>,
    /// Colour token name from `packages/tokens/type-colors.json`; empty or absent = unchanged.
    pub color: Option<String>,
    pub is_active: Option<bool>,
    pub unique_fields: Option<Vec<String>>,
    #[schema(value_type = Option<Vec<FieldIn>>)]
    pub fields: Option<Vec<RawField>>,
}

/// Icon names a schema may store: lucide, kebab-case. Same list as `packages/tokens/icons.json`
/// (a test fails when they differ: add the name in both).
const ICONS: [&str; 30] = [
    "apple",
    "beer",
    "cake",
    "chef-hat",
    "coffee",
    "cookie",
    "cooking-pot",
    "croissant",
    "cup-soda",
    "droplet",
    "drumstick",
    "egg",
    "egg-fried",
    "fish",
    "flame",
    "flower-2",
    "glass-water",
    "hamburger",
    "ice-cream-cone",
    "leaf",
    "martini",
    "pizza",
    "salad",
    "sandwich",
    "soup",
    "tree-pine",
    "utensils",
    "utensils-crossed",
    "wheat",
    "wine",
];

/// Colour token names a schema may store: the keys of `packages/tokens/type-colors.json`
/// (same test).
const COLORS: [&str; 10] = [
    "butter", "claret", "juniper", "roast", "pepper", "malt", "olive", "plum", "ocean", "slate",
];

/// The 400 message for an icon or colour outside the lists. On update (`partial`) an empty value
/// means "unchanged", like the other metadata; on create it is rejected.
pub fn check_tokens(icon: &str, color: &str, partial: bool) -> Result<(), String> {
    for (what, value, list) in [("icon", icon, &ICONS[..]), ("color", color, &COLORS[..])] {
        if !(partial && value.is_empty()) && !list.contains(&value) {
            return Err(format!("Invalid {what} '{value}'"));
        }
    }
    Ok(())
}

fn string_of(m: &Map<String, Value>, key: &str) -> String {
    m.get(key)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .into()
}

/// A field row to write: the client's definition, normalised as Go stores it.
pub struct NewField {
    pub key: String,
    pub label: String,
    pub field_type: String,
    pub required: bool,
    pub order: i64,
    pub group: Option<String>,
    pub validation: Option<String>,
    pub display: Option<String>,
    pub options: Option<String>,
}

/// Field rows for the client's definitions, or the 400 message for the first bad `field_type`.
/// `validation` and `display` are kept only when objects. `options` becomes a JSON array of
/// strings: strings as they are, objects by their string `value`, anything else dropped.
pub fn new_fields(raw: &[RawField]) -> Result<Vec<NewField>, String> {
    let empty = Map::new();
    let json = |v: &Value| serde_json::to_string(v).expect("a JSON value always serializes");
    raw.iter()
        .enumerate()
        .map(|(i, f)| {
            let f = f.as_ref().unwrap_or(&empty);
            let (key, field_type) = (string_of(f, "key"), string_of(f, "field_type"));
            if !FIELD_TYPES.contains(&field_type.as_str()) {
                return Err(format!(
                    "Invalid field type '{field_type}' for field '{key}'"
                ));
            }
            let object = |k: &str| f.get(k).filter(|v| v.is_object()).map(json);
            let options = f.get("options").and_then(Value::as_array).map(|a| {
                let values: Vec<&str> = a
                    .iter()
                    .filter_map(|o| match o {
                        Value::String(s) => Some(s.as_str()),
                        Value::Object(m) => m.get("value").and_then(Value::as_str),
                        _ => None,
                    })
                    .collect();
                serde_json::to_string(&values).expect("strings always serialize")
            });
            Ok(NewField {
                label: string_of(f, "label"),
                required: f.get("required").and_then(Value::as_bool).unwrap_or(false),
                order: i as i64,
                group: f.get("group").and_then(Value::as_str).map(Into::into),
                validation: object("validation"),
                display: object("display"),
                options,
                key,
                field_type,
            })
        })
        .collect()
}

/// The `fields` text of a schema version: the definitions as sent (`null` when none).
pub fn version_fields(raw: Option<&[RawField]>) -> String {
    serde_json::to_string(&raw).expect("JSON values always serialize")
}

/// Whether the client's fields equal a stored version's. Numbers compare as `float64`, like
/// Go's `reflect.DeepEqual` on decoded JSON. Unreadable stored text is never equal.
pub fn same_fields(sent: &[RawField], stored: &str) -> bool {
    fn eq(a: &Value, b: &Value) -> bool {
        match (a, b) {
            (Value::Number(a), Value::Number(b)) => a.as_f64() == b.as_f64(),
            (Value::Array(a), Value::Array(b)) => {
                a.len() == b.len() && a.iter().zip(b).all(|(a, b)| eq(a, b))
            }
            (Value::Object(a), Value::Object(b)) => {
                a.len() == b.len() && a.iter().all(|(k, v)| b.get(k).is_some_and(|w| eq(v, w)))
            }
            _ => a == b,
        }
    }
    let Ok(stored) = serde_json::from_str::<Vec<RawField>>(stored) else {
        return false;
    };
    let empty = Map::new();
    sent.len() == stored.len()
        && sent.iter().zip(&stored).all(|(a, b)| {
            let (a, b) = (a.as_ref().unwrap_or(&empty), b.as_ref().unwrap_or(&empty));
            a.len() == b.len() && a.iter().all(|(k, v)| b.get(k).is_some_and(|w| eq(v, w)))
        })
}

/// Metadata columns an update really changes (`None` = leave as is).
#[derive(Default, Debug, PartialEq)]
pub struct Changes {
    pub display_name: Option<String>,
    pub plural_name: Option<String>,
    pub icon: Option<String>,
    pub color: Option<String>,
    pub is_active: Option<bool>,
    /// JSON text.
    pub unique_fields: Option<String>,
}

impl Changes {
    pub fn any(&self) -> bool {
        *self != Self::default()
    }
}

/// Go's `setIfDiffers`: empty strings mean "not provided". `unique_fields` is compared as text
/// with the column's jsonb text (`["a", "b"]`), so a list of two or more always counts as changed.
pub fn changes(current: &Schema, body: &UpdateBody) -> Changes {
    let text =
        |next: &Option<String>, cur: &str| next.clone().filter(|n| !n.is_empty() && n != cur);
    Changes {
        display_name: text(&body.display_name, &current.display_name),
        plural_name: text(&body.plural_name, &current.plural_name),
        icon: text(&body.icon, &current.icon),
        color: text(&body.color, &current.color),
        is_active: body.is_active.filter(|a| *a != current.is_active),
        unique_fields: body
            .unique_fields
            .as_ref()
            .map(|u| serde_json::to_string(u).expect("strings always serialize"))
            .filter(|u| *u != current.unique_fields),
    }
}

// --- Response shapes ---

#[derive(Serialize, ToSchema)]
pub struct OptionOut {
    pub value: String,
    pub label: String,
}

/// `options` column to `[{value, label}]` (label = value); `[]` when absent or unreadable.
pub fn options_out(raw: Option<&str>) -> Vec<OptionOut> {
    raw.and_then(|s| {
        serde_json::from_str::<Option<Vec<String>>>(s)
            .ok()
            .flatten()
    })
    .unwrap_or_default()
    .into_iter()
    .map(|v| OptionOut {
        label: v.clone(),
        value: v,
    })
    .collect()
}

/// Column JSON as stored. Absent, `null` or unreadable gives `default` (Go: `[]` for
/// `validation`, `{}` for `display`).
pub fn json_out(raw: Option<&str>, default: Value) -> Value {
    raw.and_then(|s| serde_json::from_str::<Value>(s).ok())
        .filter(|v| !v.is_null())
        .unwrap_or(default)
}

/// A version's `fields` text for the API: the array, `null`, or `[]` when unreadable.
pub fn version_fields_out(v: &Version) -> Value {
    serde_json::from_str::<Option<Vec<RawField>>>(&v.fields)
        .ok()
        .map_or(Value::Array(vec![]), |f| {
            serde_json::to_value(f).expect("JSON values always serialize")
        })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn raw(v: Value) -> Vec<RawField> {
        serde_json::from_value(v).unwrap()
    }

    fn schema() -> Schema {
        Schema {
            id: 1,
            name: "cheese".into(),
            display_name: "Cheese".into(),
            plural_name: "Cheeses".into(),
            icon: "wine".into(),
            color: "ocean".into(),
            is_active: true,
            unique_fields: r#"["name", "brand"]"#.into(),
            fields: vec![],
        }
    }

    #[test]
    fn new_fields_normalises_like_go() {
        let fields = new_fields(&raw(json!([
            {"key": "k", "label": "K", "field_type": "select", "required": true, "group": "",
             "options": ["a", {"value": "b", "label": "B"}, 5, {"x": 1}],
             "validation": {"min": 1}, "display": [1]},
            {"key": "n", "label": "N", "field_type": "number", "validation": "x"},
        ])))
        .unwrap();
        assert_eq!(fields[0].options.as_deref(), Some(r#"["a","b"]"#));
        assert_eq!(fields[0].validation.as_deref(), Some(r#"{"min":1}"#));
        assert_eq!(
            (fields[0].display.as_deref(), fields[0].group.as_deref()),
            (None, Some(""))
        );
        assert_eq!(
            (fields[0].required, fields[0].order, fields[1].order),
            (true, 0, 1)
        );
        assert_eq!(fields[1].validation, None);
    }

    #[test]
    fn new_fields_rejects_unknown_types() {
        let err = |v: Value| new_fields(&raw(v)).err();
        assert_eq!(
            err(json!([{"key": "x", "field_type": "enum2"}])).as_deref(),
            Some("Invalid field type 'enum2' for field 'x'")
        );
        assert_eq!(
            err(json!([null])).as_deref(),
            Some("Invalid field type '' for field ''")
        );
        assert_eq!(err(json!([{"key": "x", "field_type": "enum"}])), None);
    }

    #[test]
    fn same_fields_compares_numbers_as_floats() {
        let sent = raw(json!([{"key": "n", "validation": {"min": 5.0}}]));
        assert!(same_fields(
            &sent,
            r#"[{"validation":{"min":5},"key":"n"}]"#
        ));
        assert!(!same_fields(
            &sent,
            r#"[{"validation":{"min":6},"key":"n"}]"#
        ));
        assert!(!same_fields(&sent, "null"));
        assert!(!same_fields(&sent, "[]"));
    }

    #[test]
    fn check_tokens_accepts_only_listed_names() {
        assert_eq!(check_tokens("wine", "ocean", false), Ok(()));
        let bad = |i, c, partial| check_tokens(i, c, partial).unwrap_err();
        assert_eq!(
            bad("LocalPizza", "ocean", false),
            "Invalid icon 'LocalPizza'"
        );
        assert_eq!(bad("wine", "#8C2443", false), "Invalid color '#8C2443'");
        assert_eq!(bad("", "ocean", false), "Invalid icon ''");
        assert_eq!(check_tokens("", "", true), Ok(()));
        assert_eq!(bad("Wine", "", true), "Invalid icon 'Wine'");
    }

    #[test]
    fn token_lists_match_packages_tokens() {
        let read = |f: &str| -> Value {
            let path = format!("{}/../../packages/tokens/{f}", env!("CARGO_MANIFEST_DIR"));
            serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap()
        };
        let mut icons: Vec<String> = serde_json::from_value(read("icons.json")).unwrap();
        let mut colors: Vec<String> = read("type-colors.json")
            .as_object()
            .unwrap()
            .keys()
            .cloned()
            .collect();
        icons.sort();
        colors.sort();
        let (mut my_icons, mut my_colors) = (ICONS.to_vec(), COLORS.to_vec());
        my_icons.sort();
        my_colors.sort();
        // the `color` column is varchar(7)
        assert!(COLORS.iter().all(|c| c.len() <= 7));
        assert_eq!(icons, my_icons);
        assert_eq!(colors, my_colors);
    }

    #[test]
    fn changes_skip_empty_and_equal_values() {
        let body = |v: Value| serde_json::from_value::<UpdateBody>(v).unwrap();
        assert!(
            !changes(
                &schema(),
                &body(json!({"display_name": "", "icon": "wine"}))
            )
            .any()
        );
        let c = changes(
            &schema(),
            &body(json!({"display_name": "Fromage", "is_active": false})),
        );
        assert_eq!(
            (c.display_name.as_deref(), c.is_active),
            (Some("Fromage"), Some(false))
        );
        // jsonb text has a space after the comma, compact JSON does not: Go reports a change
        assert!(
            changes(
                &schema(),
                &body(json!({"unique_fields": ["name", "brand"]}))
            )
            .any()
        );
        let mut one = schema();
        one.unique_fields = r#"["name"]"#.into();
        assert!(!changes(&one, &body(json!({"unique_fields": ["name"]}))).any());
    }

    #[test]
    fn json_out_defaults() {
        assert_eq!(json_out(None, json!([])), json!([]));
        assert_eq!(json_out(Some("null"), json!({})), json!({}));
        assert_eq!(json_out(Some("{broken"), json!({})), json!({}));
        assert_eq!(json_out(Some(r#"{"a":1}"#), json!([])), json!({"a": 1}));
        assert_eq!(options_out(Some(r#"["a"]"#))[0].label, "a");
        assert!(options_out(Some("[1]")).is_empty());
    }
}
