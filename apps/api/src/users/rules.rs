//! Pure user rules: validation, admin check, patch parsing, shareable and delete-impact logic.
//! No I/O and no sqlx types: the handlers and `db.rs` do the I/O around these.

use serde::Serialize;
use serde_json::Value;
use utoipa::ToSchema;

/// 2 to 50 characters (runes, like Go's `min=2,max=50`).
pub fn valid_display_name(name: &str) -> bool {
    (2..=50).contains(&name.chars().count())
}

/// Admin by database flag, or by being the configured initial admin.
pub fn is_admin(flag: bool, email: &str, initial_admin_email: &str) -> bool {
    flag || is_initial_admin(email, initial_admin_email)
}

pub fn is_initial_admin(email: &str, initial_admin_email: &str) -> bool {
    !initial_admin_email.is_empty() && email == initial_admin_email
}

pub fn has_completed_setup(display_name: &str, profile_completed: bool) -> bool {
    !display_name.is_empty() && profile_completed
}

/// Allowed fields of `PATCH /api/user/me`; anything else in the body is ignored.
#[derive(Debug, PartialEq, ToSchema)]
pub struct Patch {
    #[schema(nullable = false, min_length = 2, max_length = 50)]
    pub display_name: Option<String>,
    #[schema(nullable = false)]
    pub discoverable: Option<bool>,
}

#[derive(Debug, PartialEq)]
pub enum PatchError {
    /// Not a JSON object, or an allowed field has a wrong type or value.
    Invalid,
    /// No allowed field present.
    Empty,
}

pub fn parse_patch(body: &Value) -> Result<Patch, PatchError> {
    let obj = body.as_object().ok_or(PatchError::Invalid)?;
    let display_name = match obj.get("display_name") {
        None => None,
        Some(Value::String(s)) if valid_display_name(s) => Some(s.clone()),
        Some(_) => return Err(PatchError::Invalid),
    };
    let discoverable = match obj.get("discoverable") {
        None => None,
        Some(Value::Bool(b)) => Some(*b),
        Some(_) => return Err(PatchError::Invalid),
    };
    if display_name.is_none() && discoverable.is_none() {
        return Err(PatchError::Empty);
    }
    Ok(Patch {
        display_name,
        discoverable,
    })
}

/// Ids kept out of the discoverable list: the caller and the previous connections.
pub fn excluded_ids(me: i64, previous: &[i64]) -> Vec<i64> {
    std::iter::once(me)
        .chain(previous.iter().copied())
        .collect()
}

/// One user the deleted author shared ratings with.
pub struct Viewer {
    pub user_id: i64,
    /// `None` when that user no longer exists.
    pub display_name: Option<String>,
    pub ratings_count: i64,
}

#[derive(Serialize, ToSchema)]
pub struct AffectedUser {
    pub id: i64,
    pub display_name: String,
    pub ratings_count: i64,
}

#[derive(Serialize, ToSchema)]
pub struct Impact {
    pub ratings_count: i64,
    pub users_affected: usize,
    pub sharings_count: i64,
    pub affected_users: Vec<AffectedUser>,
}

/// Like Go: every viewer counts in `users_affected` and `sharings_count`, but only the ones
/// that still exist are listed.
pub fn delete_impact(ratings_count: i64, viewers: Vec<Viewer>) -> Impact {
    Impact {
        ratings_count,
        users_affected: viewers.len(),
        sharings_count: viewers.iter().map(|v| v.ratings_count).sum(),
        affected_users: viewers
            .into_iter()
            .filter_map(|v| {
                Some(AffectedUser {
                    id: v.user_id,
                    display_name: v.display_name?,
                    ratings_count: v.ratings_count,
                })
            })
            .collect(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn display_name_length_counts_characters() {
        assert!(!valid_display_name("a"));
        assert!(valid_display_name("ab"));
        assert!(valid_display_name(&"é".repeat(50)));
        assert!(!valid_display_name(&"é".repeat(51)));
        assert!(!valid_display_name(""));
    }

    #[test]
    fn admin_by_flag_or_initial_email_only_when_configured() {
        assert!(is_admin(true, "a@b.c", ""));
        assert!(is_admin(false, "a@b.c", "a@b.c"));
        assert!(!is_admin(false, "a@b.c", "x@y.z"));
        assert!(!is_admin(false, "", ""));
    }

    #[test]
    fn patch_keeps_allowed_fields_and_rejects_the_rest() {
        let ok =
            parse_patch(&json!({"display_name": "Bob", "discoverable": false, "is_admin": true}));
        assert_eq!(
            ok,
            Ok(Patch {
                display_name: Some("Bob".into()),
                discoverable: Some(false)
            })
        );
        assert_eq!(parse_patch(&json!({})), Err(PatchError::Empty));
        assert_eq!(
            parse_patch(&json!({"is_admin": true})),
            Err(PatchError::Empty)
        );
        for bad in [
            json!([]),
            json!("x"),
            json!({"display_name": 1}),
            json!({"display_name": "a"}),
            json!({"display_name": null}),
            json!({"discoverable": "yes"}),
        ] {
            assert_eq!(parse_patch(&bad), Err(PatchError::Invalid), "{bad}");
        }
    }

    #[test]
    fn excludes_caller_and_connections() {
        assert_eq!(excluded_ids(1, &[2, 3]), vec![1, 2, 3]);
        assert_eq!(excluded_ids(1, &[]), vec![1]);
    }

    #[test]
    fn impact_counts_every_viewer_but_lists_existing_ones() {
        let viewer = |user_id, name: Option<&str>, ratings_count| Viewer {
            user_id,
            display_name: name.map(Into::into),
            ratings_count,
        };
        let i = delete_impact(
            2,
            vec![
                viewer(1, Some("A"), 2),
                viewer(2, None, 1),
                viewer(3, Some("C"), 1),
            ],
        );
        assert_eq!(
            (i.ratings_count, i.users_affected, i.sharings_count),
            (2, 3, 4)
        );
        let ids: Vec<_> = i.affected_users.iter().map(|u| u.id).collect();
        assert_eq!(ids, vec![1, 3]);
        let none = delete_impact(0, vec![]);
        assert_eq!((none.users_affected, none.sharings_count), (0, 0));
        assert!(none.affected_users.is_empty());
    }
}
