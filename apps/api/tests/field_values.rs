//! `items.field_values` as the only store (migration 0003, schema update), against a real
//! Postgres (`DATABASE_URL`; `#[sqlx::test]` gives each test its own database).

use api::schemas::db::{retire_fields_except, retype_values};
use serde_json::{Value, json};
use sqlx::PgPool;

async fn seed(pool: &PgPool) -> (i64, i64) {
    let user: i64 = sqlx::query_scalar(
        "INSERT INTO users (created_at, updated_at, google_id, email, display_name, discoverable, \
         profile_completed, is_admin, last_login_at) \
         VALUES (now(), now(), 'u', 'u', 'u', true, true, false, now()) RETURNING id",
    )
    .fetch_one(pool)
    .await
    .unwrap();
    let schema: i64 = sqlx::query_scalar(
        "INSERT INTO item_type_schemas (created_at, updated_at, name, display_name, plural_name, \
         icon, color) VALUES (now(), now(), 's', jsonb_build_object('fr', 'S', 'en', 'S'), jsonb_build_object('fr', 'Ss', 'en', 'Ss'), 'i', '#000000') RETURNING id",
    )
    .fetch_one(pool)
    .await
    .unwrap();
    (user, schema)
}

async fn field(pool: &PgPool, schema: i64, key: &str, field_type: &str, live: bool) -> i64 {
    sqlx::query_scalar(
        "INSERT INTO item_type_fields (created_at, updated_at, schema_id, key, label, field_type, \
         deleted_at) VALUES (now(), now(), $1, $2, jsonb_build_object('fr', $2::text, 'en', $2::text), $3, CASE WHEN $4 THEN NULL ELSE now() END) \
         RETURNING id",
    )
    .bind(schema)
    .bind(key)
    .bind(field_type)
    .bind(live)
    .fetch_one(pool)
    .await
    .unwrap()
}

async fn item(pool: &PgPool, user: i64, schema: i64, field_values: Option<&str>) -> i64 {
    sqlx::query_scalar(
        "INSERT INTO items (created_at, updated_at, name, schema_id, user_id, field_values) \
         VALUES (now(), now(), 'i', $1, $2, $3::jsonb) RETURNING id",
    )
    .bind(schema)
    .bind(user)
    .bind(field_values)
    .fetch_one(pool)
    .await
    .unwrap()
}

async fn values(pool: &PgPool, id: i64) -> Value {
    sqlx::query_scalar("SELECT field_values FROM items WHERE id = $1")
        .bind(id)
        .fetch_one(pool)
        .await
        .unwrap()
}

async fn eav(pool: &PgPool, item: i64, field: i64, value: Option<&str>, live: bool) {
    sqlx::query(
        "INSERT INTO item_field_values (created_at, updated_at, item_id, field_id, value, \
         deleted_at) VALUES (now(), now(), $1, $2, $3, CASE WHEN $4 THEN NULL ELSE now() END)",
    )
    .bind(item)
    .bind(field)
    .bind(value)
    .bind(live)
    .execute(pool)
    .await
    .unwrap();
}

#[sqlx::test(migrations = false)]
async fn migration_rebuilds_field_values_from_the_live_value_rows(pool: PgPool) {
    sqlx::migrate!().run_to(2, &pool).await.unwrap();
    let (user, schema) = seed(&pool).await;
    let name = field(&pool, schema, "name", "text", true).await;
    let score = field(&pool, schema, "score", "number", true).await;
    let organic = field(&pool, schema, "organic", "checkbox", true).await;
    let weight = field(&pool, schema, "weight", "number", true).await;
    let notes = field(&pool, schema, "notes", "text", true).await;
    let retired = field(&pool, schema, "retired", "text", false).await;

    // Drifted JSON next to the value rows, which are the truth.
    let a = item(&pool, user, schema, Some(r#"{"old": 1, "name": "Stale"}"#)).await;
    eav(&pool, a, name, Some("Brie"), true).await;
    eav(&pool, a, score, Some("9"), true).await;
    eav(&pool, a, organic, Some("1"), true).await;
    eav(&pool, a, weight, Some("heavy"), true).await;
    eav(&pool, a, notes, Some("gone"), false).await;
    eav(&pool, a, retired, Some("x"), true).await;
    let null = item(&pool, user, schema, None).await;
    let array = item(&pool, user, schema, Some("[1]")).await;
    // A huge exponent must not abort the migration.
    let huge = item(&pool, user, schema, None).await;
    eav(&pool, huge, score, Some("1e999999"), true).await;
    // Inside the regex but beyond f64: stays text, like `typed()` reads it.
    let big = item(&pool, user, schema, None).await;
    eav(&pool, big, score, Some("1e999"), true).await;

    sqlx::migrate!().run(&pool).await.unwrap();

    assert_eq!(
        values(&pool, a).await,
        json!({"name": "Brie", "score": 9, "organic": true, "weight": "heavy"})
    );
    assert_eq!(values(&pool, null).await, json!({}));
    assert_eq!(values(&pool, array).await, json!({}));
    assert_eq!(values(&pool, huge).await, json!({"score": "1e999999"}));
    assert_eq!(values(&pool, big).await, json!({"score": "1e999"}));

    let table: Option<String> = sqlx::query_scalar("SELECT to_regclass('item_field_values')::text")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert!(table.is_none());
    let bad = sqlx::query("UPDATE items SET field_values = '[]'::jsonb")
        .execute(&pool)
        .await;
    assert!(bad.is_err(), "field_values must stay an object");
    let types: Vec<String> = sqlx::query_scalar(
        "SELECT data_type FROM information_schema.columns \
         WHERE (table_name, column_name) IN \
         (('item_type_fields', 'display'), ('item_type_fields', 'options'), \
          ('schema_versions', 'fields')) ORDER BY table_name, column_name",
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    assert_eq!(types, ["jsonb", "jsonb", "jsonb"]);
}

#[sqlx::test]
async fn schema_update_strips_retired_keys(pool: PgPool) {
    let (user, schema) = seed(&pool).await;
    for key in ["name", "brand"] {
        field(&pool, schema, key, "text", true).await;
    }
    let id = item(
        &pool,
        user,
        schema,
        Some(r#"{"name": "Brie", "brand": "Bel"}"#),
    )
    .await;

    let mut conn = pool.acquire().await.unwrap();
    retire_fields_except(&mut conn, schema, &["name".into()])
        .await
        .unwrap();

    assert_eq!(values(&pool, id).await, json!({"name": "Brie"}));
    let live: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM item_type_fields WHERE schema_id = $1 AND deleted_at IS NULL",
    )
    .bind(schema)
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(live, 1);
}

#[sqlx::test]
async fn schema_update_retypes_changed_keys(pool: PgPool) {
    let (user, schema) = seed(&pool).await;
    let a = item(&pool, user, schema, Some(r#"{"score": "9", "other": "9"}"#)).await;
    let b = item(&pool, user, schema, Some(r#"{"score": "abc"}"#)).await;
    let c = item(&pool, user, schema, Some(r#"{"name": "no score"}"#)).await;
    let d = item(&pool, user, schema, Some(r#"{"score": 7.5}"#)).await;

    let mut conn = pool.acquire().await.unwrap();
    retype_values(&mut conn, schema, "score", "number")
        .await
        .unwrap();
    assert_eq!(values(&pool, a).await, json!({"score": 9, "other": "9"}));
    assert_eq!(values(&pool, b).await, json!({"score": "abc"}));
    assert_eq!(values(&pool, c).await, json!({"name": "no score"}));
    assert_eq!(values(&pool, d).await, json!({"score": 7.5}));

    retype_values(&mut conn, schema, "score", "text")
        .await
        .unwrap();
    assert_eq!(values(&pool, a).await, json!({"score": "9", "other": "9"}));
    assert_eq!(values(&pool, d).await, json!({"score": "7.5"}));

    retype_values(&mut conn, schema, "score", "checkbox")
        .await
        .unwrap();
    assert_eq!(
        values(&pool, a).await,
        json!({"score": false, "other": "9"})
    );
}

#[sqlx::test]
async fn the_duplicate_check_finds_large_numbers(pool: PgPool) {
    use api::items::rules::unique_conds;
    let (user, schema_id) = seed(&pool).await;
    item(
        &pool,
        user,
        schema_id,
        Some(r#"{"name": "i", "score": 1234567}"#),
    )
    .await;
    let schema = schema_with(
        schema_id,
        r#"["name","score"]"#,
        &[("name", "text"), ("score", "number")],
    );
    let body = json!({"name": "i", "score": 1234567})
        .as_object()
        .unwrap()
        .clone();
    let conds = unique_conds(&schema, &body);
    assert_eq!(
        api::items::db::count_matching(&pool, schema_id, &conds)
            .await
            .unwrap(),
        1
    );
    let other = json!({"name": "i", "score": 7654321})
        .as_object()
        .unwrap()
        .clone();
    let conds = unique_conds(&schema, &other);
    assert_eq!(
        api::items::db::count_matching(&pool, schema_id, &conds)
            .await
            .unwrap(),
        0
    );
}

#[sqlx::test]
async fn a_json_number_in_a_unique_text_field_matches_a_retyped_number(pool: PgPool) {
    use api::items::{
        db::count_matching,
        rules::{split_update, unique_conds},
    };
    let (user, id) = seed(&pool).await;
    // Stored as numbers (the field was a number), then the field becomes text.
    let a = item(&pool, user, id, Some(r#"{"code": 1234567}"#)).await;
    let b = item(&pool, user, id, Some(r#"{"code": 4.5}"#)).await;
    let mut conn = pool.acquire().await.unwrap();
    retype_values(&mut conn, id, "code", "text").await.unwrap();
    assert_eq!(values(&pool, a).await, json!({"code": "1234567"}));
    assert_eq!(values(&pool, b).await, json!({"code": "4.5"}));

    let schema = schema_with(id, r#"["code"]"#, &[("code", "text")]);
    for (sent, stored) in [
        (json!(1234567), a),
        (json!(1234567.0), a),
        (json!("1234567"), a),
        (json!(4.5), b),
    ] {
        let body = json!({ "code": sent }).as_object().unwrap().clone();
        // The write stores what the retype stored, and the duplicate check finds it.
        assert_eq!(split_update(&schema, &body).0, values(&pool, stored).await);
        let conds = unique_conds(&schema, &body);
        assert_eq!(
            count_matching(&pool, id, &conds).await.unwrap(),
            1,
            "{sent}"
        );
    }
}

/// A schema with these `(key, type)` fields and unique fields (a JSON array).
fn schema_with(id: i64, unique: &str, fields: &[(&str, &str)]) -> api::schemas::registry::Schema {
    use api::schemas::registry::{Field, Schema};
    Schema {
        id,
        name: "s".into(),
        display_name: String::new(),
        plural_name: String::new(),
        groups: "[]".into(),
        icon: String::new(),
        color: String::new(),
        is_active: true,
        unique_fields: unique.into(),
        fields: fields
            .iter()
            .zip(1..)
            .map(|((key, field_type), id)| Field {
                id,
                key: (*key).into(),
                label: format!(r#"{{"fr": "{key}", "en": "{key}"}}"#),
                field_type: (*field_type).into(),
                required: false,
                order: id,
                group: None,
                validation: None,
                display: None,
                options: None,
            })
            .collect(),
    }
}

async fn names(
    pool: &PgPool,
    schema: &api::schemas::registry::Schema,
    query: &[(&str, &str)],
) -> Vec<String> {
    let params: Vec<(String, String)> = query
        .iter()
        .map(|(k, v)| ((*k).into(), (*v).into()))
        .collect();
    let list = api::items::rules::list_params(&params, schema, 1);
    api::items::db::list(pool, schema.id, &list)
        .await
        .unwrap()
        .0
        .into_iter()
        .map(|i| {
            let v: Value = serde_json::from_str(&i.field_values).unwrap();
            v["name"].as_str().unwrap().into()
        })
        .collect()
}

#[sqlx::test]
async fn number_spellings_match_by_value(pool: PgPool) {
    let (user, id) = seed(&pool).await;
    let schema = schema_with(id, r#"["score"]"#, &[("name", "text"), ("score", "number")]);
    // Stored as `4.0` and (jsonb normalizes it) `1e5`.
    item(&pool, user, id, Some(r#"{"name": "four", "score": 4.0}"#)).await;
    item(&pool, user, id, Some(r#"{"name": "big", "score": 1e5}"#)).await;
    item(&pool, user, id, Some(r#"{"name": "other", "score": 5}"#)).await;

    for (url, name) in [
        ("4", "four"),
        ("4.0", "four"),
        ("100000", "big"),
        ("1e5", "big"),
    ] {
        assert_eq!(
            names(&pool, &schema, &[("filter[score]", url)]).await,
            [name],
            "{url}"
        );
    }
    // The unique check reads the body value the same way.
    for body in [
        json!({"score": 4}),
        json!({"score": 4.0}),
        json!({"score": 100000}),
        json!({"score": 1e5}),
    ] {
        let conds = api::items::rules::unique_conds(&schema, body.as_object().unwrap());
        assert_eq!(
            api::items::db::count_matching(&pool, id, &conds)
                .await
                .unwrap(),
            1,
            "{body}"
        );
    }
}

#[sqlx::test]
async fn field_queries_use_jsonb_values(pool: PgPool) {
    let (user, id) = seed(&pool).await;
    let schema = schema_with(
        id,
        "[]",
        &[
            ("name", "text"),
            ("score", "number"),
            ("organic", "checkbox"),
            ("brand", "text"),
        ],
    );
    for v in [
        r#"{"name": "ten", "score": 10, "organic": true, "brand": "Bel"}"#,
        r#"{"name": "nine", "score": 9, "organic": false}"#,
        r#"{"name": "none"}"#,
    ] {
        item(&pool, user, id, Some(v)).await;
    }
    // Numbers sort numerically; an item without a value comes last, first when descending.
    assert_eq!(
        names(&pool, &schema, &[("sort", "score")]).await,
        ["nine", "ten", "none"]
    );
    assert_eq!(
        names(&pool, &schema, &[("sort", "-score")]).await,
        ["none", "ten", "nine"]
    );
    // Typed filters.
    assert_eq!(
        names(&pool, &schema, &[("filter[organic]", "true")]).await,
        ["ten"]
    );
    assert_eq!(
        names(&pool, &schema, &[("filter[organic]", "false")]).await,
        ["nine"]
    );
    assert_eq!(
        names(&pool, &schema, &[("filter[score]", "9")]).await,
        ["nine"]
    );
    // Search reads text field values only: not key names, not number values.
    assert_eq!(names(&pool, &schema, &[("search", "BEL")]).await, ["ten"]);
    assert_eq!(names(&pool, &schema, &[("search", "TEN")]).await, ["ten"]);
    for term in ["brand", "score", "organic", "10", "true"] {
        assert!(
            names(&pool, &schema, &[("search", term)]).await.is_empty(),
            "{term}"
        );
    }
}

#[sqlx::test]
async fn create_stores_values_typed_so_string_numbers_still_match(pool: PgPool) {
    let (user, id) = seed(&pool).await;
    let schema = schema_with(
        id,
        r#"["score"]"#,
        &[
            ("name", "text"),
            ("score", "number"),
            ("organic", "checkbox"),
        ],
    );
    let body = json!({"name": "four", "score": "4", "organic": "1", "gone": null});
    let fields = body.as_object().unwrap();
    api::items::db::create(pool.begin().await.unwrap(), &schema, None, user, fields)
        .await
        .ok()
        .unwrap();
    // Stored as the field types, nulls dropped.
    let stored: Value = sqlx::query_scalar("SELECT field_values FROM items")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(stored, json!({"name": "four", "score": 4, "organic": true}));
    assert_eq!(
        names(&pool, &schema, &[("filter[score]", "4")]).await,
        ["four"]
    );
    assert_eq!(
        names(&pool, &schema, &[("filter[organic]", "true")]).await,
        ["four"]
    );
    // The duplicate check sees it, whichever way the number is sent.
    for score in [json!(4), json!("4")] {
        let again = json!({"name": "x", "score": score});
        assert!(matches!(
            api::items::db::create(
                pool.begin().await.unwrap(),
                &schema,
                None,
                user,
                again.as_object().unwrap()
            )
            .await,
            Err(api::items::db::Error::Duplicate)
        ));
    }
}
