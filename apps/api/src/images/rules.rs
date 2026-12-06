//! Upload rules and naming, ported from `api-v3.0.0:apps/api/utils/image_validation.go`. Pure: no I/O.
//! Messages are the Go ones (clients show them), hence `String` errors.

pub const MAX_BYTES: usize = 5 * 1024 * 1024;
const MIN_DIMENSION: u32 = 100;
const MAX_DIMENSION: u32 = 8000;
/// Longest side of the stored image; larger uploads are shrunk to fit.
pub const MAX_EDGE: u32 = 1200;

/// Go's `ParseUint(s, 10, 32)`: digits only (Rust's `u32::from_str` would also take `+5`).
pub fn parse_item_id(s: &str) -> Option<u32> {
    if s.is_empty() || !s.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    s.parse().ok()
}

/// Go's `strings.ToLower(filepath.Ext(name))`: from the last dot of the last path element.
pub fn validate_extension(filename: &str) -> Result<(), String> {
    let base = filename.rsplit('/').next().unwrap_or_default();
    let ext = base.rfind('.').map(|i| base[i..].to_lowercase());
    match ext.as_deref() {
        Some(".jpg" | ".jpeg" | ".png" | ".webp") => Ok(()),
        _ => Err(format!(
            "unsupported file extension: {}. Allowed: jpg, jpeg, png, webp",
            ext.unwrap_or_default()
        )),
    }
}

pub fn validate_size(len: usize) -> Result<(), String> {
    if len > MAX_BYTES {
        return Err(format!(
            "file too large: {len} bytes (max: {MAX_BYTES} bytes)"
        ));
    }
    Ok(())
}

/// Content type from the first bytes, named like Go's `http.DetectContentType`.
// shortcut: only the signatures worth naming in an error; anything else reads as
// text/plain or application/octet-stream, like Go does for unknown data.
fn sniff(data: &[u8]) -> &'static str {
    let head = &data[..data.len().min(512)];
    if head.starts_with(b"\xFF\xD8\xFF") {
        "image/jpeg"
    } else if head.starts_with(b"\x89PNG\r\n\x1a\n") {
        "image/png"
    } else if head.len() >= 14 && &head[..4] == b"RIFF" && &head[8..14] == b"WEBPVP" {
        "image/webp"
    } else if head.starts_with(b"GIF87a") || head.starts_with(b"GIF89a") {
        "image/gif"
    } else if head.starts_with(b"BM") {
        "image/bmp"
    } else if head.starts_with(b"%PDF-") {
        "application/pdf"
    } else if head.iter().any(|&b| {
        b <= 0x08 || b == 0x0B || (0x0E..=0x1A).contains(&b) || (0x1C..=0x1F).contains(&b)
    }) {
        "application/octet-stream"
    } else {
        "text/plain; charset=utf-8"
    }
}

pub fn validate_content(data: &[u8]) -> Result<(), String> {
    match sniff(data) {
        "image/jpeg" | "image/png" | "image/webp" => Ok(()),
        other => Err(format!(
            "invalid content type: {other}. Expected image/jpeg, image/png, or image/webp"
        )),
    }
}

pub fn validate_dimensions(width: u32, height: u32) -> Result<(), String> {
    if width < MIN_DIMENSION || height < MIN_DIMENSION {
        return Err(format!(
            "image too small ({width}x{height}). Minimum dimensions: {MIN_DIMENSION}x{MIN_DIMENSION}"
        ));
    }
    if width > MAX_DIMENSION || height > MAX_DIMENSION {
        return Err(format!(
            "image too large ({width}x{height}). Maximum dimensions: {MAX_DIMENSION}x{MAX_DIMENSION}"
        ));
    }
    Ok(())
}

/// Size to shrink to so both sides fit in `MAX_EDGE` (aspect kept, truncated like imaging's
/// `Fit`); `None` when the image already fits.
pub fn fit(width: u32, height: u32) -> Option<(u32, u32)> {
    if width <= MAX_EDGE && height <= MAX_EDGE {
        return None;
    }
    let (w, h) = (f64::from(width), f64::from(height));
    let edge = f64::from(MAX_EDGE);
    let (nw, nh) = if w > h {
        (edge, edge / (w / h))
    } else {
        (edge * (w / h), edge)
    };
    Some((nw as u32, nh as u32))
}

/// Object key, and last path segment of the public URL: `<schema>_<uuid>.jpg`.
pub fn object_key(schema_type: &str, id: &str) -> String {
    format!("{schema_type}_{id}.jpg")
}

/// The key behind a stored `image_url` (Go: everything after the last `/`).
pub fn key_from_url(url: &str) -> &str {
    url.rsplit('/').next().unwrap_or(url)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn item_id_is_an_unsigned_32_bit_number() {
        assert_eq!(parse_item_id("42"), Some(42));
        assert_eq!(parse_item_id("4294967295"), Some(u32::MAX));
        for bad in ["", "abc", "+5", "-5", "4294967296", "1.5", " 1"] {
            assert_eq!(parse_item_id(bad), None, "{bad:?}");
        }
    }

    #[test]
    fn extension_is_case_insensitive_and_reported_lowercase() {
        for ok in ["a.jpg", "a.JPEG", "dir/a.PnG", "a.b.webp"] {
            assert!(validate_extension(ok).is_ok(), "{ok}");
        }
        let msg = |n| validate_extension(n).unwrap_err();
        let tail = ". Allowed: jpg, jpeg, png, webp";
        assert_eq!(
            msg("a.GIF"),
            format!("unsupported file extension: .gif{tail}")
        );
        assert_eq!(msg("noext"), format!("unsupported file extension: {tail}"));
        assert_eq!(
            msg("a.jpg/b"),
            format!("unsupported file extension: {tail}")
        );
    }

    #[test]
    fn size_limit_is_5_mib() {
        assert!(validate_size(MAX_BYTES).is_ok());
        assert_eq!(
            validate_size(MAX_BYTES + 1).unwrap_err(),
            "file too large: 5242881 bytes (max: 5242880 bytes)"
        );
    }

    #[test]
    fn content_is_sniffed_from_magic_bytes() {
        assert!(validate_content(b"\xFF\xD8\xFF\xE0rest").is_ok());
        assert!(validate_content(b"\x89PNG\r\n\x1a\nrest").is_ok());
        assert!(validate_content(b"RIFF\x00\x00\x00\x00WEBPVP8 ").is_ok());
        let msg = |d: &[u8]| validate_content(d).unwrap_err();
        let tail = ". Expected image/jpeg, image/png, or image/webp";
        assert_eq!(
            msg(b"hello world"),
            format!("invalid content type: text/plain; charset=utf-8{tail}")
        );
        assert_eq!(
            msg(b"GIF89a\x01"),
            format!("invalid content type: image/gif{tail}")
        );
        assert_eq!(
            msg(&[0, 1, 2]),
            format!("invalid content type: application/octet-stream{tail}")
        );
    }

    #[test]
    fn dimensions_are_100_to_8000() {
        assert!(validate_dimensions(100, 8000).is_ok());
        assert_eq!(
            validate_dimensions(90, 200).unwrap_err(),
            "image too small (90x200). Minimum dimensions: 100x100"
        );
        assert_eq!(
            validate_dimensions(8001, 200).unwrap_err(),
            "image too large (8001x200). Maximum dimensions: 8000x8000"
        );
    }

    #[test]
    fn fit_shrinks_the_long_side_to_1200_and_keeps_aspect() {
        assert_eq!(fit(1200, 1200), None);
        assert_eq!(fit(1000, 800), None);
        assert_eq!(fit(2400, 1200), Some((1200, 600)));
        assert_eq!(fit(1200, 2400), Some((600, 1200)));
        assert_eq!(fit(4000, 3000), Some((1200, 900)));
        assert_eq!(fit(1201, 1200), Some((1200, 1199))); // truncated, as imaging does
        assert_eq!(fit(8000, 100), Some((1200, 15)));
    }

    #[test]
    fn key_round_trips_through_the_url() {
        let key = object_key("cheese", "1b4e28ba-2fa1-11d2-883f-0016d3cca427");
        assert_eq!(key, "cheese_1b4e28ba-2fa1-11d2-883f-0016d3cca427.jpg");
        assert_eq!(
            key_from_url(&format!("http://localhost:9000/bucket/{key}")),
            key
        );
        assert_eq!(key_from_url("plain"), "plain");
    }
}
