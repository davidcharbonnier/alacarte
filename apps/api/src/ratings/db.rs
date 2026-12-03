//! All SQL of the rating routes. Soft-deleted ratings and users (`deleted_at`) are invisible,
//! like GORM. Every value is bound; the only interpolated text is the constants below.

use sqlx::{AssertSqlSafe, PgPool};

use super::{RatingCore, RatingRow, ViewerRow, rules::Candidate};

// Nullable columns read as zero values, like Go. `grade` is numeric: Go reads it as float32.
const CORE: &str = "r.id, COALESCE(r.created_at, TIMESTAMPTZ '0001-01-01 00:00:00+00') AS created_at, \
    COALESCE(r.updated_at, TIMESTAMPTZ '0001-01-01 00:00:00+00') AS updated_at, \
    COALESCE(r.grade, 0)::float4 AS grade, COALESCE(r.note, '') AS note, \
    COALESCE(r.user_id, 0) AS user_id, COALESCE(r.item_id, 0) AS item_id, \
    COALESCE(i.created_at, TIMESTAMPTZ '0001-01-01 00:00:00+00') AS item_created_at, \
    COALESCE(i.updated_at, TIMESTAMPTZ '0001-01-01 00:00:00+00') AS item_updated_at, \
    i.deleted_at AS item_deleted_at, \
    CASE WHEN i.deleted_at IS NULL THEN COALESCE(i.name, '') ELSE '' END AS item_name, \
    COALESCE(i.schema_id, 0) AS item_schema_id, \
    CASE WHEN i.deleted_at IS NULL THEN COALESCE(i.user_id, 0) ELSE 0 END AS item_user_id";

// The item is joined on every read. A soft-deleted item keeps its `id`, `schema_id` and
// `deleted_at` but its `name` and `user_id` are blanked: no item route shows deleted items, and
// create/edit accept any item id, so the rating must not become a way to read them.
const ITEM_JOIN: &str = "LEFT JOIN items i ON i.id = r.item_id";

// The author is joined with the columns the lists expose, nothing more. A deleted author
// leaves them at their zero values (Go's `Preload` skips soft-deleted users).
const LIST: &str = "COALESCE(u.id, 0) AS author_id, COALESCE(u.display_name, '') AS author_name, \
    COALESCE(u.avatar, '') AS author_avatar, COALESCE(u.discoverable, false) AS author_discoverable \
    FROM ratings r";

const SHARED_WITH: &str = "r.id IN (SELECT rating_id FROM rating_viewers WHERE user_id = $1)";

pub async fn by_author(
    pool: &PgPool,
    author: i64,
) -> sqlx::Result<(Vec<RatingRow>, Vec<ViewerRow>)> {
    list(pool, "r.user_id = $1", author, None).await
}

/// The caller's own ratings plus the ones shared with them.
pub async fn by_viewer(pool: &PgPool, user: i64) -> sqlx::Result<(Vec<RatingRow>, Vec<ViewerRow>)> {
    list(
        pool,
        &format!("(r.user_id = $1 OR {SHARED_WITH})"),
        user,
        None,
    )
    .await
}

/// The ratings of `item` shared with the caller (their own are not included, like Go).
pub async fn by_item(
    pool: &PgPool,
    user: i64,
    item: i64,
) -> sqlx::Result<(Vec<RatingRow>, Vec<ViewerRow>)> {
    list(
        pool,
        &format!("{SHARED_WITH} AND r.item_id = $2"),
        user,
        Some(item),
    )
    .await
}

pub async fn one(pool: &PgPool, id: i64) -> sqlx::Result<(Vec<RatingRow>, Vec<ViewerRow>)> {
    list(pool, "r.id = $1", id, None).await
}

async fn list(
    pool: &PgPool,
    filter: &str,
    first: i64,
    second: Option<i64>,
) -> sqlx::Result<(Vec<RatingRow>, Vec<ViewerRow>)> {
    // `filter` is one of the constant fragments above, never request text.
    let sql = format!(
        "SELECT {CORE}, {LIST} {ITEM_JOIN} LEFT JOIN users u ON u.id = r.user_id \
         AND u.deleted_at IS NULL WHERE r.deleted_at IS NULL AND {filter} ORDER BY r.id"
    );
    let mut q = sqlx::query_as::<_, RatingRow>(AssertSqlSafe(sql)).bind(first);
    if let Some(second) = second {
        q = q.bind(second);
    }
    let rows = q.fetch_all(pool).await?;
    let ids: Vec<i64> = rows.iter().map(|r| r.core.id).collect();
    // Viewers are listed with the columns Go selects; deleted users drop out.
    let viewers = sqlx::query_as(
        "SELECT rv.rating_id, u.id, COALESCE(u.display_name, '') AS display_name, \
         COALESCE(u.avatar, '') AS avatar \
         FROM rating_viewers rv JOIN users u ON u.id = rv.user_id AND u.deleted_at IS NULL \
         WHERE rv.rating_id = ANY($1) ORDER BY rv.rating_id, u.id",
    )
    .bind(&ids)
    .fetch_all(pool)
    .await?;
    Ok((rows, viewers))
}

pub async fn create(
    pool: &PgPool,
    user: i64,
    item: i64,
    grade: f32,
    note: &str,
) -> sqlx::Result<RatingCore> {
    sqlx::query_as(AssertSqlSafe(format!(
        "WITH r AS (INSERT INTO ratings (created_at, updated_at, grade, note, user_id, item_id) \
         VALUES (now(), now(), $1, $2, $3, $4) RETURNING *) SELECT {CORE} FROM r {ITEM_JOIN}"
    )))
    .bind(f64::from(grade))
    .bind(note)
    .bind(user)
    .bind(item)
    .fetch_one(pool)
    .await
}

/// The author of a live rating.
pub async fn owner(pool: &PgPool, id: i64) -> sqlx::Result<Option<i64>> {
    sqlx::query_scalar(
        "SELECT COALESCE(user_id, 0) FROM ratings WHERE id = $1 AND deleted_at IS NULL",
    )
    .bind(id)
    .fetch_optional(pool)
    .await
}

/// Go's `Updates(Rating{...})` skips zero values: an empty note keeps the old one. The
/// author is checked again in the statement, so a decision made on an older read cannot
/// write another user's rating.
pub async fn update(
    pool: &PgPool,
    id: i64,
    author: i64,
    item: i64,
    grade: f32,
    note: &str,
) -> sqlx::Result<Option<RatingCore>> {
    sqlx::query_as(AssertSqlSafe(format!(
        "WITH r AS (UPDATE ratings SET grade = $3, item_id = $4, \
         note = COALESCE(NULLIF($5, ''), note), updated_at = now() \
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL RETURNING *) SELECT {CORE} FROM r {ITEM_JOIN}"
    )))
    .bind(id)
    .bind(author)
    .bind(f64::from(grade))
    .bind(item)
    .bind(note)
    .fetch_optional(pool)
    .await
}

/// Soft delete, like GORM, and the shares go with it. The partial unique index frees the
/// `(user_id, item_id)` slot (#179).
pub async fn delete(pool: &PgPool, id: i64, author: i64) -> sqlx::Result<()> {
    let mut tx = pool.begin().await?;
    sqlx::query(
        "DELETE FROM rating_viewers WHERE rating_id IN \
         (SELECT id FROM ratings WHERE id = $1 AND user_id = $2)",
    )
    .bind(id)
    .bind(author)
    .execute(&mut *tx)
    .await?;
    sqlx::query(
        "UPDATE ratings SET deleted_at = now(), updated_at = now() \
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL",
    )
    .bind(id)
    .bind(author)
    .execute(&mut *tx)
    .await?;
    tx.commit().await
}

/// The live users among `ids`, with what decides whether `caller` may share with them.
pub async fn candidates(pool: &PgPool, caller: i64, ids: &[i64]) -> sqlx::Result<Vec<Candidate>> {
    let rows: Vec<(i64, bool, bool, bool)> = sqlx::query_as(
        "SELECT u.id, COALESCE(u.profile_completed, false), COALESCE(u.discoverable, false), \
         EXISTS (SELECT 1 FROM ratings r JOIN rating_viewers rv ON rv.rating_id = r.id \
                 WHERE r.user_id = u.id AND rv.user_id = $2 AND r.deleted_at IS NULL) \
         FROM users u WHERE u.id = ANY($1) AND u.deleted_at IS NULL",
    )
    .bind(ids)
    .bind(caller)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(
            |(id, profile_completed, discoverable, connection)| Candidate {
                id,
                profile_completed,
                discoverable,
                connection,
            },
        )
        .collect())
}

/// Adds the viewers once each, only while `author` still owns the live rating (a delete
/// that commits first leaves no shares behind). Go's association append also touches the
/// rating's `updated_at`.
pub async fn share(pool: &PgPool, id: i64, author: i64, users: &[i64]) -> sqlx::Result<()> {
    let mut tx = pool.begin().await?;
    sqlx::query(
        "INSERT INTO rating_viewers (rating_id, user_id) \
         SELECT r.id, u FROM ratings r, unnest($3::bigint[]) AS u \
         WHERE r.id = $1 AND r.user_id = $2 AND r.deleted_at IS NULL ON CONFLICT DO NOTHING",
    )
    .bind(id)
    .bind(author)
    .bind(users)
    .execute(&mut *tx)
    .await?;
    sqlx::query(
        "UPDATE ratings SET updated_at = now() WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL",
    )
        .bind(id)
        .bind(author)
        .execute(&mut *tx)
        .await?;
    tx.commit().await
}

pub async fn hide(pool: &PgPool, id: i64, author: i64, users: &[i64]) -> sqlx::Result<()> {
    sqlx::query(
        "DELETE FROM rating_viewers WHERE rating_id IN \
         (SELECT id FROM ratings WHERE id = $1 AND user_id = $2) AND user_id = ANY($3)",
    )
    .bind(id)
    .bind(author)
    .bind(users)
    .execute(pool)
    .await
    .map(|_| ())
}

/// Clears the viewers of every live rating of `author`; answers how many ratings they have.
pub async fn make_private(pool: &PgPool, author: i64) -> sqlx::Result<i64> {
    let mut tx = pool.begin().await?;
    sqlx::query(
        "DELETE FROM rating_viewers WHERE rating_id IN \
         (SELECT id FROM ratings WHERE user_id = $1 AND deleted_at IS NULL)",
    )
    .bind(author)
    .execute(&mut *tx)
    .await?;
    let count = sqlx::query_scalar(
        "SELECT count(*) FROM ratings WHERE user_id = $1 AND deleted_at IS NULL",
    )
    .bind(author)
    .fetch_one(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(count)
}

/// A live user as `author` may see them: what decides whether they can be named, their
/// display name and whether `author` currently shares a rating with them.
pub async fn target(
    pool: &PgPool,
    author: i64,
    target: i64,
) -> sqlx::Result<Option<(Candidate, String, bool)>> {
    let row: Option<(i64, bool, bool, bool, String, bool)> = sqlx::query_as(
        "SELECT u.id, COALESCE(u.profile_completed, false), COALESCE(u.discoverable, false), \
         EXISTS (SELECT 1 FROM ratings r JOIN rating_viewers rv ON rv.rating_id = r.id \
                 WHERE r.user_id = u.id AND rv.user_id = $1 AND r.deleted_at IS NULL), \
         COALESCE(u.display_name, ''), \
         EXISTS (SELECT 1 FROM rating_viewers rv JOIN ratings r ON r.id = rv.rating_id \
                 WHERE rv.user_id = u.id AND r.user_id = $1 AND r.deleted_at IS NULL) \
         FROM users u WHERE u.id = $2 AND u.deleted_at IS NULL",
    )
    .bind(author)
    .bind(target)
    .fetch_optional(pool)
    .await?;
    Ok(row.map(
        |(id, profile_completed, discoverable, connection, name, recipient)| {
            let candidate = Candidate {
                id,
                profile_completed,
                discoverable,
                connection,
            };
            (candidate, name, recipient)
        },
    ))
}

/// Removes `target` from every live rating of `author`; answers how many ratings changed.
pub async fn unshare_user(pool: &PgPool, author: i64, target: i64) -> sqlx::Result<u64> {
    sqlx::query(
        "DELETE FROM rating_viewers WHERE user_id = $2 AND rating_id IN \
         (SELECT id FROM ratings WHERE user_id = $1 AND deleted_at IS NULL)",
    )
    .bind(author)
    .bind(target)
    .execute(pool)
    .await
    .map(|r| r.rows_affected())
}

/// `(count, average)` over every live rating of the item, privacy ignored (anonymous stats).
pub async fn community(pool: &PgPool, item: i64) -> sqlx::Result<(i64, f64)> {
    sqlx::query_as(
        "SELECT count(*), COALESCE(AVG(grade), 0)::float8 FROM ratings \
         WHERE item_id = $1 AND deleted_at IS NULL",
    )
    .bind(item)
    .fetch_one(pool)
    .await
}
