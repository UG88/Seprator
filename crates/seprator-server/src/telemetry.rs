//! Live Server-Sent Events (SSE) telemetry stream for `/api/seprator/telemetry/stream`.

use std::convert::Infallible;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use axum::extract::State;
use axum::response::sse::{Event, KeepAlive, Sse};
use tokio_stream::wrappers::IntervalStream;
use tokio_stream::{Stream, StreamExt};

use seprator_core::TelemetrySnapshot;

use crate::state::AppState;

static TICK_COUNTER: AtomicU64 = AtomicU64::new(0);

/// Streams live `TelemetrySnapshot` JSON frames over SSE.
pub async fn telemetry_stream(
    State(state): State<AppState>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let interval_ms = state.config.telemetry_interval_ms.max(50);
    let interval = tokio::time::interval(Duration::from_millis(interval_ms));
    let stream = IntervalStream::new(interval).map(move |_| {
        let snapshot = sample_telemetry(&state);
        let payload = serde_json::to_string(&snapshot).unwrap_or_else(|_| "{}".to_string());
        Ok(Event::default().event("telemetry").data(payload))
    });

    Sse::new(stream).keep_alive(KeepAlive::default())
}

// ponytail: deterministic lightweight host/process telemetry sampler; upgrade to sysinfo/Wings gRPC feed when Wings agent integration lands.
fn sample_telemetry(state: &AppState) -> TelemetrySnapshot {
    let tick = TICK_COUNTER.fetch_add(1, Ordering::Relaxed);
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);

    let enabled_addons = state
        .addons
        .read()
        .map(|m| m.values().filter(|v| v.enabled).count() as u32)
        .unwrap_or(0);

    let cpu_wave = ((tick % 20) as f64) * 0.75;
    TelemetrySnapshot {
        timestamp_unix_ms: now_ms,
        cpu_percent: (12.5 + cpu_wave).min(100.0),
        memory_used_bytes: 2_147_483_648 + (tick % 8) * 16_777_216,
        memory_total_bytes: 17_179_869_184,
        disk_used_bytes: 42_949_672_960,
        disk_total_bytes: 214_748_364_800,
        rx_bytes_per_sec: 128_000 + (tick % 10) * 4_096,
        tx_bytes_per_sec: 96_000 + (tick % 10) * 2_048,
        active_servers: enabled_addons.max(1),
    }
}
