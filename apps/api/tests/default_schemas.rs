//! The local-dev seed `seeds/default_schemas.sql`: it matches what the API itself would store
//! (no database needed), and against a real Postgres (`DATABASE_URL`, `#[sqlx::test]`) a fresh
//! database serves the five types and a second run changes nothing.

use std::sync::Arc;

use api::{
    AppState,
    auth::{Auth, google::GoogleVerifier},
    schemas::rules::{self, GroupIn},
};
use axum::{body::Body, http::Request};
use serde_json::{Map, Value, json};
use sqlx::PgPool;
use tower::ServiceExt;

const SEED: &str = include_str!("../seeds/default_schemas.sql");
const NAMES: [&str; 5] = ["chili-sauce", "cheese", "coffee", "gin", "wine"];

fn seed_data() -> Vec<Value> {
    let json = SEED.split("$seed$").nth(1).expect("$seed$ block");
    serde_json::from_str(json).unwrap()
}

#[test]
fn seed_data_passes_the_api_rules_unchanged() {
    let schemas = seed_data();
    assert_eq!(schemas.len(), NAMES.len());
    for s in &schemas {
        let name = s["name"].as_str().unwrap();
        assert!(NAMES.contains(&name), "{name}");
        let text = |k: &str| s[k].as_str().unwrap();
        rules::check_tokens(text("icon"), text("color"), false).unwrap();
        for k in ["display_name", "plural_name"] {
            assert_eq!(rules::localized(s.get(k), k).unwrap(), s[k], "{name}");
        }

        // Group keys and option slugs are what the API derives from the English labels.
        let groups = s["groups"].as_array().unwrap();
        let unkeyed: Vec<GroupIn> = groups
            .iter()
            .map(|g| GroupIn {
                key: None,
                temp_key: None,
                label: Some(g["label"].clone()),
            })
            .collect();
        assert_eq!(&rules::new_groups(&unkeyed).unwrap(), groups, "{name}");

        let fields: Vec<Option<Map<String, Value>>> =
            serde_json::from_value(s["fields"].clone()).unwrap();
        let mut unsent = fields.clone();
        for f in unsent.iter_mut().flatten() {
            for o in f
                .get_mut("options")
                .and_then(Value::as_array_mut)
                .into_iter()
                .flatten()
            {
                o.as_object_mut().unwrap().remove("value");
            }
        }
        assert_eq!(
            rules::normalize_fields(&unsent, groups).unwrap(),
            fields,
            "{name}"
        );

        let keys: Vec<&str> = fields
            .iter()
            .flatten()
            .filter_map(|f| f["key"].as_str())
            .collect();
        for (i, f) in fields.iter().flatten().enumerate() {
            assert_eq!(f["order"], i, "{name}");
        }
        for u in s["unique_fields"].as_array().unwrap() {
            assert!(keys.contains(&u.as_str().unwrap()), "{name}: {u}");
        }
    }
}

async fn run_seed(pool: &PgPool) {
    sqlx::raw_sql(SEED).execute(pool).await.unwrap();
}

/// Every row of the three schema tables, as text.
async fn dump(pool: &PgPool) -> Vec<String> {
    sqlx::query_scalar(
        "SELECT t::text FROM item_type_schemas t UNION ALL \
         SELECT t::text FROM item_type_fields t UNION ALL \
         SELECT t::text FROM schema_versions t ORDER BY 1",
    )
    .fetch_all(pool)
    .await
    .unwrap()
}

/// The stored rows rebuilt in the shape of the seed data: from the schema and field tables, then
/// from the version snapshot.
const FROM_TABLES: &str = "SELECT jsonb_build_object('name', s.name, \
    'display_name', s.display_name, 'plural_name', s.plural_name, 'icon', s.icon, \
    'color', s.color, 'unique_fields', s.unique_fields, 'groups', s.groups, \
    'fields', (SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object('key', f.key, \
        'label', f.label, 'field_type', f.field_type, 'required', f.required, \
        'order', f.\"order\", 'group', f.\"group\", 'options', f.options)) ORDER BY f.\"order\") \
        FROM item_type_fields f WHERE f.schema_id = s.id))::text \
    FROM item_type_schemas s WHERE s.is_active";
const FROM_VERSIONS: &str = "SELECT jsonb_build_object('name', s.name, \
    'display_name', v.display_name, 'plural_name', v.plural_name, 'icon', s.icon, \
    'color', s.color, 'unique_fields', s.unique_fields, 'groups', v.groups, \
    'fields', v.fields)::text \
    FROM schema_versions v JOIN item_type_schemas s ON s.id = v.schema_id \
    WHERE v.is_active AND v.version = 1";

async fn get(pool: &PgPool, path: &str) -> Value {
    let app = api::router(AppState {
        pool: pool.clone(),
        auth: Arc::new(Auth {
            jwt_secret: "test-secret".into(),
            initial_admin_email: String::new(),
            google: GoogleVerifier::with_certs_url("client".into(), "http://127.0.0.1:1/".into()),
        }),
        images: api::images::Images::with_store(
            Arc::new(object_store::memory::InMemory::new()),
            "http://storage/bucket".into(),
        ),
    });
    let request = Request::get(path).body(Body::empty()).unwrap();
    let response = app.oneshot(request).await.unwrap();
    assert!(response.status().is_success(), "{path}");
    let body = axum::body::to_bytes(response.into_body(), usize::MAX)
        .await
        .unwrap();
    serde_json::from_slice(&body).unwrap()
}

#[sqlx::test]
async fn fresh_database_serves_the_five_types_and_a_second_run_changes_nothing(pool: PgPool) {
    run_seed(&pool).await;
    let first = dump(&pool).await;
    // 5 schemas, 5 + 5 + 11 + 18 + 5 fields, 5 versions.
    assert_eq!(first.len(), 54);
    run_seed(&pool).await;
    assert_eq!(dump(&pool).await, first);

    // Every column the statement writes holds the seed data.
    let mut expected = seed_data();
    expected.sort_by_key(|s| s["name"].to_string());
    for query in [FROM_TABLES, FROM_VERSIONS] {
        let rows: Vec<String> = sqlx::query_scalar(query).fetch_all(&pool).await.unwrap();
        let mut got: Vec<Value> = rows
            .iter()
            .map(|r| serde_json::from_str(r).unwrap())
            .collect();
        got.sort_by_key(|s| s["name"].to_string());
        assert_eq!(got, expected);
    }

    let list = get(&pool, "/api/schemas").await;
    let schemas = list["schemas"].as_array().unwrap();
    let names: Vec<&str> = schemas.iter().filter_map(|s| s["name"].as_str()).collect();
    assert_eq!(names, ["cheese", "chili-sauce", "coffee", "gin", "wine"]);

    let wine = get(&pool, "/api/schemas/wine").await;
    let text = wine.to_string();
    for part in [r#""Couleur""#, r#""rose""#, r#""wine_details""#] {
        assert!(text.contains(part), "{part} in {text}");
    }
    assert_eq!(schemas[4]["unique_fields"], json!(["name", "color"]));
}

#[sqlx::test]
async fn an_existing_type_is_left_alone(pool: PgPool) {
    sqlx::query(
        "INSERT INTO item_type_schemas (name, display_name, plural_name, icon, color) \
         VALUES ('cheese', '{}', '{}', 'pizza', 'slate')",
    )
    .execute(&pool)
    .await
    .unwrap();
    run_seed(&pool).await;
    let got: (i64, i64, i64) = sqlx::query_as(
        "SELECT count(*), \
         count(*) FILTER (WHERE name = 'cheese' AND icon = 'pizza'), \
         (SELECT count(*) FROM item_type_fields f JOIN item_type_schemas s ON s.id = f.schema_id \
          WHERE s.name = 'cheese') \
         FROM item_type_schemas",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(got, (5, 1, 0));
}
