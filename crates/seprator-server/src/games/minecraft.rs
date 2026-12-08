//! Minecraft Java Edition server-list status protocol (TCP).

use std::time::{Duration, Instant};

use serde_json::Value;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::time::timeout;

use seprator_core::MinecraftStatusResponse;

const MAX_PACKET_BYTES: usize = 1024 * 1024;
const QUERY_TIMEOUT: Duration = Duration::from_secs(3);

pub async fn query_status(host: &str, port: u16) -> Result<MinecraftStatusResponse, String> {
    let started = Instant::now();
    let mut stream = timeout(QUERY_TIMEOUT, TcpStream::connect((host, port)))
        .await
        .map_err(|_| "Minecraft status query timed out".to_string())?
        .map_err(|err| format!("Could not connect to the server allocation: {err}"))?;

    let mut handshake = Vec::with_capacity(host.len() + 16);
    write_varint(0, &mut handshake);
    write_varint(47, &mut handshake); // protocol 47 is accepted as a legacy status handshake
    write_string(host, &mut handshake)?;
    handshake.extend_from_slice(&port.to_be_bytes());
    write_varint(1, &mut handshake);
    let mut packet = Vec::with_capacity(handshake.len() + 5);
    write_varint(handshake.len() as i32, &mut packet);
    packet.extend_from_slice(&handshake);
    packet.extend_from_slice(&[1, 0]); // Status Request packet.

    timeout(QUERY_TIMEOUT, stream.write_all(&packet))
        .await
        .map_err(|_| "Minecraft status query timed out while sending handshake".to_string())?
        .map_err(|err| format!("Could not send Minecraft status request: {err}"))?;

    let length = timeout(QUERY_TIMEOUT, read_varint(&mut stream))
        .await
        .map_err(|_| "Minecraft status response timed out".to_string())??;
    let length = usize::try_from(length)
        .map_err(|_| "Minecraft returned an invalid response length".to_string())?;
    if length == 0 || length > MAX_PACKET_BYTES {
        return Err("Minecraft returned a response outside the allowed size".to_string());
    }
    let mut response = vec![0; length];
    timeout(QUERY_TIMEOUT, stream.read_exact(&mut response))
        .await
        .map_err(|_| "Minecraft status response timed out".to_string())?
        .map_err(|err| format!("Could not read Minecraft status response: {err}"))?;

    let mut cursor = 0;
    if read_varint_from_slice(&response, &mut cursor)? != 0 {
        return Err("Minecraft returned an unexpected status packet".to_string());
    }
    let json_len = usize::try_from(read_varint_from_slice(&response, &mut cursor)?)
        .map_err(|_| "Minecraft returned an invalid JSON length".to_string())?;
    let json_end = cursor
        .checked_add(json_len)
        .ok_or_else(|| "Minecraft response length overflow".to_string())?;
    let json = response
        .get(cursor..json_end)
        .ok_or_else(|| "Minecraft returned a truncated status packet".to_string())?;
    let status: Value = serde_json::from_slice(json)
        .map_err(|err| format!("Minecraft returned invalid status JSON: {err}"))?;
    let players = status.get("players");

    Ok(MinecraftStatusResponse {
        players_online: players
            .and_then(|value| value.get("online"))
            .and_then(Value::as_u64)
            .unwrap_or(0)
            .min(u32::MAX as u64) as u32,
        players_max: players
            .and_then(|value| value.get("max"))
            .and_then(Value::as_u64)
            .unwrap_or(0)
            .min(u32::MAX as u64) as u32,
        version: status
            .get("version")
            .and_then(|value| value.get("name"))
            .and_then(Value::as_str)
            .unwrap_or("Unknown")
            .chars()
            .take(128)
            .collect(),
        motd: status
            .get("description")
            .map(component_text)
            .unwrap_or_default()
            .chars()
            .take(256)
            .collect(),
        latency_ms: started.elapsed().as_millis().min(u64::MAX as u128) as u64,
    })
}

fn write_string(value: &str, output: &mut Vec<u8>) -> Result<(), String> {
    let bytes = value.as_bytes();
    if bytes.len() > 255 {
        return Err("Allocation hostname is too long for a Minecraft status request".into());
    }
    write_varint(bytes.len() as i32, output);
    output.extend_from_slice(bytes);
    Ok(())
}

fn write_varint(mut value: i32, output: &mut Vec<u8>) {
    loop {
        if value & !0x7f == 0 {
            output.push(value as u8);
            return;
        }
        output.push(((value & 0x7f) | 0x80) as u8);
        value = ((value as u32) >> 7) as i32;
    }
}

async fn read_varint(stream: &mut TcpStream) -> Result<i32, String> {
    let mut value = 0_u32;
    for index in 0..5 {
        let byte = stream
            .read_u8()
            .await
            .map_err(|err| format!("Could not read Minecraft packet length: {err}"))?;
        value |= u32::from(byte & 0x7f) << (7 * index);
        if byte & 0x80 == 0 {
            return Ok(value as i32);
        }
    }
    Err("Minecraft returned an invalid VarInt".to_string())
}

fn read_varint_from_slice(bytes: &[u8], cursor: &mut usize) -> Result<i32, String> {
    let mut value = 0_u32;
    for index in 0..5 {
        let byte = *bytes
            .get(*cursor)
            .ok_or_else(|| "Minecraft returned a truncated VarInt".to_string())?;
        *cursor += 1;
        value |= u32::from(byte & 0x7f) << (7 * index);
        if byte & 0x80 == 0 {
            return Ok(value as i32);
        }
    }
    Err("Minecraft returned an invalid VarInt".to_string())
}

fn component_text(value: &Value) -> String {
    match value {
        Value::String(text) => text.clone(),
        Value::Array(items) => items
            .iter()
            .map(component_text)
            .collect::<Vec<_>>()
            .join(""),
        Value::Object(object) => {
            let own = object
                .get("text")
                .and_then(Value::as_str)
                .or_else(|| object.get("translate").and_then(Value::as_str))
                .unwrap_or_default();
            let extra = object.get("extra").map(component_text).unwrap_or_default();
            format!("{own}{extra}")
        }
        _ => String::new(),
    }
}
