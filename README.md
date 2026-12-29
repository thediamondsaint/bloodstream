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
| [`index.html`](index.html) | **OrbChat** — the solar-system prototype. Self-contained, no dependencies. |
| [`orbit-v1.html`](orbit-v1.html) | The earlier flat-orbit version (one core = one channel, people on rings). Kept for comparison. |
| [`assets/`](assets/) | Four concept renders + the screenshot of the real Blood window above. |
| [`blood-probe/`](blood-probe/) | The Blood project that proves the native UI path on Windows. |

### The prototype — OrbChat

**Live: <https://thediamondsaint.github.io/bloodstream/>** — or open `index.html` locally.

One solar system per network:

- **The Sun is the network** you are connected to; it pulses with the total activity of
  everything orbiting it and throws off prominences while people are talking.
- **The worlds are channels.** Each orbits the sun on its own inclined ring, at a speed that
  falls off with distance, and its **size is its activity** — a busy channel is visibly a
  bigger world than a quiet one, and it grows and shrinks as the conversation does.
- **The moons are the people in that channel.** Each moon orbits its own world, and a moon's
  **size is that person's activity**. When someone speaks their moon flares and their world
  pulses.
- **The middle of every world is a placeholder icon slot** (a dark disc with a dashed marker)
  waiting for real channel icons.

Everything is clickable: **click a world** to read that channel, **click a moon** to flash
that person's lines in the transcript, **drag** to orbit the camera, **scroll** to zoom,
**reset** to recentre. Hovering anything gives a tooltip with its activity number. The
**Live** toggle freezes the orbits and the activity simulation.

Also in the shell: a network switcher and channel rail with unread badges, a transcript whose
composer gets an in-world reply, the AI assistant panel with summary, suggested actions and
an ask box, and the settings dialog with the provider picker, **API key field**, model
dropdown and Test connection. `prefers-reduced-motion` stills the animation, and any runtime
error is surfaced in the page title rather than failing silently.

Verified: no console errors, canvas paints at the full stage size, 6 worlds and 28 moons on
TwistedNet (3 and 11 on Libera), rail clicks switch channel, the network switch rebuilds the
system, and no horizontal overflow at 1600x900.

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
- **An icon and a name** — "Bloodstream" is a placeholder; it works because IRC is a stream
  and Blood is the theme, but it's yours to change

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

## Licence

Concept and prototype by Saint. Blood itself is MIT (Anomaly). Concept renders were generated
for this project; the prototype HTML is yours to do what you like with.
