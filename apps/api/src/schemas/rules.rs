//! Pure schema rules: request bodies, field construction, change detection, response
//! normalisation. No I/O and no sqlx types: `db.rs` and the handlers do the I/O around these.

use std::{
    collections::{BTreeMap, HashSet},
    sync::LazyLock,
};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use utoipa::ToSchema;

use super::registry::{Choice, FIELD_TYPES, LOCALES, Schema, Version, en};

/// A field as the client sent it. Go decodes `null` into an empty map, so `None` is empty.
type RawField = Option<Map<String, Value>>;

/// A text in every locale (`@alacarte/i18n` `languages`); every locale is required.
#[derive(ToSchema)]
#[allow(dead_code)]
pub struct LocalizedText {
    fr: String,
    en: String,
}

/// An option of a create or update body. Without `value` the API derives the slug from the
/// English label; items store the slug.
#[derive(ToSchema)]
#[allow(dead_code)]
pub struct OptionIn {
    value: Option<String>,
    label: LocalizedText,
}

/// A group of a create or update body. Without `key` the API derives the slug from the English
/// label; a field's `group` is one of the keys.
#[derive(Deserialize, ToSchema)]
pub struct GroupIn {
    pub key: Option<String>,
    /// Name a field's `group` may use for a group created in this request (it has no key yet);
    /// the API swaps it for the derived key. Never stored.
    pub temp_key: Option<String>,
    #[schema(value_type = LocalizedText)]
    pub label: Option<Value>,
}

/// Documentation only: a field definition of a create or update body. An absent key is empty;
/// `order` is ignored, the position in the list is the order.
#[derive(ToSchema)]
#[allow(dead_code)]
pub struct FieldIn {
    key: Option<String>,
    label: Option<LocalizedText>,
    field_type: Option<String>,
    required: Option<bool>,
    order: Option<i64>,
    group: Option<String>,
    options: Option<Vec<OptionIn>>,
    #[schema(value_type = Option<Value>)]
    validation: Option<Value>,
    #[schema(value_type = Option<Value>)]
    display: Option<Value>,
}

/// Body of `POST /admin/schemas`. Absent and `null` values are empty, like Go's zero values.
#[derive(Default, Deserialize, ToSchema)]
pub struct CreateBody {
    pub name: Option<String>,
    #[schema(value_type = Option<LocalizedText>)]
    pub display_name: Option<Value>,
    #[schema(value_type = Option<LocalizedText>)]
    pub plural_name: Option<Value>,
    /// Lucide icon name from `packages/tokens/icons.json`; required.
    pub icon: Option<String>,
    /// Colour token name from `packages/tokens/type-colors.json`; required.
    pub color: Option<String>,
    /// With `fields`, each must be the key of one. Without, keys may name fields added later.
    pub unique_fields: Option<Vec<String>>,
    pub groups: Option<Vec<GroupIn>>,
    #[schema(value_type = Option<Vec<FieldIn>>)]
    pub fields: Option<Vec<RawField>>,
}

/// Body of `PUT /admin/schemas/{type}`. `fields: null` and absent mean "unchanged"; `[]`
/// removes every field. `groups`, `display_name` and `plural_name` absent or `null` mean
/// "unchanged".
#[derive(Default, Deserialize, ToSchema)]
pub struct UpdateBody {
    #[schema(value_type = Option<LocalizedText>)]
    pub display_name: Option<Value>,
    #[schema(value_type = Option<LocalizedText>)]
    pub plural_name: Option<Value>,
    /// Lucide icon name from `packages/tokens/icons.json`; empty or absent = unchanged.
    pub icon: Option<String>,
    /// Colour token name from `packages/tokens/type-colors.json`; empty or absent = unchanged.
    pub color: Option<String>,
    pub is_active: Option<bool>,
    pub unique_fields: Option<Vec<String>>,
    pub groups: Option<Vec<GroupIn>>,
    #[schema(value_type = Option<Vec<FieldIn>>)]
    pub fields: Option<Vec<RawField>>,
    /// Field key, then removed option slug, to the slug its items move to (`null` clears the
    /// value). Required for every removed option an item still uses.
    pub replacements: Option<BTreeMap<String, BTreeMap<String, Option<String>>>>,
    /// Field key, then old option slug, to its new slug: the option keeps its place in the sent
    /// `options` under the new slug and the items that store the old one are rewritten.
    pub renames: Option<BTreeMap<String, BTreeMap<String, String>>>,
    /// Field key to the value written to every item without one, for each field that becomes
    /// required on a schema with items.
    #[schema(value_type = Option<std::collections::HashMap<String, Value>>)]
    pub defaults: Option<Map<String, Value>>,
}

/// Icon names a schema may store (lucide, kebab-case): `packages/tokens/icons.json`, embedded at
/// compile time, parsed on first use (the unit test forces it).
static ICONS: LazyLock<Vec<String>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../../packages/tokens/icons.json"))
        .expect("packages/tokens/icons.json is a JSON array of names")
});

/// Colour token names a schema may store: the keys of `packages/tokens/type-colors.json`.
static COLORS: LazyLock<Vec<String>> = LazyLock::new(|| {
    serde_json::from_str::<Map<String, Value>>(include_str!(
        "../../../../packages/tokens/type-colors.json"
    ))
    .expect("packages/tokens/type-colors.json is a JSON object")
    .keys()
    .cloned()
    .collect()
});

/// The 400 message for an icon or colour outside the lists. On update (`partial`) an empty value
/// means "unchanged", like the other metadata; on create it is rejected.
pub fn check_tokens(icon: &str, color: &str, partial: bool) -> Result<(), String> {
    for (what, value, list) in [("icon", icon, &ICONS), ("color", color, &COLORS)] {
        if !(partial && value.is_empty()) && !list.iter().any(|n| n == value) {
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

/// A text in every locale, normalised to exactly `{fr, en}`; the 400 message when a locale is
/// missing, blank or unknown, or the value is not an object (the former plain string too).
pub fn localized(v: Option<&Value>, what: &str) -> Result<Value, String> {
    let bad = || {
        format!(
            "{what} must be an object with a non-blank text for each of: {}",
            LOCALES.join(", ")
        )
    };
    let map = v.and_then(Value::as_object).ok_or_else(bad)?;
    let texts = LOCALES.iter().map(|l| {
        let text = map
            .get(*l)
            .and_then(Value::as_str)
            .filter(|t| !t.trim().is_empty());
        text.map(|t| (l.to_string(), json!(t))).ok_or_else(bad)
    });
    let texts: Map<String, Value> = texts.collect::<Result<_, _>>()?;
    if map.len() != texts.len() {
        return Err(bad());
    }
    Ok(Value::Object(texts))
}

/// `Some` of the valid text, `None` when absent or `null` (unchanged).
pub fn localized_opt(v: &Option<Value>, what: &str) -> Result<Option<Value>, String> {
    v.as_ref()
        .filter(|v| !v.is_null())
        .map(|v| localized(Some(v), what))
        .transpose()
}

/// Slug of a label, the key an option or group keeps for good: lowercase, accents stripped, runs
/// of non-alphanumerics to `_` (`Crème fraîche!` is `creme_fraiche`). Same as `pg_temp.slug` of
/// migration `0005`; `option` when nothing is left.
pub fn slug(label: &str) -> String {
    let mut out = String::new();
    for c in label.chars().flat_map(char::to_lowercase) {
        let folded = match c {
            'à'..='å' => "a",
            'ç' => "c",
            'è'..='ë' => "e",
            'ì'..='ï' => "i",
            'ñ' => "n",
            'ò'..='ö' => "o",
            'ù'..='ü' => "u",
            'ý' | 'ÿ' => "y",
            'œ' => "oe",
            'æ' => "ae",
            'ß' => "ss",
            c if c.is_ascii_alphanumeric() => {
                out.push(c);
                continue;
            }
            _ => "_",
        };
        if folded == "_" && out.ends_with('_') {
            continue;
        }
        out.push_str(folded);
    }
    let out = out.trim_matches('_');
    if out.is_empty() {
        "option".into()
    } else {
        out.into()
    }
}

/// A key a client may send back: what `slug` produces (plus a `_2` suffix).
fn valid_key(k: &str) -> bool {
    !k.is_empty()
        && k.chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_')
}

/// Keys of `items` entries: the one sent, else the slug of the English label, made unique (`_2`,
/// `_3`). `what` names the list in the 400 messages.
fn keyed(items: Vec<(Option<String>, Value)>, what: &str) -> Result<Vec<(String, Value)>, String> {
    let mut taken = HashSet::new();
    for (key, _) in &items {
        if let Some(k) = key {
            if !valid_key(k) {
                return Err(format!("Invalid key '{k}' in {what}"));
            }
            if !taken.insert(k.clone()) {
                return Err(format!("Duplicate key '{k}' in {what}"));
            }
        }
    }
    Ok(items
        .into_iter()
        .map(|(key, label)| {
            let key = key.unwrap_or_else(|| {
                let base = slug(&en(&label));
                let mut key = base.clone();
                let mut n = 1;
                while !taken.insert(key.clone()) {
                    n += 1;
                    key = format!("{base}_{n}");
                }
                key
            });
            (key, label)
        })
        .collect())
}

/// The schema's groups as stored (`[{key, label}]`), with a key derived for a new group.
pub fn new_groups(raw: &[GroupIn]) -> Result<Vec<Value>, String> {
    let items = raw
        .iter()
        .map(|g| Ok((g.key.clone(), localized(g.label.as_ref(), "group label")?)))
        .collect::<Result<_, String>>()?;
    Ok(keyed(items, "groups")?
        .into_iter()
        .map(|(key, label)| json!({"key": key, "label": label}))
        .collect())
}

/// The fields with a `group` that names a `temp_key` of `raw` swapped for the key the group got
/// in `groups` (`new_groups` of `raw`, same order).
pub fn use_group_keys(fields: &[RawField], raw: &[GroupIn], groups: &[Value]) -> Vec<RawField> {
    let keys: BTreeMap<&str, &Value> = raw
        .iter()
        .zip(groups)
        .filter_map(|(r, g)| Some((r.temp_key.as_deref()?, &g["key"])))
        // a real key wins over a temp key of the same name
        .filter(|(t, _)| !groups.iter().any(|g| g["key"] == *t))
        .collect();
    let mut fields = fields.to_vec();
    for f in fields.iter_mut().flatten() {
        let real = f
            .get("group")
            .and_then(Value::as_str)
            .and_then(|g| keys.get(g));
        if let Some(real) = real {
            f.insert("group".into(), (*real).clone());
        }
    }
    fields
}

/// A field row to write: the client's definition, normalised as Go stores it.
pub struct NewField {
    pub key: String,
    /// JSON text of the label map.
    pub label: String,
    pub field_type: String,
    pub required: bool,
    pub order: i64,
    pub group: Option<String>,
    pub validation: Option<String>,
    pub display: Option<String>,
    /// JSON text of `[{value, label}]`.
    pub options: Option<String>,
}

/// The client's definitions, checked and normalised: `label` is a locale map, `options` a list
/// of `{value, label}` with a slug derived for a new one, `group` one of `groups` (blank means
/// none). Or the 400 message for the first bad field. What is stored and snapshotted.
pub fn normalize_fields(raw: &[RawField], groups: &[Value]) -> Result<Vec<RawField>, String> {
    let group_keys: HashSet<&str> = groups.iter().filter_map(|g| g["key"].as_str()).collect();
    let empty = Map::new();
    raw.iter()
        .map(|f| {
            let mut f = f.clone().unwrap_or_else(|| empty.clone());
            let (key, field_type) = (string_of(&f, "key"), string_of(&f, "field_type"));
            if !FIELD_TYPES.contains(&field_type.as_str()) {
                return Err(format!(
                    "Invalid field type '{field_type}' for field '{key}'"
                ));
            }
            let label = localized(f.get("label"), &format!("label of field '{key}'"))?;
            f.insert("label".into(), label);
            if let Some(options) = f.get("options").and_then(Value::as_array) {
                let items = options
                    .iter()
                    .map(|o| {
                        let o = o
                            .as_object()
                            .ok_or_else(|| format!("Invalid option in field '{key}'"))?;
                        let label =
                            localized(o.get("label"), &format!("option label of field '{key}'"))?;
                        Ok((
                            o.get("value").and_then(Value::as_str).map(Into::into),
                            label,
                        ))
                    })
                    .collect::<Result<_, String>>()?;
                let options: Vec<Value> = keyed(items, &format!("options of field '{key}'"))?
                    .into_iter()
                    .map(|(value, label)| json!({"value": value, "label": label}))
                    .collect();
                f.insert("options".into(), Value::Array(options));
            } else {
                f.remove("options");
            }
            match f.get("group").and_then(Value::as_str) {
                None | Some("") => {
                    f.remove("group");
                }
                Some(g) if group_keys.contains(g) => {}
                Some(g) => return Err(format!("Unknown group '{g}' for field '{key}'")),
            }
            Ok(Some(f))
        })
        .collect()
}

/// Field rows for definitions `normalize_fields` accepted. `validation` and `display` are kept
/// only when objects.
pub fn new_fields(normalized: &[RawField]) -> Vec<NewField> {
    let empty = Map::new();
    let json = |v: &Value| serde_json::to_string(v).expect("a JSON value always serializes");
    normalized
        .iter()
        .enumerate()
        .map(|(i, f)| {
            let f = f.as_ref().unwrap_or(&empty);
            let object = |k: &str| f.get(k).filter(|v| v.is_object()).map(json);
            NewField {
                key: string_of(f, "key"),
                label: json(&f["label"]),
                field_type: string_of(f, "field_type"),
                required: f.get("required").and_then(Value::as_bool).unwrap_or(false),
                order: i as i64,
                group: f.get("group").and_then(Value::as_str).map(Into::into),
                validation: object("validation"),
                display: object("display"),
                options: f.get("options").map(json),
            }
        })
        .collect()
}

/// The `fields` text of a schema version: the normalised definitions (`null` when none).
pub fn version_fields(raw: Option<&[RawField]>) -> String {
    serde_json::to_string(&raw).expect("JSON values always serialize")
}

/// Whether the client's fields equal a stored version's (`null` is no fields). Numbers compare
/// as `float64`, like Go's `reflect.DeepEqual` on decoded JSON. Unreadable stored text is never
/// equal.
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
    let Ok(stored) = serde_json::from_str::<Option<Vec<RawField>>>(stored) else {
        return false;
    };
    let stored = stored.unwrap_or_default();
    let empty = Map::new();
    sent.len() == stored.len()
        && sent.iter().zip(&stored).all(|(a, b)| {
            let (a, b) = (a.as_ref().unwrap_or(&empty), b.as_ref().unwrap_or(&empty));
            a.len() == b.len() && a.iter().all(|(k, v)| b.get(k).is_some_and(|w| eq(v, w)))
        })
}

/// The normalised localized texts of an update; `None` = not sent.
#[derive(Default)]
pub struct Texts {
    pub display_name: Option<Value>,
    pub plural_name: Option<Value>,
    pub groups: Option<Vec<Value>>,
}

/// Metadata columns an update really changes (`None` = leave as is).
#[derive(Default, Debug, PartialEq)]
pub struct Changes {
    /// JSON text.
    pub display_name: Option<String>,
    /// JSON text.
    pub plural_name: Option<String>,
    /// JSON text.
    pub groups: Option<String>,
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

    /// The version snapshot (`display_name`, `plural_name`, `groups`) changes.
    pub fn snapshot(&self) -> bool {
        self.display_name.is_some() || self.plural_name.is_some() || self.groups.is_some()
    }
}

/// Go's `setIfDiffers`: empty strings mean "not provided". `unique_fields` is compared as text
/// with the column's jsonb text (`["a", "b"]`), so a list of two or more always counts as changed.
/// A localized text differs when its map does (jsonb text is not compared).
pub fn changes(current: &Schema, body: &UpdateBody, texts: &Texts) -> Changes {
    let text =
        |next: &Option<String>, cur: &str| next.clone().filter(|n| !n.is_empty() && n != cur);
    let differs = |next: Option<Value>, cur: &str| {
        let cur = serde_json::from_str::<Value>(cur).ok();
        next.filter(|n| cur.as_ref() != Some(n))
            .map(|n| n.to_string())
    };
    Changes {
        display_name: differs(texts.display_name.clone(), &current.display_name),
        plural_name: differs(texts.plural_name.clone(), &current.plural_name),
        groups: differs(texts.groups.clone().map(Value::Array), &current.groups),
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

/// The 400 message of a create that names a unique field it does not send: the duplicate check
/// would silently ignore it (issue #354). Without fields, keys may name ones added later.
pub fn check_unique_fields(unique: &[String], fields: &[NewField]) -> Result<(), String> {
    let unknown: Vec<&str> = unique
        .iter()
        .filter(|key| !fields.iter().any(|f| f.key == **key))
        .map(String::as_str)
        .collect();
    if fields.is_empty() || unknown.is_empty() {
        return Ok(());
    }
    Err(format!(
        "Nothing was saved: unique_fields names keys that are not fields: {}",
        unknown.join(", ")
    ))
}

/// The `unique_fields` a schema update leaves: the list sent, else the stored one, without the
/// keys that are not among `fields`, the field keys after the update. The 400 message when
/// that would leave nothing of a list that names something (turning the duplicate check off):
/// asking for no unique field takes `[]`. A schema left without fields keeps its list: there is
/// nothing to compare until fields return.
pub fn kept_unique_fields(
    current: &Schema,
    sent: Option<&[String]>,
    fields: &[&str],
) -> Result<Vec<String>, String> {
    let stored = current.stored_unique_fields().unwrap_or_default();
    let mut kept = sent.map_or_else(|| stored.clone(), <[String]>::to_vec);
    if fields.is_empty() {
        return Ok(kept);
    }
    kept.retain(|key| fields.contains(&key.as_str()));
    let wanted = sent.unwrap_or(&stored);
    if kept.is_empty() && !wanted.is_empty() {
        return Err(format!(
            "Nothing was saved: no unique field would be left, which turns the duplicate check \
             off (unique fields: {}). Keep or add back one of them, or change the unique fields first",
            wanted.join(", ")
        ));
    }
    Ok(kept)
}

fn is_choice(field_type: &str) -> bool {
    matches!(field_type, "select" | "enum")
}

pub fn option_values(raw: Option<&str>) -> Vec<String> {
    raw.and_then(|s| {
        serde_json::from_str::<Option<Vec<Choice>>>(s)
            .ok()
            .flatten()
    })
    .unwrap_or_default()
    .into_iter()
    .map(|o| o.value)
    .collect()
}

/// Per kept `select`/`enum` field of the update: the slugs its options lose.
pub fn removed_options(current: &Schema, new: &[NewField]) -> Vec<(String, Vec<String>)> {
    new.iter()
        .filter(|n| is_choice(&n.field_type))
        .filter_map(|n| {
            let old = current
                .fields
                .iter()
                .find(|f| f.key == n.key && is_choice(&f.field_type))?;
            let kept = option_values(n.options.as_deref());
            let gone: Vec<_> = option_values(old.options.as_deref())
                .into_iter()
                .filter(|v| !kept.contains(v))
                .collect();
            (!gone.is_empty()).then(|| (n.key.clone(), gone))
        })
        .collect()
}

/// The update's renames as `(field, from, to)`, or the 400 message for one that is not a saved
/// option of a kept `select`/`enum` field moving to a slug the field did not have and now has
/// (two options cannot merge into one slug).
pub fn check_renames(
    current: &Schema,
    new: &[NewField],
    renames: &BTreeMap<String, BTreeMap<String, String>>,
) -> Result<Vec<(String, String, String)>, String> {
    let slugs = |options: Option<&String>| options.map(|o| option_values(Some(o)));
    let mut out = vec![];
    for (key, moves) in renames {
        let old = current
            .fields
            .iter()
            .find(|f| f.key == *key && is_choice(&f.field_type))
            .and_then(|f| slugs(f.options.as_ref()));
        let kept = new
            .iter()
            .find(|n| n.key == *key && is_choice(&n.field_type))
            .and_then(|n| slugs(n.options.as_ref()));
        for (from, to) in moves {
            let ok = old.as_ref().zip(kept.as_ref()).is_some_and(|(old, kept)| {
                old.contains(from)
                    && !old.contains(to)
                    && !kept.contains(from)
                    && kept.contains(to)
                    && moves.values().filter(|t| *t == to).count() == 1
            });
            if !ok {
                return Err(format!(
                    "Invalid rename '{from}' to '{to}' for field '{key}'"
                ));
            }
            out.push((key.clone(), from.clone(), to.clone()));
        }
    }
    Ok(out)
}

/// Keys of the fields that are required after the update and were not before (new fields too).
pub fn newly_required(current: &Schema, new: &[NewField]) -> Vec<String> {
    new.iter()
        .filter(|n| n.required && !current.fields.iter().any(|f| f.key == n.key && f.required))
        .map(|n| n.key.clone())
        .collect()
}

// --- Response shapes ---

#[derive(Serialize, ToSchema)]
pub struct OptionOut {
    pub value: String,
    #[schema(value_type = LocalizedText)]
    pub label: Value,
}

/// The `[{value, label}]` of the `options` column; `[]` when absent or unreadable.
pub fn options_out(raw: Option<&str>) -> Vec<OptionOut> {
    raw.and_then(|s| {
        serde_json::from_str::<Option<Vec<Choice>>>(s)
            .ok()
            .flatten()
    })
    .unwrap_or_default()
    .into_iter()
    .map(|o| OptionOut {
        value: o.value,
        label: o.label,
    })
    .collect()
}

/// The group list of a schema as the API shows it: `[{key, label}]`.
#[derive(Serialize, ToSchema)]
pub struct GroupOut {
    pub key: String,
    #[schema(value_type = LocalizedText)]
    pub label: Value,
}

pub fn groups_out(raw: &str) -> Vec<GroupOut> {
    #[derive(Deserialize)]
    struct G {
        key: String,
        label: Value,
    }
    serde_json::from_str::<Vec<G>>(raw)
        .unwrap_or_default()
        .into_iter()
        .map(|g| GroupOut {
            key: g.key,
            label: g.label,
        })
        .collect()
}

/// A stored locale map as JSON (an empty object when unreadable).
pub fn text_out(raw: &str) -> Value {
    serde_json::from_str(raw).unwrap_or_else(|_| json!({}))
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
    use std::collections::HashSet;

    use super::*;
    use serde_json::json;

    fn raw(v: Value) -> Vec<RawField> {
        serde_json::from_value(v).unwrap()
    }

    fn schema() -> Schema {
        Schema {
            id: 1,
            name: "cheese".into(),
            display_name: r#"{"fr": "Fromage", "en": "Cheese"}"#.into(),
            plural_name: r#"{"fr": "Fromages", "en": "Cheeses"}"#.into(),
            groups: "[]".into(),
            icon: "wine".into(),
            color: "ocean".into(),
            is_active: true,
            unique_fields: r#"["name", "brand"]"#.into(),
            fields: vec![],
        }
    }

    #[test]
    fn a_deleted_field_leaves_the_unique_fields() {
        let s = schema(); // unique: name, brand; no field rows needed
        let kept = |sent: Option<&[&str]>, fields: &[&str]| {
            let sent: Option<Vec<String>> =
                sent.map(|s| s.iter().map(ToString::to_string).collect());
            kept_unique_fields(&s, sent.as_deref(), fields)
        };
        let ok = |keys: &[&str]| Ok(keys.iter().map(ToString::to_string).collect::<Vec<_>>());
        assert_eq!(kept(None, &["name", "brand"]), ok(&["name", "brand"]));
        assert_eq!(kept(None, &["name"]), ok(&["name"]));
        // a stale client sends the deleted key back
        assert_eq!(kept(Some(&["name", "brand"]), &["name"]), ok(&["name"]));
        // emptying the list takes an explicit request
        assert!(kept(None, &["score"]).is_err());
        assert!(kept(Some(&["brand"]), &["score"]).is_err());
        assert_eq!(kept(Some(&[]), &["score"]), ok(&[]));
        assert_eq!(kept(Some(&["score"]), &["score"]), ok(&["score"]));
        // a list of unknown keys is not a way to ask for none
        assert!(kept(Some(&["nmae"]), &["name"]).is_err());
        // no fields left: nothing to compare until they return
        assert_eq!(kept(None, &[]), ok(&["name", "brand"]));
    }

    fn texts(en: &str) -> Value {
        json!({"fr": format!("{en} fr"), "en": en})
    }

    fn groups() -> Vec<Value> {
        vec![json!({"key": "info", "label": texts("Info")})]
    }

    #[test]
    fn localized_needs_every_locale() {
        assert_eq!(
            localized(Some(&json!({"en": "A", "fr": "B"})), "x"),
            Ok(json!({"fr": "B", "en": "A"}))
        );
        for bad in [
            json!("A"),
            json!({"en": "A"}),
            json!({"en": "A", "fr": " "}),
            json!({"en": "A", "fr": 1}),
            json!({"en": "A", "fr": "B", "de": "C"}),
            Value::Null,
        ] {
            assert!(localized(Some(&bad), "x").is_err(), "{bad}");
        }
        assert!(localized(None, "x").is_err());
        assert_eq!(localized_opt(&Some(Value::Null), "x"), Ok(None));
    }

    #[test]
    fn slug_folds_accents_and_punctuation() {
        for (label, want) in [
            ("Crème fraîche!", "creme_fraiche"),
            ("  Très  Œuf ", "tres_oeuf"),
            ("Soft", "soft"),
            ("1e+06", "1e_06"),
            ("日本", "option"),
            ("", "option"),
        ] {
            assert_eq!(slug(label), want, "{label}");
        }
    }

    #[test]
    fn normalize_fields_derives_slugs_and_checks_groups() {
        let fields = normalize_fields(
            &raw(json!([
                {"key": "k", "label": texts("K"), "field_type": "select", "group": "info",
                 "options": [
                    {"label": texts("Soft")}, {"label": texts("Soft!")},
                    {"value": "hard", "label": texts("Hard")}, {"label": texts("Hard")}
                 ]},
                {"key": "n", "label": texts("N"), "field_type": "number", "group": ""},
            ])),
            &groups(),
        )
        .unwrap();
        let f = fields[0].as_ref().unwrap();
        let values: Vec<_> = f["options"]
            .as_array()
            .unwrap()
            .iter()
            .map(|o| o["value"].as_str().unwrap())
            .collect();
        // sent keys are kept, derived ones avoid them and each other
        assert_eq!(values, ["soft", "soft_2", "hard", "hard_2"]);
        assert_eq!(f["group"], "info");
        assert!(fields[1].as_ref().unwrap().get("group").is_none());

        let err = |v: Value| normalize_fields(&raw(v), &groups()).err();
        let field = |extra: Value| {
            let mut f = json!({"key": "k", "label": texts("K"), "field_type": "select"});
            f.as_object_mut()
                .unwrap()
                .extend(extra.as_object().unwrap().clone());
            json!([f])
        };
        assert_eq!(
            err(field(json!({"group": "nope"}))).as_deref(),
            Some("Unknown group 'nope' for field 'k'")
        );
        assert!(err(field(json!({"options": ["a"]}))).is_some());
        assert!(err(field(json!({"options": [{"label": "A"}]}))).is_some());
        assert!(
            err(field(
                json!({"options": [{"value": "A b", "label": texts("A")}]})
            ))
            .is_some()
        );
        assert!(err(json!([{"key": "k", "label": "K", "field_type": "text"}])).is_some());
        assert!(
            err(field(json!({"options": [
                {"value": "a", "label": texts("A")}, {"value": "a", "label": texts("B")}
            ]})))
            .is_some()
        );
    }

    #[test]
    fn new_fields_normalises_like_go() {
        let normalized = normalize_fields(
            &raw(json!([
                {"key": "k", "label": texts("K"), "field_type": "select", "required": true,
                 "options": [{"label": texts("A")}], "validation": {"min": 1}, "display": [1]},
                {"key": "n", "label": texts("N"), "field_type": "number", "validation": "x"},
            ])),
            &groups(),
        )
        .unwrap();
        let fields = new_fields(&normalized);
        let options: Value = serde_json::from_str(fields[0].options.as_deref().unwrap()).unwrap();
        assert_eq!(options, json!([{"value": "a", "label": texts("A")}]));
        assert_eq!(fields[0].validation.as_deref(), Some(r#"{"min":1}"#));
        assert_eq!(
            (fields[0].display.as_deref(), fields[0].group.as_deref()),
            (None, None)
        );
        assert_eq!(
            (fields[0].required, fields[0].order, fields[1].order),
            (true, 0, 1)
        );
        assert_eq!(fields[1].validation, None);
    }

    #[test]
    fn normalize_fields_rejects_unknown_types() {
        let err = |v: Value| normalize_fields(&raw(v), &[]).err();
        assert_eq!(
            err(json!([{"key": "x", "field_type": "enum2"}])).as_deref(),
            Some("Invalid field type 'enum2' for field 'x'")
        );
        assert_eq!(
            err(json!([null])).as_deref(),
            Some("Invalid field type '' for field ''")
        );
        let ok = json!([{"key": "x", "label": texts("X"), "field_type": "enum"}]);
        assert_eq!(err(ok), None);
    }

    #[test]
    fn new_groups_derive_unique_keys() {
        let group = |key: Option<&str>, en: &str| GroupIn {
            key: key.map(Into::into),
            temp_key: None,
            label: Some(texts(en)),
        };
        let out = new_groups(&[
            group(Some("a"), "A"),
            group(None, "Basics"),
            group(None, "basics"),
        ])
        .unwrap();
        let keys: Vec<_> = out.iter().map(|g| g["key"].as_str().unwrap()).collect();
        assert_eq!(keys, ["a", "basics", "basics_2"]);
        assert!(new_groups(&[group(Some("a"), "A"), group(Some("a"), "B")]).is_err());
        assert!(
            new_groups(&[GroupIn {
                key: None,
                temp_key: None,
                label: None
            }])
            .is_err()
        );
    }

    #[test]
    fn removed_options_and_required() {
        let field = |key: &str, ty: &str, required: bool, options: Option<&str>| {
            let label = json!({"fr": key, "en": key}).to_string();
            super::super::registry::Field {
                id: 1,
                key: key.into(),
                label,
                field_type: ty.into(),
                required,
                order: 0,
                group: None,
                validation: None,
                display: None,
                options: options.map(Into::into),
            }
        };
        let opts = |v: &[&str]| {
            let list: Vec<_> = v
                .iter()
                .map(|v| json!({"value": v, "label": texts(v)}))
                .collect();
            Value::Array(list).to_string()
        };
        let mut current = schema();
        current.fields = vec![
            field("a", "select", false, Some(&opts(&["x", "y"]))),
            field("b", "text", false, None),
        ];
        let new = |key: &str, ty: &str, required: bool, o: Option<&str>| NewField {
            key: key.into(),
            label: String::new(),
            field_type: ty.into(),
            required,
            order: 0,
            group: None,
            validation: None,
            display: None,
            options: o.map(Into::into),
        };
        let next = [
            new("a", "select", true, Some(&opts(&["y", "z"]))),
            new("b", "text", false, None),
            new("c", "text", true, None),
        ];
        assert_eq!(
            removed_options(&current, &next),
            [("a".to_string(), vec!["x".to_string()])]
        );
        assert_eq!(newly_required(&current, &next), ["a", "c"]);
        // a field that stops being a select has nothing to replace
        let text = [new("a", "text", false, None)];
        assert!(removed_options(&current, &text).is_empty());
    }

    #[test]
    fn renames_move_a_saved_option_to_a_new_slug() {
        let opts = |v: &[&str]| {
            let list: Vec<_> = v
                .iter()
                .map(|v| json!({"value": v, "label": texts(v)}))
                .collect();
            Value::Array(list).to_string()
        };
        let field = |ty: &str, options: String| super::super::registry::Field {
            id: 1,
            key: "a".into(),
            label: texts("a").to_string(),
            field_type: ty.into(),
            required: false,
            order: 0,
            group: None,
            validation: None,
            display: None,
            options: Some(options),
        };
        let mut current = schema();
        current.fields = vec![field("select", opts(&["x", "y"]))];
        let new = |ty: &str, v: &[&str]| NewField {
            key: "a".into(),
            label: String::new(),
            field_type: ty.into(),
            required: false,
            order: 0,
            group: None,
            validation: None,
            display: None,
            options: Some(opts(v)),
        };
        let rename = |pairs: &[(&str, &str)]| {
            let moves = pairs.iter().map(|(f, t)| (f.to_string(), t.to_string()));
            BTreeMap::from([("a".to_string(), moves.collect())])
        };
        let ok = check_renames(
            &current,
            &[new("select", &["z", "y"])],
            &rename(&[("x", "z")]),
        );
        assert_eq!(ok, Ok(vec![("a".into(), "x".into(), "z".into())]));
        let bad = |next: &[NewField], pairs: &[(&str, &str)]| {
            check_renames(&current, next, &rename(pairs)).is_err()
        };
        // the old slug is still an option, the new slug is missing, taken, or the field changed type
        assert!(bad(&[new("select", &["x", "z"])], &[("x", "z")]));
        assert!(bad(&[new("select", &["y"])], &[("x", "z")]));
        assert!(bad(&[new("select", &["y", "w"])], &[("x", "y")]));
        assert!(bad(&[new("text", &["z", "y"])], &[("x", "z")]));
        assert!(bad(&[new("select", &["w"])], &[("x", "w"), ("y", "w")]));
        assert!(bad(&[new("select", &["w"])], &[("q", "w")]));
    }

    #[test]
    fn use_group_keys_swaps_temp_keys() {
        let group = |key: Option<&str>, temp: Option<&str>, en: &str| GroupIn {
            key: key.map(Into::into),
            temp_key: temp.map(Into::into),
            label: Some(texts(en)),
        };
        let sent = [
            group(Some("old"), None, "Old"),
            group(None, Some("t1"), "Brand new"),
        ];
        let groups = new_groups(&sent).unwrap();
        let fields = raw(json!([
            {"key": "a", "group": "t1"},
            {"key": "b", "group": "old"},
            {"key": "c"}
        ]));
        let out = use_group_keys(&fields, &sent, &groups);
        let group_of = |i: usize| out[i].as_ref().unwrap().get("group").cloned();
        assert_eq!(group_of(0), Some(json!("brand_new")));
        assert_eq!(group_of(1), Some(json!("old")));
        assert_eq!(group_of(2), None);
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
        assert!(same_fields(&[], "null"));
        assert!(same_fields(&[], "[]"));
        assert!(!same_fields(&[], r#"[{"key":"n"}]"#));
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
    fn token_lists_are_valid() {
        let kebab = |n: &String| {
            !n.is_empty()
                && n.split('-').all(|p| {
                    !p.is_empty()
                        && p.chars()
                            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
                })
        };
        for list in [&*ICONS, &*COLORS] {
            assert!(!list.is_empty());
            assert!(list.iter().all(kebab));
            assert_eq!(list.iter().collect::<HashSet<_>>().len(), list.len());
        }
        // the `color` column is varchar(7)
        assert!(COLORS.iter().all(|c| c.len() <= 7));
    }

    #[test]
    fn changes_skip_empty_and_equal_values() {
        let body = |v: Value| serde_json::from_value::<UpdateBody>(v).unwrap();
        assert!(!changes(&schema(), &body(json!({"icon": "wine"})), &Texts::default()).any());
        let c = changes(
            &schema(),
            &body(json!({"is_active": false})),
            &Texts {
                display_name: Some(texts("Cheese fr")),
                plural_name: Some(json!({"fr": "Fromages", "en": "Cheeses"})),
                groups: Some(vec![]),
            },
        );
        // equal maps and groups are no change, whatever the jsonb text looks like
        assert_eq!(
            (
                c.display_name.is_some(),
                c.plural_name.as_deref(),
                c.groups.as_deref(),
                c.is_active
            ),
            (true, None, None, Some(false))
        );
        assert!(c.snapshot());
        // jsonb text has a space after the comma, compact JSON does not: Go reports a change
        assert!(
            changes(
                &schema(),
                &body(json!({"unique_fields": ["name", "brand"]})),
                &Texts::default()
            )
            .any()
        );
        let mut one = schema();
        one.unique_fields = r#"["name"]"#.into();
        assert!(
            !changes(
                &one,
                &body(json!({"unique_fields": ["name"]})),
                &Texts::default()
            )
            .any()
        );
    }

    #[test]
    fn json_out_defaults() {
        assert_eq!(json_out(None, json!([])), json!([]));
        assert_eq!(json_out(Some("null"), json!({})), json!({}));
        assert_eq!(json_out(Some("{broken"), json!({})), json!({}));
        assert_eq!(json_out(Some(r#"{"a":1}"#), json!([])), json!({"a": 1}));
        let one = options_out(Some(r#"[{"value": "a", "label": {"fr": "A", "en": "A"}}]"#));
        assert_eq!(one[0].value, "a");
        // the former plain strings are not options any more
        assert!(options_out(Some(r#"["a"]"#)).is_empty());
    }
}
