# Design notes

## The model

| Body | Means | Size is |
|---|---|---|
| Galaxy — a three-armed spiral with a core, dust lanes, a faint disc population and a slow rotation | an IRC **server** | total activity on it |
| Star — on an arm, with a halo, diffraction spikes and its own system | a **channel** | that channel's activity |
| Planet — orbiting its star on a drawn ring | a **person** in that channel | that person's activity |

The point of the mapping is that **every quantity you can see is a quantity you can act on**.
A star's size is how busy the channel is, so the shape of the galaxy *is* the state of the
server, read at a glance, without a list.

Orbit rings are not decoration. A ring is the link between a person and the channel they are
in, and it is the thing that lights up when they speak, so the eye can follow a conversation
around the screen without reading a single line of text.

## One event, two views

Everything hangs off a single function, `speak(star, pl)`:

1. the planet's `act` goes up, `speak` and `ripple` are set to 1
2. the star's `activity` goes up, `speak` and `flare` are set
3. if that star is the channel being read, the line is appended to the transcript
4. otherwise the star takes an unread pip and the rail updates

The renderer reads those fields — `pl.speak` drives the planet's flare and the ring's
brightness, `pl.ripple` drives the expanding ring, `s.speak` drives the star's halo and spikes,
and `act` drives every size through `actNorm`. So a message and its visual reaction are the
same event, and they can never disagree or drift apart.

The same function is called by the simulation, by the composer (when you send), and by
clicking a person in the People tab.

## Rendering

One canvas, one `paint()`, one `advance(dt, doPaint)`.

- **Camera** — `cam` holds the current yaw, pitch, zoom and look-at point; `goal` holds where
  it should be. Each frame eases `cam` toward `goal` with `k = 1 - exp(-6.5·dt)`, so every
  camera change is smooth and frame-rate independent. `project()` does the yaw/pitch rotation,
  a perspective divide with the divisor clamped well clear of the depth range, and the screen
  scale.
- **Depth sorting** — stars, planets and the core go into one array sorted by projected `z`,
  so a planet genuinely passes behind its star. Orbits and trails are drawn first, labels last.
- **Culling** — each star is projected once per frame into `sproj` and reused for rings,
  bodies and culling. Anything further than 460px outside the viewport is skipped, which is
  what stops a distant orbit ring from drawing a stray arc across the screen.
- **Cost control** — no `shadowBlur` in the hot path (glow is radial gradients with
  `lighter`); radius-gated gradient drawing, so a planet under ~2.6px is a flat circle; the
  `quality` setting drops the glow, halves the ring segments and the dust, and thins the disc
  population.

## The catalogue, and what is on screen

`allChannels(net)` is the server as the client knows it: the authored channels you are in, plus
channels generated deterministically from their names (`makeRoster`, seeded by `hash(key)`), so a
room keeps the same people and the same size on every load without storing anything.

`shownChannels()` is the subset on screen — filtered by mode (joined / joined + favourites / all /
custom), sorted (busiest, name, joined first), and cut to the maximum-stars setting. Changing it
rebuilds the galaxy; nothing else in the app needs to know.

Only **joined** rooms run the simulation, so unjoined stars are frozen scenery sized to their real
activity. A map that invented traffic in rooms you are not in would be lying.

## Cost control

Everything above is cheap at eight stars and needs ceilings at fifty:

- the disc radius scales with the star count, so fifty systems do not pile into one pixel
- above 24 stars, each star keeps at most four planets (unjoined, two), chosen by activity — your
  own planet is never dropped
- ring segments drop from 54 to 22
- above 24 stars only the busiest 14 systems, plus whatever is focused or hovered, draw their
  orbits at all (`s.ringworthy`)
- stars and planets beyond 460px outside the viewport are culled before they are drawn
- one projection per star per frame is cached in `sproj` and reused for rings, bodies and culling
- no `shadowBlur` in the hot path; glow is radial gradients with `lighter`; a planet under ~2.6px
  is a flat circle rather than a gradient

## The loop, and the hidden-tab bug

`requestAnimationFrame` does not run in a backgrounded tab. The first version put the whole
simulation inside it, which meant the client silently stopped receiving messages the moment
the tab lost focus — fatal for a chat client. There are now two drivers:

- `step(ts)` on rAF: `advance(dt, true)` — move the world, then paint.
- a `setInterval` every 400ms that checks `performance.now() - lastRaf`; if rAF has gone quiet
  it calls `advance(dt, false)` — move the world, do not paint.

One scheduler owns the rAF chain (a paint helper must never call `requestAnimationFrame`), and
the world keeps time either way.

## Preferences

`localStorage` holds `bloodstream.gfx`, `bloodstream.chat`, `bloodstream.channels`, `bloodstream.profile`, and `bloodstream.ai.profile` (provider/model/base URL and public Imgur Client ID only). Provider keys stay in page memory unless the user explicitly opts into `bloodstream.ai.vault`, an AES-GCM-256 envelope derived with PBKDF2-SHA-256 and a passphrase of at least 12 characters. The vault passphrase is never saved. This protects data at rest only: it does not protect an unlocked session from malicious same-origin scripts. The native Launchpad asks for an optional server password but never persists it; it requires no Bloodstream account.

## Native IRC transport

The Windows shell is Tauri 2 + WebView2. `desktop/src-tauri/src/lib.rs` contains the parser,
line/channel/nickname validators, and bounded outbound message construction. `main.rs` owns a
Tokio TCP+`native-tls` session and exposes only typed connection, join, part, send, and disconnect
commands. TLS certificate validation is enabled; the reader handles IRC framing, rejects
oversized lines, answers `PING`, and emits registration, message/notice, self/member JOIN/PART,
topic, NAMES, numeric error, and disconnect events. The UI only marks a room joined after the
server's self-JOIN echo.

This is deliberately a usable IRC core, not full IRCv3: CAP/SASL, ISUPPORT negotiation,
server discovery, DCC, and network-specific extensions are outside the verified scope. `/join`,
`/part`, and `/msg` are user actions. Auto-reconnect is separately opt-in, uses capped backoff,
and re-joins rooms; it does not save a password and therefore refuses to retry when a password
would be required. A real network-drop recovery test is still needed.

## AI request boundaries

The WebView calls OpenRouter, OpenAI, Anthropic, Gemini, local `llama.cpp`, or a configured OpenAI-compatible endpoint directly. No request runs automatically. User-triggered chat and summary calls contain the prompt and at most 50 recent lines from the selected channel transcript (live IRC in the native app; local/demo in a browser). Model discovery, provider connection checks, OpenRouter per-key usage, image generation, and Imgur upload are separate explicit actions. OpenRouter's remaining figure is a per-key spending cap, not account balance; other providers may not make balance data available to a normal inference key. The Image Studio can generate through OpenRouter or OpenAI, then optionally upload through a registered Imgur public Client ID. Its final URL is prepared in the composer; the user must submit it to send it to a live room. A local Qwen3.5-0.8B `llama.cpp` endpoint was started on loopback and an explicit request from the installed app returned a real response with no provider key. The live `#dev` transcript was empty during that request, so context carry-through with actual channel lines remains unverified; no hosted provider inference was made.

Direct browser BYOK avoids a key-owning Bloodstream proxy, but the key is available to this page's scripts while unlocked. OpenAI advises against exposing API keys in client-side code, so this path is for a trusted prototype with restricted, low-spend keys only. A public production AI service needs a server-side proxy with per-user authentication, quotas, and abuse controls; this prototype has none. Browser CORS policies can also block a provider. The prototype's automated tests use fixtures; a live paid-provider request still requires a user's own credentials and has not been verified here.


## Launchpad and mobile shell

The app opens on the **Bloodstream — Written in Blood** Launchpad. In the Windows desktop build it accepts a server address, nickname, optional unsaved server password, and optional first channel, then connects via native verified TLS. In a normal browser, the same page remains a demo and never opens an IRC socket.

The launchpad uses a viewport-bounded grid: the story column cannot impose a minimum height larger than a short window, the fields scroll within the form, and a sticky action area keeps Connect visible. This is checked at short desktop, mobile, and full desktop viewports.

At 760px and below, the client uses one mobile screen at a time: **Map**, **Channels**, **Chat**, and **More**. More exposes graphics, channel, AI, and identity settings. Selecting a channel from the list returns to Chat; the map has its own viewport, while the composer and bottom navigation respect mobile touch sizes and safe areas. Share links encode network/channel and reopen the Launchpad with that destination. Catch-up still displays an authored demo recap rather than fetching server history; the mobile web shell has no live IRC bridge.

## Interface materials and controls

The mobile and desktop shells use a deliberately restrained, iPhone-influenced **thin plate-glass** language without copying a platform UI: translucent graphite, cool hairline borders, a subtle top bevel, short low-opacity elevation, and compact 7–10px radii instead of pill-shaped buttons everywhere. Neutral actions stay glassy; the one primary action uses a darker, precise crimson. Press states move a fraction downward, keyboard focus gets a clear ring, and reduced-motion users do not get button transitions. Blur is limited to genuinely floating layers—top/bottom chrome, grouped controls, and the Launchpad frame—so the transcript and form content remain sharp and legible.

## Planet detail inspector

Clicking a planet opens a non-modal glass card anchored beside the selected person in the map. It shows the person's channel, the channel topic, and the top three members by current activity. The anchor follows the planet as the camera moves and clamps the card inside the stage; a tap on a person in the People list opens the same detail and takes mobile users back to Map. The optional AI summary section appears only after AI is enabled. In the native app, a configured provider can be explicitly asked to summarize the current live room transcript; without credentials, the card shows the labeled sample recap. The browser demo still only has demo transcript data, and live provider inference has not been verified.

## Historical Blood path

Blood 0.0.26 builds and opens a native D3D12 window on this machine (`blood-probe/`). That was
the original feasibility study. The current Windows client chose Tauri 2 + Rust/Tokio and
platform-verified TLS; the Blood probe is not part of the running app.

## Updating it

Documentation and deployment are gated together:

1. bump `const BUILD` in `index.html`
2. add a matching section to `CHANGELOG.md`
3. `pwsh -File tools/ship.ps1 -Message "…"`

The script refuses to push when the changelog has no entry for the current build, then waits
for the Pages build and greps the live page for the build string. "Pushed" and "live" are
different claims; this checks the second one.

## Known limits

- The browser/GitHub Pages route is still a mock; the Windows Tauri app has the native IRC transport.
- AI service and UI tests use deterministic fixtures. No provider key was available for a live, paid inference/image call, and CORS behavior depends on each provider's current browser policy.
- Mobile is a responsive web prototype; there is no installable iOS/Android package or PWA service worker yet.
- Image sharing requires the user's own registered Imgur Client ID; generated links are staged in the composer and require a separate user send.
- IRC currently lacks SASL/CAP/IRCv3 and has not passed real network-drop reconnect acceptance.
- No accounts or IRC transcript history on disk; persistent client preferences and an optional encrypted AI-key vault are stored locally.
- The label de-clutter is greedy, not optimal — on a dense screen a low-priority label can win
  a spot that a slightly more important one would have used better.
