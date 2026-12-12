//! Validation engine for item values against a schema. Pure: no I/O, no sqlx types, schemas
//! come in as `registry::Schema`. Same rules, codes and messages as Go's `ValidationEngine`
//! (`api-v3.0.0:apps/api/services/validation_engine.go`); `tests/fixtures/validation.json` pins them
//! (`tests/validation.rs`, `packages/domain/src/engine.test.ts`).
//!
//! Rules, per field in schema order (create) or per provided key (update):
//! - `required`: missing or `null`; for `text`/`textarea` also blank after trimming. Update
//!   treats any blank value (checkbox excepted) like `null`: it only fails when required, and
//!   stops there.
//! - `text`/`textarea`: `minLength`, `maxLength` (bytes, not characters), `pattern`
//!   (unanchored; an invalid pattern never matches), all on `value_text`: the text that is stored,
//!   so a JSON number is its plain form (`1000000`), not Go's `%v` (`1e+06`).
//! - `number`: value (as Go's `%v` text) must parse like `strconv.ParseFloat`, then `min`, `max`.
//! - `select`/`enum`: `value_text` (the stored text) must be the slug (`value`) of one of the field's `options`; `details.allowed` lists the slugs, the message the English labels. Messages use the English label of the field (server messages stay English).
//! - `checkbox`: a boolean, or the strings `true`, `false`, `1`, `0`.
//! - Create: keys not in the schema are `unknown_field`. A missing or inactive schema is
//!   `unknown_schema`.
//! - A field whose `validation` column is not a JSON object skips every check after `required`.
//!
//! Known differences from Go: a number in a text, select or enum field is read as its plain text, not `%v`;
//! `pattern` uses the `regex` crate (Unicode `\w`/`\d`, no `\Q…\E`, no octal
//! escapes) where Go's RE2 is ASCII; hex floats (`0x1p-2`) are not numbers; `minLength`/`maxLength` of 2^63 or more
//! saturate (Go wraps); errors come in schema field order then sorted unknown keys on create and in
//! sorted key order on update (Go's order is Go-map random).

use regex::Regex;
use serde::Serialize;
use serde_json::{Map, Value, json};
use utoipa::ToSchema;

use super::registry::{Choice, Field, Schema, en};

#[derive(Debug, PartialEq, Serialize, ToSchema)]
pub struct ValidationError {
    pub field: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub label: String,
    pub code: &'static str,
    pub message: String,
    /// Rule parameters (`min`, `actual`, `allowed`...), absent when there are none.
    #[serde(skip_serializing_if = "Map::is_empty")]
    #[schema(value_type = Object)]
    pub details: Map<String, Value>,
}

fn unknown_schema(name: &str) -> ValidationError {
    ValidationError {
        field: String::new(),
        label: String::new(),
        code: "unknown_schema",
        message: format!("Schema '{name}' not found"),
        details: Map::new(),
    }
}

fn unknown_field(key: &str, schema: &str) -> ValidationError {
    ValidationError {
        field: key.into(),
        label: String::new(),
        code: "unknown_field",
        message: format!("Field '{key}' is not defined in schema '{schema}'"),
        details: Map::new(),
    }
}

fn error(f: &Field, code: &'static str, message: String, details: Value) -> ValidationError {
    let Value::Object(details) = details else {
        unreachable!("details are built with json!({{..}})")
    };
    ValidationError {
        field: f.key.clone(),
        label: f.label_en(),
        code,
        message,
        details,
    }
}

fn required(f: &Field) -> ValidationError {
    error(
        f,
        "required",
        format!("{} is required", f.label_en()),
        json!({}),
    )
}

fn is_text(f: &Field) -> bool {
    matches!(f.field_type.as_str(), "text" | "textarea")
}

/// Values for a new item. `schema` is what the registry found for `name` (`None` = unknown).
pub fn validate_create(
    name: &str,
    schema: Option<&Schema>,
    input: &Map<String, Value>,
) -> Vec<ValidationError> {
    let Some(schema) = schema.filter(|s| s.is_active) else {
        return vec![unknown_schema(name)];
    };
    let mut errors = Vec::new();
    for f in &schema.fields {
        let value = input.get(&f.key).filter(|v| !v.is_null());
        match value {
            None if f.required => errors.push(required(f)),
            Some(v) if f.required && is_text(f) && value_text(v).trim().is_empty() => {
                errors.push(required(f))
            }
            Some(v) => check(f, v, &mut errors),
            None => {}
        }
    }
    let mut unknown: Vec<_> = input
        .keys()
        .filter(|k| !schema.fields.iter().any(|f| &f.key == *k))
        .collect();
    unknown.sort();
    errors.extend(unknown.into_iter().map(|k| unknown_field(k, name)));
    errors
}

/// Values for a partial update: only the provided keys are checked.
pub fn validate_update(
    name: &str,
    schema: Option<&Schema>,
    input: &Map<String, Value>,
) -> Vec<ValidationError> {
    let Some(schema) = schema.filter(|s| s.is_active) else {
        return vec![unknown_schema(name)];
    };
    let mut keys: Vec<_> = input.keys().collect();
    keys.sort();
    let mut errors = Vec::new();
    for key in keys {
        let value = &input[key];
        let Some(f) = schema.fields.iter().find(|f| &f.key == key) else {
            errors.push(unknown_field(key, name));
            continue;
        };
        let blank =
            value.is_null() || (f.field_type != "checkbox" && value_text(value).trim().is_empty());
        if !blank {
            check(f, value, &mut errors);
        } else if f.required {
            errors.push(required(f));
        }
    }
    errors
}

/// Type and constraint checks of one non-empty value.
fn check(f: &Field, value: &Value, errors: &mut Vec<ValidationError>) {
    let Some(rules) = rules(f) else { return };
    let text = go_value(value);
    match f.field_type.as_str() {
        "text" | "textarea" => check_string(f, &value_text(value), &rules, errors),
        "number" => check_number(f, value, &text, &rules, errors),
        "select" | "enum" => errors.extend(check_options(f, &value_text(value))),
        "checkbox" => errors.extend(check_checkbox(f, value)),
        _ => {}
    }
}

/// The field's `validation` object. `None` when the column is not a JSON object.
fn rules(f: &Field) -> Option<Map<String, Value>> {
    match f.validation.as_deref().filter(|s| !s.is_empty()) {
        None => Some(Map::new()),
        Some(s) => serde_json::from_str::<Option<Map<String, Value>>>(s)
            .ok()
            .map(Option::unwrap_or_default),
    }
}

/// A JSON number rule as Go reads it (`validation["x"].(float64)`).
fn rule_num(rules: &Map<String, Value>, key: &str) -> Option<f64> {
    rules.get(key).and_then(Value::as_f64)
}

fn check_string(
    f: &Field,
    text: &str,
    rules: &Map<String, Value>,
    errors: &mut Vec<ValidationError>,
) {
    let len = text.len() as i64;
    if let Some(min) = rule_num(rules, "minLength").map(|n| n as i64)
        && min > len
    {
        let msg = format!("{} must be at least {min} characters", f.label_en());
        errors.push(error(
            f,
            "min_length",
            msg,
            json!({"min": min, "actual": len}),
        ));
    }
    if let Some(max) = rule_num(rules, "maxLength").map(|n| n as i64)
        && max < len
    {
        let msg = format!("{} must be at most {max} characters", f.label_en());
        errors.push(error(
            f,
            "max_length",
            msg,
            json!({"max": max, "actual": len}),
        ));
    }
    if let Some(pattern) = rules.get("pattern").and_then(Value::as_str)
        && !Regex::new(pattern).is_ok_and(|re| re.is_match(text))
    {
        let msg = format!("{} must match pattern {pattern}", f.label_en());
        errors.push(error(f, "pattern", msg, json!({"pattern": pattern})));
    }
}

fn check_number(
    f: &Field,
    value: &Value,
    text: &str,
    rules: &Map<String, Value>,
    errors: &mut Vec<ValidationError>,
) {
    let Some(n) = parse_float(text) else {
        let details = json!({"expected": "number", "actual": go_type(value)});
        errors.push(error(
            f,
            "type_mismatch",
            format!("{} must be a number", f.label_en()),
            details,
        ));
        return;
    };
    if let Some(min) = rule_num(rules, "min")
        && n < min
    {
        let msg = format!("{} must be at least {}", f.label_en(), go_float(min));
        errors.push(error(
            f,
            "min_value",
            msg,
            json!({"min": num(min), "actual": num(n)}),
        ));
    }
    if let Some(max) = rule_num(rules, "max")
        && n > max
    {
        let msg = format!("{} must be at most {}", f.label_en(), go_float(max));
        errors.push(error(
            f,
            "max_value",
            msg,
            json!({"max": num(max), "actual": num(n)}),
        ));
    }
}

fn check_options(f: &Field, text: &str) -> Option<ValidationError> {
    let options = match f.options.as_deref().filter(|s| !s.is_empty()) {
        None => Vec::new(),
        Some(s) => match serde_json::from_str::<Option<Vec<Choice>>>(s) {
            Ok(o) => o.unwrap_or_default(),
            Err(_) => {
                let msg = format!("Invalid options configuration for {}", f.label_en());
                return Some(error(f, "invalid_option", msg, json!({})));
            }
        },
    };
    if options.iter().any(|o| o.value == text) {
        return None;
    }
    let labels: Vec<_> = options.iter().map(|o| en(&o.label)).collect();
    let allowed: Vec<_> = options.iter().map(|o| &o.value).collect();
    let msg = format!("{} must be one of: {}", f.label_en(), labels.join(", "));
    Some(error(
        f,
        "invalid_option",
        msg,
        json!({"allowed": allowed, "actual": text}),
    ))
}

fn check_checkbox(f: &Field, value: &Value) -> Option<ValidationError> {
    match value {
        Value::Bool(_) => return None,
        Value::String(s) if matches!(s.as_str(), "true" | "false" | "1" | "0") => return None,
        _ => {}
    }
    let details = json!({"expected": "boolean", "actual": go_type(value)});
    Some(error(
        f,
        "type_mismatch",
        format!("{} must be a boolean", f.label_en()),
        details,
    ))
}

/// Integral floats as integers, so details serialize like Go's (`5`, not `5.0`).
pub fn num(f: f64) -> Value {
    if f.fract() == 0.0 && f.abs() < 9e15 {
        Value::from(f as i64)
    } else {
        serde_json::Number::from_f64(f).map_or(Value::Null, Value::Number)
    }
}

// --- Go's `fmt` and `strconv`, the engine's observable text conversions ---

/// `fmt.Sprintf("%v", x)` of a JSON-decoded value (numbers are `float64`).
pub fn go_value(v: &Value) -> String {
    match v {
        Value::Null => "<nil>".into(),
        Value::Bool(b) => b.to_string(),
        Value::Number(n) => go_float(n.as_f64().unwrap_or_default()),
        Value::String(s) => s.clone(),
        Value::Array(a) => format!("[{}]", a.iter().map(go_value).collect::<Vec<_>>().join(" ")),
        Value::Object(m) => {
            let mut keys: Vec<_> = m.keys().collect();
            keys.sort();
            let items: Vec<_> = keys
                .iter()
                .map(|k| format!("{k}:{}", go_value(&m[*k])))
                .collect();
            format!("map[{}]", items.join(" "))
        }
    }
}

/// The text of a value: Go `%v`, except a number, which is its plain form (`1234567`, `4.5`,
/// not `%v`'s `1.234567e+06`). What a text, select or enum field stores, so its rules read it, and a stored
/// number read when its field becomes text (`retype_values`) gives the same text.
pub fn value_text(v: &Value) -> String {
    match v {
        Value::Number(n) => num(n.as_f64().unwrap_or_default()).to_string(),
        _ => go_value(v),
    }
}

/// `fmt.Sprintf("%T", x)` of a JSON-decoded value.
fn go_type(v: &Value) -> &'static str {
    match v {
        Value::Null => "<nil>",
        Value::Bool(_) => "bool",
        Value::Number(_) => "float64",
        Value::String(_) => "string",
        Value::Array(_) => "[]interface {}",
        Value::Object(_) => "map[string]interface {}",
    }
}

/// `%v` of a `float64`: shortest round-trip digits, exponent form below 1e-4 and from 1e6 up.
fn go_float(f: f64) -> String {
    if f.is_nan() {
        return "NaN".into();
    }
    if f.is_infinite() {
        return if f > 0.0 { "+Inf" } else { "-Inf" }.into();
    }
    let sign = if f.is_sign_negative() { "-" } else { "" };
    if f == 0.0 {
        return format!("{sign}0");
    }
    let sci = format!("{:e}", f.abs());
    let (mantissa, exp) = sci
        .split_once('e')
        .expect("LowerExp always has an exponent");
    let exp: i32 = exp.parse().expect("LowerExp exponent is an integer");
    let digits: String = mantissa.chars().filter(|c| *c != '.').collect();
    let body = if !(-4..6).contains(&exp) {
        let point = if digits.len() > 1 { "." } else { "" };
        let esign = if exp < 0 { '-' } else { '+' };
        format!(
            "{}{point}{}e{esign}{:02}",
            &digits[..1],
            &digits[1..],
            exp.abs()
        )
    } else if exp >= 0 {
        let int_len = exp as usize + 1;
        match digits.len().checked_sub(int_len) {
            Some(frac) if frac > 0 => format!("{}.{}", &digits[..int_len], &digits[int_len..]),
            _ => format!(
                "{digits}{}",
                "0".repeat(int_len.saturating_sub(digits.len()))
            ),
        }
    } else {
        format!("0.{}{digits}", "0".repeat((-exp - 1) as usize))
    };
    format!("{sign}{body}")
}

/// `strconv.ParseFloat(s, 64)`: decimal, `inf`/`infinity`/`nan`, `_` between digits; an
/// overflow is an error. Hex floats are not supported.
pub fn parse_float(s: &str) -> Option<f64> {
    let b = s.as_bytes();
    let separated = |i: usize| {
        i > 0 && b.get(i + 1).is_some_and(u8::is_ascii_digit) && b[i - 1].is_ascii_digit()
    };
    if b.iter()
        .enumerate()
        .any(|(i, c)| *c == b'_' && !separated(i))
    {
        return None;
    }
    let clean = s.replace('_', "");
    let n: f64 = clean.parse().ok()?;
    let bare = clean.trim_start_matches(['+', '-']).to_ascii_lowercase();
    // Go rejects a signed NaN.
    let signed_nan = n.is_nan() && bare.len() < clean.len();
    (!signed_nan && (!n.is_infinite() || matches!(bare.as_str(), "inf" | "infinity"))).then_some(n)
}

#[cfg(test)]
mod tests {
    use super::*;

    // Expected strings come from Go (`fmt.Sprintf("%v", f)`), see the Go tests at tag api-v3.0.0.
    #[test]
    fn go_float_matches_fmt() {
        for (f, want) in [
            (0.0, "0"),
            (5.0, "5"),
            (-5.0, "-5"),
            (0.5, "0.5"),
            (100000.0, "100000"),
            (123456.0, "123456"),
            (1234567.0, "1.234567e+06"),
            (1e6, "1e+06"),
            (1e20, "1e+20"),
            (123456789.0, "1.23456789e+08"),
            (0.0001, "0.0001"),
            (0.00001, "1e-05"),
            (1.5e-7, "1.5e-07"),
            (2.5, "2.5"),
            (1e100, "1e+100"),
            (12345678901234567890.0, "1.2345678901234567e+19"),
        ] {
            assert_eq!(go_float(f), want, "{f}");
        }
    }

    #[test]
    fn parse_float_matches_strconv() {
        for (s, want) in [
            ("12", Some(12.0)),
            (" 12", None),
            ("1_000", Some(1000.0)),
            ("1__0", None),
            ("_1", None),
            ("1_", None),
            ("+5", Some(5.0)),
            (".5", Some(0.5)),
            ("5.", Some(5.0)),
            ("1e5", Some(100000.0)),
            ("1e999", None),
            ("-Inf", Some(f64::NEG_INFINITY)),
            ("infinity", Some(f64::INFINITY)),
            ("", None),
            ("1,5", None),
            ("0x10", None),
            ("-nan", None),
            ("+NaN", None),
        ] {
            assert_eq!(parse_float(s), want, "{s:?}");
        }
        assert!(parse_float("NaN").is_some_and(f64::is_nan));
    }

    #[test]
    fn a_number_is_its_plain_text() {
        for (v, want) in [
            (json!(1234567), "1234567"),
            (json!(1234567.0), "1234567"),
            (json!(1e6), "1000000"),
            (json!(-0.0), "0"),
            (json!(4.5), "4.5"),
            (json!(0.0001), "0.0001"),
            (json!(1e-7), "1e-7"),
            (json!("x"), "x"),
            (json!(true), "true"),
            (json!(null), "<nil>"),
        ] {
            assert_eq!(value_text(&v), want);
        }
    }

    #[test]
    fn go_value_matches_fmt() {
        let v = json!([1, "a", true, null, {"b": 2, "a": []}]);
        assert_eq!(go_value(&v), "[1 a true <nil> map[a:[] b:2]]");
        assert_eq!(go_value(&json!({})), "map[]");
        assert_eq!(go_value(&json!([])), "[]");
    }
}
