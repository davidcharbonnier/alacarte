//! SQL for the `users` table (runtime queries, no compile-time macros: every column is
//! nullable in the baseline schema). Soft-deleted rows (`deleted_at`) are invisible, like GORM.

use sqlx::{AssertSqlSafe, PgPool};

use super::{User, rules::Patch, rules::Viewer};
use crate::auth::google::Identity;

// Dynamic SQL below only splices these two constants into the statements.
// Strings and bools are COALESCEd: the Go API reads NULL as the zero value.
const COLS: &str = "id, created_at, updated_at, deleted_at, \
    COALESCE(google_id, '') AS google_id, COALESCE(email, '') AS email, \
    COALESCE(full_name, '') AS full_name, COALESCE(avatar, '') AS avatar, \
    COALESCE(display_name, '') AS display_name, COALESCE(discoverable, false) AS discoverable, \
    COALESCE(profile_completed, false) AS profile_completed, \
    COALESCE(is_admin, false) AS is_admin, last_login_at";

// The Go shareable lists select only these columns, so the others serialize as zero values.
// Same here: other users' admin flag and login time must not leak.
const SHAREABLE_COLS: &str = "u.id, TIMESTAMPTZ '0001-01-01 00:00:00+00' AS created_at, \
    TIMESTAMPTZ '0001-01-01 00:00:00+00' AS updated_at, NULL::timestamptz AS deleted_at, \
    COALESCE(u.google_id, '') AS google_id, COALESCE(u.email, '') AS email, \
    COALESCE(u.full_name, '') AS full_name, COALESCE(u.avatar, '') AS avatar, \
    COALESCE(u.display_name, '') AS display_name, COALESCE(u.discoverable, false) AS discoverable, \
    COALESCE(u.profile_completed, false) AS profile_completed, false AS is_admin, \
    TIMESTAMPTZ '0001-01-01 00:00:00+00' AS last_login_at";

pub fn is_unique_violation(e: &sqlx::Error) -> bool {
    e.as_database_error()
        .is_some_and(|d| d.is_unique_violation())
}

pub async fn find(pool: &PgPool, id: i64) -> sqlx::Result<Option<User>> {
    sqlx::query_as(AssertSqlSafe(format!(
        "SELECT {COLS} FROM users WHERE id = $1 AND deleted_at IS NULL"
    )))
    .bind(id)
    .fetch_optional(pool)
    .await
}

pub async fn find_by_google_id(pool: &PgPool, google_id: &str) -> sqlx::Result<Option<User>> {
    sqlx::query_as(AssertSqlSafe(format!(
        "SELECT {COLS} FROM users WHERE google_id = $1 AND deleted_at IS NULL"
    )))
    .bind(google_id)
    .fetch_optional(pool)
    .await
}

/// New account from a Google identity: full name is the first display name.
pub async fn insert_google_user(
    pool: &PgPool,
    who: &Identity,
    profile_completed: bool,
) -> sqlx::Result<User> {
    sqlx::query_as(AssertSqlSafe(format!(
        "INSERT INTO users (created_at, updated_at, google_id, email, full_name, display_name, \
         avatar, discoverable, profile_completed, is_admin, last_login_at) \
         VALUES (now(), now(), $1, $2, $3, $3, $4, true, $5, false, now()) RETURNING {COLS}"
    )))
    .bind(&who.sub)
    .bind(&who.email)
    .bind(&who.name)
    .bind(&who.picture)
    .bind(profile_completed)
    .fetch_one(pool)
    .await
}

pub async fn touch_login(pool: &PgPool, id: i64) -> sqlx::Result<User> {
    sqlx::query_as(AssertSqlSafe(format!(
        "UPDATE users SET last_login_at = now(), updated_at = now() WHERE id = $1 RETURNING {COLS}"
    )))
    .bind(id)
    .fetch_one(pool)
    .await
}

/// Checks every row, soft-deleted ones included: they still hold the unique index.
pub async fn display_name_taken(pool: &PgPool, name: &str) -> sqlx::Result<bool> {
    sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM users WHERE display_name = $1)")
        .bind(name)
        .fetch_one(pool)
        .await
}

pub async fn complete_profile(
    pool: &PgPool,
    id: i64,
    display_name: &str,
    discoverable: bool,
) -> sqlx::Result<()> {
    sqlx::query(
        "UPDATE users SET display_name = $2, discoverable = $3, profile_completed = true, \
         updated_at = now() WHERE id = $1",
    )
    .bind(id)
    .bind(display_name)
    .bind(discoverable)
    .execute(pool)
    .await
    .map(|_| ())
}

pub async fn update(pool: &PgPool, id: i64, patch: &Patch) -> sqlx::Result<Option<User>> {
    sqlx::query_as(AssertSqlSafe(format!(
        "UPDATE users SET display_name = COALESCE($2, display_name), \
         discoverable = COALESCE($3, discoverable), updated_at = now() \
         WHERE id = $1 AND deleted_at IS NULL RETURNING {COLS}"
    )))
    .bind(id)
    .bind(&patch.display_name)
    .bind(patch.discoverable)
    .fetch_optional(pool)
    .await
}

/// Soft delete, like GORM: the row (and its unique values) stays, ratings and items are kept.
pub async fn soft_delete(pool: &PgPool, id: i64) -> sqlx::Result<()> {
    sqlx::query("UPDATE users SET deleted_at = now(), updated_at = now() WHERE id = $1")
        .bind(id)
        .execute(pool)
        .await
        .map(|_| ())
}

pub async fn list_all(pool: &PgPool) -> sqlx::Result<Vec<User>> {
    sqlx::query_as(AssertSqlSafe(format!(
        "SELECT {COLS} FROM users WHERE deleted_at IS NULL ORDER BY created_at DESC"
    )))
    .fetch_all(pool)
    .await
}

/// Authors (profile completed) who shared at least one rating with `me`.
pub async fn previous_connections(pool: &PgPool, me: i64) -> sqlx::Result<Vec<User>> {
    sqlx::query_as(AssertSqlSafe(format!(
        "SELECT {SHAREABLE_COLS} FROM users u \
         WHERE u.deleted_at IS NULL AND u.id <> $1 AND COALESCE(u.profile_completed, false) \
         AND EXISTS (SELECT 1 FROM ratings r JOIN rating_viewers rv ON rv.rating_id = r.id \
                     WHERE r.user_id = u.id AND rv.user_id = $1 AND r.deleted_at IS NULL) \
         ORDER BY u.display_name"
    )))
    .bind(me)
    .fetch_all(pool)
    .await
}

pub async fn discoverable(pool: &PgPool, excluded: &[i64]) -> sqlx::Result<Vec<User>> {
    sqlx::query_as(AssertSqlSafe(format!(
        "SELECT {SHAREABLE_COLS} FROM users u \
         WHERE u.deleted_at IS NULL AND COALESCE(u.discoverable, false) \
         AND COALESCE(u.profile_completed, false) AND u.id <> ALL($1) \
         ORDER BY u.display_name"
    )))
    .bind(excluded)
    .fetch_all(pool)
    .await
}

pub async fn ratings_count(pool: &PgPool, author: i64) -> sqlx::Result<i64> {
    sqlx::query_scalar("SELECT count(*) FROM ratings WHERE user_id = $1 AND deleted_at IS NULL")
        .bind(author)
        .fetch_one(pool)
        .await
}

/// Per user the author shared with: how many of the author's ratings that user can see.
pub async fn viewers(pool: &PgPool, author: i64) -> sqlx::Result<Vec<Viewer>> {
    let rows: Vec<(i64, Option<String>, i64)> = sqlx::query_as(
        "SELECT rv.user_id, u.display_name, count(*) \
         FROM rating_viewers rv JOIN ratings r ON r.id = rv.rating_id \
         LEFT JOIN users u ON u.id = rv.user_id AND u.deleted_at IS NULL \
         WHERE r.user_id = $1 AND r.deleted_at IS NULL \
         GROUP BY rv.user_id, u.id, u.display_name ORDER BY rv.user_id",
    )
    .bind(author)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(user_id, display_name, ratings_count)| Viewer {
            user_id,
            display_name,
            ratings_count,
        })
        .collect())
}

pub async fn set_admin(pool: &PgPool, id: i64, is_admin: bool) -> sqlx::Result<()> {
    sqlx::query("UPDATE users SET is_admin = $2, updated_at = now() WHERE id = $1")
        .bind(id)
        .bind(is_admin)
        .execute(pool)
        .await
        .map(|_| ())
}

/// Admin delete (what Go's `DeleteUser` meant to do): drop the user's shares and the shares
/// they were given, soft-delete their ratings, soft-delete the user. One transaction.
pub async fn delete_with_data(pool: &PgPool, id: i64) -> sqlx::Result<()> {
    let mut tx = pool.begin().await?;
    for sql in [
        "DELETE FROM rating_viewers WHERE rating_id IN (SELECT id FROM ratings WHERE user_id = $1)",
        "DELETE FROM rating_viewers WHERE user_id = $1",
        "UPDATE ratings SET deleted_at = now() WHERE user_id = $1 AND deleted_at IS NULL",
        "UPDATE users SET deleted_at = now(), updated_at = now() WHERE id = $1",
    ] {
        sqlx::query(sql).bind(id).execute(&mut *tx).await?;
    }
    tx.commit().await
}
