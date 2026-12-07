# Seprator

> **Author:** UNTILGAMER (UG88)  
> **Version:** `1.0.0`

**Seprator** is a clean-room, 100% original Rust + React/Vite platform for **Pterodactyl Panel v1**, **Pterodactyl Panel v2**, and **Pelican Panel**. It provides a unified theming engine (`--seprator-*` design tokens), modular addon registry, native v1/v2 compatibility adapters, high-throughput telemetry/media sidecar (`sepratord`), and a single static CLI/lifecycle manager (`seprator`).

## Architecture Overview

- **`crates/seprator-core`** — Shared domain types, `--seprator-*` CSS token compiler, WCAG contrast validator, 61-addon registry, and 17-locale i18n validator.
- **`crates/seprator-compat`** — Auto-detection and adapters for Pterodactyl v1 (Blade + ServiceProvider + AdminLTE token bridge) and Pterodactyl v2 / Pelican (native `themes/seprator/` + `extensions/seprator/`).
- **`crates/seprator-cli`** — Static `seprator` CLI (`doctor`, `install`, `update`, `rollback`, `watch`, `theme`, `build`, `version`).
- **`crates/seprator-server`** — Async `axum`/`tokio` sidecar (`sepratord`) for theme SSR, immutable media serving, live SSE telemetry, and addon APIs.
- **`crates/seprator-wasm`** — Browser WASM module for real-time theme compilation and contrast validation.
- **`frontend/`** — Clean-room React + Vite + Tailwind + TypeScript SPA.
- **`assets/`** — Original Seprator SVG brand assets.

## Documentation

- [01-hyper-backend-analysis.md](docs/01-hyper-backend-analysis.md)
- [02-ui-features-inventory.md](docs/02-ui-features-inventory.md)
- [03-seprator-architecture.md](docs/03-seprator-architecture.md)
- [04-branding-and-assets.md](docs/04-branding-and-assets.md)

## Quick Start

```bash
# Check workspace & run tests
cargo test --workspace

# Build the frontend
cd frontend && pnpm install && pnpm build
```
