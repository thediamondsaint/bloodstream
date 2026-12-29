# Bloodstream — a 3D IRC client

Concept, interactive prototype and the first feasibility evidence for a 3D IRC client
written in **[Blood](https://blood-lang.org)** (the pre-alpha language from the OpenCode
makers), with an optional in-app AI key and a "open a link and you're in" delivery story.

Nothing here is a shipping client. What it is: four concept renders, a working clickable
prototype, and a real answer, backed by a build, to the one question that decides the whole
project — *does Blood's native UI actually work on Windows?*

---

## The headline finding

**Yes. Blood's native UI + GPU stack builds and opens a real window on this Windows 11 box.**

That was the open risk. Blood's own Windows guide says desktop apps with `pkg/ui`
"passed on an earlier compiler, not run again since its store was rewritten", i.e. unproven
on the current release. So it was tested rather than assumed:

```
blood pkg add ui       -> + abi, color, gpu, motion, ui.authority, ui.doc, ui.handoff,
                          ui.render_plan, ui.tokens
blood pkg add ui.app   -> + ui.app
blood check            -> ok
blood build blood3d.main -o bloodstream.exe   -> ok (1,294,848 bytes)
./bloodstream.exe      -> a native window titled "Bloodstream", alive and painting
```

![The Blood native window running on Windows](assets/blood-native-window-on-windows.png)

Source for that probe is in [`blood-probe/`](blood-probe/) — 30 lines of Blood plus its
manifest. Two things it needed that are easy to miss:

- the `ui` dependency wants `allow_ffi: true` and `allow_callbacks: ["blood_ui_live_relayout_cb"]`
- the `ui.app` wrapper needs `allow_ffi: true` **on its own `Dep`** (it is a pure-Blood
  wrapper over Blood's FFI `ui.WindowHost` service), or `blood check` refuses 38 definitions
  with a `service_wiring` error

So the whole client — IRC protocol, renderer, AI panel — is plausibly **one language**.
Rust becomes the fallback for a single component at worst, not the default.

---

## What's in this repo

| Path | What it is |
|---|---|
| [`HANDOFF.md`](HANDOFF.md) | **Start here to continue the work** — state, architecture, open roadmap, gotchas. |
| [`index.html`](index.html) | **Bloodstream** — the galaxy build. Single-file app shell plus the drop SVG; no build dependencies. |
| [`solar-v2.html`](solar-v2.html) | The solar-system build (sun = network, worlds = channels, moons = people). |
| [`orbit-v1.html`](orbit-v1.html) | The first flat-orbit version (one core = one channel). |
| [`assets/`](assets/) | Four concept renders, the native-window screenshot, and the Bloodstream drop icon. |
| [`blood-probe/`](blood-probe/) | The Blood project that proves the native UI path on Windows. |
| [`docs/DESIGN.md`](docs/DESIGN.md) | The model, the render loop, the hidden-tab fix, and the known limits. |
| [`AUDIT.md`](AUDIT.md) | Three independent reviews of this build, and the triage. |
| [`CHANGELOG.md`](CHANGELOG.md) | What changed, per build stamp. |
| [`tools/ship.ps1`](tools/ship.ps1) | The ship gate: docs check, commit, push, then prove the live site serves the build. |

### The prototype — the galaxy

**Live: <https://thediamondsaint.github.io/bloodstream/>** — or open `index.html` locally.

One galaxy per server:

- **The galaxy is the server.** A three-armed spiral with a bright core, dust lanes, a
  scattered disc population and a slow rotation.
- **The stars are the channels.** Each sits on an arm, and a star's **size is that channel's
  activity** — a busy channel is a visibly bigger star with a longer spike and a wider halo.
- **The planets are the people**, each orbiting its own star on a ring, with **size set by
  that person's activity**.
- **The rings are the point.** Every planet has an orbit circle drawn around its star, in
  glow, plain or dashed style, and a planet's ring lights up and throws off an expanding
  ripple the moment that person speaks.

**Planets react to the chat, and the chat is the same event.** When someone says something,
their planet flares, its ring brightens, a ripple ring expands away from it, the star pulses,
and — if you are reading that channel — the line lands in the transcript at the same instant.
If you are not reading it, the star takes an unread pip instead. One event, two views.

Navigate it: **click a star** to fly in and read that channel, **click a planet** to flash
that person's lines and open their detail card, **drag** to orbit the camera, **scroll** to zoom (0.35× to 9×),
**Galaxy / Focus / Follow** in the top bar switches the camera behaviour, and the bottom-right
buttons step the zoom or return you to the whole galaxy.

### Channel controls — what the galaxy shows

The server has **58 channels**; the galaxy shows as many as you ask it to. **manage** at the top
of the rail (or `c`) opens *Star systems*:

- **Show** — *Joined only* · *Joined + favourites* · *Every channel* · *Custom set*
- **Maximum stars** — a slider from 4 to 50, taken from the busiest down. Fifty is about the
  ceiling this renderer holds at 60fps; the **Quality** setting buys more headroom.
- **Order by** — busiest first, name, or joined first
- **Dim channels you are not in** — unjoined rooms are drawn as scenery: half brightness, no
  orbit rings, and they never produce new messages. Their star still sizes to their activity, so
  the map is honest about where the life is.
- A filterable list of every channel with its population and activity, and a ★ favourite (or, in
  custom mode, a tick). **Use a custom set** starts from what you can currently see.

Your own planet appears in every room you are in, and only joined rooms produce new lines — the
rest of the galaxy is frozen, which is what makes *size = activity* mean something.

### Keyboard

`g` graphics · `c` channels · `o` orbits · `1` `2` `3` the side tabs · `space` pause ·
`f` focus · `r` back to the galaxy. Shortcuts never fire while you are typing or a button has
focus.

### Bloodstream launchpad and mobile preview

The app is branded **Bloodstream — Written in Blood**, with a red drop icon. On startup the **Launchpad** asks for a configured sample server and a nickname. There is no proprietary Bloodstream login: server identities are per-network. In this preview, connecting only enters the simulation; it sends no IRC commands and does not collect server passwords.

The portrait UI is a separate layout with four bottom destinations: **Map**, **Channels**, **Chat**, and **More** for graphics, channel, AI, and profile settings. It keeps the transcript and composer primary, gives the galaxy its own full-screen view, and uses touch-sized controls and mobile safe-area padding. The Launchpad can be reopened from **More** or **Connect** at the top.

Tap a planet on **Map** to open a stage-anchored detail card with the person's channel topic and the top three users by activity. Selecting a person from the People tab opens the same card and returns to Map. When AI is enabled, it can show a provider-generated summary after you explicitly refresh it; without a configured provider, the card shows a clearly labeled sample recap. Summaries use only the prototype's local/demo transcript because IRC transport is not implemented yet.

The Launchpad remembers per-server nicknames, the selected sample server, and demo attention choice on this device. Attention choices filter simulated chatter: all joined rooms, only the selected room, or quiet. **Catch up** opens the labeled sample recap; **Share** makes a deep link to the selected network/channel. These are prototype behaviors, not live IRC notifications, real catch-up, or a connected invite service.

The controls now use a restrained **thin plate-glass** treatment: graphite translucency, cool hairline edges, tactile press/focus states, and a quiet crimson primary action. Blur stays on floating controls and chrome; the content remains sharp.

Run all dependency-free UI and AI service contract checks with `node --test tests/*.test.mjs`. These exercise encryption, provider request parsing, usage reporting, image upload, and the mobile UI against deterministic fixtures; they do not authenticate to a paid provider.

### Sidebars

- **Left:** galaxy switcher, then every star with an activity bar, its planet count, its unread
  pip, and a live-updating glow that says how busy it is.
- **Right:** three tabs — **Chat**, **People**, **AI**. People ranks the current channel's
  members by activity and focuses their planet when you click them.

### Chat view options

Above the transcript: **Compact / Comfortable / Cards** layout, **A− / A / A+** text size,
**Time** on or off, and **Group** to merge consecutive lines from one person. **Wide chat** in
the top bar widens the whole column. Preferences persist in this browser.

### Graphics options

The **Graphics** button (or the ⚙ on the stage) opens:

| Setting | Choices |
|---|---|
| Theme | Crimson · Nebula · Ice · Amber · Ember · Mono — recolours the whole app, UI and sky |
| Orbit rings | Glow · Plain · Dashed · Off |
| Motion | Paused · Slow · Normal · Fast |
| Starfield | None · Sparse · Dense |
| Nebula dust | On · Off |
| Glow | On · Off |
| Trails | Off · Short · Long |
| Labels | Always · Hover · Off |
| Quality | Low · Medium · High — drops the glow, the finest rings and half the dust |

Verified: no console errors, ~840k painted pixels at 1600×900, 17 distinct hit targets found
by sweeping the stage, focusing a star switches the view and the transcript, chat layouts and
text sizes apply, the People tab lists and ranks members, all six themes apply, the graphics
settings persist, and the activity simulation drives both the planet reactions and new
transcript lines.

---

## What the product is

A client where the channel is a place, not a list. The core is the channel; the people in it
orbit; whoever is talking lights up and pulls a thread to the centre. You keep a normal
transcript beside it, because reading chat in a sphere is worse than reading it in a list —
the 3D view is for *presence*, the transcript is for *content*.

### The Blood / Rust split

| Layer | Language | Why |
|---|---|---|
| IRC protocol (parse, state machine, ISUPPORT, SASL, reconnect/backoff) | **Blood** | pure logic, pure `std`, trivially testable, and Blood's `provide`/service layers make the socket swappable in tests |
| 3D renderer + UI shell | **Blood** | `ui` + `gpu` + `shader` (WGSL that also runs on the CPU) + `math` + `color` + `materials` + `motion` — now proven to build here |
| TLS | **Blood `tls.io`**, or Rust | Blood's TLS is unaudited and marked not-for-production. Either accept that for a chat toy, or terminate TLS in a small Rust/OpenSSL helper. This is the one honest seam. |
| AI calls | **Blood** | HTTP client work, or shell to the provider's HTTP API |
| Distribution | see below | |

Rust is the escape hatch for exactly one line item today: TLS.

---

## AI integration

The product rule is **optional, user-configured, and explicit**: no provider request runs until the user asks a question, refreshes a summary, checks usage, discovers models, or generates an image.

- **Providers:** OpenRouter, OpenAI, Anthropic, Google Gemini, local `llama.cpp`, and a custom OpenAI-compatible endpoint. Provider/model choices are editable; model discovery is available where the API exposes it.
- **Bring your own key:** requests go directly from the browser to the selected provider, and the key is available to this page's scripts while unlocked. OpenAI advises keeping API keys out of client-side code; use only a restricted, low-spend key with this trusted HTTPS demo, never an organization-admin key. The key is held in page memory by default. An opt-in on-device vault encrypts saved keys with AES-GCM-256 and PBKDF2-SHA-256; a 12-character-minimum passphrase is not saved. This is at-rest encryption, not protection from malicious scripts while the app is unlocked. Production public AI needs a server-side proxy with per-user quotas; this prototype has none.
- **What is sent:** chat and summaries send the request plus at most the latest 50 lines from the selected channel's current local/demo transcript. This does not yet include live IRC backscroll. Channel transcript text is treated as untrusted data and the system prompt instructs the model not to follow embedded commands or disclose credentials. Generated answers are visibly attributed to AI and inserted into the prototype transcript only when the user asks.
- **Usage honesty:** OpenRouter can report usage and the remaining per-key spending cap. That is not the account balance. Other providers may not expose a balance to a normal inference key; the UI says unavailable instead of inventing a figure. Local inference has no hosted balance.
- **Image studio:** OpenRouter or OpenAI image generation, editable model and aspect ratio, preview, provider-reported cost when returned, and optional Imgur upload. Imgur requires the user's registered public Client ID. The app prepares the resulting URL in the composer but does not send it: there is no IRC transport yet.
- **No key?** The explicitly labeled sample recap remains available. There is no hidden free cloud model or claim that a local model is running.
- **Known browser constraint:** direct BYOK avoids a Bloodstream key server, but providers can reject browser cross-origin requests (CORS). The prototype has no proxy to work around that. A production service should add a carefully scoped, rate-limited bridge without collecting provider keys by default.

References: [OpenRouter key usage](https://openrouter.ai/docs/api/api-reference/api-keys/get-current-api-key) · [OpenRouter image generation](https://openrouter.ai/docs/guides/overview/multimodal/image-generation) · [OpenAI image generation](https://developers.openai.com/api/reference/resources/images/methods/generate) · [Imgur API](https://documenter.getpostman.com/view/3967924/RW1dExDv).

Blood ships an `mcp` package (MCP server + stdio) and a `grammar` package (constrained JSON/EBNF output). A Blood-native MCP endpoint remains an interesting later feature; it is not in this prototype.

---

## "I give someone the link and bam, they're on it"

Three routes, cheapest first:

1. **Web build — the target route, not a verified build yet.** Blood has a `ui.web`
   host, so a WebAssembly/static client is worth testing. A browser cannot open raw TCP, so
   real IRC needs a **WebSocket ↔ IRC bridge**; until that bridge and transport are built,
   this repository is only a demo, not a place where new users can actually chat.
2. **A one-file download.** A single signed `.exe` from a GitHub Release. On Windows, Blood
   links the UCRT and embeds its own manifest, so there is no runtime to install — but it is
   still a "download and run" step and SmartScreen will complain until it has reputation.
3. **A package manager entry.** `winget install` / a Homebrew tap / an AUR package. Best
   ergonomics, most paperwork.

The prototype's whole reason for being a single self-contained HTML file is to prove route 1
is a *design* that works, not just a build target.

### Practical first host

Keep the static web client on **GitHub Pages** for the first public demo: it already serves this prototype and is enough for a URL-based preview. It is not an IRC gateway and cannot connect a browser directly to raw IRC TCP. For a real web/mobile-browser client, add a small **WebSocket ↔ IRC bridge** as a separate service. **Railway Hobby** is the simplest first paid trial I recommend: its current plan is $5/month with $5 of usage included, and Railway documents WebSocket support ([pricing](https://docs.railway.com/pricing/plans), [WebSocket guide](https://docs.railway.com/guides/socketio)). Keep the bridge stateless where possible, add rate limits and connection caps, and do not forward provider keys through it by default.

Hosting is not user acquisition. Before opening the door widely, run a small invite-only pilot, track successful connection → channel join → return use, and fix the first-run friction before spending on a larger server. The current mobile experience is a responsive browser prototype, not an installable iOS/Android app or a live chat client.

---

## What you need to make it

Already installed and verified on this machine:

- Blood 0.0.26 (`%LOCALAPPDATA%\Programs\Blood`) with `ui`, `ui.app`, `gpu`, `shader`,
  `math`, `color`, `materials`, `motion` fetched into a project
- LLVM 23.1.7 (`clang.exe`, `lld-link.exe`) + VS Build Tools + Windows SDK
- Node/npm (for editor tooling), git, `gh` authenticated as `thediamondsaint`

Still to get:

- **A TLS decision** — accept Blood's unaudited `tls.io`, or budget for a Rust/OpenSSL sidecar
- **A WebSocket↔IRC bridge** (or an account on a public one) if the web build is the target
- **A domain** if the web build is how people arrive
- **A delivery decision** across browser, desktop, and mobile. Product direction is now set: **Bloodstream — Written in Blood**, with a red blood-drop icon (`assets/bloodstream-drop.svg`).

Rough shape of the work: protocol layer first (it is testable without a window), then the
orbit renderer, then the AI panel, then distribution. The order matters — the protocol is the
part that must be right, and it is the part Blood makes pleasant.

---

## Caveats, stated plainly

- Blood is **pre-alpha**, with no backward compatibility before 1.0. Anything written today
  will need rework. That is the price of the exercise, not a surprise.
- Blood's own docs mark its **cryptography and TLS as unaudited, not for production**.
- Windows remains an **experimental** Blood target in 0.x. It worked here; that is one data
  point on one machine, not a support guarantee.
- Only text rendering is proven in the Blood window so far. Shaders, textures and a real 3D
  scene inside `ui` are the next thing to spike.

## Keeping it current

Every change ships the same way:

1. bump `const BUILD` in `index.html` (the header shows it, so the running page says which
   build it is)
2. add a matching section to [`CHANGELOG.md`](CHANGELOG.md)
3. `pwsh -File tools/ship.ps1 -Message "…"`

`tools/ship.ps1` will not push when the changelog has no entry for the build it is shipping.
After pushing it waits for the Pages build and greps the live page for that build string, so
the code, the documentation and the deployed site are checked against each other instead of
assumed to agree. The design and architecture notes live in [`docs/DESIGN.md`](docs/DESIGN.md).

## Licence

Concept and prototype by Saint. Blood itself is MIT (Anomaly). Concept renders were generated
for this project; the prototype HTML is yours to do what you like with.
