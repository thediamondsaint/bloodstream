# Changelog

The build stamp lives in `index.html` as `const BUILD = "…"` and is shown in the app's
header. `tools/ship.ps1` refuses to push unless the current build stamp appears in this file,
which is what keeps the documentation from drifting behind the code.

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
