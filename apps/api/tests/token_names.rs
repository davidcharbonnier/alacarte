//! Migration 0004: schema icon and colour become token names, against a real Postgres
//! (`DATABASE_URL`; `#[sqlx::test]` gives each test its own database).

use sqlx::PgPool;

#[sqlx::test(migrations = false)]
async fn migration_maps_icons_and_colours_to_token_names(pool: PgPool) {
    sqlx::migrate!().run_to(3, &pool).await.unwrap();
    // (icon, colour) as stored today, soft-deleted last, and what each becomes.
    let cases = [
        ("LocalPizza", "#FFCC00", "pizza", "butter"),
        ("WineBar", "#8c2443", "wine", "claret"),
        ("local_cafe", "123456", "coffee", "juniper"),
        ("OutdoorGrill", "#56605B", "chef-hat", "slate"),
        ("Bakery", "#FF0000", "croissant", "pepper"),
        // No lucide equivalent in the allowlist, unknown name, empty, not a hex: fallbacks.
        ("Star", "", "utensils", "slate"),
        ("cheese", "#ffcc0", "utensils", "slate"),
        ("", "#zzzzzz", "utensils", "slate"),
        ("HelpOutline", "#fa0", "utensils", "slate"),
    ];
    for (i, (icon, color, _, _)) in cases.iter().enumerate() {
        sqlx::query(
            "INSERT INTO item_type_schemas (created_at, updated_at, deleted_at, name, \
             display_name, plural_name, icon, color) \
             VALUES (now(), now(), CASE WHEN $1 = 8 THEN now() END, $1::text, 'S', 'Ss', $2, $3)",
        )
        .bind(i as i32)
        .bind(icon)
        .bind(color)
        .execute(&pool)
        .await
        .unwrap();
    }

    sqlx::migrate!().run(&pool).await.unwrap();
    // A second run keeps names it already wrote.
    let sql = include_str!("../migrations/0004_token_names.sql");
    sqlx::raw_sql(sql).execute(&pool).await.unwrap();

    for (i, (_, _, icon, color)) in cases.iter().enumerate() {
        let got: (String, String) =
            sqlx::query_as("SELECT icon, color FROM item_type_schemas WHERE name = $1")
                .bind(i.to_string())
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_eq!(got, (icon.to_string(), color.to_string()), "case {i}");
    }
}
