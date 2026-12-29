import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const bridge = readFileSync(new URL("../assets/desktop-bridge.mjs", import.meta.url), "utf8");
const launchpad = html.match(/<section\b[^>]*id="launchpad"[\s\S]*?<\/section>/i)?.[0] ?? "";
const composerStart = html.indexOf('$("#composer").onsubmit = async e => {');
const composerEnd = html.indexOf("const now = new Date();", composerStart);
const submit = composerStart < 0 || composerEnd < 0 ? "" : html.slice(composerStart, composerEnd);

test("Windows launchpad offers a real TLS server password and a first channel", () => {
  assert.match(launchpad, /id="serverPasswordField"/);
  assert.match(launchpad, /id="firstChannelField"/);
  assert.match(launchpad, /No Bloodstream account required/);
  assert.match(html, /\.launch-field input\[type=password\]/);
});

test("desktop startup connects through the native bridge, while browser stays honest demo", () => {
  assert.match(html, /DesktopIrcBridge/);
  assert.match(bridge, /connect_irc/);
  assert.match(html, /demo · no IRC connection/);
  assert.match(html, /kind === "connected"/);
  assert.match(html, /kind === "message"/);
});

test("live compose sends only to the native IRC transport, not demo replies", () => {
  assert.match(submit, /desktopBridge\.send/);
  assert.match(submit, /liveMode/);
  assert.doesNotMatch(submit, /AMBIENT|pushLine\(tt2/);
});

test("live system lines span the transcript instead of collapsing into the time column", () => {
  assert.match(html, /\.log \.row\.sys\{grid-template-columns:1fr\}/);
});

test("live channels and members are created only from server events or explicit joins", () => {
  assert.match(html, /ensureLiveChannel/);
  assert.match(html, /desktopBridge\.join/);
  assert.match(html, /kind === "names"/);
  assert.match(html, /kind === "joined"/);
});

test("native private messages open a direct conversation and route replies to the nickname", () => {
  assert.match(html, /function ensureDirectMessage\(/);
  assert.match(html, /event\.channel\?\.startsWith\("@"\)/);
  assert.match(submit, /parsePrivateMessageCommand\(v\)/);
  assert.match(submit, /desktopBridge\.send\(privateMessage\.nickname, privateMessage\.text\)/);
  assert.match(submit, /channel\.target \|\| channel\.key/);
});

test("pre-registration IRC failure restores the launchpad and releases the native session", () => {
  assert.match(html, /shouldRestoreLaunchpad\(event, connectionState\)/);
  assert.match(bridge, /event\?\.kind === "rejected"/);
  assert.match(html, /desktopBridge\?\.disconnect\(\)/);
  assert.match(html, /launchConnect"\)\.disabled = false/);
});

test("automatic reconnect is opt-in, preserves joined channels, and never auto-sends chat", () => {
  assert.match(launchpad, /id="autoReconnectField"/);
  assert.match(html, /profile\.autoReconnect/);
  assert.match(html, /reconnectChannels/);
  assert.match(html, /joinLiveChannel\(channel\)/);
  assert.match(html, /reconnectDelay\(reconnectAttempt\+\+\)/);
  assert.match(html, /shouldAutomaticallyReconnect\(event, profile\.autoReconnect, manualDisconnect\)/);
  assert.doesNotMatch(html, /setTimeout\([^\n]*desktopBridge\.send/);
});
