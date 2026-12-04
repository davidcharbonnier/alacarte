//! CORS like the Go API (`setupCORS` in `legacy/api-go/main.go`): `ALLOWED_ORIGINS` is a
//! comma-separated list of origins, each a `path.Match` pattern (`*` and `?` never match `/`).

use std::time::Duration;

use axum::http::{
    HeaderName, HeaderValue, Method,
    header::{AUTHORIZATION, CACHE_CONTROL, CONTENT_TYPE, ORIGIN, PRAGMA},
};
use tower_http::cors::{AllowOrigin, CorsLayer};

const DEFAULT_ORIGINS: &str = "http://localhost:3000,http://localhost:8080";

// shortcut: only `*` and `?` (what the Go setting documents), no `[...]` classes or escapes
fn glob(pattern: &[char], s: &[char]) -> bool {
    match pattern.split_first() {
        None => s.is_empty(),
        Some(('*', rest)) => (0..=s.len())
            .take_while(|&i| i == 0 || s[i - 1] != '/')
            .any(|i| glob(rest, &s[i..])),
        Some((c, rest)) => s
            .split_first()
            .is_some_and(|(h, t)| (c == h || (*c == '?' && *h != '/')) && glob(rest, t)),
    }
}

fn allowed(patterns: &[Vec<char>], origin: &HeaderValue) -> bool {
    // the glob retries every `*` position: a bound keeps a crafted header cheap
    let Ok(origin) = origin.to_str() else {
        return false;
    };
    if origin.len() > 512 {
        return false;
    }
    let origin: Vec<char> = origin.chars().collect();
    patterns.iter().any(|p| glob(p, &origin))
}

/// `origins` is the raw `ALLOWED_ORIGINS` value; unset or empty falls back to the localhost default.
pub fn layer(origins: Option<&str>) -> CorsLayer {
    let origins = origins.filter(|v| !v.is_empty()).unwrap_or(DEFAULT_ORIGINS);
    let patterns: Vec<Vec<char>> = origins
        .split(',')
        .map(|p| p.trim().chars().collect())
        .collect();
    CorsLayer::new()
        .allow_origin(AllowOrigin::predicate(move |origin, _| {
            allowed(&patterns, origin)
        }))
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers(
            [ORIGIN, CONTENT_TYPE, AUTHORIZATION, CACHE_CONTROL, PRAGMA] as [HeaderName; 5]
        )
        .allow_credentials(true)
        .max_age(Duration::from_secs(12 * 3600))
}

#[cfg(test)]
mod tests {
    use axum::{Router, body::Body, http::Request, routing::get};
    use tower::ServiceExt;

    use super::*;

    async fn headers(origins: Option<&str>, req: Request<Body>) -> axum::http::HeaderMap {
        let app = Router::new()
            .route("/", get(|| async { "ok" }))
            .layer(layer(origins));
        app.oneshot(req).await.unwrap().headers().clone()
    }

    fn with_origin(method: &str, origin: &str) -> Request<Body> {
        Request::builder()
            .method(method)
            .uri("/")
            .header("origin", origin)
            .header("access-control-request-method", "GET")
            .body(Body::empty())
            .unwrap()
    }

    #[tokio::test]
    async fn echoes_an_allowed_origin_with_credentials() {
        let h = headers(
            Some("https://admin.example.com"),
            with_origin("GET", "https://admin.example.com"),
        )
        .await;
        assert_eq!(
            h["access-control-allow-origin"],
            "https://admin.example.com"
        );
        assert_eq!(h["access-control-allow-credentials"], "true");
    }

    #[tokio::test]
    async fn refuses_other_origins() {
        let h = headers(
            Some("https://admin.example.com"),
            with_origin("GET", "https://evil.example.com"),
        )
        .await;
        assert!(!h.contains_key("access-control-allow-origin"));
    }

    #[tokio::test]
    async fn defaults_to_localhost_when_unset_or_empty() {
        for unset in [None, Some("")] {
            let h = headers(unset, with_origin("GET", "http://localhost:3000")).await;
            assert_eq!(h["access-control-allow-origin"], "http://localhost:3000");
        }
    }

    #[tokio::test]
    async fn answers_preflight_with_the_go_lists() {
        let h = headers(
            Some("https://a.example.com"),
            with_origin("OPTIONS", "https://a.example.com"),
        )
        .await;
        assert_eq!(
            h["access-control-allow-methods"],
            "GET,POST,PUT,PATCH,DELETE,OPTIONS"
        );
        assert!(
            h["access-control-allow-headers"]
                .to_str()
                .unwrap()
                .contains("authorization")
        );
    }

    #[test]
    fn refuses_a_very_long_origin() {
        let long = HeaderValue::from_str(&format!("https://{}.dev", "a".repeat(600))).unwrap();
        assert!(!allowed(&["https://*.dev".chars().collect()], &long));
    }

    #[test]
    fn wildcards_follow_path_match() {
        let m = |p: &str, s: &str| {
            glob(
                &p.chars().collect::<Vec<_>>(),
                &s.chars().collect::<Vec<_>>(),
            )
        };
        assert!(m("https://*.pages.dev", "https://pr-1.x.pages.dev"));
        assert!(m("https://a?.dev", "https://ab.dev"));
        assert!(!m("https://*.pages.dev", "https://evil.com/.pages.dev"));
        assert!(!m("https://a.dev", "https://a.dev.evil.com"));
        assert!(!m("*", "https://a.dev")); // `*` stops at `/`, like path.Match
    }
}
