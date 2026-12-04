use std::env;

use api::{AppState, config::Config, cors, router};
use sqlx::postgres::PgPoolOptions;
use tokio::{net::TcpListener, signal};
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .json()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();

    let config = Config::from_env()?;
    let pool = PgPoolOptions::new().connect(&config.database_url).await?;
    sqlx::migrate!().run(&pool).await?;

    let state = AppState::new(pool, &config)?;
    state.images.check().await?;

    let listener = TcpListener::bind(("0.0.0.0", config.port)).await?;
    tracing::info!(port = config.port, "listening");
    axum::serve(
        listener,
        router(state).layer(cors::layer(env::var("ALLOWED_ORIGINS").ok().as_deref())),
    )
    .with_graceful_shutdown(shutdown())
    .await?;
    Ok(())
}

// Cloud Run sends SIGTERM on scale-down/deploy.
async fn shutdown() {
    let ctrl_c = async { signal::ctrl_c().await.expect("ctrl_c handler") };
    let term = async {
        signal::unix::signal(signal::unix::SignalKind::terminate())
            .expect("SIGTERM handler")
            .recv()
            .await;
    };
    tokio::select! { _ = ctrl_c => {}, _ = term => {} }
}
