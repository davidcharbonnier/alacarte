# syntax=docker/dockerfile:1

# Build context is the repo root (Cargo workspace): docker build -f apps/api/Dockerfile .
FROM lukemathwalker/cargo-chef:latest-rust-1.100.0 AS chef
WORKDIR /app

FROM chef AS planner
COPY Cargo.toml Cargo.lock ./
COPY apps/api apps/api
# include_str! in the schema rules reads these
COPY packages/tokens/icons.json packages/tokens/type-colors.json packages/tokens/
RUN cargo chef prepare --recipe-path recipe.json

FROM chef AS builder
COPY --from=planner /app/recipe.json recipe.json
# Dependencies only: cached until Cargo.toml/Cargo.lock change
RUN cargo chef cook --release --recipe-path recipe.json
COPY Cargo.toml Cargo.lock ./
COPY apps/api apps/api
COPY packages/tokens/icons.json packages/tokens/type-colors.json packages/tokens/
RUN cargo build --release --locked --bin api

FROM gcr.io/distroless/cc-debian13:nonroot
COPY --from=builder /app/target/release/api /api
EXPOSE 8080
ENTRYPOINT ["/api"]
