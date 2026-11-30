//! The one outbound HTTP call of the item endpoints: the `url` mode of seed and validate.
//! Go reads any local path and follows any URL; here only public `http(s)` hosts are fetched
//! (the API runs next to cloud metadata services), without following redirects, within a size
//! and time limit. The address checked is the address connected to: the lookup result is
//! pinned into the client, so DNS cannot answer differently the second time.

use std::{
    net::{IpAddr, SocketAddr},
    time::Duration,
};

use reqwest::{Url, redirect::Policy};

use super::rules::is_public_ip;

pub const MAX_BYTES: usize = 5 * 1024 * 1024;

/// The body of `url`, at most `MAX_BYTES`. The error is the text for the client.
pub async fn fetch(url: Url) -> Result<Vec<u8>, String> {
    let host = url.host_str().unwrap_or_default().to_owned();
    let port = url.port_or_known_default().unwrap_or(80);
    let literal = host.trim_matches(['[', ']']).parse::<IpAddr>().ok();
    let addrs: Vec<SocketAddr> = match literal {
        Some(ip) => vec![(ip, port).into()],
        None => tokio::net::lookup_host((host.as_str(), port))
            .await
            .map_err(|e| format!("failed to fetch remote data: {e}"))?
            .collect(),
    };
    if addrs.is_empty() || !addrs.iter().all(|a| is_public_ip(a.ip())) {
        return Err("'url' must point to a public host".into());
    }

    let mut client = reqwest::Client::builder()
        .no_proxy() // a proxy would resolve the host itself, past the pinned addresses
        .redirect(Policy::none())
        .timeout(Duration::from_secs(10));
    if literal.is_none() {
        client = client.resolve_to_addrs(&host, &addrs);
    }
    let failed = |e: reqwest::Error| format!("failed to fetch remote data: {}", e.without_url());
    let mut res = client
        .build()
        .map_err(failed)?
        .get(url)
        .send()
        .await
        .map_err(failed)?;
    if !res.status().is_success() {
        return Err(format!("HTTP error: {}", res.status()));
    }
    let mut body = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(failed)? {
        if body.len() + chunk.len() > MAX_BYTES {
            return Err(format!("remote data is larger than {MAX_BYTES} bytes"));
        }
        body.extend_from_slice(&chunk);
    }
    Ok(body)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn non_public_hosts_are_refused_before_connecting() {
        for url in [
            "http://localhost/",
            "http://127.0.0.1/",
            "http://[::1]/",
            "http://[::ffff:127.0.0.1]/",
            "http://[::127.0.0.1]/",
            "http://169.254.169.254/latest/meta-data/",
        ] {
            let err = fetch(url.parse().unwrap()).await.unwrap_err();
            assert_eq!(err, "'url' must point to a public host", "{url}");
        }
    }
}
