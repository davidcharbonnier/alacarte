//! Pure rules of the rating routes (no I/O, no sqlx types in signatures): who may act on a
//! rating, who may receive a share, request bodies and the JSON assembly. Pinned to
//! `api-v3.0.0:apps/api/controllers/ratingController.go`.

use std::collections::HashMap;

use chrono::{DateTime, TimeZone, Utc};
use serde::Deserialize;

use super::{ItemStub, Rating, RatingCore, RatingRow, ViewerRow};
use crate::{error::parse_json, users::User};

/// Go's `strconv.Atoi` on a path segment: same accepted text, same error message.
pub fn atoi(s: &str) -> Result<i64, String> {
    use std::num::IntErrorKind::{NegOverflow, PosOverflow};
    s.parse::<i64>().map_err(|e| {
        let why = match e.kind() {
            PosOverflow | NegOverflow => "value out of range",
            _ => "invalid syntax",
        };
        format!("strconv.Atoi: parsing {s:?}: {why}")
    })
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Action {
    Edit,
    Delete,
    Share,
    Unshare,
}

/// Only the author may edit, delete, share or unshare a rating (admins get no bypass).
/// The error is Go's 403 message.
pub fn authorize_owner(owner: i64, user: i64, action: Action) -> Result<(), &'static str> {
    if owner == user {
        return Ok(());
    }
    Err(match action {
        Action::Edit => "You can only edit your own ratings",
        Action::Delete => "You can only delete your own ratings",
        Action::Share => "You can only share your own ratings",
        Action::Unshare => "You can only unshare your own ratings",
    })
}

/// `/author/:id` and `/viewer/:id` only list the caller's own ratings.
pub fn is_own_list(path_id: i64, user: i64) -> bool {
    path_id == user
}

/// What the database knows about a possible share recipient.
#[derive(Debug, PartialEq)]
pub struct Candidate {
    pub id: i64,
    pub profile_completed: bool,
    pub discoverable: bool,
    /// The user has already shared a rating with the caller.
    pub connection: bool,
}

/// The recipients a share may reach: the users `GET /api/users/shareable` offers the caller
/// (completed profile, discoverable or a previous connection), never the caller. Anyone else
/// is skipped without a word, like an unknown id, so ids cannot be probed (Go accepts any id).
pub fn shareable(caller: i64, candidates: &[Candidate]) -> Vec<i64> {
    candidates
        .iter()
        .filter(|c| c.id != caller && c.profile_completed && (c.discoverable || c.connection))
        .map(|c| c.id)
        .collect()
}

/// Whether `PUT /api/rating/bulk/unshare/:userId` may name `target`: a current recipient of the
/// caller's ratings, or anyone the sharing list offers. Go names any live user id.
pub fn may_name(caller: i64, target: &Candidate, recipient: bool) -> bool {
    recipient || !shareable(caller, std::slice::from_ref(target)).is_empty()
}

/// Create and edit body. Gin's `required` rejects a missing, null or zero `grade` and `item_id`.
#[derive(Deserialize)]
pub struct RatingBody {
    #[serde(default)]
    pub grade: f32,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub item_id: i64,
}

pub fn parse_rating(body: &[u8]) -> Option<RatingBody> {
    let b: RatingBody = parse_json(body)?;
    (b.grade != 0.0 && b.grade.is_finite() && b.item_id != 0).then_some(b)
}

/// Share body: `user_ids` must be present (an empty list is fine).
pub fn parse_share(body: &[u8]) -> Option<Vec<i64>> {
    #[derive(Deserialize)]
    struct Body {
        user_ids: Option<Vec<i64>>,
    }
    parse_json::<Body>(body)?.user_ids
}

/// Hide body: `user_ids` (batch) wins over `user_id` (single, must be positive).
#[derive(Deserialize)]
pub struct Hide {
    user_id: Option<i64>,
    user_ids: Option<Vec<i64>>,
}

pub fn parse_hide(body: &[u8]) -> Option<Hide> {
    parse_json(body)
}

impl Hide {
    pub fn targets(self) -> Option<Vec<i64>> {
        match (self.user_ids, self.user_id) {
            (Some(ids), _) if !ids.is_empty() => Some(ids),
            (_, Some(id)) if id > 0 => Some(vec![id]),
            _ => None,
        }
    }
}

/// Go's zero `time.Time`.
fn zero_time() -> DateTime<Utc> {
    Utc.with_ymd_and_hms(1, 1, 1, 0, 0, 0).unwrap()
}

/// A user as the rating lists show it: Go selects only `id, display_name, avatar` (and
/// `discoverable` for the author), the other fields serialize as zero values.
pub fn limited_user(id: i64, display_name: String, avatar: String, discoverable: bool) -> User {
    User {
        id,
        created_at: zero_time(),
        updated_at: zero_time(),
        deleted_at: None,
        google_id: String::new(),
        email: String::new(),
        full_name: String::new(),
        avatar,
        display_name,
        discoverable,
        profile_completed: false,
        is_admin: false,
        last_login_at: zero_time(),
    }
}

impl ItemStub {
    fn of(c: &RatingCore) -> Self {
        Self {
            big_id: c.item_id,
            created_at: c.item_created_at,
            updated_at: c.item_updated_at,
            deleted_at: c.item_deleted_at,
            id: c.item_id,
            name: c.item_name.clone(),
            schema_id: c.item_schema_id,
            user_id: c.item_user_id,
        }
    }
}

impl Rating {
    /// What create and edit answer: the row and its item, with an empty author and no viewers.
    pub fn bare(c: RatingCore) -> Self {
        Self::build(
            c,
            limited_user(0, String::new(), String::new(), false),
            vec![],
        )
    }

    fn build(c: RatingCore, user: User, viewers: Vec<User>) -> Self {
        let item = ItemStub::of(&c);
        Self {
            id: c.id,
            created_at: c.created_at,
            updated_at: c.updated_at,
            deleted_at: None,
            grade: c.grade,
            note: c.note,
            user_id: c.user_id,
            user,
            item_id: c.item_id,
            item,
            viewers,
        }
    }
}

/// Joins the author columns and the viewers onto the rating rows, in row order.
pub fn assemble(rows: Vec<RatingRow>, viewers: Vec<ViewerRow>) -> Vec<Rating> {
    let mut by_rating: HashMap<i64, Vec<User>> = HashMap::new();
    for v in viewers {
        by_rating.entry(v.rating_id).or_default().push(limited_user(
            v.id,
            v.display_name,
            v.avatar,
            false,
        ));
    }
    rows.into_iter()
        .map(|r| {
            let viewers = by_rating.remove(&r.core.id).unwrap_or_default();
            let user = limited_user(
                r.author_id,
                r.author_name,
                r.author_avatar,
                r.author_discoverable,
            );
            Rating::build(r.core, user, viewers)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    fn core(id: i64) -> RatingCore {
        RatingCore {
            id,
            created_at: zero_time(),
            updated_at: zero_time(),
            grade: 4.5,
            note: "n".into(),
            user_id: 7,
            item_id: 9,
            item_created_at: zero_time(),
            item_updated_at: zero_time(),
            item_deleted_at: None,
            item_name: "Brie".into(),
            item_schema_id: 4,
            item_user_id: 8,
        }
    }

    fn row(id: i64) -> RatingRow {
        RatingRow {
            core: core(id),
            author_id: 7,
            author_name: "Ann".into(),
            author_avatar: "a.png".into(),
            author_discoverable: true,
        }
    }

    #[test]
    fn atoi_matches_go() {
        assert_eq!(atoi("12"), Ok(12));
        assert_eq!(atoi("-3"), Ok(-3));
        assert_eq!(atoi("+3"), Ok(3));
        assert_eq!(
            atoi("abc"),
            Err(r#"strconv.Atoi: parsing "abc": invalid syntax"#.into())
        );
        assert_eq!(
            atoi(""),
            Err(r#"strconv.Atoi: parsing "": invalid syntax"#.into())
        );
        assert_eq!(
            atoi("1.5"),
            Err(r#"strconv.Atoi: parsing "1.5": invalid syntax"#.into())
        );
        assert_eq!(
            atoi("99999999999999999999"),
            Err(r#"strconv.Atoi: parsing "99999999999999999999": value out of range"#.into())
        );
    }

    #[test]
    fn only_the_author_acts_on_a_rating() {
        for action in [Action::Edit, Action::Delete, Action::Share, Action::Unshare] {
            assert_eq!(authorize_owner(1, 1, action), Ok(()));
            assert!(authorize_owner(1, 2, action).is_err());
            // an unauthenticated or unknown user id (0) is never the owner of a real rating
            assert!(authorize_owner(1, 0, action).is_err());
        }
        assert_eq!(
            authorize_owner(1, 2, Action::Edit),
            Err("You can only edit your own ratings")
        );
        assert_eq!(
            authorize_owner(1, 2, Action::Delete),
            Err("You can only delete your own ratings")
        );
        assert_eq!(
            authorize_owner(1, 2, Action::Share),
            Err("You can only share your own ratings")
        );
        assert_eq!(
            authorize_owner(1, 2, Action::Unshare),
            Err("You can only unshare your own ratings")
        );
    }

    #[test]
    fn lists_are_limited_to_the_caller() {
        assert!(is_own_list(5, 5));
        assert!(!is_own_list(6, 5));
    }

    fn cand(id: i64, completed: bool, discoverable: bool, connection: bool) -> Candidate {
        Candidate {
            id,
            profile_completed: completed,
            discoverable,
            connection,
        }
    }

    #[test]
    fn shares_reach_only_what_the_shareable_list_offers() {
        let all = [
            cand(1, true, true, false),  // the caller
            cand(2, true, true, false),  // discoverable
            cand(3, true, false, false), // hidden, never shared with the caller
            cand(4, true, false, true),  // hidden but a previous connection
            cand(5, false, true, false), // profile not completed
            cand(6, false, false, true), // not completed, even as a connection
        ];
        assert_eq!(shareable(1, &all), vec![2, 4]);
        assert!(shareable(1, &[]).is_empty());
    }

    #[test]
    fn bulk_unshare_names_recipients_and_offered_users_only() {
        let hidden = cand(3, true, false, false);
        assert!(may_name(1, &hidden, true));
        assert!(!may_name(1, &hidden, false));
        assert!(may_name(1, &cand(2, true, true, false), false));
        assert!(may_name(1, &cand(4, true, false, true), false));
        assert!(!may_name(1, &cand(5, false, true, false), false));
        assert!(!may_name(1, &cand(1, true, true, false), false));
    }

    #[test]
    fn rating_body_needs_a_nonzero_grade_and_item() {
        let ok = parse_rating(br#"{"grade":4.5,"note":"x","item_id":3}"#).unwrap();
        assert_eq!(
            (ok.grade, ok.note.as_deref(), ok.item_id),
            (4.5, Some("x"), 3)
        );
        assert!(
            parse_rating(br#"{"grade":1,"item_id":3}"#)
                .unwrap()
                .note
                .is_none()
        );
        for bad in [
            "",
            "not json",
            "{}",
            r#"{"grade":0,"item_id":3}"#,
            r#"{"grade":1}"#,
            r#"{"grade":1,"item_id":0}"#,
            r#"{"grade":null,"item_id":3}"#,
            r#"{"grade":"1","item_id":3}"#,
            r#"{"grade":1,"item_id":1.5}"#,
            r#"{"grade":1e999,"item_id":3}"#,
        ] {
            assert!(parse_rating(bad.as_bytes()).is_none(), "{bad}");
        }
    }

    #[test]
    fn share_body_needs_user_ids() {
        assert_eq!(parse_share(br#"{"user_ids":[1,2]}"#), Some(vec![1, 2]));
        assert_eq!(parse_share(br#"{"user_ids":[]}"#), Some(vec![]));
        for bad in [
            "",
            "{}",
            r#"{"user_ids":null}"#,
            r#"{"user_ids":[1.5]}"#,
            r#"{"user_ids":"1"}"#,
        ] {
            assert_eq!(parse_share(bad.as_bytes()), None, "{bad}");
        }
    }

    #[test]
    fn hide_prefers_the_batch_then_a_positive_single_id() {
        let targets = |b: &str| parse_hide(b.as_bytes()).unwrap().targets();
        assert_eq!(
            targets(r#"{"user_ids":[3,4],"user_id":9}"#),
            Some(vec![3, 4])
        );
        assert_eq!(targets(r#"{"user_ids":[],"user_id":9}"#), Some(vec![9]));
        assert_eq!(targets(r#"{"user_id":9}"#), Some(vec![9]));
        for none in [
            "{}",
            r#"{"user_id":0}"#,
            r#"{"user_id":-1}"#,
            r#"{"user_ids":[]}"#,
        ] {
            assert_eq!(targets(none), None, "{none}");
        }
        assert!(parse_hide(b"").is_none());
        assert!(parse_hide(br#"{"user_id":"1"}"#).is_none());
    }

    #[test]
    fn rating_json_has_the_go_shape() {
        let text = serde_json::to_string(&Rating::bare(core(3))).unwrap();
        // Go writes the fields in struct order; `serde_json::Value` would sort them
        let at = |key: &str| text.find(&format!("\"{key}\":")).unwrap();
        let order = [
            "ID",
            "CreatedAt",
            "UpdatedAt",
            "DeletedAt",
            "grade",
            "note",
            "user_id",
            "user",
            "item_id",
            "item",
        ];
        assert!(order.windows(2).all(|w| at(w[0]) < at(w[1])), "{text}");
        assert!(!text.contains("viewers"));
        let v: Value = serde_json::from_str(&text).unwrap();
        assert_eq!(v["grade"], json!(4.5));
        assert_eq!(v["DeletedAt"], Value::Null);
        assert_eq!(v["user"]["ID"], json!(0));
        assert_eq!(v["user"]["CreatedAt"], json!("0001-01-01T00:00:00Z"));
        assert_eq!(
            v["item"],
            json!({"ID": 9, "CreatedAt": "0001-01-01T00:00:00Z", "UpdatedAt": "0001-01-01T00:00:00Z",
                   "DeletedAt": null, "id": 9, "name": "Brie", "schema_id": 4, "user_id": 8})
        );
    }

    #[test]
    fn assemble_shows_only_the_listed_user_columns() {
        let viewers = vec![
            ViewerRow {
                rating_id: 1,
                id: 20,
                display_name: "Bob".into(),
                avatar: "b.png".into(),
            },
            ViewerRow {
                rating_id: 1,
                id: 21,
                display_name: "Cy".into(),
                avatar: String::new(),
            },
        ];
        let out = assemble(vec![row(1), row(2)], viewers);
        let v = serde_json::to_value(&out).unwrap();
        assert_eq!(v[0]["item"]["name"], json!("Brie"));
        assert_eq!(v[1]["item"]["schema_id"], json!(4));
        assert_eq!(v[0]["user"]["ID"], json!(7));
        assert_eq!(v[0]["user"]["display_name"], json!("Ann"));
        assert_eq!(v[0]["user"]["discoverable"], json!(true));
        assert_eq!(v[0]["user"]["email"], json!(""));
        assert_eq!(v[0]["user"]["google_id"], json!(""));
        assert_eq!(v[0]["viewers"][0]["ID"], json!(20));
        assert_eq!(v[0]["viewers"][0]["avatar"], json!("b.png"));
        assert_eq!(v[0]["viewers"][0]["discoverable"], json!(false));
        assert_eq!(v[0]["viewers"][0]["email"], json!(""));
        assert_eq!(v[0]["viewers"][1]["ID"], json!(21));
        // no viewers: the key is omitted, like Go's `omitempty`
        assert!(v[1].get("viewers").is_none());
    }
}
