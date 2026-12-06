//! CORS like the Go API (`setupCORS` in `api-v3.0.0:apps/api/main.go`): `ALLOWED_ORIGINS` is a
//! comma-separated list of origins, each a `path.Match` pattern (`*` and `?` never match `/`).

use std::sync::Arc;

use axum::{
    Router,
    extract::{Request, State},
    http::{HeaderValue, Method, StatusCode, header},
    middleware::{Next, from_fn_with_state},
    response::{IntoResponse, Response},
};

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

/// Wraps `router` (every route, preflights included). `origins` is the raw `ALLOWED_ORIGINS`
/// value; unset or empty falls back to the localhost default.
pub fn apply(router: Router, origins: Option<&str>) -> Router {
    let origins = origins.filter(|v| !v.is_empty()).unwrap_or(DEFAULT_ORIGINS);
    let patterns: Vec<Vec<char>> = origins
        .split(',')
        .map(|p| p.trim().chars().collect())
        .collect();
    router.layer(from_fn_with_state(Arc::new(patterns), handle))
}

// Go (gin-contrib/cors): no Origin = untouched, unknown origin = 403, any OPTIONS = 204 preflight.
// Dropped on purpose: Go's skip when Origin equals the API's own host (no same-origin page).
async fn handle(State(patterns): State<Arc<Vec<Vec<char>>>>, req: Request, next: Next) -> Response {
    let Some(origin) = req.headers().get(header::ORIGIN).cloned() else {
        return next.run(req).await;
    };
    if !allowed(&patterns, &origin) {
        return StatusCode::FORBIDDEN.into_response();
    }
    let preflight = req.method() == Method::OPTIONS;
    let mut res = if preflight {
        StatusCode::NO_CONTENT.into_response()
    } else {
        next.run(req).await
    };
    let h = res.headers_mut();
    h.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, origin);
    h.insert(
        header::ACCESS_CONTROL_ALLOW_CREDENTIALS,
        HeaderValue::from_static("true"),
    );
    h.append(header::VARY, HeaderValue::from_static("Origin"));
    if preflight {
        h.insert(
            header::ACCESS_CONTROL_ALLOW_METHODS,
            HeaderValue::from_static("GET,POST,PUT,PATCH,DELETE,OPTIONS"),
        );
        h.insert(
            header::ACCESS_CONTROL_ALLOW_HEADERS,
            HeaderValue::from_static("Origin,Content-Type,Authorization,Cache-Control,Pragma"),
        );
        h.insert(
            header::ACCESS_CONTROL_MAX_AGE,
            HeaderValue::from_static("43200"),
        );
    }
    res
}

#[cfg(test)]
mod tests {
    use axum::{body::Body, routing::get};
    use tower::ServiceExt;

    use super::*;

    async fn send(
        origins: Option<&str>,
        req: Request<Body>,
    ) -> (StatusCode, axum::http::HeaderMap) {
        let app = apply(Router::new().route("/", get(|| async { "ok" })), origins);
        let res = app.oneshot(req).await.unwrap();
        (res.status(), res.headers().clone())
    }

    fn with_origin(method: &str, origin: &str) -> Request<Body> {
        Request::builder()
            .method(method)
            .uri("/")
            .header("origin", origin)
            .body(Body::empty())
            .unwrap()
    }

    #[tokio::test]
    async fn echoes_an_allowed_origin_with_credentials() {
        let (status, h) = send(
            Some("https://admin.example.com"),
            with_origin("GET", "https://admin.example.com"),
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(
            h["access-control-allow-origin"],
            "https://admin.example.com"
        );
        assert_eq!(h["access-control-allow-credentials"], "true");
    }

    #[tokio::test]
    async fn leaves_requests_without_origin_alone() {
        let req = Request::get("/").body(Body::empty()).unwrap();
        let (status, h) = send(None, req).await;
        assert_eq!(status, StatusCode::OK);
        assert!(!h.contains_key("access-control-allow-origin"));
    }

    #[tokio::test]
    async fn rejects_other_origins_with_403() {
        let (status, h) = send(
            Some("https://admin.example.com"),
            with_origin("GET", "https://evil.example.com"),
        )
        .await;
        assert_eq!(status, StatusCode::FORBIDDEN);
        assert!(!h.contains_key("access-control-allow-origin"));
    }

    #[tokio::test]
    async fn defaults_to_localhost_when_unset_or_empty() {
        for unset in [None, Some("")] {
            let (_, h) = send(unset, with_origin("GET", "http://localhost:3000")).await;
            assert_eq!(h["access-control-allow-origin"], "http://localhost:3000");
        }
    }

    #[tokio::test]
    async fn answers_preflight_with_204_and_the_go_lists() {
        let (status, h) = send(
            Some("https://a.example.com"),
            with_origin("OPTIONS", "https://a.example.com"),
        )
        .await;
        assert_eq!(status, StatusCode::NO_CONTENT);
        assert_eq!(
            h["access-control-allow-methods"],
            "GET,POST,PUT,PATCH,DELETE,OPTIONS"
        );
        assert_eq!(
            h["access-control-allow-headers"],
            "Origin,Content-Type,Authorization,Cache-Control,Pragma"
        );
        assert_eq!(h["access-control-max-age"], "43200");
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
