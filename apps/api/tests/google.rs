//! Google token verification against a fixture key set (no real Google credentials needed).
//! `fixtures/google-test-key.pem` is a throwaway test key; its public half is the JWKS next to it.

use std::sync::{
    Arc,
    atomic::{AtomicUsize, Ordering},
};

use api::auth::google::{GoogleVerifier, Identity, verify_with_keys};
use axum::{Router, routing::get};
use jsonwebtoken::{Algorithm, EncodingKey, Header, jwk::JwkSet};
use serde_json::{Value, json};

const JWKS: &str = include_str!("fixtures/google-test-jwks.json");
const KEY: &str = include_str!("fixtures/google-test-key.pem");
const CLIENT_ID: &str = "client-123.apps.googleusercontent.com";
const FAR_FUTURE: i64 = 4_102_444_800; // 2100-01-01

fn claims() -> Value {
    json!({
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "sub": "1234567890",
        "email": "jane@example.com",
        "email_verified": true,
        "name": "Jane Doe",
        "picture": "https://example.com/jane.png",
        "iat": 1,
        "exp": FAR_FUTURE,
    })
}

fn sign(claims: &Value, kid: &str, alg: Algorithm) -> String {
    let mut header = Header::new(alg);
    header.kid = Some(kid.into());
    let key = EncodingKey::from_rsa_pem(KEY.as_bytes()).unwrap();
    jsonwebtoken::encode(&header, claims, &key).unwrap()
}

fn token(patch: Value) -> String {
    let mut c = claims();
    for (k, v) in patch.as_object().unwrap() {
        if v.is_null() {
            c.as_object_mut().unwrap().remove(k);
        } else {
            c[k] = v.clone();
        }
    }
    sign(&c, "test-key", Algorithm::RS256)
}

fn verify(token: &str) -> Result<Identity, &'static str> {
    let keys: JwkSet = serde_json::from_str(JWKS).unwrap();
    verify_with_keys(token, &keys, CLIENT_ID)
}

#[test]
fn accepts_a_valid_token() {
    assert_eq!(
        verify(&token(json!({}))),
        Ok(Identity {
            sub: "1234567890".into(),
            email: "jane@example.com".into(),
            name: "Jane Doe".into(),
            picture: "https://example.com/jane.png".into(),
        })
    );
}

#[test]
fn accepts_the_bare_issuer_and_a_missing_picture() {
    let t = token(json!({"iss": "accounts.google.com", "picture": null}));
    assert_eq!(verify(&t).unwrap().picture, "");
}

#[test]
fn rejects_wrong_audience_issuer_and_expired() {
    for patch in [
        json!({"aud": "someone-else"}),
        json!({"iss": "https://evil.example.com"}),
        json!({"exp": 1}),
        json!({"exp": null}),
        json!({"aud": null}),
    ] {
        assert!(verify(&token(patch.clone())).is_err(), "{patch}");
    }
}

#[test]
fn rejects_incomplete_or_unverified_profiles() {
    for patch in [
        json!({"email_verified": false}),
        json!({"email_verified": null}),
        json!({"name": ""}),
        json!({"name": null}),
        json!({"email": null}),
        json!({"sub": ""}),
    ] {
        assert!(verify(&token(patch.clone())).is_err(), "{patch}");
    }
}

#[test]
fn rejects_unknown_keys_other_algorithms_and_tampering() {
    assert_eq!(
        verify(&sign(&claims(), "rotated-away", Algorithm::RS256)),
        Err("unknown signing key")
    );
    assert_eq!(
        verify(&sign(&claims(), "test-key", Algorithm::RS384)),
        Err("unexpected algorithm")
    );
    let valid = token(json!({}));
    let mut parts: Vec<&str> = valid.split('.').collect();
    let forged = token(json!({"sub": "attacker"}));
    parts[1] = forged.split('.').nth(1).unwrap();
    assert!(verify(&parts.join(".")).is_err());
    for garbage in ["", "not.a.token", "a.b"] {
        assert!(verify(garbage).is_err(), "{garbage}");
    }
}

#[tokio::test]
async fn fetches_the_key_set_once_and_caches_it() {
    let hits = Arc::new(AtomicUsize::new(0));
    let counter = hits.clone();
    let app = Router::new().route(
        "/certs",
        get(move || async move {
            counter.fetch_add(1, Ordering::SeqCst);
            ([("content-type", "application/json")], JWKS)
        }),
    );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}/certs", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await });

    let verifier = GoogleVerifier::with_certs_url(CLIENT_ID.into(), url);
    for _ in 0..2 {
        assert_eq!(
            verifier.verify(&token(json!({}))).await.unwrap().sub,
            "1234567890"
        );
    }
    assert!(verifier.verify(&token(json!({"aud": "x"}))).await.is_err());
    assert_eq!(hits.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn reports_an_unreachable_key_endpoint() {
    let verifier = GoogleVerifier::with_certs_url(CLIENT_ID.into(), "http://127.0.0.1:1/".into());
    assert!(verifier.verify(&token(json!({}))).await.is_err());
}
