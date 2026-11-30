//! Google ID-token verification: the one place that knows about Google. Swapping the OAuth
//! provider means replacing this module; the rest of the API only sees `Identity`.
//!
//! The Go API asks Google's `tokeninfo` endpoint on every login. Here the token is verified
//! locally against Google's published signing keys (JWKS, cached): RS256 signature, `iss`,
//! `aud` (= `GOOGLE_CLIENT_ID`), `exp`.

use std::{
    sync::Arc,
    time::{Duration, Instant},
};

use jsonwebtoken::{Algorithm, DecodingKey, Validation, decode, decode_header, jwk::JwkSet};
use serde::Deserialize;
use tokio::sync::Mutex;

const CERTS_URL: &str = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS: [&str; 2] = ["https://accounts.google.com", "accounts.google.com"];
// shortcut: fixed TTL instead of the Cache-Control max-age Google sends; Google publishes new
// keys well before it signs with them, so upgrade only if rotation ever gets faster than 1 h.
const KEYS_TTL: Duration = Duration::from_secs(3600);

/// What the API keeps from a verified Google account.
#[derive(Debug, PartialEq)]
pub struct Identity {
    pub sub: String,
    pub email: String,
    pub name: String,
    pub picture: String,
}

#[derive(Deserialize)]
struct GoogleClaims {
    sub: String,
    email: String,
    #[serde(default)]
    email_verified: bool,
    name: String,
    #[serde(default)]
    picture: String,
}

/// Pure: checks a token against already fetched keys. Every failure is a short reason for the log.
pub fn verify_with_keys(
    token: &str,
    keys: &JwkSet,
    client_id: &str,
) -> Result<Identity, &'static str> {
    let header = decode_header(token).map_err(|_| "malformed token")?;
    if header.alg != Algorithm::RS256 {
        return Err("unexpected algorithm");
    }
    let jwk = header
        .kid
        .as_deref()
        .and_then(|kid| keys.find(kid))
        .ok_or("unknown signing key")?;
    let key = DecodingKey::from_jwk(jwk).map_err(|_| "unusable signing key")?;

    let mut validation = Validation::new(Algorithm::RS256);
    validation.set_audience(&[client_id]);
    validation.set_issuer(&ISSUERS);
    validation.set_required_spec_claims(&["exp", "aud", "iss"]);
    let claims = decode::<GoogleClaims>(token, &key, &validation)
        .map_err(|_| "invalid signature or claims")?
        .claims;

    // `email` can be used to claim INITIAL_ADMIN_EMAIL, so an unverified one is not trusted.
    if !claims.email_verified || claims.sub.is_empty() || claims.email.is_empty() {
        return Err("incomplete or unverified profile");
    }
    if claims.name.is_empty() {
        return Err("incomplete profile");
    }
    Ok(Identity {
        sub: claims.sub,
        email: claims.email,
        name: claims.name,
        picture: claims.picture,
    })
}

pub struct GoogleVerifier {
    client_id: String,
    certs_url: String,
    http: reqwest::Client,
    keys: Mutex<Option<(Arc<JwkSet>, Instant)>>,
}

impl GoogleVerifier {
    pub fn new(client_id: String) -> Self {
        Self::with_certs_url(client_id, CERTS_URL.into())
    }

    /// Same as `new` with another JWKS endpoint (tests serve a fixture key set).
    pub fn with_certs_url(client_id: String, certs_url: String) -> Self {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .build()
            .expect("http client");
        Self {
            client_id,
            certs_url,
            http,
            keys: Mutex::new(None),
        }
    }

    pub async fn verify(&self, token: &str) -> Result<Identity, String> {
        let keys = self
            .keys()
            .await
            .map_err(|e| format!("fetching keys: {e}"))?;
        verify_with_keys(token, &keys, &self.client_id).map_err(String::from)
    }

    // The lock is held across the fetch: concurrent logins wait for one request instead of
    // each sending their own, and an outage falls back to the last keys we saw.
    async fn keys(&self) -> Result<Arc<JwkSet>, reqwest::Error> {
        let mut cache = self.keys.lock().await;
        if let Some((keys, at)) = cache.as_ref()
            && at.elapsed() < KEYS_TTL
        {
            return Ok(keys.clone());
        }
        match self.fetch().await {
            Ok(fresh) => {
                *cache = Some((fresh.clone(), Instant::now()));
                Ok(fresh)
            }
            Err(e) => match cache.as_ref() {
                Some((stale, _)) => {
                    tracing::warn!(error = %e, "refreshing Google keys failed, using the previous ones");
                    Ok(stale.clone())
                }
                None => Err(e),
            },
        }
    }

    async fn fetch(&self) -> Result<Arc<JwkSet>, reqwest::Error> {
        let keys = self
            .http
            .get(&self.certs_url)
            .send()
            .await?
            .error_for_status()?
            .json()
            .await?;
        Ok(Arc::new(keys))
    }
}
