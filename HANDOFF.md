# HANDOFF — Bloodstream

Everything a fresh session needs to pick this up without re-reading the whole history.
Last updated for build **2026.12.29.2**.

---

## What this is

**Bloodstream — Written in Blood** — Saint's spatial IRC client. The icon is a small red blood drop in `assets/bloodstream-drop.svg`. A **server is a galaxy**, each **channel is a star**, the **planets orbiting a star are the people in that channel**, and every body's **size is its activity**. A speaker's planet flares and throws an expanding ring ripple while the same event appends the line to the transcript.

The active Windows client is Tauri 2 + WebView2 with a Rust/Tokio IRC transport using platform-verified TLS. `index.html` remains the UI source and the browser/GitHub Pages demo. `blood-probe/` is an earlier Blood-language feasibility probe, not the active application.

| | |
|---|---|
| **Live** | https://thediamondsaint.github.io/bloodstream/ |
| **Repo** | https://github.com/thediamondsaint/bloodstream (public, `main`, Pages from root) |
| **Local** | `C:\Users\lord_\Documents\bloodstream\` |
| **Vault note** | `Projects/Bloodstream.md` in the Obsidian vault |

**Read in this order before changing anything:** `README.md` → `AUDIT.md` (three independent
reviews and the triage) → `docs/DESIGN.md` (the model and the render loop) → `CHANGELOG.md`.

## Current state

- Build **2026.12.29.1**. The header shows the build stamp; that is deliberate.
- Controls use a thin plate-glass language: translucent graphite, crisp neutral hairlines, restrained bevel, one crimson primary, tactile press feedback, and high-contrast focus. Blur is used on floating surfaces, not blanket-applied to all content.
- The Windows Tauri shell uses a native verified-TLS IRC transport. The normal browser/Pages route remains a labeled demo (`demo · no IRC connection`); do not claim raw IRC works in a browser without a WebSocket bridge.
- `index.html` is the shared UI source; `assets/desktop-bridge.mjs` binds it to native commands; `assets/ai-services.mjs` contains provider, vault, usage, image-generation, and Imgur adapters; `assets/bloodstream-drop.svg` is the brand asset. `desktop/src-tauri/src/lib.rs` holds parser/validation logic and `main.rs` owns TLS sessions and event handling. `orbit-v1.html` and `solar-v2.html` are earlier models kept for comparison. `blood-probe/` is the historical Blood project.
- The Launchpad opens before the app and can be reopened from Connect or More. Native onboarding accepts server address, nickname, optional unsaved server password, and first channel. The local identity profile stores nicknames, selected network, first channel, and opt-in auto-reconnect; it never stores the server password. Separate AI preferences store non-secret settings, and saved provider keys live only in the opt-in encrypted AI vault.
- The Launchpad is height-bounded to the current window; its form scrolls independently and Connect/status remain sticky. Regression checks confirmed the button stays visible at 764×429, 390×720, and 1321×979. The NSIS installer completed a per-user maintenance install; the installed app displayed build `2026.12.29.2`, connected over verified TLS to TwistedNet, and received the server-confirmed `#dev` join. No message was sent during this recheck.
- The portrait app has dedicated Map / Channels / Chat / More bottom navigation. Channel selection moves
  from the channel list into chat; More opens graphics, channel, AI, and profile settings.
- Clicking a planet opens a glass detail card beside it with its person, channel topic, and top three
  users by activity. The card tracks the selected planet and clamps to the stage; People list selection opens the same card and moves a mobile user to Map. In the native app, an explicit AI request can use up to 50 recent lines from the selected live transcript; the browser demo uses local/demo text. Local inference was verified in the installed app against an empty live `#dev` transcript; transcript carry-through with real channel lines remains unverified.
- AI supports direct WebView BYOK for OpenRouter, OpenAI, Anthropic, Gemini, local `llama.cpp`, and custom OpenAI-compatible endpoints. Chat, summary, model/connection checks, usage reads, and image generation are user-triggered. Transcript is declared untrusted to the model, and AI never automatically sends IRC messages. Keys are session-only unless saved in an opt-in AES-GCM/PBKDF2 vault with a 12+ character passphrase. The key remains available to page scripts while unlocked; use only restricted, low-spend keys. A public AI service requires a server-side proxy and per-user limits, not implemented here. OpenRouter's remaining amount is a per-key spending cap, not an account balance; provider availability varies. The local Qwen3.5-0.8B server was tested on `127.0.0.1:8080` with CORS limited to `http://tauri.localhost`; no hosted provider request was made. Imgur upload needs the user's registered public Client ID; its generated URL is only sent after the user submits it.
- Native IRC currently handles verified TLS, registration, PING/PONG, PRIVMSG/NOTICE, JOIN/PART, TOPIC, NAMES, numeric errors, and explicit disconnect; UI commands are `/join`, `/part`, `/msg`. It is not complete IRCv3: CAP/SASL, ISUPPORT, and server-specific extensions are not implemented. Auto-reconnect is opt-in with capped backoff/rejoin; it is blocked when a server password would need to be persisted. A real network-drop reconnect test remains outstanding.
- Catch up opens a labeled sample recap; Share creates a network/channel deep link back to the
  demo. Attention mode filters demo chatter only — none of these imply live server features.
- Previously working and verified: galaxy rendering, 58-channel demo catalogue, 4–50 star selection,
  joined/favourites/all/custom, dim unjoined, focus/follow camera, chat in three layouts, People
  and AI tabs, graphics options, keyboard shortcuts, planet/transcript reaction, persistent prefs.
- Verified this checkpoint: live TLS connect and self-JOIN to TwistedNet `#twisted` and `#dev`; in `#dev`, the app displayed its own server-echo for one clearly labeled test PRIVMSG. Local Qwen3.5-0.8B inference (`qwen0.8b`) also passed the installed app's connection check and returned an explicit assistant answer in the `#dev` AI panel, without a provider key. The NSIS installer was built, silently installed per-user, and launched with build stamp `2026.12.29.1`; the unsigned preview is published and both public assets were downloaded and hash-verified. `node --test tests/*.test.mjs` (48 passed); `cargo fmt --check`; 11 Rust tests; Clippy with warnings denied.
- Still open: actual network-drop reconnect acceptance, hosted provider authentication/inference, transcript-context testing with actual live messages, broader server compatibility, installer signing, and accessibility/runtime review of the native app. Do not call the client release-complete while these remain open.

## Shipping — always do it this way

```powershell
# 1. bump const BUILD in index.html
# 2. add a matching section to CHANGELOG.md
powershell -NoProfile -File tools/ship.ps1 -Message "what changed"
```

`tools/ship.ps1` **refuses to push when CHANGELOG.md has no entry for the current build stamp**,
then pushes, compares `git rev-parse HEAD` against `git ls-remote origin refs/heads/main`, waits
for the Pages build, and greps the live page for the build string. Success prints
`shipped <build> - code, docs and the live site agree`. Docs-only changes can ship without a new
build stamp.

Saint wants **every change pushed and documented**, not left in local commits.

## Architecture map (`index.html`, in file order)

- **Themes** — `THEMES` (6 palettes) + `applyTheme()` writing CSS vars.
- **Data** — `NETWORKS` (TwitchNet/Libera), `CHANNELS` (the 8 authored rooms with real history),
  `HISTORY`, `AMBIENT`, `SUMMARIES`, `ACTIONS`, `MODELS`, `HUE`, `CH_HUE`.
- **Prefs** — `DEFAULTS`/`gfx` (`bloodstream.gfx`), `chatPrefs` (`bloodstream.chat`),
  `chanPrefs` (`bloodstream.channels`), plus `bloodstream.profile`; legacy `orbchat.*` visual
  preferences are read when the Bloodstream keys are absent. `savePrefs()` writes the new keys.
- **State** — `hash`, `memberCurve`/`memberNorm`, `chanCurve`/`chanNorm`, `NICK_POOL`, `EXTRA`,
  `makeRoster`, `allChannels`, `shownChannels`, `buildGalaxy`, `placeStars`, `makePopulation`,
  `docs`.
- **Camera** — `cam`/`goal` objects, eased in `advance()`; `project()` does yaw/pitch + perspective
  with `CAM_D = 34`.
- **Painting** — `paint()` orchestrates; `renderRings` (orbits, ripples, trails), `drawStar`,
  `drawPlanet`, `flarePath` (tapered spikes), collision-checked `label()` at the end, then a
  vignette. `bodyKey(it)` gives every body a stable identity.
- **Loop** — `advance(dt, doPaint)` moves the world; `step(ts)` on rAF paints; a 400ms
  `setInterval` drives `advance(dt,false)` when rAF has stalled.
- **Simulation** — `simulate(dt)` picks a star then a planet weighted by activity and calls
  `speak(star, pl)`. **Only joined rooms are eligible.**
- **Chat** — `pushLine`, `addRow` (follows only when near the bottom; `showJump`/`hideJump`),
  `renderLog` (has an empty state), `select`, `flashNick`.
- **Camera views** — `resetCam`, `focusStar`, `syncViewSeg`.
- **AI services** — `assets/ai-services.mjs`: direct provider adapters, model discovery, provider status/usage, transcript formatting, AES-GCM vault, image generation, and Imgur upload. `index.html` owns the panel wiring and per-channel summaries.
- **Desktop transport** — `assets/desktop-bridge.mjs` owns the JS IPC contract; `desktop/src-tauri/src/lib.rs` owns bounded protocol parsing/validation; `desktop/src-tauri/src/main.rs` owns TLS, registration, events, and the native command surface.
- **UI** — `renderGalaxies`, `renderSystems`, `renderPeople`, `renderBodyInspector`/`syncBodyInspector`, `applyChatPrefs`, `setTab`,
  `renderGfx`/`openGfx`, `renderChanModal`/`applyChannels`/`openChans`,
  `renderLaunchpadServers`/`showLaunchpad`, `setMobileScreen`, catch-up/share handlers,
  `pick`, `toggleLive`, and one global `keydown` handler.

## The rules that keep it honest

1. **One event, two views.** A message is never animated by a separate timer. `speak()` sets the
   flare/ripple and appends the line; the renderer only reads those fields.
2. **Size is activity, or it is a lie.** Channels and people use separate compressive curves
   (`chanCurve`, `memberCurve`) because a channel's activity is the sum of its members. Do not
   collapse them back into one scale — that is the bug the first audit found.
3. **Only joined rooms make noise.** Unjoined stars are frozen scenery. Do not make them chat.
4. **Looking at somebody is not them talking.** Selection sets a steady bracket; only `speak()`
   animates speech.
5. **Channels are stars, people are planets.** Keep the vocabulary consistent: galaxy = server,
   star = channel, planet = person.

## Open work, in priority order

1. **Finish Windows distribution:** the NSIS artifact is built and the per-user install/run passed.
   The unsigned preview is published at https://github.com/thediamondsaint/bloodstream/releases/tag/preview-2026.12.29.1;
   installer signing remains. Keep it labeled as a preview while reconnect/provider acceptance is incomplete.
2. **Exercise reconnect end-to-end:** force an owned test session to disconnect, verify opt-in
   capped retry and room rejoin, verify opt-out/manual disconnect, and keep server passwords out
   of persistence.
3. **Broaden core IRC acceptance:** test permission/key/invite join errors in UI; exercise
   private `/msg`, `/part`, disconnect/reconnect, and nickname conflicts. Multiple-channel join
   and a live `#dev` PRIVMSG server-echo are now verified.
   Decide whether `/nick`, `/topic`, and `/me` belong in this release. Do not claim CAP/SASL/IRCv3.
4. **Live AI acceptance:** only with user-authorized credentials or an explicitly available local
   model; verify provider, live transcript boundary, and failure behavior. No billable inference
   without explicit user authorization.
5. **Native UI review:** keyboard/screen-reader semantics, settings focus, error and empty states,
   window sizes, and release-build screenshot evidence.

### Longer-term product roadmap

- **Ravi's multiplayer set** — Dock (shareable channel presence), Meet Here (invite a person to a
  star or line), and Reply Arc (visual reply relation); each needs a server-side presence model.
- **Signal Relay** — 3–6 player timed handoff game across channels, with server-owned route,
  clock, eligibility, and one handoff per gate.
- **Renderer polish:** event-timestamped speech, rear/front orbit-ring split, true reduced motion,
  denser spiral, accessibility for the canvas/tabs/log, keyed rail updates, and reusable ring
  geometry. Review old `AUDIT.md` items against the live app before implementing them.
- **Web client:** GitHub Pages is still a browser demo. A real browser client would need a
  separate secured WebSocket↔IRC bridge; it is not a Windows-client prerequisite.
- **Historical Blood spike:** it remains in `blood-probe/`; the current runtime is Tauri/Rust, so
  do not revive a Blood implementation without a new explicit product decision.


## Gotchas that will cost you an hour each

- **A paint helper must never call `requestAnimationFrame`.** Two self-scheduling chains multiply
  every frame. One scheduler, in `step()`.
- **`requestAnimationFrame` does not run in a hidden tab.** Any headless check has to remember
  this, and the 400ms fallback in `advance` exists because a chat client must keep receiving while
  backgrounded.
- **`paint()` rebuilds the hit objects every frame**, so `it === hover` is always false after one
  repaint. Compare `bodyKey(it)`.
- **`arc()` with a negative radius throws `IndexSizeError`** and silently kills the frame chain.
  Clamp every computed radius and keep the perspective divisor clear of the depth range.
- **PowerShell 5.1 reads a `.ps1` as ANSI without a UTF-8 BOM.** One em dash in a string corrupts
  the parse and the errors point at unrelated lines. Keep `tools/ship.ps1` ASCII-only.
- **With `$ErrorActionPreference = "Stop"`, a native command writing to stderr throws** — git push
  does. Relax the preference around native calls and read `$LASTEXITCODE`.

## How to verify without a visible browser

The harness browser's tab is hidden, so rAF does not run; use the fallback driver and probe state
directly. These are the checks actually used here.

```js
// painted anything at all?
(() => { const c=document.querySelector('#sky'), g=c.getContext('2d');
  const d=g.getImageData(0,0,c.width,c.height).data; let n=0;
  for(let i=3;i<d.length;i+=4){ if(d[i]>8) n++; } return n; })()      // expect hundreds of thousands

// is the sim alive?  (#hudLive should cycle through real nicks)
document.querySelector('#hudLive').textContent

// is anything reachable by hover?  sweep the stage and count distinct tooltips
(() => { const sky=document.querySelector('#sky'), r=sky.getBoundingClientRect(),
  tip=document.querySelector('#tip'); const seen=new Set();
  for(let y=0;y<r.height;y+=26){ for(let x=0;x<r.width;x+=26){
    sky.dispatchEvent(new PointerEvent('pointermove',{clientX:r.left+x,clientY:r.top+y,bubbles:true}));
    if(tip.style.display==='block') seen.add(tip.textContent.trim()); } }
  return seen.size; })()
```

Also always check `window.__err` — the page traps runtime errors into `document.title` and
`window.__err` on purpose, so a silent failure is impossible.

**Emulate a desktop viewport first** (`Emulation.setDeviceMetricsOverride`, 1600x900) or you will
be judging a 156px-wide stage. Check `document.documentElement.scrollWidth <= clientWidth` too.

## Conventions

- Terminology: **galaxy = server, star = channel, planet = person, ring = orbit.**
- `index.html` remains the shared UI source; Tauri stages it into ignored `desktop/web-dist/`. The native Rust runtime is separate and required for raw IRC TLS.
- Comment the *why* at any non-obvious decision; keep README, design notes, handoff, and changelog aligned with verified behavior.
- Saint wants each change pushed to GitHub and documented in the same pass, and wants the
  substance of the work told to him in chat, not just logged.
