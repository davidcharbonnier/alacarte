use std::{fs, path::PathBuf};

use api::ApiDoc;
use utoipa::OpenApi;

// Writes the committed spec; optional first argument overrides the output path.
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let path = std::env::args_os()
        .nth(1)
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../packages/api-client/openapi.json")
        });
    fs::write(path, ApiDoc::openapi().to_pretty_json()? + "\n")?;
    Ok(())
}
