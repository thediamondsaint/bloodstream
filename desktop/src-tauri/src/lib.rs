use std::fmt;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct IrcMessage {
    pub prefix: Option<String>,
    pub command: String,
    pub params: Vec<String>,
}

impl IrcMessage {
    pub fn nick(&self) -> Option<&str> {
        let prefix = self.prefix.as_deref()?;
        let end = prefix.find(['!', '@']).unwrap_or(prefix.len());
        Some(&prefix[..end])
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ProtocolError {
    EmptyLine,
    InvalidLine,
    InvalidServer,
    InvalidCredentials,
    InvalidNickname,
    InvalidChannel,
    InvalidMessage,
    LineTooLong,
}

impl fmt::Display for ProtocolError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            Self::EmptyLine => "IRC line is empty",
            Self::InvalidLine => "IRC line is malformed",
            Self::InvalidServer => "server address or port is invalid",
            Self::InvalidCredentials => "credential contains invalid characters or is too long",
            Self::InvalidNickname => "nickname contains invalid characters or length",
            Self::InvalidChannel => "channel name is invalid",
            Self::InvalidMessage => "message is empty or contains line-breaking characters",
            Self::LineTooLong => "IRC line exceeds the 512-byte wire limit",
        })
    }
}

impl std::error::Error for ProtocolError {}

pub fn validate_connection(
    host: &str,
    port: u16,
    tls: bool,
    nickname: &str,
) -> Result<(), ProtocolError> {
    if host.is_empty()
        || host.len() > 253
        || port == 0
        || !tls
        || !host
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b':'))
    {
        return Err(ProtocolError::InvalidServer);
    }
    validate_nickname(nickname)
}

pub fn registration_lines(
    nickname: &str,
    username: &str,
    real_name: &str,
    server_password: Option<String>,
) -> Result<Vec<String>, ProtocolError> {
    validate_nickname(nickname)?;
    if username.is_empty()
        || username.len() > 32
        || username
            .bytes()
            .any(|b| b <= b' ' || b == b':' || b == 0x7f)
        || real_name.is_empty()
        || real_name.len() > 128
        || real_name.contains(['\r', '\n', '\0'])
    {
        return Err(ProtocolError::InvalidCredentials);
    }
    let mut lines = Vec::with_capacity(3);
    if let Some(password) = server_password {
        if password.is_empty() || password.len() > 256 || password.contains(['\r', '\n', '\0']) {
            return Err(ProtocolError::InvalidCredentials);
        }
        lines.push(format!("PASS :{password}\r\n"));
    }
    lines.push(format!("NICK {nickname}\r\n"));
    lines.push(format!("USER {username} 0 * :{real_name}\r\n"));
    if lines.iter().any(|line| line.len() > 512) {
        return Err(ProtocolError::LineTooLong);
    }
    Ok(lines)
}

pub fn parse_irc_line(input: &str) -> Result<IrcMessage, ProtocolError> {
    let line = input.trim_end_matches(['\r', '\n']);
    if line.is_empty() {
        return Err(ProtocolError::EmptyLine);
    }
    if line.contains(['\r', '\n', '\0']) {
        return Err(ProtocolError::InvalidLine);
    }
    if line.len() > 510 {
        return Err(ProtocolError::LineTooLong);
    }

    let mut rest = line;
    let prefix = if let Some(after_colon) = rest.strip_prefix(':') {
        let (prefix, tail) = after_colon
            .split_once(' ')
            .ok_or(ProtocolError::InvalidLine)?;
        if prefix.is_empty() {
            return Err(ProtocolError::InvalidLine);
        }
        rest = tail.trim_start_matches(' ');
        Some(prefix.to_owned())
    } else {
        None
    };

    let split = rest.find(' ').unwrap_or(rest.len());
    let command = &rest[..split];
    if command.is_empty() || !command.bytes().all(|b| b.is_ascii_alphanumeric()) {
        return Err(ProtocolError::InvalidLine);
    }
    rest = rest[split..].trim_start_matches(' ');

    let mut params = Vec::new();
    while !rest.is_empty() && params.len() < 15 {
        if let Some(trailing) = rest.strip_prefix(':') {
            params.push(trailing.to_owned());
            rest = "";
        } else {
            let split = rest.find(' ').unwrap_or(rest.len());
            params.push(rest[..split].to_owned());
            rest = rest[split..].trim_start_matches(' ');
        }
    }
    if !rest.is_empty() {
        return Err(ProtocolError::InvalidLine);
    }

    Ok(IrcMessage {
        prefix,
        command: command.to_ascii_uppercase(),
        params,
    })
}

pub fn validate_nickname(nick: &str) -> Result<(), ProtocolError> {
    let mut bytes = nick.bytes();
    let Some(first) = bytes.next() else {
        return Err(ProtocolError::InvalidNickname);
    };
    let valid_first = first.is_ascii_alphabetic() || b"[]\\`_^{}|".contains(&first);
    if !valid_first
        || nick.len() > 30
        || !bytes.all(|b| b.is_ascii_alphanumeric() || b"[]\\`_^{}|-".contains(&b))
    {
        return Err(ProtocolError::InvalidNickname);
    }
    Ok(())
}

pub fn validate_channel(channel: &str) -> Result<(), ProtocolError> {
    if channel.len() < 2
        || channel.len() > 200
        || !matches!(channel.as_bytes()[0], b'#' | b'&')
        || channel
            .bytes()
            .any(|b| b <= b' ' || b == b',' || b == b':' || b == 0x7f)
    {
        return Err(ProtocolError::InvalidChannel);
    }
    Ok(())
}

pub fn validate_target(target: &str) -> Result<(), ProtocolError> {
    if target.starts_with(['#', '&']) {
        validate_channel(target)
    } else {
        validate_nickname(target)
    }
}

pub fn message_conversation_key(target: &str, sender: Option<&str>) -> Option<String> {
    if target.starts_with(['#', '&']) {
        return validate_channel(target).ok().map(|_| target.to_owned());
    }
    let sender = sender?;
    validate_nickname(sender).ok()?;
    Some(format!("@{sender}"))
}

pub fn privmsg_line(channel: &str, text: &str) -> Result<String, ProtocolError> {
    validate_target(channel)?;
    if text.is_empty() || text.contains(['\r', '\n', '\0']) {
        return Err(ProtocolError::InvalidMessage);
    }
    let line = format!("PRIVMSG {channel} :{text}\r\n");
    if line.len() > 512 {
        return Err(ProtocolError::LineTooLong);
    }
    Ok(line)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_server_ping_and_preserves_trailing_token() {
        let msg = parse_irc_line("PING :server-token").unwrap();
        assert_eq!(msg.command, "PING");
        assert_eq!(msg.params, ["server-token"]);
    }

    #[test]
    fn parses_privmsg_prefix_target_and_text() {
        let msg = parse_irc_line(":mira!u@host PRIVMSG #dev :hello there").unwrap();
        assert_eq!(msg.nick(), Some("mira"));
        assert_eq!(msg.command, "PRIVMSG");
        assert_eq!(msg.params, ["#dev", "hello there"]);
    }

    #[test]
    fn validates_nickname_without_allowing_command_injection() {
        assert!(validate_nickname("Saint_2").is_ok());
        assert!(validate_nickname("bad nick").is_err());
        assert!(validate_nickname("bad\r\nQUIT").is_err());
    }

    #[test]
    fn validates_channel_and_builds_bounded_privmsg() {
        assert!(validate_channel("#bloodstream").is_ok());
        assert!(validate_channel("#bad channel").is_err());
        let line = privmsg_line("#bloodstream", "hello IRC").unwrap();
        assert_eq!(line, "PRIVMSG #bloodstream :hello IRC\r\n");
        assert!(privmsg_line("#bloodstream", "hello\r\nQUIT").is_err());
    }

    #[test]
    fn builds_private_messages_to_valid_nickname_targets() {
        assert_eq!(
            privmsg_line("Mira", "hello privately").unwrap(),
            "PRIVMSG Mira :hello privately\r\n"
        );
        assert!(privmsg_line("bad nick", "hello").is_err());
    }

    #[test]
    fn maps_incoming_messages_to_channel_or_sender_conversations() {
        assert_eq!(
            message_conversation_key("#dev", Some("Mira")),
            Some("#dev".into())
        );
        assert_eq!(
            message_conversation_key("Saint", Some("Mira")),
            Some("@Mira".into())
        );
        assert_eq!(message_conversation_key("Saint", None), None);
    }

    #[test]
    fn rejects_malformed_or_oversized_server_lines() {
        assert!(parse_irc_line("").is_err());
        assert!(parse_irc_line(&format!("PING :{}", "x".repeat(510))).is_err());
    }

    #[test]
    fn registration_requires_tls_and_never_accepts_line_breaks_in_password() {
        assert!(validate_connection("irc.example.net", 6697, true, "Saint").is_ok());
        assert!(validate_connection("irc.example.net", 6667, false, "Saint").is_err());
        assert!(
            registration_lines("Saint", "Saint", "Bloodstream", Some("pw\r\nQUIT".into())).is_err()
        );
        let lines = registration_lines("Saint", "Saint", "Bloodstream", None).unwrap();
        assert_eq!(lines, ["NICK Saint\r\n", "USER Saint 0 * :Bloodstream\r\n"]);
    }
}
