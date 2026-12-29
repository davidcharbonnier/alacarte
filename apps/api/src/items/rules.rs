//! Pure item rules: query parameters, request bodies, the shape of an item in a response, the
//! values written next to it, seed input. No I/O: `db.rs` and the handlers do the I/O around
//! these. The conversions mirror Go (`api-v3.0.0:apps/api/services/query_builder.go`,
//! `controllers/dynamicItemController.go`).

use std::{
    collections::{BTreeMap, HashMap},
    net::{IpAddr, Ipv4Addr, Ipv6Addr},
};

use chrono::{DateTime, Utc};
use serde::Serialize;
use serde_json::{Map, Value};
use sqlx::FromRow;
use utoipa::ToSchema;

use super::query::{Cond, List, Sort};
use crate::schemas::{
    engine::{ValidationError, go_value, num, parse_float, validate_create, value_text},
    registry::{Field, Schema},
};

pub const DEFAULT_PER_PAGE: i64 = 20;
pub const MAX_PER_PAGE: i64 = 100;

/// An `items` row, the columns of `query::ITEM_COLS`.
#[derive(FromRow)]
pub struct ItemRow {
    pub id: i64,
    pub name: String,
    pub image_url: Option<String>,
    /// The `field_values` jsonb column as text (always a JSON object).
    pub field_values: String,
    pub user_id: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// An item as the Go API serializes it. Beside the fixed keys, every field with a value is a
/// top-level key (`brand`, `score`...); `field_values` is the stored JSON.
#[derive(Serialize, ToSchema)]
pub struct ItemOut {
    pub id: i64,
    pub name: String,
    pub schema_type: String,
    pub image_url: Option<String>,
    pub user_id: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    /// The stored values by key. Always sent.
    #[schema(value_type = HashMap<String, Value>)]
    pub field_values: Map<String, Value>,
    /// One key per field that has a value, typed by the field (`number`, `checkbox`: text
    /// otherwise). A key above wins over a field of the same name.
    #[serde(flatten)]
    #[schema(value_type = HashMap<String, Value>)]
    pub fields: BTreeMap<String, Value>,
}

#[derive(Serialize, ToSchema)]
pub struct ItemPage {
    pub items: Vec<ItemOut>,
    pub total: i64,
    pub page: i64,
    pub per_page: i64,
    pub total_pages: i64,
}

const FIXED_KEYS: [&str; 8] = [
    "id",
    "name",
    "schema_type",
    "image_url",
    "user_id",
    "created_at",
    "updated_at",
    "field_values",
];

/// A stored value text as the field's type (Go `buildItemMap`): numbers and checkboxes are
/// converted, everything else stays text.
pub fn typed(field_type: &str, text: &str) -> Value {
    match field_type {
        "number" => parse_float(text)
            .filter(|n| n.is_finite())
            .map_or_else(|| Value::String(text.into()), num),
        "checkbox" => Value::Bool(text == "true" || text == "1"),
        _ => Value::String(text.into()),
    }
}

/// The item of a response: `fields` holds the stored values of the schema's live fields,
/// typed by the field.
pub fn item_out(row: ItemRow, schema: &Schema) -> ItemOut {
    let field_values: Map<String, Value> =
        serde_json::from_str(&row.field_values).unwrap_or_default();
    let fields = schema
        .fields
        .iter()
        .filter(|f| !FIXED_KEYS.contains(&f.key.as_str()))
        .filter_map(|f| {
            let text = stored_text(field_values.get(&f.key)?)?;
            Some((f.key.clone(), typed(&f.field_type, &text)))
        })
        .collect();
    ItemOut {
        id: row.id,
        name: row.name,
        schema_type: schema.name.clone(),
        image_url: row.image_url,
        user_id: row.user_id,
        created_at: row.created_at,
        updated_at: row.updated_at,
        field_values,
        fields,
    }
}

pub fn total_pages(total: i64, per_page: i64) -> i64 {
    (total + per_page - 1) / per_page
}

/// Go's `strconv.Atoi` where an error is read as 0.
fn atoi(s: Option<&str>) -> i64 {
    s.and_then(|s| s.parse().ok()).unwrap_or(0)
}

/// The first value of a query key (Go's `c.Query`).
fn first<'a>(params: &'a [(String, String)], key: &str) -> Option<&'a str> {
    params
        .iter()
        .find(|(k, _)| k == key)
        .map(|(_, v)| v.as_str())
}

/// `sort=key` / `sort=-key`: `name`, `created_at`, `updated_at` or a field key; anything else
/// is the default, name ascending (even with a `-`, like Go).
fn parse_sort(sort: Option<&str>, schema: &Schema) -> Sort {
    let Some(sort) = sort.filter(|s| !s.is_empty()) else {
        return Sort::default();
    };
    let (key, desc) = sort.strip_prefix('-').map_or((sort, false), |k| (k, true));
    match key {
        "name" => Sort::Name(desc),
        "created_at" => Sort::CreatedAt(desc),
        "updated_at" => Sort::UpdatedAt(desc),
        _ => schema
            .fields
            .iter()
            .find(|f| f.key == key)
            .map_or_else(Sort::default, |f| Sort::Field(f.key.clone(), desc)),
    }
}

/// `filter[key]=value`: the first value of each key, empty ones ignored, keys that are not
/// fields of the schema ignored. The value is read as the field's type (`"5"` is `5` for a
/// number, `"true"` is `true` for a checkbox), then matched by containment.
fn parse_filters(params: &[(String, String)], schema: &Schema) -> Vec<Cond> {
    let mut seen = Vec::new();
    let mut filters = Vec::new();
    for (k, v) in params {
        let Some(key) = k.strip_prefix("filter[").and_then(|k| k.strip_suffix(']')) else {
            continue;
        };
        if seen.contains(&key) {
            continue;
        }
        seen.push(key);
        if let (false, Some(f)) = (v.is_empty(), schema.fields.iter().find(|f| f.key == key)) {
            filters.push(Cond::Json(
                f.key.clone(),
                typed(&f.field_type, v).to_string(),
            ));
        }
    }
    filters
}

/// `(page, per_page)` of a paginated list, clamped like Go: page at least 1, size 20 when unset
/// or invalid, at most 100.
pub fn page_params(params: &[(String, String)]) -> (i64, i64) {
    let per_page = match atoi(first(params, "per_page")) {
        n if n < 1 => DEFAULT_PER_PAGE,
        n => n.min(MAX_PER_PAGE),
    };
    (atoi(first(params, "page")).max(1), per_page)
}

/// The list query of `GET /api/items/:type`.
pub fn list_params(params: &[(String, String)], schema: &Schema, user_id: i64) -> List {
    let (page, per_page) = page_params(params);
    List {
        page,
        per_page,
        sort: parse_sort(first(params, "sort"), schema),
        search: first(params, "search")
            .filter(|s| !s.is_empty())
            .map(str::to_lowercase),
        search_keys: schema
            .fields
            .iter()
            .filter(|f| matches!(f.field_type.as_str(), "text" | "textarea"))
            .map(|f| f.key.clone())
            .collect(),
        has_image: first(params, "filter[has_image]")
            .filter(|v| !v.is_empty())
            .map(|v| v == "true"),
        rated_by: (first(params, "rated") == Some("true")).then_some(user_id),
        filters: parse_filters(params, schema),
    }
}

/// The values of a create or update body: flat, or under `field_values`, with a top-level
/// non-empty string or number `name` always winning. `None` when the body is not a JSON object (`null` is an
/// empty one, like Go's nil map).
pub fn fields_from_body(body: Value) -> Option<Map<String, Value>> {
    let mut body = match body {
        Value::Object(m) => m,
        Value::Null => Map::new(),
        _ => return None,
    };
    let name = body
        .get("name")
        .filter(|n| n.is_number() || n.as_str().is_some_and(|s| !s.is_empty()))
        .cloned();
    let mut fields = match body.remove("field_values") {
        Some(Value::Object(nested)) => nested,
        Some(other) => {
            body.insert("field_values".into(), other);
            body
        }
        None => body,
    };
    if let Some(name) = name {
        fields.insert("name".into(), name);
    }
    Some(fields)
}

/// The text of a stored value; `null` is no value.
pub fn stored_text(v: &Value) -> Option<String> {
    (!v.is_null()).then(|| value_text(v))
}

/// The `items.name` column: the text of the `name` value, as `field_values` holds it (Go reads
/// strings only, so a number left the column behind). Writes pass the typed values.
pub fn name_of(fields: &Map<String, Value>) -> Option<String> {
    fields.get("name").and_then(stored_text)
}

/// An update body as the two halves of the SQL merge: the values to set, typed by their field
/// (so `"9"` for a number field is stored as `9`, like the value rows always read), and the
/// keys sent as `null` to clear.
pub fn split_update(schema: &Schema, fields: &Map<String, Value>) -> (Value, Vec<String>) {
    let (clear, set): (Vec<_>, Vec<_>) = fields.iter().partition(|(_, v)| v.is_null());
    let set = set
        .into_iter()
        .map(|(k, v)| {
            let f = schema.fields.iter().find(|f| &f.key == k);
            (
                k.clone(),
                f.map_or_else(|| v.clone(), |f| typed_value(f, v)),
            )
        })
        .collect();
    (
        Value::Object(set),
        clear.into_iter().map(|(k, _)| k.clone()).collect(),
    )
}

/// A body value as the field stores it. The write and the duplicate check both use it, so the
/// check compares like with like.
fn typed_value(f: &Field, v: &Value) -> Value {
    typed(&f.field_type, &value_text(v))
}

/// What makes the item a duplicate: its unique fields, only when it has all of them. No
/// conditions means nothing to check (Go: the check passes).
pub fn unique_conds(schema: &Schema, fields: &Map<String, Value>) -> Vec<Cond> {
    let Some(keys) = schema.unique_field_names() else {
        return Vec::new();
    };
    let mut conds = Vec::new();
    for key in &keys {
        let Some(value) = fields.get(key).filter(|v| !v.is_null()) else {
            return Vec::new();
        };
        if key == "name" {
            let field = schema.fields.iter().find(|f| &f.key == key);
            let stored = field.map_or_else(|| value.clone(), |f| typed_value(f, value));
            conds.push(Cond::Name(value_text(&stored)));
        } else if let Some(f) = schema.fields.iter().find(|f| &f.key == key) {
            conds.push(Cond::Json(key.clone(), typed_value(f, value).to_string()));
        }
    }
    conds
}

/// What makes an update a duplicate: the unique fields of the item as it will be, the stored
/// values (and the `name` column) with the body on top. An update that sends no unique field
/// cannot create a duplicate, so there is nothing to check.
pub fn update_conds(
    schema: &Schema,
    name: &str,
    mut stored: Map<String, Value>,
    body: &Map<String, Value>,
) -> Vec<Cond> {
    let keys = schema.unique_field_names().unwrap_or_default();
    if !keys.iter().any(|k| body.contains_key(k)) {
        return Vec::new();
    }
    for (k, v) in body {
        if v.is_null() {
            stored.remove(k);
        } else {
            stored.insert(k.clone(), v.clone());
        }
    }
    // Clearing `name` leaves the column, and a row may have no `name` value.
    if !name.is_empty() && !stored.contains_key("name") {
        stored.insert("name".into(), name.into());
    }
    unique_conds(schema, &stored)
}

/// A live item as a schema update sees it.
pub struct Stored {
    pub id: i64,
    /// The `name` column.
    pub name: String,
    pub values: Map<String, Value>,
}

/// What the duplicate check compares for an item: `unique_conds` over its stored values, with
/// the `name` column as its name. Two items with the same, non-empty, key are duplicates.
fn unique_key(schema: &Schema, item: &Stored) -> Vec<Cond> {
    let mut values = item.values.clone();
    if !item.name.is_empty() {
        values.insert("name".into(), item.name.clone().into());
    }
    unique_conds(schema, &values)
}

/// The groups of items (each in the order given) that are duplicates of each other after a
/// schema update and were not all duplicates of each other before it. Duplicates that already
/// existed are no reason to refuse an update.
pub fn new_duplicates<'a>(
    current: &Schema,
    before: &[Stored],
    updated: &Schema,
    after: &'a [Stored],
) -> Vec<Vec<&'a Stored>> {
    let before: HashMap<i64, Vec<Cond>> = before
        .iter()
        .map(|i| (i.id, unique_key(current, i)))
        .collect();
    let mut groups: Vec<Vec<&Stored>> = Vec::new();
    let mut by_key = HashMap::new();
    for item in after {
        let key = unique_key(updated, item);
        if key.is_empty() {
            continue;
        }
        let group = *by_key.entry(key).or_insert_with(|| {
            groups.push(Vec::new());
            groups.len() - 1
        });
        groups[group].push(item);
    }
    groups.retain(|group| {
        let old = |i: &Stored| before.get(&i.id).filter(|key| !key.is_empty());
        group.len() > 1
            && !group
                .iter()
                .all(|i| old(i).is_some() && old(i) == old(group[0]))
    });
    groups
}

/// The items whose `name` value a schema update rewrote (a default, a replacement, a type
/// change): their column takes the new text, set here too.
pub fn rename_rewritten(before: &[Stored], after: &mut [Stored]) -> Vec<(i64, String)> {
    let before: HashMap<i64, Option<String>> =
        before.iter().map(|i| (i.id, name_of(&i.values))).collect();
    let mut renamed = Vec::new();
    for item in after {
        let Some(name) = name_of(&item.values) else {
            continue;
        };
        if before
            .get(&item.id)
            .is_some_and(|old| old.as_ref() != Some(&name))
        {
            item.name.clone_from(&name);
            renamed.push((item.id, name));
        }
    }
    renamed
}

/// How many colliding groups, and items of a group, the refusal names.
const NAMED: usize = 10;

/// `first NAMED items, and N more`.
fn listed(mut parts: Vec<String>, total: usize, separator: &str) -> String {
    if total > NAMED {
        parts.push(format!("and {} more", total - NAMED));
    }
    parts.join(separator)
}

/// The 400 text of a schema update that would create duplicates: which items collide.
pub fn duplicates_message(schema: &Schema, groups: &[Vec<&Stored>]) -> String {
    let named = groups.iter().take(NAMED).map(|group| {
        let items = group.iter().take(NAMED);
        let items = items.map(|i| format!("#{} \"{}\"", i.id, i.name)).collect();
        listed(items, group.len(), ", ")
    });
    format!(
        "Nothing was saved: the update would create duplicate items (unique fields: {}). \
         Colliding items: {}",
        schema.unique_field_names().unwrap_or_default().join(", "),
        listed(named.collect(), groups.len(), "; ")
    )
}

// --- Seed and validate ---

/// Where the items come from.
pub enum Source {
    Data(Value),
    Url(String),
}

/// Go's `GetSeedData`: `data` wins over `url`; the messages are Go's.
pub fn seed_source(body: &Value) -> Result<Source, String> {
    let Value::Object(body) = body else {
        return Err("invalid request format: expected a JSON object".into());
    };
    let url = match body.get("url") {
        None | Some(Value::Null) => "",
        Some(Value::String(s)) => s,
        Some(_) => return Err("invalid request format: 'url' must be a string".into()),
    };
    match (body.get("data"), url) {
        (Some(data), _) => Ok(Source::Data(data.clone())),
        (None, "") => Err("either 'url' or 'data' must be provided".into()),
        (None, url) => Ok(Source::Url(url.into())),
    }
}

/// The objects of `items` (anything else in the array is dropped, like Go). `null` is an
/// empty document; any other non-object is an error.
pub fn seed_items(data: &Value) -> Result<Vec<Map<String, Value>>, String> {
    match data {
        Value::Null => Ok(Vec::new()),
        Value::Object(doc) => Ok(doc
            .get("items")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .filter_map(|i| i.as_object().cloned())
            .collect()),
        _ => Err("Invalid JSON format: expected an object".into()),
    }
}

/// The values that make a seeded item a duplicate: the unique fields it carries (so a partial
/// set still counts, like Go). Empty strings and keys that are not fields are ignored.
pub fn seed_conds(schema: &Schema, item: &Map<String, Value>) -> Vec<Cond> {
    schema
        .unique_field_names()
        .iter()
        .flatten()
        .filter_map(|key| {
            let value = item.get(key)?;
            let f = schema.fields.iter().find(|f| &f.key == key)?;
            (!go_value(value).is_empty())
                .then(|| Cond::Json(key.clone(), typed_value(f, value).to_string()))
        })
        .collect()
}

/// The `error` text of a seed item that failed validation.
pub fn validation_summary(errors: &[ValidationError]) -> String {
    let messages: Vec<_> = errors.iter().map(|e| e.message.as_str()).collect();
    format!("Validation failed: {}", messages.join("; "))
}

#[derive(Serialize, ToSchema)]
pub struct ValidateReport {
    pub valid: bool,
    pub errors: Vec<String>,
    pub item_count: usize,
}

/// Go `DynamicItemValidate`: every validation message and every missing unique field, per
/// item (numbered from 1).
pub fn validate_items(name: &str, schema: &Schema, items: &[Map<String, Value>]) -> ValidateReport {
    let unique = schema.unique_field_names().unwrap_or_default();
    let mut errors = Vec::new();
    for (i, item) in items.iter().enumerate() {
        let n = i + 1;
        for e in validate_create(name, Some(schema), item) {
            errors.push(format!("Item {n}: {}", e.message));
        }
        for key in unique.iter().filter(|k| !item.contains_key(*k)) {
            errors.push(format!("Item {n}: missing unique field '{key}'"));
        }
    }
    ValidateReport {
        valid: errors.is_empty(),
        errors,
        item_count: items.len(),
    }
}

// --- Seed URLs ---

/// A seed URL must be `http(s)`; local paths are not read (Go reads any path).
pub fn check_seed_url(url: &str) -> Result<reqwest::Url, &'static str> {
    let url = reqwest::Url::parse(url).map_err(|_| "'url' must be an http(s) URL")?;
    if !matches!(url.scheme(), "http" | "https") || url.host().is_none() {
        return Err("'url' must be an http(s) URL");
    }
    Ok(url)
}

/// Whether the API may connect to this address for a seed URL: public unicast only (never
/// loopback, private, link-local like the cloud metadata server, CGNAT, multicast...).
pub fn is_public_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(ip) => public_v4(ip),
        IpAddr::V6(ip) => match ip.to_ipv4() {
            Some(v4) => public_v4(v4),
            None => public_v6(ip),
        },
    }
}

fn public_v4(ip: Ipv4Addr) -> bool {
    let [a, b, c, _] = ip.octets();
    !(ip.is_unspecified()
        || ip.is_loopback()
        || ip.is_private()
        || ip.is_link_local()
        || ip.is_broadcast()
        || ip.is_multicast()
        || ip.is_documentation()
        || a == 0
        || a >= 240
        || (a == 100 && (64..128).contains(&b))
        || (a == 192 && b == 0 && c == 0)
        || (a == 198 && (b == 18 || b == 19)))
}

fn public_v6(ip: Ipv6Addr) -> bool {
    let s = ip.segments();
    !(ip.is_unspecified()
        || ip.is_loopback()
        || ip.is_multicast()
        || s[0] & 0xfe00 == 0xfc00 // unique local
        || s[0] & 0xffc0 == 0xfe80 // link local
        || s[0] & 0xffc0 == 0xfec0 // site local
        || (s[0] == 0x2001 && s[1] == 0x0db8) // documentation
        || (s[0] == 0x0064 && s[1] == 0xff9b)) // NAT64 can reach private v4
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::schemas::registry::Field;

    fn field(id: i64, key: &str, field_type: &str) -> Field {
        Field {
            id,
            key: key.into(),
            label: format!(r#"{{"fr": "{key}", "en": "{key}"}}"#),
            field_type: field_type.into(),
            required: false,
            order: id,
            group: None,
            validation: None,
            display: None,
            options: None,
        }
    }

    fn schema(unique: &str) -> Schema {
        Schema {
            id: 1,
            name: "cheese".into(),
            display_name: String::new(),
            plural_name: String::new(),
            groups: "[]".into(),
            icon: String::new(),
            color: String::new(),
            is_active: true,
            unique_fields: unique.into(),
            fields: vec![
                field(10, "name", "text"),
                field(11, "brand", "text"),
                field(12, "score", "number"),
                field(13, "organic", "checkbox"),
            ],
        }
    }

    fn q(pairs: &[(&str, &str)]) -> Vec<(String, String)> {
        pairs
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect()
    }

    fn map(v: Value) -> Map<String, Value> {
        v.as_object().unwrap().clone()
    }

    #[test]
    fn paging_is_clamped_like_go() {
        let s = schema("");
        let at = |page: &str, per_page: &str| {
            let p = list_params(&q(&[("page", page), ("per_page", per_page)]), &s, 1);
            (p.page, p.per_page)
        };
        let unset = list_params(&[], &s, 1);
        assert_eq!((unset.page, unset.per_page), (1, 20));
        assert_eq!(at("0", "0"), (1, 20));
        assert_eq!(at("abc", "abc"), (1, 20));
        assert_eq!(at("-2", "-3"), (1, 20));
        assert_eq!(at("1", "500"), (1, 100));
        assert_eq!(at("4", "7"), (4, 7));
        assert_eq!(total_pages(41, 20), 3);
        assert_eq!(total_pages(0, 20), 0);
    }

    #[test]
    fn sort_resolves_keys_to_field_ids() {
        let s = schema("");
        assert_eq!(parse_sort(None, &s), Sort::Name(false));
        assert_eq!(parse_sort(Some("-created_at"), &s), Sort::CreatedAt(true));
        assert_eq!(
            parse_sort(Some("score"), &s),
            Sort::Field("score".into(), false)
        );
        assert_eq!(
            parse_sort(Some("-score"), &s),
            Sort::Field("score".into(), true)
        );
        // not a field: the default, whatever the direction
        assert_eq!(parse_sort(Some("-bogus"), &s), Sort::Name(false));
        assert_eq!(
            parse_sort(Some("name; DROP TABLE items"), &s),
            Sort::Name(false)
        );
    }

    #[test]
    fn filters_keep_known_fields_and_first_values() {
        let s = schema("");
        let p = list_params(
            &q(&[
                ("filter[brand]", "Bel"),
                ("filter[brand]", "Other"),
                ("filter[score]", ""),
                ("filter[bogus]", "1"),
                ("filter[has_image]", "true"),
                ("brand", "x"),
            ]),
            &s,
            1,
        );
        assert_eq!(p.filters, [Cond::Json("brand".into(), "\"Bel\"".into())]);
        assert_eq!(p.has_image, Some(true));
        assert_eq!(p.search_keys, ["name", "brand"]);
        let p = list_params(
            &q(&[
                ("filter[has_image]", "nope"),
                ("rated", "true"),
                ("search", "BrIe"),
            ]),
            &s,
            5,
        );
        assert_eq!(p.has_image, Some(false));
        assert_eq!(p.rated_by, Some(5));
        assert_eq!(p.search.as_deref(), Some("brie"));
        assert_eq!(list_params(&q(&[("rated", "1")]), &s, 5).rated_by, None);
    }

    #[test]
    fn filter_values_are_read_as_the_field_type() {
        let f = |k, v| list_params(&q(&[(k, v)]), &schema(""), 1).filters;
        assert_eq!(
            f("filter[score]", "5"),
            [Cond::Json("score".into(), "5".into())]
        );
        assert_eq!(
            f("filter[score]", "4.0"),
            [Cond::Json("score".into(), "4".into())]
        );
        assert_eq!(
            f("filter[score]", "1e5"),
            [Cond::Json("score".into(), "100000".into())]
        );
        // a number that does not parse stays text, like a retyped stored value
        assert_eq!(
            f("filter[score]", "x"),
            [Cond::Json("score".into(), "\"x\"".into())]
        );
        assert_eq!(
            f("filter[organic]", "true"),
            [Cond::Json("organic".into(), "true".into())]
        );
        assert_eq!(
            f("filter[organic]", "no"),
            [Cond::Json("organic".into(), "false".into())]
        );
    }

    #[test]
    fn body_fields_flat_nested_and_named() {
        let f = |v| fields_from_body(v).unwrap();
        assert_eq!(
            f(json!({"name": "A", "brand": "B"})),
            map(json!({"name": "A", "brand": "B"}))
        );
        assert_eq!(
            f(json!({"name": "A", "field_values": {"name": "Z", "brand": "B"}})),
            map(json!({"name": "A", "brand": "B"}))
        );
        assert_eq!(
            f(json!({"name": "", "field_values": {"name": "Z"}})),
            map(json!({"name": "Z"}))
        );
        assert_eq!(
            f(json!({"field_values": 3})),
            map(json!({"field_values": 3}))
        );
        assert_eq!(f(Value::Null), Map::new());
        assert!(fields_from_body(json!([1])).is_none());
    }

    #[test]
    fn unique_check_needs_every_unique_field() {
        let s = schema(r#"["name","brand"]"#);
        // typed by the field, as it is stored: a number sent to a text field is its text
        assert_eq!(
            unique_conds(&s, &map(json!({"name": "Brie", "brand": 4.5}))),
            [
                Cond::Name("Brie".into()),
                Cond::Json("brand".into(), "\"4.5\"".into())
            ]
        );
        let s = schema(r#"["score","organic"]"#);
        for score in [json!(4), json!("4"), json!(4.0)] {
            assert_eq!(
                unique_conds(&s, &map(json!({"score": score, "organic": "1"}))),
                [
                    Cond::Json("score".into(), "4".into()),
                    Cond::Json("organic".into(), "true".into())
                ]
            );
        }
        assert!(unique_conds(&s, &map(json!({"name": "Brie"}))).is_empty());
        assert!(unique_conds(&s, &map(json!({"name": "Brie", "brand": null}))).is_empty());
        assert!(unique_conds(&schema(""), &map(json!({"name": "Brie"}))).is_empty());
    }

    #[test]
    fn a_retired_unique_field_does_not_turn_the_check_off() {
        // issue #345: the column still lists a field the schema no longer has
        let s = schema(r#"["name","maker"]"#);
        assert_eq!(
            unique_conds(&s, &map(json!({"name": "Brie"}))),
            [Cond::Name("Brie".into())]
        );
        assert!(validate_items("cheese", &s, &[map(json!({"name": "Brie"}))]).valid);
        let stored = map(json!({"name": "Comte"}));
        assert_eq!(
            update_conds(&s, "Comte", stored, &map(json!({"name": "Brie"}))),
            [Cond::Name("Brie".into())]
        );
    }

    #[test]
    fn a_partial_update_is_checked_with_the_stored_values() {
        let s = schema(r#"["name","brand"]"#);
        let check = |body| {
            let stored = map(json!({"name": "Comte", "brand": "Bel", "score": 4}));
            update_conds(&s, "Comte", stored, &map(body))
        };
        let conds = |name: &str, brand: &str| {
            [
                Cond::Name(name.into()),
                Cond::Json("brand".into(), format!("\"{brand}\"")),
            ]
        };
        assert_eq!(check(json!({"name": "Brie"})), conds("Brie", "Bel"));
        assert_eq!(check(json!({"brand": "Jura"})), conds("Comte", "Jura"));
        // no unique field sent: the update cannot create a duplicate
        assert!(check(json!({"score": 5})).is_empty());
        // a cleared unique field: the item no longer has all of them, like a create without it
        assert!(check(json!({"brand": null})).is_empty());
        // clearing `name` leaves the column, so it still counts
        assert_eq!(
            check(json!({"name": null, "brand": "Jura"})),
            conds("Comte", "Jura")
        );
        // a row whose values lack `name` is checked with its column
        assert_eq!(
            update_conds(
                &s,
                "Comte",
                map(json!({"brand": "Bel"})),
                &map(json!({"brand": "Jura"}))
            ),
            conds("Comte", "Jura")
        );
    }

    fn row(field_values: &str) -> ItemRow {
        ItemRow {
            id: 1,
            name: "Brie".into(),
            image_url: None,
            field_values: field_values.into(),
            user_id: 2,
            created_at: DateTime::default(),
            updated_at: DateTime::default(),
        }
    }

    #[test]
    fn item_json_reads_values_by_field_type() {
        let s = schema("");
        // `score` and `organic` are stored as text (an old row): reads type them by the field.
        let stored = r#"{"name": "Brie", "brand": null, "score": "9", "organic": "1", "gone": 1}"#;
        let out = serde_json::to_value(item_out(row(stored), &s)).unwrap();
        assert_eq!(out["score"], json!(9));
        assert!(out["score"].is_i64(), "whole numbers serialize as integers");
        assert_eq!(out["organic"], json!(true));
        assert_eq!(out["name"], json!("Brie"));
        assert_eq!(out["image_url"], Value::Null);
        assert_eq!(out["field_values"]["gone"], json!(1));
        assert!(out.get("brand").is_none(), "a null value is no value");
        assert!(
            out.get("gone").is_none(),
            "a key outside the live schema is not a field"
        );
    }

    #[test]
    fn a_field_never_overwrites_a_fixed_key() {
        let mut s = schema("");
        s.fields.push(field(14, "user_id", "text"));
        let out = serde_json::to_value(item_out(row(r#"{"user_id": "spoof"}"#), &s)).unwrap();
        assert_eq!(out["user_id"], json!(2));
        assert_eq!(out["field_values"], json!({"user_id": "spoof"}));
    }

    #[test]
    fn an_update_splits_into_values_to_set_and_keys_to_clear() {
        let s = schema("");
        let (set, clear) = split_update(
            &s,
            &map(json!({"brand": "Bel", "score": null, "organic": "1", "name": "B"})),
        );
        assert_eq!(set, json!({"brand": "Bel", "organic": true, "name": "B"}));
        assert_eq!(clear, ["score"]);
        let (set, _) = split_update(&s, &map(json!({"score": "9"})));
        assert_eq!(set, json!({"score": 9}));
    }

    #[test]
    fn seed_source_prefers_data() {
        assert!(matches!(
            seed_source(&json!({"data": {}, "url": "x"})),
            Ok(Source::Data(_))
        ));
        assert!(matches!(
            seed_source(&json!({"url": "http://x"})),
            Ok(Source::Url(_))
        ));
        assert_eq!(
            seed_source(&json!({})).err().as_deref(),
            Some("either 'url' or 'data' must be provided")
        );
        assert!(seed_source(&json!({"url": 3})).is_err());
        assert!(seed_source(&json!([])).is_err());
    }

    #[test]
    fn seed_items_keeps_objects_only() {
        let items = seed_items(&json!({"items": [{"a": 1}, 2, "x", {"b": 2}]})).unwrap();
        assert_eq!(items.len(), 2);
        assert!(seed_items(&json!({"other": 1})).unwrap().is_empty());
        assert!(seed_items(&Value::Null).unwrap().is_empty());
        assert!(seed_items(&json!([1])).is_err());
    }

    #[test]
    fn seed_duplicates_use_the_unique_fields_present() {
        let s = schema(r#"["name","brand"]"#);
        assert_eq!(
            seed_conds(&s, &map(json!({"name": "A", "brand": "", "x": 1}))),
            [Cond::Json("name".into(), "\"A\"".into())]
        );
        assert!(seed_conds(&s, &map(json!({"x": 1}))).is_empty());
    }

    #[test]
    fn validate_reports_messages_and_missing_unique_fields() {
        let mut s = schema(r#"["name","brand"]"#);
        s.fields[0].required = true;
        let report = validate_items(
            "cheese",
            &s,
            &[
                map(json!({"name": "A", "brand": "B"})),
                map(json!({"brand": "q", "zzz": 1})),
            ],
        );
        assert!(!report.valid);
        assert_eq!(report.item_count, 2);
        assert_eq!(
            report.errors,
            [
                "Item 2: name is required",
                "Item 2: Field 'zzz' is not defined in schema 'cheese'",
                "Item 2: missing unique field 'name'",
            ]
        );
    }

    #[test]
    fn seed_urls_are_http_and_public() {
        assert!(check_seed_url("https://example.com/a.json").is_ok());
        for bad in [
            "/etc/passwd",
            "file:///etc/passwd",
            "ftp://x/y",
            "http://",
            "nope",
        ] {
            assert!(check_seed_url(bad).is_err(), "{bad}");
        }
        let public = |s: &str| is_public_ip(s.parse().unwrap());
        assert!(public("93.184.216.34"));
        assert!(public("2606:2800:220:1:248:1893:25c8:1946"));
        for private in [
            "127.0.0.1",
            "10.1.2.3",
            "172.16.0.1",
            "192.168.1.1",
            "169.254.169.254",
            "100.64.0.1",
            "0.0.0.0",
            "224.0.0.1",
            "::1",
            "::",
            "fe80::1",
            "fd00::1",
            "::ffff:169.254.169.254",
            "64:ff9b::a9fe:a9fe",
        ] {
            assert!(!public(private), "{private}");
        }
    }

    /// Issue #338: a numeric `name` passes validation, so the column must get the same text as
    /// `field_values`, and the duplicate check must look for that text.
    #[test]
    fn a_numeric_name_reaches_the_column_and_the_duplicate_check() {
        let s = schema(r#"["name"]"#);
        for (sent, text) in [(json!(12345), "12345"), (json!(1234567), "1234567")] {
            let fields = fields_from_body(json!({"name": sent})).unwrap();
            assert_eq!(split_update(&s, &fields).0["name"], json!(text));
            assert_eq!(name_of(&fields).as_deref(), Some(text));
            assert_eq!(unique_conds(&s, &fields), [Cond::Name(text.into())]);
        }
        let nested = fields_from_body(json!({"name": 5, "field_values": {"brand": "b"}})).unwrap();
        assert_eq!(name_of(&nested).as_deref(), Some("5"));
    }

    fn stored(id: i64, values: Value) -> Stored {
        Stored {
            id,
            name: values["name"].as_str().unwrap_or_default().into(),
            values: map(values),
        }
    }

    /// The ids of the groups an update is refused for.
    fn collide(
        current: &Schema,
        before: &[Stored],
        updated: &Schema,
        after: &[Stored],
    ) -> Vec<Vec<i64>> {
        new_duplicates(current, before, updated, after)
            .iter()
            .map(|g| g.iter().map(|i| i.id).collect())
            .collect()
    }

    /// Issue #339: what `replacements`, `defaults` and a type change do to unique values.
    #[test]
    fn a_rewrite_that_makes_unique_values_equal_is_a_new_duplicate() {
        let s = schema(r#"["name", "brand"]"#);
        let x = |id, brand: Value| stored(id, json!({"name": "X", "brand": brand}));

        // An option replacement.
        let before = [x(1, json!("red")), x(2, json!("rose"))];
        let after = [x(1, json!("red")), x(2, json!("red"))];
        assert_eq!(collide(&s, &before, &s, &after), [[1, 2]]);

        // A default filled into a unique field.
        let before = [
            stored(1, json!({"name": "X"})),
            stored(2, json!({"name": "X"})),
        ];
        let after = [x(1, json!("b")), x(2, json!("b"))];
        assert_eq!(collide(&s, &before, &s, &after), [[1, 2]]);

        // A type change: two texts that are one number.
        let mut text = schema(r#"["name", "score"]"#);
        text.fields[2].field_type = "text".into();
        let number = schema(r#"["name", "score"]"#);
        let y = |id, score: Value| stored(id, json!({"name": "X", "score": score}));
        let before = [y(1, json!("4")), y(2, json!("4.0"))];
        let after = [y(1, json!(4)), y(2, json!(4.0))];
        assert_eq!(collide(&text, &before, &number, &after), [[1, 2]]);
    }

    #[test]
    fn a_narrower_unique_fields_list_makes_new_duplicates() {
        let items = || {
            [
                stored(1, json!({"name": "X", "brand": "a"})),
                stored(2, json!({"name": "X", "brand": "b"})),
            ]
        };
        let (wide, narrow) = (schema(r#"["name", "brand"]"#), schema(r#"["name"]"#));
        assert_eq!(collide(&wide, &items(), &narrow, &items()), [[1, 2]]);
        assert!(collide(&narrow, &items(), &wide, &items()).is_empty());
    }

    #[test]
    fn duplicates_that_already_exist_do_not_block_an_update() {
        let s = schema(r#"["name", "brand"]"#);
        let x = |id, brand: &str| stored(id, json!({"name": "X", "brand": brand}));
        let dup = [x(1, "a"), x(2, "a"), x(3, "b")];
        assert!(collide(&s, &dup, &s, &dup).is_empty());
        // Both rewritten alike: still the same two.
        let moved = [x(1, "c"), x(2, "c"), x(3, "b")];
        assert!(collide(&s, &dup, &s, &moved).is_empty());
        // A third item joining them is new, and the message names all three.
        let joined = [x(1, "a"), x(2, "a"), x(3, "a")];
        assert_eq!(collide(&s, &dup, &s, &joined), [[1, 2, 3]]);
    }

    #[test]
    fn a_rewritten_name_value_moves_to_the_column() {
        let before = [
            stored(1, json!({"name": "a"})),
            stored(2, json!({})),
            stored(3, json!({"name": "c"})),
        ];
        let mut after = [
            stored(1, json!({"name": "a"})),
            stored(2, json!({"name": "d"})),
            stored(3, json!({})),
        ];
        after[1].name.clear();
        assert_eq!(
            rename_rewritten(&before, &mut after),
            [(2, "d".to_string())]
        );
        assert_eq!(after[1].name, "d");
    }

    #[test]
    fn the_refusal_names_the_colliding_items_and_counts_the_rest() {
        let s = schema(r#"["name"]"#);
        let items: Vec<_> = (1..=12)
            .map(|id| stored(id, json!({"name": "X"})))
            .collect();
        let two = [vec![&items[0], &items[1]]];
        assert_eq!(
            duplicates_message(&s, &two),
            "Nothing was saved: the update would create duplicate items (unique fields: name). \
             Colliding items: #1 \"X\", #2 \"X\""
        );
        let all = [items.iter().collect()];
        assert!(duplicates_message(&s, &all).ends_with("#10 \"X\", and 2 more"));
    }
}
