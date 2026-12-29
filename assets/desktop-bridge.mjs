const MAX_PORT = 65_535;

export function parseServerAddress(address) {
  const value = String(address ?? "").trim();
  const match = /^(\[[0-9a-fA-F:.]+\]|[a-zA-Z0-9.-]+):(\d{1,5})$/.exec(value);
  if (!match) throw new TypeError("Server must be a host:port address");

  const host = match[1].startsWith("[") ? match[1].slice(1, -1) : match[1];
  if (!host || host.includes("..") || host.startsWith(".") || host.endsWith(".")) {
    throw new TypeError("Server host is invalid");
  }
  const port = Number(match[2]);
  if (!Number.isInteger(port) || port < 1 || port > MAX_PORT) {
    throw new TypeError("Server port must be between 1 and 65535");
  }
  return { host, port };
}

export class DesktopIrcBridge {
  constructor(api, onEvent) {
    if (typeof api?.invoke !== "function" || typeof api?.listen !== "function") {
      throw new TypeError("Bloodstream desktop IPC is unavailable");
    }
    if (typeof onEvent !== "function") throw new TypeError("An IRC event handler is required");
    this.api = api;
    this.onEvent = onEvent;
    this.listener = null;
    this.listening = null;
  }

  async listen() {
    if (!this.listening) {
      this.listening = this.api.listen("irc-event", event => this.onEvent(event?.payload ?? event));
    }
    this.listener = await this.listening;
  }

  async connect({ server, nickname, serverPassword = "" }) {
    const { host, port } = parseServerAddress(server);
    await this.listen();
    return this.api.invoke("connect_irc", {
      host,
      port,
      nickname: String(nickname ?? "").trim(),
      serverPassword: serverPassword ? String(serverPassword) : null,
    });
  }

  join(channel) {
    return this.api.invoke("join_channel", { channel });
  }

  part(channel, reason = null) {
    return this.api.invoke("part_channel", { channel, reason });
  }

  send(channel, text) {
    return this.api.invoke("send_message", { channel, text });
  }

  disconnect() {
    return this.api.invoke("disconnect_irc", {});
  }

  async dispose() {
    if (!this.listening) return;
    const unlisten = await this.listening;
    unlisten?.();
    this.listener = null;
    this.listening = null;
  }
}

export function clearEmptyTranscript(log) {
  for (const row of log.querySelectorAll(".row.sys")) {
    if (row.textContent.trim().startsWith("No messages yet in ")) row.remove();
  }
}

export function parsePrivateMessageCommand(value) {
  const match = /^\/msg\s+([^\s]+)\s+([\s\S]+)$/i.exec(String(value ?? "").trim());
  if (!match) return null;
  const text = match[2].trim();
  return text ? { nickname: match[1], text } : null;
}

export function shouldRestoreLaunchpad(event, connectionState) {
  return event?.kind === "rejected" || (
    ["disconnected", "error"].includes(event?.kind) &&
    (connectionState === "connecting" || connectionState === "registering")
  );
}

export function reconnectDelay(attempt) {
  const exponent = Math.max(0, Math.min(5, Math.floor(Number(attempt) || 0)));
  return Math.min(30_000, 1_000 * 2 ** exponent);
}

export function resolveChannelSelection(current, channels, liveMode) {
  if (current && channels.includes(current)) return current;
  return liveMode ? null : (channels[0] ?? null);
}

export function shouldAutomaticallyReconnect(event, enabled, manualDisconnect) {
  return event?.kind === "disconnected" && Boolean(enabled) && !manualDisconnect;
}
