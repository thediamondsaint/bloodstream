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

Tap a planet on **Map** to open a stage-anchored detail card with the person's channel topic and the top three users by activity. Selecting a person from the People tab opens the same card and returns to Map. When AI is enabled, it adds that room's summary; in this prototype the summary is a labeled sample recap, not a live model result.

The Launchpad remembers per-server nicknames, the selected sample server, and demo attention choice on this device. Attention choices filter simulated chatter: all joined rooms, only the selected room, or quiet. **Catch up** opens the labeled sample recap; **Share** makes a deep link to the selected network/channel. These are prototype behaviors, not live IRC notifications, real catch-up, or a connected invite service.

The controls now use a restrained **thin plate-glass** treatment: graphite translucency, cool hairline edges, tactile press/focus states, and a quiet crimson primary action. Blur stays on floating controls and chrome; the content remains sharp.

Run the UI contract checks with `node --test tests/ui-contract.test.mjs`.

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

Design rule: **the AI is optional, local-first, and never the owner of your key.**

- **Optional key, entered in-app.** Provider radio (OpenRouter / OpenAI / Anthropic / Local
  llama.cpp), a masked API key field with reveal and clear, a model dropdown, and a
  Test-connection button that reports latency.
- **No key? Still useful.** The panel falls back to a built-in local summariser, so a fresh
  install has working AI features without a credit card. The UI says plainly which mode it
  is in.
- **The key stays in memory.** Not written to disk, not sent anywhere except the provider
  you picked, gone when the window closes. (The prototype says this in the dialog; the real
  client should back it with the OS credential store as an *opt-in* convenience.)
- **What the AI does:** summarise backscroll ("catch me up"), draft a reply, answer a
  question about the channel, and search history semantically. Every answer is attributed
  to the assistant in the transcript, never disguised as a person.
- **What it must not do:** send messages on your behalf without an explicit confirm step,
  or leave the machine without you knowing which provider is receiving what.

Worth knowing: Blood ships an `mcp` package (MCP server + stdio) and a `grammar` package
that constrains model output to a JSON schema or EBNF. A Blood-native MCP endpoint is a
genuinely interesting second act — the IRC client exposing itself as a tool to an agent.

---

## "I give someone the link and bam, they're on it"

Three routes, cheapest first:

1. **The web build — the real answer.** Blood compiles to WebAssembly and has a `ui.web`
   host, so the client can ship as a static site: hand over a URL, they're chatting in
   ~3 seconds with no install. The catch is that a browser cannot open a raw TCP socket, so
   this route needs a **WebSocket ↔ IRC bridge**. That bridge is small, and `http` in Blood
   already does WebSockets, so it can be part of the same codebase. Existing public
   WebSocket IRC gateways exist if you don't want to run one.
2. **A one-file download.** A single signed `.exe` from a GitHub Release. On Windows, Blood
   links the UCRT and embeds its own manifest, so there is no runtime to install — but it is
   still a "download and run" step and SmartScreen will complain until it has reputation.
3. **A package manager entry.** `winget install` / a Homebrew tap / an AUR package. Best
   ergonomics, most paperwork.

The prototype's whole reason for being a single self-contained HTML file is to prove route 1
is a *design* that works, not just a build target.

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
