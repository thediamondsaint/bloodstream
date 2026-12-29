use std::{time::Duration, vec::Vec};

use bloodstream_core::{
    message_conversation_key, parse_irc_line, privmsg_line, registration_lines, validate_channel,
    validate_connection,
};
use native_tls::TlsConnector as NativeTlsConnector;
use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt, WriteHalf},
    net::TcpStream,
    sync::Mutex,
    time::timeout,
};
use tokio_native_tls::{TlsConnector, TlsStream};

type IrcWriter = std::sync::Arc<Mutex<WriteHalf<TlsStream<TcpStream>>>>;

#[derive(Default)]
struct IrcState {
    session: Mutex<Option<Session>>,
}

struct Session {
    writer: IrcWriter,
    reader: tauri::async_runtime::JoinHandle<()>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct IrcEvent {
    kind: String,
    server: String,
    nickname: Option<String>,
    channel: Option<String>,
    nick: Option<String>,
    text: Option<String>,
    topic: Option<String>,
    nicks: Option<Vec<String>>,
    detail: Option<String>,
}

impl IrcEvent {
    fn new(kind: &str, server: &str) -> Self {
        Self {
            kind: kind.into(),
            server: server.into(),
            nickname: None,
            channel: None,
            nick: None,
            text: None,
            topic: None,
            nicks: None,
            detail: None,
        }
    }
}

fn emit(app: &AppHandle, event: IrcEvent) {
    let _ = app.emit("irc-event", event);
}

#[tauri::command]
async fn connect_irc(
    app: AppHandle,
    state: State<'_, IrcState>,
    host: String,
    port: u16,
    nickname: String,
    server_password: Option<String>,
) -> Result<(), String> {
    validate_connection(&host, port, true, &nickname).map_err(|e| e.to_string())?;
    let mut active = state.session.lock().await;
    if active.is_some() {
        return Err("Already connected. Disconnect before switching servers.".into());
    }

    let server = format!("{host}:{port}");
    let mut connecting = IrcEvent::new("connecting", &server);
    connecting.nickname = Some(nickname.clone());
    emit(&app, connecting);

    let tcp = timeout(
        Duration::from_secs(12),
        TcpStream::connect((host.as_str(), port)),
    )
    .await
    .map_err(|_| "Connection timed out".to_string())?
    .map_err(|e| format!("Could not reach {server}: {e}"))?;
    let connector = NativeTlsConnector::new().map_err(|e| format!("TLS setup failed: {e}"))?;
    let tls = TlsConnector::from(connector)
        .connect(&host, tcp)
        .await
        .map_err(|e| format!("Verified TLS handshake failed for {host}: {e}"))?;
    let mut registering = IrcEvent::new("registering", &server);
    registering.nickname = Some(nickname.clone());
    emit(&app, registering);

    let (reader, writer) = tokio::io::split(tls);
    let writer = std::sync::Arc::new(Mutex::new(writer));
    for line in registration_lines(&nickname, &nickname, "Bloodstream user", server_password)
        .map_err(|e| e.to_string())?
    {
        let mut stream = writer.lock().await;
        stream
            .write_all(line.as_bytes())
            .await
            .map_err(|e| format!("Could not register with {server}: {e}"))?;
        stream.flush().await.map_err(|e| e.to_string())?;
    }

    let reader_app = app.clone();
    let reader_writer = std::sync::Arc::clone(&writer);
    let reader_server = server.clone();
    let reader_nickname = nickname.clone();
    let reader_task = tauri::async_runtime::spawn(async move {
        read_server(
            reader,
            reader_writer,
            reader_app,
            reader_server,
            reader_nickname,
        )
        .await;
    });
    *active = Some(Session {
        writer,
        reader: reader_task,
    });
    Ok(())
}

#[tauri::command]
async fn join_channel(state: State<'_, IrcState>, channel: String) -> Result<(), String> {
    validate_channel(&channel).map_err(|e| e.to_string())?;
    let active = state.session.lock().await;
    let session = active.as_ref().ok_or("Not connected to an IRC server")?;
    write_irc(&session.writer, &format!("JOIN {channel}\r\n")).await
}

#[tauri::command]
async fn part_channel(
    state: State<'_, IrcState>,
    channel: String,
    reason: Option<String>,
) -> Result<(), String> {
    validate_channel(&channel).map_err(|e| e.to_string())?;
    if reason
        .as_deref()
        .is_some_and(|s| s.contains(['\r', '\n', '\0']) || s.len() > 200)
    {
        return Err("Part reason contains invalid characters or is too long".into());
    }
    let active = state.session.lock().await;
    let session = active.as_ref().ok_or("Not connected to an IRC server")?;
    let line = match reason.filter(|s| !s.is_empty()) {
        Some(reason) => format!("PART {channel} :{reason}\r\n"),
        None => format!("PART {channel}\r\n"),
    };
    write_irc(&session.writer, &line).await
}

#[tauri::command]
async fn send_message(
    state: State<'_, IrcState>,
    channel: String,
    text: String,
) -> Result<(), String> {
    let line = privmsg_line(&channel, &text).map_err(|e| e.to_string())?;
    let active = state.session.lock().await;
    let session = active.as_ref().ok_or("Not connected to an IRC server")?;
    write_irc(&session.writer, &line).await
}

#[tauri::command]
async fn disconnect_irc(app: AppHandle, state: State<'_, IrcState>) -> Result<(), String> {
    let session = state.session.lock().await.take();
    let Some(session) = session else {
        return Ok(());
    };
    {
        let mut writer = session.writer.lock().await;
        let _ = writer.write_all(b"QUIT :Leaving Bloodstream\r\n").await;
        let _ = writer.flush().await;
        let _ = writer.shutdown().await;
    }
    if timeout(Duration::from_secs(2), session.reader)
        .await
        .is_err()
    {
        let mut disconnected = IrcEvent::new("disconnected", "");
        disconnected.detail = Some("Disconnected by user".into());
        emit(&app, disconnected);
    }
    Ok(())
}

async fn write_irc(writer: &IrcWriter, line: &str) -> Result<(), String> {
    if line.len() > 512
        || !line.ends_with("\r\n")
        || line[..line.len().saturating_sub(2)].contains(['\r', '\n', '\0'])
    {
        return Err("Refusing an invalid or oversized IRC line".into());
    }
    let mut stream = writer.lock().await;
    stream
        .write_all(line.as_bytes())
        .await
        .map_err(|e| format!("IRC write failed: {e}"))?;
    stream
        .flush()
        .await
        .map_err(|e| format!("IRC flush failed: {e}"))
}

async fn read_server<R>(
    mut reader: R,
    writer: IrcWriter,
    app: AppHandle,
    server: String,
    nickname: String,
) where
    R: tokio::io::AsyncRead + Unpin,
{
    let mut chunk = [0u8; 4096];
    let mut line = Vec::with_capacity(512);
    let mut too_long = false;
    let mut reason = "Server closed the connection".to_string();
    loop {
        let count = match reader.read(&mut chunk).await {
            Ok(0) => break,
            Ok(count) => count,
            Err(e) => {
                reason = format!("IRC read failed: {e}");
                break;
            }
        };
        for &byte in &chunk[..count] {
            if byte == b'\n' {
                if too_long {
                    let mut event = IrcEvent::new("error", &server);
                    event.detail = Some("Dropped an overlong IRC line".into());
                    emit(&app, event);
                } else {
                    let decoded = String::from_utf8_lossy(&line);
                    let raw = decoded.trim_end_matches('\r');
                    if let Ok(message) = parse_irc_line(raw) {
                        handle_message(&message, &writer, &app, &server, &nickname).await;
                    }
                }
                line.clear();
                too_long = false;
            } else if !too_long {
                if line.len() >= 511 {
                    line.clear();
                    too_long = true;
                } else {
                    line.push(byte);
                }
            }
        }
    }
    let mut event = IrcEvent::new("disconnected", &server);
    event.nickname = Some(nickname);
    event.detail = Some(reason);
    emit(&app, event);
}

async fn handle_message(
    message: &bloodstream_core::IrcMessage,
    writer: &IrcWriter,
    app: &AppHandle,
    server: &str,
    nickname: &str,
) {
    match message.command.as_str() {
        "PING" => {
            if let Some(token) = message.params.last() {
                let _ = write_irc(writer, &format!("PONG :{token}\r\n")).await;
            }
        }
        "001" => {
            let mut event = IrcEvent::new("connected", server);
            event.nickname = Some(nickname.into());
            emit(app, event);
        }
        "433" => {
            emit(app, nickname_rejection(server));
        }
        "PRIVMSG" | "NOTICE" if message.params.len() >= 2 => {
            let mut event = IrcEvent::new(
                if message.command == "NOTICE" {
                    "notice"
                } else {
                    "message"
                },
                server,
            );
            event.channel = if message.command == "PRIVMSG" {
                message_conversation_key(&message.params[0], message.nick())
            } else if message.params[0].starts_with(['#', '&']) {
                Some(message.params[0].clone())
            } else {
                None
            };
            event.nick = message.nick().map(str::to_owned);
            event.text = Some(message.params[1].clone());
            emit(app, event);
        }
        "JOIN" if !message.params.is_empty() => {
            let mut event = IrcEvent::new("joined", server);
            event.channel = Some(message.params[0].clone());
            event.nick = message.nick().map(str::to_owned);
            emit(app, event);
        }
        "PART" if !message.params.is_empty() => {
            let mut event = IrcEvent::new("parted", server);
            event.channel = Some(message.params[0].clone());
            event.nick = message.nick().map(str::to_owned);
            emit(app, event);
        }
        "332" if message.params.len() >= 3 => {
            let mut event = IrcEvent::new("topic", server);
            event.channel = Some(message.params[1].clone());
            event.topic = Some(message.params[2].clone());
            emit(app, event);
        }
        "353" if message.params.len() >= 4 => {
            let names = message.params[3]
                .split_ascii_whitespace()
                .map(|name| {
                    name.trim_start_matches(['~', '&', '@', '%', '+'])
                        .to_owned()
                })
                .collect();
            let mut event = IrcEvent::new("names", server);
            event.channel = Some(message.params[2].clone());
            event.nicks = Some(names);
            emit(app, event);
        }
        "ERROR" => {
            let mut event = IrcEvent::new("error", server);
            event.detail = message.params.last().cloned();
            emit(app, event);
        }
        _ => {
            if let Some(event) = numeric_error_event(server, message) {
                emit(app, event);
            }
        }
    }
}

fn nickname_rejection(server: &str) -> IrcEvent {
    let mut event = IrcEvent::new("rejected", server);
    event.detail = Some("That nickname is already in use. Choose another and reconnect.".into());
    event
}

fn numeric_error_event(server: &str, message: &bloodstream_core::IrcMessage) -> Option<IrcEvent> {
    let code = message.command.parse::<u16>().ok()?;
    if !(400..=599).contains(&code) {
        return None;
    }
    let mut event = IrcEvent::new("error", server);
    event.channel = message
        .params
        .iter()
        .skip(1)
        .take(message.params.len().saturating_sub(2))
        .find(|param| validate_channel(param).is_ok())
        .cloned();
    let reason = message
        .params
        .last()
        .filter(|reason| !reason.is_empty())
        .map(String::as_str)
        .unwrap_or("The server rejected the request.");
    event.detail = Some(format!("IRC {code}: {reason}"));
    Some(event)
}

fn main() {
    tauri::Builder::default()
        .manage(IrcState::default())
        .invoke_handler(tauri::generate_handler![
            connect_irc,
            join_channel,
            part_channel,
            send_message,
            disconnect_irc
        ])
        .run(tauri::generate_context!())
        .expect("Bloodstream desktop runtime failed");
}

#[cfg(test)]
mod tests {
    use super::{nickname_rejection, numeric_error_event};
    use bloodstream_core::parse_irc_line;

    #[test]
    fn nickname_conflict_is_a_terminal_rejection_event() {
        let event = nickname_rejection("irc.example.net:6697");
        assert_eq!(event.kind, "rejected");
        assert_eq!(event.server, "irc.example.net:6697");
        assert!(
            event
                .detail
                .as_deref()
                .is_some_and(|detail| detail.contains("already in use"))
        );
    }

    #[test]
    fn server_join_rejections_surface_the_channel_and_reason() {
        let message =
            parse_irc_line(":irc.example.net 475 Saint #private :Cannot join channel (+k)")
                .unwrap();
        let event = numeric_error_event("irc.example.net:6697", &message).unwrap();
        assert_eq!(event.kind, "error");
        assert_eq!(event.channel.as_deref(), Some("#private"));
        assert_eq!(
            event.detail.as_deref(),
            Some("IRC 475: Cannot join channel (+k)")
        );
    }

    #[test]
    fn ordinary_server_numerics_are_not_errors() {
        let message = parse_irc_line(":irc.example.net 353 Saint = #private :Saint mira").unwrap();
        assert!(numeric_error_event("irc.example.net:6697", &message).is_none());
    }
}
