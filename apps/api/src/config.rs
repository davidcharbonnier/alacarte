use std::env;

pub struct Config {
    pub database_url: String,
    pub port: u16,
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
        Ok(Self { database_url, port })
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

    #[test]
    fn defaults_port() {
        let c = Config::from_lookup(lookup(&[("DATABASE_URL", "postgres://x")])).unwrap();
        assert_eq!((c.database_url.as_str(), c.port), ("postgres://x", 8080));
    }

    #[test]
    fn reads_port() {
        let c = Config::from_lookup(lookup(&[("DATABASE_URL", "u"), ("PORT", "9000")])).unwrap();
        assert_eq!(c.port, 9000);
    }

    #[test]
    fn rejects_missing_url_and_bad_port() {
        assert!(Config::from_lookup(lookup(&[])).is_err());
        assert!(Config::from_lookup(lookup(&[("DATABASE_URL", "u"), ("PORT", "x")])).is_err());
    }
}
