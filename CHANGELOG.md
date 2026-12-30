# Changelog

The build stamp lives in `index.html` as `const BUILD = "…"` and is shown in the app's
header. `tools/ship.ps1` refuses to push unless the current build stamp appears in this file,
which is what keeps the documentation from drifting behind the code.

## 2026.12.29.1 — Windows native IRC client foundation

- **Added the Windows desktop shell:** Tauri 2 hosts the existing Bloodstream interface in WebView2; the browser/GitHub Pages path remains an explicitly labeled demo.
- **Added a native TLS IRC transport:** Rust/Tokio uses verified platform TLS, validates IRC line limits and user input, registers nicknames, answers server PING, and surfaces connection, channel, member, topic, message, and server-error events.
- **Added first-run connection settings and client commands:** server, nickname, optional unsaved server password, and first channel; `/join`, `/part`, and `/msg` operate through the native transport. No server password is persisted.
- **Added opt-in reconnect:** capped exponential backoff and rejoin of known rooms; automatic retry is blocked when a server password would be needed, and AI never sends chat automatically.
- **Fixed live room selection and registration errors:** private notices cannot steal selection before a server-confirmed JOIN; server rejection details identify the requested channel and release a failed registration screen.
- **Verified:** live TLS registration and server-confirmed joins to TwistedNet `#twisted` and `#dev`; one clearly labeled `#dev` test PRIVMSG appeared as the app's own server echo. The installed app also completed a local Qwen3.5-0.8B (`qwen0.8b`) connection check and returned an explicit AI answer in the `#dev` assistant panel, with no provider key or hosted inference. `node --test tests/*.test.mjs` (48 passed); `cargo fmt --check`, 11 Rust tests, and Clippy with warnings denied. The NSIS installer was built, installed per-user, and launched with build stamp `2026.12.29.1`; its SHA-256 is recorded alongside the artifact.
- **Still pending:** real network-drop automatic reconnect, hosted provider authentication/inference, live-transcript context testing with actual channel lines, broader network compatibility, and installer signing. An explicitly labeled unsigned preview is published at [preview-2026.12.29.1](https://github.com/thediamondsaint/bloodstream/releases/tag/preview-2026.12.29.1). The IRC implementation is a useful core subset, not complete IRCv3/SASL support.

## 2026.12.29.2 — responsive Windows launchpad

- **Fixed the Connect action being below the usable window.** The Launchpad now uses a viewport-bounded grid instead of allowing the story panel's fixed minimum height to expand beyond short windows. The form scrolls independently and its action/status area stays sticky and clickable.
- **Verified at multiple sizes:** 764×429 short desktop, 390×720 mobile, and 1321×979 desktop; Connect stayed fully within the viewport and horizontal overflow was absent. Captured the installed native app with Connect visible.
- **Installed and exercised the new build:** the NSIS installer completed its per-user maintenance install, the running app displayed build `2026.12.29.2`, and TLS connected to TwistedNet and server-confirmed a join of `#dev`. No message was sent.
- **Added regression contracts** for the sticky action area and bounded layout.

## 2026.12.28.11 — public AI key safety warning

- **Made the BYOK risk explicit in the settings dialog:** a browser key is available to page scripts while unlocked; OpenAI advises against exposing API keys to client-side code. The UI now recommends only a restricted, low-spend key for this trusted HTTPS prototype.
- **Set the production gate clearly:** a public AI service needs a server-side proxy with per-user limits; this prototype has none. Do not treat encrypted local storage as protection against malicious scripts in an unlocked session.
- Updated README, design notes, and handoff so the security boundary is consistent across the live app and project docs.
- **Verified:** the targeted AI UI test and the full test suite, then the ship script's remote-SHA and live Pages checks.

## 2026.12.28.10 — provider-backed AI and image studio

- **Real optional provider adapters:** OpenRouter, OpenAI, Anthropic, Gemini, local `llama.cpp`, and custom OpenAI-compatible endpoints; model selection is editable and discovery is supported when the provider exposes it.
- **Key handling is explicit:** keys stay in page memory unless the user opts into an on-device AES-GCM-256/PBKDF2 encrypted vault with a 12+ character passphrase. Plaintext API keys are not written to localStorage. The settings disclose the vault's at-rest-only boundary.
- **Provider checks and usage:** connection checks send no chat prompt. OpenRouter usage reports its per-key cap and usage without calling it account balance; unsupported provider billing lookups explain the limitation.
- **Ask and summary use the selected room only:** the user explicitly triggers each request, with up to the latest 50 local/demo transcript lines. Channel messages are treated as untrusted content in the model instructions. There is still no live IRC transport.
- **Image studio:** generate through OpenRouter or OpenAI, choose a model and aspect ratio, inspect provider-reported cost when available, upload via the user's Imgur Client ID, and deliberately prepare the URL in the composer. No IRC message is sent.
- **Fixed transcript formatting:** provider requests now receive real newline-separated channel context, and prepared Imgur links are inserted on a real new line instead of a literal backslash-n sequence.
- **Verified:** `node --test tests/*.test.mjs` and real-browser mobile/desktop layout and interaction checks. Provider traffic in browser checks was stubbed; no paid provider call was made without a user key.
- **Hosting recommendation:** keep the static preview on GitHub Pages; trial a separate Railway Hobby WebSocket↔IRC bridge for the first live beta. This is a recommendation, not a product delivery lock.

## 2026.12.28.9 — planet detail inspector

- **Tap or click a planet for its context.** A stage-anchored glass card identifies the person, shows their channel topic, and ranks the top three users by current demo activity.
- **AI summary is opt-in.** When AI is enabled, the card includes that room's summary. The prototype labels it as a built-in sample recap; a configured provider is still not connected and no chat is sent to it.
- **The panel follows its planet** as it moves, stays within the stage at 320px through desktop widths, and can be dismissed with its close control, Escape, or a click on empty map. Selecting a person from People opens the same card; on mobile it returns to Map.
- Added UI contracts for the panel and verified mobile, tablet, and desktop browser flows. No IRC transport behavior changed.

## 2026.12.28.8 — thin plate-glass controls

- **A new control language across desktop and mobile.** Dark translucent graphite surfaces, fine neutral edges, a restrained top bevel, and short shadows replace the old flat button treatment.
- **Buttons now feel tactile and deliberate.** Neutral actions use restrained glass; primary actions stay Crimson but lose the glossy candy-red look. Press states travel a hairline down; keyboard focus remains unmistakable.
- **The glass is functional, not sprayed everywhere.** Blur is reserved for the launchpad frame, top/bottom chrome, grouped controls, and floating actions. Forms, transcript composer, and channel selectors get the same quiet material treatment while content stays readable.
- Scoped More button styles to the settings panel itself, so the screen-state class no longer catches unrelated hidden controls.
- No IRC behavior changed. `node --test tests/ui-contract.test.mjs` covers the visual contract, including surface tokens, focus, press states, and More-scope isolation.

## 2026.12.28.7 — Bloodstream identity, launchpad, and mobile shell

- **Brand is final: Bloodstream — Written in Blood.** Replaced the OrbChat header/title with the Bloodstream wordmark and added the red drop icon at `assets/bloodstream-drop.svg`.
- **The Launchpad opens before the app** and asks for a configured server and nickname. It offers the two sample networks already in the prototype, searchable by name, address, or channel; it does not claim to connect.
- **Honest identity handling.** No Bloodstream account or password is requested. The opt-in device profile stores only per-network nicknames, the selected network, and the demo activity-attention choice. Existing `orbchat.*` UI preferences migrate to `bloodstream.*` keys.
- **Attention controls** can show demo activity across joined rooms, keep it in the selected room, or silence demo chatter. These are local preview behaviors, not live IRC notifications.
- **Catch up** opens the selected room's labeled sample recap; **Open the channel transcript** returns to the source view. **Share** creates a network/channel invite link and uses the native share sheet or clipboard; the link returns to the Launchpad and opens that room in the demo.
- **A real mobile layout**, not a compressed desktop: dedicated Map / Channels / Chat / More bottom navigation, touch-sized controls, safe-area-aware composer/navigation, settings access, and a portrait Launchpad.
- No IRC transport, server authentication, real push notifications, or cloud profile sync was added. The UI continues to say `demo · no IRC connection`.
- Added a dependency-free contract suite: `node --test tests/ui-contract.test.mjs`.

## 2026.12.28.6 — channel controls

- **The galaxy is now a catalogue, not a fixed set.** 58 channels per server: the 8 you are in,
  plus 50 generated from their names so a room keeps the same people and the same size on every
  load. `allChannels()` builds it; `shownChannels()` decides what is on screen.
- **Star systems** (`manage` in the rail, or `c`) — Show: *Joined only* / *Joined + favourites* /
  *Every channel* / *Custom set*. **Maximum stars**: a 4-to-50 slider, busiest first. Order by
  busiest / name / joined. A filterable list with population and activity per channel, ★
  favourites, and **Use a custom set** to start from what you can see.
- **Unjoined channels are scenery.** *Dim channels you are not in* draws them at half brightness
  with no orbit rings, and — because a map should not invent traffic — **only joined rooms
  produce new messages**. The rest are frozen at their real size.
- **Scales rebuilt for a 58-room catalogue.** `chanNorm()` and `memberNorm()` are compressive
  curves rather than linear clamps, so a quiet room reads small instead of invisible and a busy
  one still has headroom. Star sizes now span roughly 8% to 90% instead of everything pegging.
- **Performance ceilings for a crowded galaxy.** The disc widens as stars are added; a planet cap
  per star kicks in above 24 stars (busy rooms keep their people, your own planet is never
  dropped); ring segments drop from 54 to 22; and above 24 stars only the busiest 14 systems plus
  whatever you are focused on or hovering get their orbits drawn at all. So 50 stars and 114
  planets stay a frame rather than a slideshow.
- Empty transcripts now say so instead of being blank.

## 2026.12.28.5 — the audit pass

Three independent reviewers (see [`AUDIT.md`](AUDIT.md)) ran over the galaxy build and all three
converged on the same defects. Fixed in this build:

- **The size encoding was dead on arrival.** `actNorm()` capped channels and people at the same
  260, but a channel's activity is the sum of its members, so six of eight stars started at
  maximum size. Split into `chanNorm()` / `memberNorm()`, shared by `drawStar()` and
  `renderSystems()` so the sky and the rail finally agree.
- **Hover never matched.** `paint()` rebuilds the hit objects every frame, so `it === hover`
  stopped being true after one repaint. Bodies now have a stable `bodyKey()` and hover and
  selection compare keys.
- **Clicking a person counterfeited speech.** Looking at somebody made them appear to talk.
  Clicking now sets a steady selection bracket and resolves their channel; only `speak()` animates
  speech.
- **Unread pips opened onto empty transcripts.** Off-channel messages incremented the counter and
  were thrown away. `speak()` stores the line for its own channel first.
- **Incoming chat yanked the reader out of backscroll.** `addRow()` follows only when the reader
  is near the bottom; otherwise a **new messages** pill appears.
- **A−/A+ did nothing to message text**, because `.row` pinned its own `12.3px`. It inherits now.
- **Honest labelling.** The header reads `demo · no IRC connection`, the AI status says
  `(not wired yet)`, and Test connection reports that nothing was sent instead of faking a
  latency.
- `you` added to every channel, so your own send has a visible source.
- Shortcuts no longer fire while a button has focus; `:focus-visible` added across controls.
- Star spikes are tapered flares instead of straight strokes that read as guide-lines.
- Timestamp and send-hover contrast raised; Wide chat honoured below 1240px; core glow reduced so
  it stops bleaching the labels; `pick()` resolves overlaps to the frontmost body.
- [`AUDIT.md`](AUDIT.md) records all three reports and the accepted roadmap.

## 2026.12.28.4 — polish and a show-orbits setting

- **Show orbits** is now its own setting (Shown / Hidden) and **Orbit style** (Glow / Plain /
  Dashed) is separate. The old combined "Orbit rings: Off" value migrates on load.
- Labels are **collision-checked and priority-ranked**: the selected star and the hovered body
  always win, then the busiest stars, then the focused system's planets. Labels stop stacking.
- **Keyboard**: `g` graphics, `o` orbits, `1` `2` `3` the side tabs, `space` pause, `f` focus,
  `r` back to the galaxy. Typing in the composer or the API-key field is never hijacked.
- **FPS readout** in the HUD, a **vignette** over the stage so the edges fall away, and the
  shortcut list in the legend.
- A visible **build stamp** in the header, so the running page says which build it is.

## 2026.12.28.3 — the galaxy overhaul

- The model changed: **galaxy = server, stars = channels, planets = people**, all sized by
  activity. Replaces the solar system (kept as `solar-v2.html`).
- Three-armed spiral with a bright core, dust lanes, a faint disc population and a slow
  rotation; every planet keeps a drawn orbit ring that flares when its person speaks.
- **Planets respond to the chat**: one `speak()` call flares the planet, brightens its ring,
  throws an expanding ripple, pulses the star and lands the transcript line — one event, two
  views, never two timers.
- Rebuilt sidebars: galaxy switcher, activity-ranked star list, and Chat / People / AI tabs.
- Chat view options: Compact / Comfortable / Cards, text size, timestamps, grouping, wide chat.
- Graphics options: 6 themes, ring style, motion, starfield, dust, glow, trails, labels, quality.
- Camera views: Galaxy / Focus / Follow, click a star to fly in.
- **Fixed:** the whole simulation lived in `requestAnimationFrame`, which browsers stop in a
  hidden tab — so the client stopped receiving chat when backgrounded. The world now advances
  on a timer whenever the render loop goes quiet. Painting still happens on rAF.
- **Fixed:** a distant star's orbit ring could sweep across the view as a straight-looking arc
  when zoomed in. Rings and bodies are culled when well off-screen.

## 2026.12.28.2 — the solar system

- Sun = network, worlds = channels, moons = people, sizes from activity, placeholder icon slot
  in the middle of each world. Kept as `solar-v2.html`.

## 2026.12.28.1 — first prototype and the Blood answer

- Flat orbit view (one core = one channel, people on filaments). Kept as `orbit-v1.html`.
- AI panel with an optional in-app API key, provider picker, model dropdown and Test
  connection; a local summariser when no key is set.
- **Proved Blood builds a native window on Windows** with 0.0.26 — see `blood-probe/`.
