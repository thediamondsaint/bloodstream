import test from "node:test";
import assert from "node:assert/strict";
import {
  DesktopIrcBridge,
  clearEmptyTranscript,
  parsePrivateMessageCommand,
  parseServerAddress,
  reconnectDelay,
  resolveChannelSelection,
  shouldAutomaticallyReconnect,
  shouldRestoreLaunchpad,
} from "../assets/desktop-bridge.mjs";

test("server address parsing requires an explicit valid host and TLS port", () => {
  assert.deepEqual(parseServerAddress("irc.example.net:6697"), {
    host: "irc.example.net",
    port: 6697,
  });
  assert.throws(() => parseServerAddress("irc.example.net"), /host:port/);
  assert.throws(() => parseServerAddress("irc.example.net:0"), /port/);
  assert.throws(() => parseServerAddress("irc.example.net:6697\r\nQUIT"), /host/);
});

test("connect installs the event listener before asking the native client to connect", async () => {
  const calls = [];
  const api = {
    listen: async (name, handler) => {
      calls.push(["listen", name]);
      api.handler = handler;
      return () => calls.push(["unlisten", name]);
    },
    invoke: async (name, payload) => {
      calls.push(["invoke", name, payload]);
    },
  };
  const seen = [];
  const bridge = new DesktopIrcBridge(api, event => seen.push(event));
  await bridge.connect({
    server: "irc.example.net:6697",
    nickname: "saint",
    serverPassword: "server-pass",
  });
  assert.equal(calls[0][0], "listen");
  assert.equal(calls[1][0], "invoke");
  assert.equal(calls[1][1], "connect_irc");
  assert.deepEqual(calls[1][2], {
    host: "irc.example.net",
    port: 6697,
    nickname: "saint",
    serverPassword: "server-pass",
  });
  api.handler({ payload: { kind: "connected" } });
  assert.deepEqual(seen, [{ kind: "connected" }]);
  await bridge.dispose();
  assert.deepEqual(calls[2], ["unlisten", "irc-event"]);
});

test("channel and message operations use the native commands with explicit payloads", async () => {
  const calls = [];
  const api = {
    listen: async () => () => {},
    invoke: async (name, payload) => calls.push([name, payload]),
  };
  const bridge = new DesktopIrcBridge(api, () => {});
  await bridge.join("#bloodstream");
  await bridge.part("#bloodstream", "switching rooms");
  await bridge.send("#bloodstream", "hello there");
  await bridge.disconnect();
  assert.deepEqual(calls, [
    ["join_channel", { channel: "#bloodstream" }],
    ["part_channel", { channel: "#bloodstream", reason: "switching rooms" }],
    ["send_message", { channel: "#bloodstream", text: "hello there" }],
    ["disconnect_irc", {}],
  ]);
});

test("the first live message removes only the empty transcript placeholder", () => {
  let removed = 0;
  const empty = {
    textContent: "No messages yet in #rust. Say something.",
    remove: () => { removed += 1; },
  };
  const systemNotice = {
    textContent: "Disconnected · Server closed the connection",
    remove: () => { throw new Error("non-empty system notices must remain"); },
  };
  const log = { querySelectorAll: selector => {
    assert.equal(selector, ".row.sys");
    return [empty, systemNotice];
  } };

  clearEmptyTranscript(log);

  assert.equal(removed, 1);
});

test("private-message commands preserve the nickname and full message text", () => {
  assert.deepEqual(parsePrivateMessageCommand("/msg Mira hello there"), {
    nickname: "Mira",
    text: "hello there",
  });
  assert.equal(parsePrivateMessageCommand("/msg Mira"), null);
  assert.equal(parsePrivateMessageCommand("/join #dev"), null);
});

test("pre-registration rejection or disconnect restores the launchpad, not a live disconnect", () => {
  assert.equal(shouldRestoreLaunchpad({ kind: "rejected" }, "registering"), true);
  assert.equal(shouldRestoreLaunchpad({ kind: "disconnected" }, "connecting"), true);
  assert.equal(shouldRestoreLaunchpad({ kind: "disconnected" }, "registering"), true);
  assert.equal(shouldRestoreLaunchpad({ kind: "disconnected" }, "connected"), false);
  assert.equal(shouldRestoreLaunchpad({ kind: "error" }, "connected"), false);
});

test("server-side registration errors release the launchpad but live errors remain in-session", () => {
  assert.equal(shouldRestoreLaunchpad({ kind: "error", detail: "IRC 464: Password incorrect" }, "connecting"), true);
  assert.equal(shouldRestoreLaunchpad({ kind: "error", detail: "IRC 464: Password incorrect" }, "registering"), true);
  assert.equal(shouldRestoreLaunchpad({ kind: "error", detail: "IRC 475: Invite only" }, "connected"), false);
});

test("automatic reconnect delay grows exponentially and stays capped", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 20].map(reconnectDelay), [1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000]);
  assert.equal(reconnectDelay(-2), 1_000);
});

test("automatic reconnect is limited to unexpected disconnects with explicit opt-in", () => {
  assert.equal(shouldAutomaticallyReconnect({ kind: "disconnected" }, true, false), true);
  assert.equal(shouldAutomaticallyReconnect({ kind: "disconnected" }, true, true), false);
  assert.equal(shouldAutomaticallyReconnect({ kind: "disconnected" }, false, false), false);
  assert.equal(shouldAutomaticallyReconnect({ kind: "rejected" }, true, false), false);
});

test("live events never implicitly select a DM before the first server-confirmed room join", () => {
  const directMessage = { key: "@IRC", direct: true };
  const room = { key: "#twisted", joined: true };
  assert.equal(resolveChannelSelection(null, [directMessage], true), null);
  assert.equal(resolveChannelSelection(null, [directMessage, room], true), null);
  assert.equal(resolveChannelSelection(room, [directMessage, room], true), room);
  assert.equal(resolveChannelSelection(room, [directMessage], true), null);
  assert.equal(resolveChannelSelection(null, [directMessage], false), directMessage);
});
