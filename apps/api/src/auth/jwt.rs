//! Go-compatible session JWT: HS256 over `JWT_SECRET_KEY`, 24 h expiry, issuer `alacarte-api`
//! (`api-v3.0.0:apps/api/utils/jwt.go`). Pure: the clock is a parameter, no I/O.

use jsonwebtoken::{Algorithm, DecodingKey, EncodingKey, Header, Validation, decode, encode};
use serde::{Deserialize, Serialize};

pub const ISSUER: &str = "alacarte-api";
const TTL_SECS: i64 = 24 * 60 * 60;

/// Field order matches the Go `Claims` JSON (own claims, then `iss`, `sub`, `exp`, `iat`).
/// Only `user_id` and `exp` are needed to verify; the rest default so a token from any Go
/// version still parses.
#[derive(Debug, PartialEq, Serialize, Deserialize)]
pub struct Claims {
    pub user_id: i64,
    #[serde(default)]
    pub email: String,
    #[serde(default)]
    pub display_name: String,
    #[serde(default)]
    pub iss: String,
    #[serde(default)]
    pub sub: String,
    pub exp: i64,
    #[serde(default)]
    pub iat: i64,
}

pub fn issue(
    secret: &str,
    user_id: i64,
    email: &str,
    display_name: &str,
    now: i64,
) -> Result<String, jsonwebtoken::errors::Error> {
    let claims = Claims {
        user_id,
        email: email.into(),
        display_name: display_name.into(),
        iss: ISSUER.into(),
        sub: user_id.to_string(),
        exp: now + TTL_SECS,
        iat: now,
    };
    encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
}

/// Valid while `now < exp` (no leeway), like golang-jwt. Like Go, `iss`/`aud` are not checked;
/// unlike Go (any HMAC variant) only HS256 is accepted, the only one Go ever issues.
pub fn verify(secret: &str, token: &str, now: i64) -> Option<Claims> {
    let mut validation = Validation::new(Algorithm::HS256);
    validation.validate_exp = false;
    validation.validate_aud = false;
    validation.required_spec_claims.clear();
    let key = DecodingKey::from_secret(secret.as_bytes());
    let claims = decode::<Claims>(token, &key, &validation).ok()?.claims;
    (claims.exp > now).then_some(claims)
}

#[cfg(test)]
mod tests {
    use super::*;

    const SECRET: &str = "contract-test-secret";

    // Output of the real Go `utils.GenerateJWT` for user 42 (email go@contract.test, display
    // name "Go User", secret above), issued at GO_IAT.
    const GO_TOKEN: &str = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjo0MiwiZW1haWwiOiJnb0Bjb250cmFjdC50ZXN0IiwiZGlzcGxheV9uYW1lIjoiR28gVXNlciIsImlzcyI6ImFsYWNhcnRlLWFwaSIsInN1YiI6IjQyIiwiZXhwIjoxNzk2MTMzNjg1LCJpYXQiOjE3OTYwNDcyODV9.mSkDKdkebZoFZk55G1kbq45DM7hmuOfODgD-Yx4IOqo";
    const GO_IAT: i64 = 1_796_047_285;

    #[test]
    fn verifies_a_token_issued_by_go() {
        let claims = verify(SECRET, GO_TOKEN, GO_IAT + 60).expect("go token verifies");
        assert_eq!(claims.user_id, 42);
        assert_eq!(claims.email, "go@contract.test");
        assert_eq!(claims.display_name, "Go User");
        assert_eq!((claims.iss.as_str(), claims.sub.as_str()), (ISSUER, "42"));
    }

    #[test]
    fn issues_the_same_claims_bytes_as_go() {
        let rust = issue(SECRET, 42, "go@contract.test", "Go User", GO_IAT).unwrap();
        let payload = |t: &str| t.split('.').nth(1).unwrap().to_owned();
        assert_eq!(payload(&rust), payload(GO_TOKEN));
        assert_eq!(verify(SECRET, &rust, GO_IAT + 60).unwrap().user_id, 42);
    }

    // The exact token Go's `ValidateJWT` must accept: `4cc141d5:legacy/api-go/utils/jwt_test.go`
    // (the last commit with the Go tree) held the same string (exp 4102444800 = 2100-01-01).
    #[test]
    fn rust_fixture_for_go_is_current() {
        let t = issue(
            SECRET,
            42,
            "rust@contract.test",
            "Rust User",
            4_102_444_800 - 86_400,
        );
        assert_eq!(t.unwrap(), RUST_TOKEN);
    }
    const RUST_TOKEN: &str = "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJ1c2VyX2lkIjo0MiwiZW1haWwiOiJydXN0QGNvbnRyYWN0LnRlc3QiLCJkaXNwbGF5X25hbWUiOiJSdXN0IFVzZXIiLCJpc3MiOiJhbGFjYXJ0ZS1hcGkiLCJzdWIiOiI0MiIsImV4cCI6NDEwMjQ0NDgwMCwiaWF0Ijo0MTAyMzU4NDAwfQ.9egWFNJJC38GG1__VgIA8rGrF50OAS4kA5EcjV0UkNg";

    #[test]
    fn rejects_expired_wrong_secret_other_alg_and_garbage() {
        let t = issue(SECRET, 1, "a@b.c", "A", 1_000).unwrap();
        assert!(verify(SECRET, &t, 1_000 + TTL_SECS - 1).is_some());
        assert!(verify(SECRET, &t, 1_000 + TTL_SECS).is_none());
        assert!(verify("other", &t, 1_000).is_none());
        assert!(verify(SECRET, "x.y.z", 1_000).is_none());
        let hs512 = encode(
            &Header::new(Algorithm::HS512),
            &serde_json::json!({"user_id": 1, "exp": 9_999_999_999i64}),
            &EncodingKey::from_secret(SECRET.as_bytes()),
        )
        .unwrap();
        assert!(verify(SECRET, &hs512, 1_000).is_none());
        let none = format!(
            "{}.{}.",
            "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0", "eyJ1c2VyX2lkIjoxLCJleHAiOjk5OTk5OTk5OTl9"
        );
        assert!(verify(SECRET, &none, 1_000).is_none());
    }

    #[test]
    fn rejects_a_token_without_exp() {
        let t = encode(
            &Header::new(Algorithm::HS256),
            &serde_json::json!({"user_id": 1}),
            &EncodingKey::from_secret(SECRET.as_bytes()),
        )
        .unwrap();
        assert!(verify(SECRET, &t, 1_000).is_none());
    }
}
