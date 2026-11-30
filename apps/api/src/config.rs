use std::env;

/// S3-compatible image storage (R2, RustFS, GCS interop...). Same variable names as the Go API.
pub struct StorageConfig {
    pub bucket: String,
    /// `host[:port]`, no scheme; empty = AWS S3.
    pub endpoint: String,
    /// Host in the stored image URLs; falls back to `endpoint`.
    pub public_endpoint: String,
    pub region: String,
    pub access_key: String,
    pub secret_key: String,
    pub use_ssl: bool,
}

pub struct Config {
    pub database_url: String,
    pub port: u16,
    pub jwt_secret_key: String,
    pub google_client_id: String,
    /// Email that is always admin (never demotable); empty = none.
    pub initial_admin_email: String,
    pub storage: StorageConfig,
}

impl Config {
    // 12-factor: env only. PORT defaults to 8080 like the Go API (gin).
    pub fn from_env() -> Result<Self, String> {
        Self::from_lookup(|k| env::var(k).ok())
    }

    fn from_lookup(get: impl Fn(&str) -> Option<String>) -> Result<Self, String> {
        let database_url = get("DATABASE_URL").ok_or("DATABASE_URL is not set")?;
        let port = match get("PORT") {
            Some(p) => p.parse().map_err(|_| format!("invalid PORT: {p}"))?,
            None => 8080,
        };
        // Required and non-empty: an empty HMAC key would let anyone forge tokens.
        let required = |k: &str| {
            get(k)
                .filter(|v| !v.is_empty())
                .ok_or(format!("{k} is not set"))
        };
        let optional = |k: &str| get(k).unwrap_or_default();
        let endpoint = optional("STORAGE_ENDPOINT");
        // Stored image URLs are built from it: with AWS (empty endpoint) it must be given.
        let public_endpoint = get("STORAGE_PUBLIC_ENDPOINT")
            .filter(|v| !v.is_empty())
            .unwrap_or_else(|| endpoint.clone());
        if public_endpoint.is_empty() {
            return Err("STORAGE_PUBLIC_ENDPOINT is not set".into());
        }
        let storage = StorageConfig {
            bucket: required("STORAGE_BUCKET_NAME")?,
            public_endpoint,
            endpoint,
            region: get("STORAGE_REGION")
                .filter(|v| !v.is_empty())
                .unwrap_or_else(|| "us-east-1".into()),
            access_key: required("STORAGE_ACCESS_KEY")?,
            secret_key: required("STORAGE_SECRET_KEY")?,
            // Like Go: on unless explicitly "false".
            use_ssl: get("STORAGE_USE_SSL").as_deref() != Some("false"),
        };
        Ok(Self {
            database_url,
            port,
            jwt_secret_key: required("JWT_SECRET_KEY")?,
            google_client_id: required("GOOGLE_CLIENT_ID")?,
            initial_admin_email: optional("INITIAL_ADMIN_EMAIL"),
            storage,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lookup(pairs: &'static [(&str, &str)]) -> impl Fn(&str) -> Option<String> {
        move |k| {
            pairs
                .iter()
                .find(|(n, _)| *n == k)
                .map(|(_, v)| v.to_string())
        }
    }

    const REQUIRED: [(&str, &str); 7] = [
        ("DATABASE_URL", "postgres://x"),
        ("JWT_SECRET_KEY", "s"),
        ("GOOGLE_CLIENT_ID", "id"),
        ("STORAGE_BUCKET_NAME", "b"),
        ("STORAGE_ENDPOINT", "s:9000"),
        ("STORAGE_ACCESS_KEY", "k"),
        ("STORAGE_SECRET_KEY", "sk"),
    ];

    fn with(extra: &[(&'static str, &'static str)]) -> impl Fn(&str) -> Option<String> {
        let pairs: Vec<_> = REQUIRED.iter().chain(extra).copied().collect();
        move |k| {
            pairs
                .iter()
                .rev()
                .find(|(n, _)| *n == k)
                .map(|(_, v)| v.to_string())
        }
    }

    #[test]
    fn defaults() {
        let c = Config::from_lookup(with(&[])).unwrap();
        assert_eq!((c.database_url.as_str(), c.port), ("postgres://x", 8080));
        assert_eq!(c.initial_admin_email, "");
        let st = c.storage;
        assert_eq!(
            (st.region.as_str(), st.endpoint.as_str()),
            ("us-east-1", "s:9000")
        );
        assert!(st.use_ssl);
    }

    #[test]
    fn storage_public_endpoint_falls_back_to_endpoint() {
        let c = Config::from_lookup(with(&[])).unwrap();
        assert_eq!(c.storage.public_endpoint, "s:9000");
        let c = Config::from_lookup(with(&[
            ("STORAGE_PUBLIC_ENDPOINT", "localhost:9000"),
            ("STORAGE_USE_SSL", "false"),
        ]))
        .unwrap();
        assert_eq!(c.storage.public_endpoint, "localhost:9000");
        assert!(!c.storage.use_ssl);
    }

    #[test]
    fn reads_optional_values() {
        let c = Config::from_lookup(with(&[("PORT", "9000"), ("INITIAL_ADMIN_EMAIL", "a@b.c")]))
            .unwrap();
        assert_eq!((c.port, c.initial_admin_email.as_str()), (9000, "a@b.c"));
    }

    #[test]
    fn rejects_missing_or_invalid_values() {
        assert!(Config::from_lookup(lookup(&[])).is_err());
        assert!(Config::from_lookup(with(&[("PORT", "x")])).is_err());
        assert!(Config::from_lookup(with(&[("JWT_SECRET_KEY", "")])).is_err());
        assert!(Config::from_lookup(with(&[("GOOGLE_CLIENT_ID", "")])).is_err());
        assert!(Config::from_lookup(with(&[("STORAGE_BUCKET_NAME", "")])).is_err());
        // AWS (no endpoint) still needs the host of the public URLs
        assert!(Config::from_lookup(with(&[("STORAGE_ENDPOINT", "")])).is_err());
        assert!(
            Config::from_lookup(with(&[
                ("STORAGE_ENDPOINT", ""),
                ("STORAGE_PUBLIC_ENDPOINT", "cdn.example.com")
            ]))
            .is_ok()
        );
        assert!(Config::from_lookup(with(&[("STORAGE_SECRET_KEY", "")])).is_err());
    }
}
