use std::env;

pub struct Config {
    pub database_url: String,
    pub port: u16,
    pub jwt_secret_key: String,
    pub google_client_id: String,
    /// Email that is always admin (never demotable); empty = none.
    pub initial_admin_email: String,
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
        Ok(Self {
            database_url,
            port,
            jwt_secret_key: required("JWT_SECRET_KEY")?,
            google_client_id: required("GOOGLE_CLIENT_ID")?,
            initial_admin_email: get("INITIAL_ADMIN_EMAIL").unwrap_or_default(),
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

    const REQUIRED: [(&str, &str); 3] = [
        ("DATABASE_URL", "postgres://x"),
        ("JWT_SECRET_KEY", "s"),
        ("GOOGLE_CLIENT_ID", "id"),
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
    }
}
