//! Live host telemetry over Server-Sent Events.

use std::convert::Infallible;
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use axum::extract::State;
use axum::response::sse::{Event, KeepAlive, Sse};
use tokio_stream::wrappers::IntervalStream;
use tokio_stream::{Stream, StreamExt};

use seprator_core::TelemetrySnapshot;

use crate::state::AppState;

#[derive(Clone, Copy)]
struct HostCounters {
    cpu_total: u64,
    cpu_idle: u64,
    rx_bytes: u64,
    tx_bytes: u64,
    sampled_at: Instant,
}

static PREVIOUS: Mutex<Option<HostCounters>> = Mutex::new(None);

/// Streams measured node CPU, memory, disk, and network telemetry.
pub async fn telemetry_stream(
    State(state): State<AppState>,
) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    let interval_ms = state.config.telemetry_interval_ms.clamp(250, 60_000);
    let interval = tokio::time::interval(Duration::from_millis(interval_ms));
    let stream = IntervalStream::new(interval).map(move |_| {
        let snapshot = sample_telemetry();
        let payload = serde_json::to_string(&snapshot).unwrap_or_else(|_| "{}".to_string());
        Ok(Event::default().event("telemetry").data(payload))
    });

    Sse::new(stream).keep_alive(KeepAlive::default())
}

fn sample_telemetry() -> TelemetrySnapshot {
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or(0);

    #[cfg(target_os = "linux")]
    let (cpu_total, cpu_idle, rx_bytes, tx_bytes) = linux_counters().unwrap_or_default();
    #[cfg(not(target_os = "linux"))]
    let (cpu_total, cpu_idle, rx_bytes, tx_bytes): (u64, u64, u64, u64) = (0, 0, 0, 0);

    let now = Instant::now();
    let (cpu_percent, rx_bytes_per_sec, tx_bytes_per_sec) = PREVIOUS
        .lock()
        .map(|mut previous| {
            let rates = previous.map_or((0.0, 0, 0), |old| {
                let elapsed = now.duration_since(old.sampled_at).as_secs_f64().max(0.001);
                let total_delta = cpu_total.saturating_sub(old.cpu_total);
                let idle_delta = cpu_idle.saturating_sub(old.cpu_idle);
                let cpu = if total_delta == 0 {
                    0.0
                } else {
                    (total_delta.saturating_sub(idle_delta) as f64 / total_delta as f64 * 100.0)
                        .clamp(0.0, 100.0)
                };
                (
                    cpu,
                    (rx_bytes.saturating_sub(old.rx_bytes) as f64 / elapsed) as u64,
                    (tx_bytes.saturating_sub(old.tx_bytes) as f64 / elapsed) as u64,
                )
            });
            *previous = Some(HostCounters {
                cpu_total,
                cpu_idle,
                rx_bytes,
                tx_bytes,
                sampled_at: now,
            });
            rates
        })
        .unwrap_or((0.0, 0, 0));

    let (memory_used_bytes, memory_total_bytes) = host_memory().unwrap_or((0, 0));
    let (disk_used_bytes, disk_total_bytes) = root_filesystem_usage().unwrap_or((0, 0));

    TelemetrySnapshot {
        timestamp_unix_ms: now_ms,
        cpu_percent,
        memory_used_bytes,
        memory_total_bytes,
        disk_used_bytes,
        disk_total_bytes,
        rx_bytes_per_sec,
        tx_bytes_per_sec,
        // The node sidecar cannot infer the number of active containers from host counters.
        // Zero means unavailable until a Wings node API is configured.
        active_servers: 0,
    }
}

#[cfg(target_os = "linux")]
fn linux_counters() -> Option<(u64, u64, u64, u64)> {
    let cpu = std::fs::read_to_string("/proc/stat").ok()?;
    let values: Vec<u64> = cpu
        .lines()
        .next()?
        .split_whitespace()
        .skip(1)
        .filter_map(|v| v.parse().ok())
        .collect();
    if values.len() < 4 {
        return None;
    }
    let total = values.iter().copied().sum();
    let idle = values[3].saturating_add(values.get(4).copied().unwrap_or(0));

    let network = std::fs::read_to_string("/proc/net/dev").ok()?;
    let (rx, tx) = network
        .lines()
        .skip(2)
        .filter_map(|line| {
            let (iface, counters) = line.split_once(':')?;
            if iface.trim() == "lo" {
                return None;
            }
            let fields: Vec<u64> = counters
                .split_whitespace()
                .filter_map(|v| v.parse().ok())
                .collect();
            (fields.len() >= 9).then_some((fields[0], fields[8]))
        })
        .fold((0_u64, 0_u64), |(rx_sum, tx_sum), (rx, tx)| {
            (rx_sum.saturating_add(rx), tx_sum.saturating_add(tx))
        });
    Some((total, idle, rx, tx))
}

#[cfg(target_os = "linux")]
fn host_memory() -> Option<(u64, u64)> {
    let contents = std::fs::read_to_string("/proc/meminfo").ok()?;
    let mut total_kb = None;
    let mut available_kb = None;
    for line in contents.lines() {
        let mut fields = line.split_whitespace();
        match fields.next()? {
            "MemTotal:" => total_kb = fields.next()?.parse::<u64>().ok(),
            "MemAvailable:" => available_kb = fields.next()?.parse::<u64>().ok(),
            _ => {}
        }
    }
    let total = total_kb?.saturating_mul(1024);
    let available = available_kb?.saturating_mul(1024).min(total);
    Some((total.saturating_sub(available), total))
}

#[cfg(windows)]
fn host_memory() -> Option<(u64, u64)> {
    use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    let mut status = MEMORYSTATUSEX::default();
    status.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
    // The OS fills this initialized structure when its declared size matches.
    if unsafe { GlobalMemoryStatusEx(&mut status) } == 0 {
        return None;
    }
    Some((
        status.ullTotalPhys.saturating_sub(status.ullAvailPhys),
        status.ullTotalPhys,
    ))
}

#[cfg(not(any(target_os = "linux", windows)))]
fn host_memory() -> Option<(u64, u64)> {
    None
}

#[cfg(unix)]
fn root_filesystem_usage() -> Option<(u64, u64)> {
    use std::ffi::CString;
    let path = CString::new("/").ok()?;
    // SAFETY: `statvfs` receives a valid NUL terminated path and a writable initialized struct.
    unsafe {
        let mut info: libc::statvfs = std::mem::zeroed();
        if libc::statvfs(path.as_ptr(), &mut info) != 0 {
            return None;
        }
        let block_size = if info.f_frsize > 0 {
            info.f_frsize as u64
        } else {
            info.f_bsize as u64
        };
        let total = (info.f_blocks as u64).saturating_mul(block_size);
        let free = (info.f_bavail as u64).saturating_mul(block_size).min(total);
        Some((total.saturating_sub(free), total))
    }
}

#[cfg(not(unix))]
fn root_filesystem_usage() -> Option<(u64, u64)> {
    None
}
