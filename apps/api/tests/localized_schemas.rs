//! Migration 0005: schema texts become `{fr, en}` maps, groups and option slugs, items store the
//! slug. Against a real Postgres (`DATABASE_URL`; `#[sqlx::test]` gives each test its own database).

use serde_json::{Value, json};
use sqlx::PgPool;

async fn schema(pool: &PgPool, name: &str, display: &str, plural: &str) -> i64 {
    sqlx::query_scalar(
        "INSERT INTO item_type_schemas (created_at, updated_at, name, display_name, plural_name, \
         icon, color) VALUES (now(), now(), $1, $2, $3, 'wine', 'ocean') RETURNING id",
    )
    .bind(name)
    .bind(display)
    .bind(plural)
    .fetch_one(pool)
    .await
    .unwrap()
}

async fn field(
    pool: &PgPool,
    schema: i64,
    (key, label, field_type): (&str, &str, &str),
    group: Option<&str>,
    options: Option<Value>,
) {
    sqlx::query(
        "INSERT INTO item_type_fields (created_at, updated_at, schema_id, key, label, field_type, \
         \"order\", \"group\", options) \
         VALUES (now(), now(), $1, $2, $3, $4, (SELECT count(*) FROM item_type_fields), $5, $6::jsonb)",
    )
    .bind(schema)
    .bind(key)
    .bind(label)
    .bind(field_type)
    .bind(group)
    .bind(options.map(|o| o.to_string()))
    .execute(pool)
    .await
    .unwrap();
}

#[sqlx::test(migrations = false)]
async fn migration_localizes_schema_texts_groups_options_and_items(pool: PgPool) {
    sqlx::migrate!().run_to(4, &pool).await.unwrap();
    let user: i64 = sqlx::query_scalar(
        "INSERT INTO users (created_at, updated_at, google_id, email, display_name, discoverable, \
         profile_completed, is_admin, last_login_at) \
         VALUES (now(), now(), 'u', 'u', 'u', true, true, false, now()) RETURNING id",
    )
    .fetch_one(&pool)
    .await
    .unwrap();

    // A built-in type and category, and a custom type.
    let cheese = schema(&pool, "cheese", "Cheese", "Cheeses").await;
    field(
        &pool,
        cheese,
        ("type", "Type of cheese", "select"),
        Some("Basics"),
        Some(json!([
            "Soft",
            "Hard",
            "Crème fraîche!",
            "creme fraiche",
            "Creme fraiche 2"
        ])),
    )
    .await;
    field(
        &pool,
        cheese,
        ("name", "Name", "text"),
        Some("Basics"),
        None,
    )
    .await;
    field(
        &pool,
        cheese,
        ("notes", "Notes", "textarea"),
        Some(""),
        None,
    )
    .await;
    field(&pool, cheese, ("age", "Age", "number"), Some("Other"), None).await;
    let tea = schema(&pool, "tea", "Thé", "Thés").await;
    field(
        &pool,
        tea,
        ("kind", "Kind", "enum"),
        None,
        Some(json!(["Green", "Green", "Black"])),
    )
    .await;

    for (schema_id, values) in [
        (cheese, r#"{"type": "Hard", "name": "Brie"}"#),
        (cheese, r#"{"type": "creme fraiche"}"#),
        (cheese, r#"{"type": "Unlisted"}"#),
        (tea, r#"{"kind": "Black"}"#),
    ] {
        sqlx::query(
            "INSERT INTO items (created_at, updated_at, name, schema_id, user_id, field_values) \
             VALUES (now(), now(), 'i', $1, $2, $3::jsonb)",
        )
        .bind(schema_id)
        .bind(user)
        .bind(values)
        .execute(&pool)
        .await
        .unwrap();
    }
    sqlx::query(
        "INSERT INTO schema_versions (created_at, updated_at, schema_id, version, fields) \
         VALUES (now(), now(), $1, 1, $2::jsonb)",
    )
    .bind(cheese)
    .bind(
        json!([{"key": "type", "label": "Type", "group": "Basics", "options": ["Soft", {"value": "Hard"}]}])
            .to_string(),
    )
    .execute(&pool)
    .await
    .unwrap();

    sqlx::migrate!().run(&pool).await.unwrap();

    let one = |sql: &'static str, id: i64| {
        let pool = pool.clone();
        async move {
            sqlx::query_scalar::<_, Value>(sql)
                .bind(id)
                .fetch_one(&pool)
                .await
                .unwrap()
        }
    };
    // Built-ins get the catalog text, anything else its text in both locales.
    assert_eq!(
        one(
            "SELECT display_name FROM item_type_schemas WHERE id = $1",
            cheese
        )
        .await,
        json!({"fr": "Fromage", "en": "Cheese"})
    );
    assert_eq!(
        one(
            "SELECT plural_name FROM item_type_schemas WHERE id = $1",
            cheese
        )
        .await,
        json!({"fr": "Fromages", "en": "Cheeses"})
    );
    assert_eq!(
        one(
            "SELECT display_name FROM item_type_schemas WHERE id = $1",
            tea
        )
        .await,
        json!({"fr": "Thé", "en": "Thé"})
    );
    assert_eq!(
        one(
            "SELECT label FROM item_type_fields WHERE schema_id = $1 AND key = 'type'",
            cheese
        )
        .await,
        json!({"fr": "Type", "en": "Type"})
    );
    assert_eq!(
        one(
            "SELECT label FROM item_type_fields WHERE schema_id = $1 AND key = 'name'",
            cheese
        )
        .await,
        json!({"fr": "Name", "en": "Name"})
    );

    // Groups: schema-level, keyed by slug, in field order; a blank group is none.
    let text = |s: &str| json!({"fr": s, "en": s});
    assert_eq!(
        one("SELECT groups FROM item_type_schemas WHERE id = $1", cheese).await,
        json!([{"key": "basics", "label": text("Basics")}, {"key": "other", "label": text("Other")}])
    );
    let groups: Vec<Option<String>> = sqlx::query_scalar(
        "SELECT \"group\" FROM item_type_fields WHERE schema_id = $1 ORDER BY \"order\"",
    )
    .bind(cheese)
    .fetch_all(&pool)
    .await
    .unwrap();
    assert_eq!(
        groups,
        [
            Some("basics".into()),
            Some("basics".into()),
            None,
            Some("other".into())
        ]
    );

    // Options: slugs, `__2` on a clash (never another option's slug), a repeated string once.
    let option = |slug: &str, label: &str| json!({"value": slug, "label": text(label)});
    assert_eq!(
        one(
            "SELECT options FROM item_type_fields WHERE schema_id = $1 AND key = 'type'",
            cheese
        )
        .await,
        json!([
            option("soft", "Soft"),
            option("hard", "Hard"),
            option("creme_fraiche", "Crème fraîche!"),
            option("creme_fraiche__2", "creme fraiche"),
            option("creme_fraiche_2", "Creme fraiche 2"),
        ])
    );
    assert_eq!(
        one(
            "SELECT options FROM item_type_fields WHERE schema_id = $1 AND key = 'kind'",
            tea
        )
        .await,
        json!([option("green", "Green"), option("black", "Black")])
    );

    // Items store the slug; a value that is no option is left alone.
    let stored: Vec<Value> = sqlx::query_scalar("SELECT field_values FROM items ORDER BY id")
        .fetch_all(&pool)
        .await
        .unwrap();
    assert_eq!(
        stored,
        [
            json!({"type": "hard", "name": "Brie"}),
            json!({"type": "creme_fraiche__2"}),
            json!({"type": "Unlisted"}),
            json!({"kind": "black"}),
        ]
    );

    // The version snapshot carries the texts and the converted fields.
    let (name, fields): (Value, Value) =
        sqlx::query_as("SELECT display_name, fields FROM schema_versions WHERE schema_id = $1")
            .bind(cheese)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(name, json!({"fr": "Fromage", "en": "Cheese"}));
    assert_eq!(
        fields,
        json!([{
            "key": "type", "label": text("Type"), "group": "basics",
            "options": [option("soft", "Soft"), option("hard", "Hard")]
        }])
    );
}
