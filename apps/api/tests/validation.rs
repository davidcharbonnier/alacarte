//! The validation engine against `tests/fixtures/validation.json`, shared with the TS port
//! (`packages/domain/src/engine.test.ts`): both must give the same errors.

use api::schemas::{
    engine::{ValidationError, validate_create, validate_update},
    registry::{Field, Schema},
};
use serde_json::{Map, Value, json};

fn text(v: Option<&Value>, raw: Option<&Value>) -> Option<String> {
    raw.and_then(Value::as_str)
        .map(Into::into)
        .or_else(|| v.map(Value::to_string))
}

/// The fixture is the DB form with plain texts: a label is its English text, which the harness
/// stores in both locales, like the engine reads them.
fn locale_map(text: &str) -> Value {
    json!({"fr": text, "en": text})
}

fn options(f: &Value) -> Option<String> {
    let Some(list) = f.get("options").and_then(Value::as_array) else {
        return text(None, f.get("options_raw"));
    };
    let list: Vec<Value> = list
        .iter()
        .map(|o| json!({"value": o["value"], "label": locale_map(o["label"].as_str().unwrap())}))
        .collect();
    Some(Value::Array(list).to_string())
}

fn schema(name: &str, def: &Value) -> Schema {
    let fields = def["fields"]
        .as_array()
        .unwrap()
        .iter()
        .enumerate()
        .map(|(i, f)| Field {
            id: i as i64,
            key: f["key"].as_str().unwrap().into(),
            label: locale_map(f["label"].as_str().unwrap()).to_string(),
            field_type: f["field_type"].as_str().unwrap().into(),
            required: f["required"].as_bool().unwrap_or(false),
            order: i as i64,
            group: None,
            validation: text(f.get("validation"), f.get("validation_raw")),
            display: None,
            options: options(f),
        });
    Schema {
        id: 1,
        name: name.into(),
        display_name: name.into(),
        plural_name: name.into(),
        groups: "[]".into(),
        icon: String::new(),
        color: String::new(),
        is_active: def["is_active"].as_bool().unwrap_or(true),
        unique_fields: String::new(),
        fields: fields.collect(),
    }
}

fn sorted(errors: Vec<Value>) -> Vec<Value> {
    let key = |e: &Value| {
        (
            e["field"].as_str().unwrap().to_owned(),
            e["code"].as_str().unwrap().to_owned(),
        )
    };
    let mut errors = errors;
    errors.sort_by_key(key);
    errors
}

#[test]
fn engine_matches_the_shared_fixtures() {
    let fixtures: Value = serde_json::from_str(include_str!("fixtures/validation.json")).unwrap();
    let schemas: Vec<Schema> = fixtures["schemas"]
        .as_object()
        .unwrap()
        .iter()
        .map(|(name, def)| schema(name, def))
        .collect();
    let mut failures = Vec::new();
    for case in fixtures["cases"].as_array().unwrap() {
        let name = case["schema"].as_str().unwrap();
        let input: &Map<String, Value> = case["input"].as_object().unwrap();
        let found = schemas.iter().find(|s| s.name == name);
        let errors: Vec<ValidationError> = match case["mode"].as_str().unwrap() {
            "update" => validate_update(name, found, input),
            _ => validate_create(name, found, input),
        };
        let got = sorted(
            errors
                .iter()
                .map(|e| serde_json::to_value(e).unwrap())
                .collect(),
        );
        let want = sorted(case["errors"].as_array().unwrap().clone());
        if got != want {
            failures.push(format!(
                "{}\n  got:  {got:?}\n  want: {want:?}",
                case["name"]
            ));
        }
    }
    assert!(
        failures.is_empty(),
        "{} case(s) differ:\n{}",
        failures.len(),
        failures.join("\n")
    );
}
