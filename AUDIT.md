# Third-party audit

Three independent reviewers, each a separate Codex agent run (OpenAI `gpt-6.2-sol`, reasoning
effort high) with no contact with each other and no access to the author's reasoning. Each was
given the repository, the live URL and a distinct brief, and asked for a blunt critique with
ranked fixes that name exact identifiers.

| Reviewer | Brief |
|---|---|
| **Ash**, senior visual/production designer for games and creative tools | judge the look and the motion; wants cool graphics |
| **Ravi**, product designer who builds social and multiplayer games | is this genuinely new and social, or a screensaver |
| **Marta**, staff product designer and engineer shipping consumer desktop apps | does it look professional, and would she ship it |

Their reports are below, unedited. They audited the earlier browser prototype, not the native
IRC transport added later. Their original triage remains at the end as historical review context.

## Current implementation status — 2026-12-29

- Build `2026.12.29.2` fixes a native Launchpad clipping issue: the story column's 560px minimum could force the dialog beyond a short window, leaving Connect outside the visible app. The dialog now has a bounded grid, the story column may shrink, and Connect/status stay sticky within the scrollable form. Browser viewport checks confirmed visible Connect and no horizontal overflow at 764×429, 390×720, and 1321×979. The new NSIS installer completed a per-user maintenance install; the installed app displayed build `2026.12.29.2`, connected with verified TLS to TwistedNet, and received the server-confirmed `#dev` join. This is a targeted responsive check, not a full accessibility review.
- The Windows app now runs in a Tauri 2 shell with a Rust/Tokio transport using verified TLS.
- Verified live on TwistedNet: registration, TLS connection, and server-confirmed joins of
  `#twisted` and `#dev`; one clearly labeled test PRIVMSG in `#dev` appeared as the app's own
  server echo.
- Automated checks at this checkpoint: 48 Node tests, 11 Rust tests, `cargo fmt --check`, and
  Clippy with warnings denied. A local Qwen3.5-0.8B inference was also verified in the installed
  app with no provider key; hosted-provider inference was not authorized or attempted.
- The IRC implementation currently supports registration, PING/PONG, messages/notices, JOIN/PART,
  TOPIC, NAMES, common numeric errors, `/join`, `/part`, `/msg`, and opt-in reconnect. It does not
  claim full IRCv3/CAP/SASL or tested recovery from an actual network drop.
- The NSIS installer was built, installed per-user, and launched at build `2026.12.29.1`; the
  unsigned preview is published at https://github.com/thediamondsaint/bloodstream/releases/tag/preview-2026.12.29.1.
  End-to-end reconnect, hosted-provider authentication, actual-message transcript-context testing,
  broader network compatibility, installer signing, and accessibility review remain open. This
  status is implementation evidence, not a new independent third-party audit.

---

## Ash — the visual critique

### Impressive

The best idea is that a message happens in two places at once. `speak()` sets the planet flare,
orbit ripple, and star pulse, then either appends a line or increments the channel's unread
count. The flash gives you somewhere to look. The transcript gives you something to read.
That's a real interaction, and it's the reason to keep the galaxy.

The zoom earns its keep when the dots resolve into people. `project()` and the depth sort in
`paint()` let planets pass in front of their star, and `simOfPlanet()` gives each member a
repeatable path. The nickname colors carry through `drawPlanet()`, `addRow()`, and
`renderPeople()`. You can learn that the orange dot is Koragg without reading a legend every
time.

### Cheap

The README sells a three-armed spiral. At launch I saw a handful of colored LEDs bunched around
a brown smudge. In Focus, `drawStar()` stretches its two straight screen-aligned strokes into
giant plus signs. The selected `#dev` star sits amid competing crosses from neighboring
channels, and the additive halos wash over the area where you're supposed to read the names. It
looks like a renderer test with the guides left on.

The size encoding is already busted at boot. `buildGalaxy()` sums member activity and `actNorm()`
saturates at 260. Six of TwistedNet's eight channels start at the same maximum target size.
`#dev` starts at 850 and `#help` at 280. The sidebar bars distinguish them while perspective and
flares do most of the visible work in the sky. The demo even puts "size is activity, that reads
instantly" in `AMBIENT`. The code disagrees.

The chrome looks like a debug dashboard. `.hud-top` spends five boxed readouts on server name,
counts, last speaker, and FPS. The rail already gives me the server and counts, and `#hudLive`
can credit a speaker in another room. Meanwhile `.chatopts` takes two rows in the local preview,
and A−/A+ changes the font size on `.log` while `.row` declares its own `12.3px`. The biggest
piece of interface nonsense is that clicking a person in `renderPeople()` or on `#sky` fires the
speech effect. Looking at somebody makes them appear to talk.

### Missing

There's no clear motion sequence from speaker to room. `renderRings()` lights the entire orbit
and expands a second ellipse around the **star**. In a stack of flattened rings, that gives my
eye no starting point. I want the first change at the planet, a brief sweep along its own track,
and enough persistence to match the speaker to the new line. Right now `drawPlanet()` and
`advance()` both age the effect, so the signature beat changes with refresh rate.

Focus also needs an actual composition. `focusStar()` aims at the center and punches in to `4.2`,
regardless of how much orbit needs to fit or which names are worth showing. `paint()` drops
colliding labels on each frame, so an orbit can take somebody's name away mid-read. There's no
durable marker for the person I picked, and no reciprocal cue on the map when I'm reading their
messages.

### Ranked fixes

1. **Give speech its own motion.** In `speak()` stamp the event time. In `drawPlanet()` emit a
   small ring at the planet, then let `renderRings()` carry a short colored arc along its orbit.
   Use elapsed time for the envelope, even when the orbit is hidden. Give clicks a steady
   selection bracket.
2. **Make activity readable at a glance.** Split `actNorm()` into channel and member mappings
   backed by recent message rates. Use a compressive curve with headroom. Share the channel
   mapping between `drawStar()` and `renderSystems()` so the sky and rail agree.
3. **Stage the selected system.** In `focusStar()` derive zoom from the projected outer orbit and
   the usable stage area. In `paint()` fade neighboring names, badges, and bloom during the
   approach. Keep the selected system centered as the galaxy turns.
4. **Make people easy to track and pick.** In `paint()` key hover and label placement by body
   identity across frames. Pin a selected nickname with a short leader line. In `pick()` prefer
   the frontmost visible disc when bodies overlap.
5. **Give the orbits depth.** Split `renderRings()` into rear and front segments around the body
   pass. In `drawPlanet()` aim the lighting at the projected parent star, and in `drawStar()`
   replace the plus-sign `lineTo()` strokes with a compact tapered flare.
6. **Quit yanking the transcript.** In `addRow()` follow new lines only when the reader is
   already near the bottom. Put a new-message counter above `.composer`, and let a `.row .nick`
   click select the corresponding planet.
7. **Draw a spiral worth navigating.** Give `makePopulation()` a dense ridge and a dark lane for
   each arm. In `paint()` shrink the core's broad gradient and fade the disc behind a focused
   system so it stops bleaching the labels.
8. **Get the debug UI out of the picture.** Move `#hudFps` into Graphics, collapse `.hud-top` to a
   location breadcrumb, and move `.chatopts` behind one control. Drive `.row` text size from the
   setting in `applyChatPrefs()`.

### Verdict

I'd open OrbChat to show somebody the idea. I wouldn't leave it open to follow a conversation.
I'd switch when it connects to my actual IRC rooms, holds my place in backscroll, and tells me
who just spoke faster than I can find their nick in the transcript.

---

## Ravi — the multiplayer and games critique

### The Hook

OrbChat makes a chat message a spatial event you can locate. One line lands in the transcript
while its author's planet flares, its orbit throws a ripple, and the channel star pulses. Zoomed
out, you can spot where conversation is happening. Zoomed in, you can see who spoke. The
transcript gives you the words. The interesting move is carrying the same event across all three
scales. Put a quiet `#help` beside a noisy `#dev` and a single flare in `#help` can tell you where
to look before you've read a line.

### The Trap

I can satisfy my curiosity by clicking one star, typing once, and watching a canned stranger
answer. Then I can spend more time tuning the nebula than doing anything with another person.
`simulate()` favors already-active stars and planets, then `speak()` makes them more active. The
demo manufactures a popularity loop and calls it a room.

A place starts to matter when my arrival changes what someone else can see or do. Give me a way
to show that I'm here, ask someone to come over, and find the exchange we were looking at
together. Keep those signals distinct. A big planet can tell me who's been talking. A small
planet with a clear presence marker can tell me who's around right now. That second answer is
what makes me stay.

### Multiplayer

- **Dock.** Click **Dock here** on a channel and your planet gets a solid rim visible to other
  clients. At galaxy zoom, the star shows how many people are docked. Looking around leaves your
  dock in place. Track each opted-in session's user ID, docked channel ID, and last heartbeat.
  Expire the rim on disconnect or timeout. Ordinary IRC members keep their planets throughout.
- **Meet Here.** Invite someone to a star or a specific line. The recipient gets a dashed route
  and an **Accept** button. On acceptance, their camera flies to the destination and the line is
  pinned in both transcripts. Either person can pan away. Track inviter, invitee, destination
  channel and optional message ID, expiry, and response. Check both users' access before
  revealing the destination.
- **Reply Arc.** Reply to a specific line and a thin arc briefly connects the two planets in that
  system. Click it to reveal the two lines together. If the original author has left, the
  transcript still opens the pair. Track message IDs, reply IDs, author IDs, and event time.
  Render arcs only for explicit replies so the visualization conveys a relationship people
  actually created.

### Game

**Signal Relay.** Three to six players opt into a 90-second cooperative round across three agreed
channels. A signal starts at the first star. Carry it around the triangle and back to the start
before time runs out.

For each leg, one player docks at the source and another at the destination. A comet laps the
source every 12 seconds. When it enters a marked arc, both stars show a five-second gate. The
source player presses **Transmit** and the destination player presses **Catch** within that gate.
A successful handoff sends a bright streak between stars and advances the route. A miss leaves
the signal at the source for the next lap. Players can change docks between attempts. Only gate
actions count.

The server owns the route, round clock, dock eligibility, and one accepted handoff per gate. Late
joiners see the current leg. The controls and countdown work in the sidebar with animation
paused. The conversation is about who can cover the next star while there's still time.

### Ranked fixes

1. **`speak()` and `docs()`** — Wire two real browser sessions through the README's proposed
   bridge. Feed incoming and sent messages through one event path. Label the simulated mode
   **Demo** where the green "connected" indicator sits today.
2. **`pushLine()` and `select()`** — Store every line by network, channel, and message ID. Today
   an off-channel flare increments unread and drops the text. A delayed canned reply can also
   land in whichever channel you switch to. Bind each event to its destination and mark it read
   when it's visible.
3. **`buildGalaxy()`** — Give your own membership a stable planet in every joined room. The
   default `#dev` omits it, so your first send pulses the star without showing where you spoke
   from. Keep other people's orbit slots stable through joins and departures.
4. **`renderPeople()` and `flashNick()`** — Give selection an outline and speech the ripple. Both
   the People list and canvas currently counterfeit speech on click. Resolve the clicked planet's
   channel before jumping to its transcript.
5. **`advance()`, `drawStar()`, and `drawPlanet()`** — Derive flare lifetimes from event
   timestamps. Paint currently changes their duration with frame rate and culling. Keep a static
   recent-speaker marker available with motion paused.
6. **`actNorm()`** — Give channels and people separate activity scales. Six of the eight starting
   TwistedNet stars already exceed the shared cap of 260. Use recent message rate with diminishing
   returns, and show who's present separately.
7. **`paint()` and `pick()`** — Prioritize the selected person and latest speaker over the highest
   activity score when labels collide. Store hover by stable ID. `paint()` recreates the objects
   it compares against the old hover reference.
8. **`addRow()`** — Preserve scroll position while someone reads backscroll. Count new lines below
   and offer a jump to latest. Today incoming chat can yank you away from the exchange you clicked
   a planet to find.

### Verdict

Build Dock and Meet Here before the game. Put three friends in two real rooms and watch whether
they use the map to find one another or move a conversation without prompting. If they do it
again on a second visit, OrbChat has the beginnings of a shared place. If they spend the session
in the transcript and touch the map once, you've built a handsome screensaver.

---

## Marta — the professional critique

### Does it look professional

No. The galaxy has a coherent art direction, and linking a speaker's flare to a transcript line is
worth keeping. The shell looks like a renderer test harness. FPS gets the same `.chip` treatment
as the current speaker, the top bar shows a build stamp, and `.chatopts` devotes three groups of
controls to formatting before you've read a word. Worse, `actNorm()` caps both people and channels
at 260 even though channel activity sums member activity. Six of TwistedNet's eight channels start
at the same target star size. The central visual encoding fails on the demo data.

### First run

**0–5 seconds.** On a clean load, `select(net.channels[0])` opens `#dev` beside a moving galaxy.
The green dot and `docs()` saying "connected" imply a real IRC session. There's no nickname
prompt, join control, or visible demo label. The bright core looks clickable, but `pick()` only
knows about channels and people.

**5–15 seconds.** You scan "Star systems" for channels. `renderSystems()` strips `#` from their
names while the transcript keeps it. Each row has an unlabeled activity bar, member count, and
sometimes an unread count. The galaxy legend explains the metaphor in dim type and disappears
entirely at 1040px. Click a channel and `focusStar()` flies in at 4.2×, switches Galaxy to Focus,
and leaves you to discover how Follow differs.

**15–30 seconds.** Open a channel with an unread badge. `select()` clears it, but `speak()` never
saved those off-channel messages. In People, clicking a name triggers a speaking flare and
highlights lines in the hidden Chat pane. Back in Chat, Send appends a local echo and schedules a
canned reply. The interface gives you every reason to mistake that exchange for delivery.

### Craft

`.chatopts` wraps into uneven rows as the chat column narrows. `.talkhead .topic` truncates
without a way to read the full topic there. A− and A+ change inherited sizes on `.log`, but `.row`
fixes its own font size. A+ widens the timestamp column in grid layouts while leaving the message
type alone. `.row .t` is about 2.0:1 against `.side`, and white on the default `.send:hover` is
about 3.0:1. At 1240px and below, `.body` ignores Wide chat and reserves 546px for the side
columns.

`paint()` recreates hit objects each frame, so `it === hover` stops matching after repaint. The
global key handler intercepts Space on focused buttons. `renderSystems()` and `renderPeople()`
replace focused nodes during activity. `#sky` has no keyboard or screen-reader interface. `#tabs`
exposes no selected state, `#log` has no announcement semantics, and the dialogs declare
themselves modal without managing focus.

Reduced motion defaults to Slow and still permits camera flights. `toggleLive()` stops ambient
events and orbit motion, but the camera still eases and the backdrop still twinkles. Empty
transcripts and People lists are blank. Startup errors change the browser title. `#testBtn`
returns a fabricated success, and `askRun()` calls `demoAnswer()` even after a key is entered.

### Performance and architecture risks

`step()` schedules `requestAnimationFrame` indefinitely, including when the scene settles.
`paint()` clears and fills the entire canvas, creates gradients and projection objects, rebuilds a
`Map` and several arrays, sorts bodies and labels, and measures text. `renderRings()` projects 55
points per ring at default quality before ripples. `project()` recomputes camera trigonometry for
each point. `drawStar()` and `drawPlanet()` also update animation state, making visible decay
depend on frame rate and culling.

The 400ms `setInterval` takes over after 800ms without a frame. It advances the same state on a
second clock, drops elapsed time beyond one second, and can still trigger DOM rebuilds through
`speak()`. Browser timer throttling makes this a poor substitute for queued message events.

`savePrefs()` synchronously writes both `localStorage` keys, including at boot through
`applyChatPrefs()`. Loads merge unvalidated values, and failures are swallowed. One HTML file is
convenient to distribute. Keeping `HISTORY`, rendering, camera motion, and DOM updates coupled
makes channel isolation and playback hard to test.

### Ranked fixes

1. **`docs()` and `#composer`** — Label the demo and its local sends. Tie connection and delivery
   states to the IRC transport before release.
2. **`speak()` and `pushLine()`** — Store messages by server and channel before incrementing
   unread. Bind delayed replies to the originating channel.
3. **`renderSystems()` and `renderPeople()`** — Update keyed buttons in place. Preserve focus and
   keep People ordering stable during navigation.
4. **`#sky`, `setTab()`, and `openGfx()`** — Expose equivalent DOM actions, announce selection,
   and manage dialog focus and return.
5. **`advance()` and `focusStar()`** — Separate messages from motion. Honor reduced motion with
   static effects and instant camera changes.
6. **`actNorm()` and `paint()`** — Give channels their own activity scale and match hover by
   stable identity.
7. **`.body`, `.chatopts`, and `.row`** — Make the rails collapsible, keep Wide chat functional,
   and apply text sizing to messages.
8. **`.row .t`, `.send:hover`, and `.composer textarea:focus`** — Raise contrast and add a clear
   focus indicator across controls.
9. **`step()`, `renderRings()`, and `savePrefs()`** — Reuse geometry and frame buffers, stop idle
   painting, remove the timer handoff, and validate preferences.
10. **`renderLog()`, `#testBtn`, and `askRun()`** — Show empty and failure states. Remove
   credential entry until it powers a real request.

### Verdict

I'd ship it as a labeled interactive demo. As an IRC client, it fails three release gates.
Delivery is simulated, unread history disappears, and live updates break keyboard navigation.
This is a source review. Frame pacing and assistive-technology behavior still need runtime
verification.

---

# Triage

All three agreed on the same three defects, which is why they were fixed first.

## Fixed in build 2026.12.28.5

| # | Finding | Fix |
|---|---|---|
| 1 | `actNorm()` capped channels and people at the same 260, so six of eight stars started at maximum size and the whole encoding was dead | split into `chanNorm()` / `memberNorm()` with their own scales, shared by `drawStar()` and `renderSystems()` |
| 2 | `it === hover` never matched, because `paint()` rebuilds the hit objects each frame | `bodyKey()` gives every body a stable identity; hover and selection compare keys |
| 3 | Clicking a person counterfeited speech | clicking now sets a steady selection bracket and resolves the person's channel; only `speak()` animates speech |
| 4 | Off-channel messages incremented unread and were never stored — the pip opened onto an empty transcript | `speak()` stores the line for its own channel first, then either appends it or marks it unread |
| 5 | Incoming chat yanked the reader out of backscroll | `addRow()` only follows when the reader is near the bottom, otherwise a **new messages** pill appears |
| 6 | A−/A+ did nothing to message text (`.row` pinned its own `12.3px`) | `.row` inherits from `.log`, so the size setting reaches the messages |
| 7 | `#testBtn` reported a fabricated success, and the UI implied a live IRC connection | the connection line reads **demo · no IRC connection**, the AI status says **not wired yet**, and Test connection reports that nothing was sent |
| 8 | `#dev` had no planet for you, so your first send pulsed the star with no visible source | `you` added to every channel |
| 9 | Space and letter shortcuts fired while a button had focus | the handler ignores key events aimed at buttons, links and fields |
| 10 | Star spikes read as guide-lines left on by the renderer | `flarePath()` draws tapered lens flares instead of straight strokes |
| 11 | Low contrast on timestamps and the send-button hover; no visible focus ring | contrast raised, `:focus-visible` added across controls |
| 12 | Wide chat was ignored below 1240px | the media query honours it |
| 13 | Core glow bleached the labels | core radius and alpha reduced |
| 14 | `pick()` returned the nearest body, not the frontmost | overlaps resolve to the body in front |

## Accepted, not yet built

- **Event timestamps for the speech envelope.** `speak()` should stamp the time and the draw
  functions should derive their decay from it, so the beat does not change with frame rate.
  Currently `advance()` and the draw functions both age it.
- **Frame-rate-independent camera and a label that cannot vanish mid-read.** Hover label
  placement should be keyed by body identity and pinned while it is being read.
- **Ambient occlusion of the fog: a rear/front split of the orbit rings** so an orbit passes
  behind its star rather than over it.
- **Reduced motion should mean static effects and instant camera moves**, not slower motion.
- **A dense ridge and a dark lane per spiral arm.** The galaxy is a scatter, not yet a spiral.
- **Accessibility**: `#sky` has no keyboard or screen-reader interface, `#tabs` exposes no
  selected state, the dialogs do not manage focus or return it, and `#log` has no announcement
  semantics.
- **DOM rebuilt instead of updated** in `renderSystems()` and `renderPeople()`, which steals
  focus from a keyboard user mid-interaction and resets hover.
- **Ravi's multiplayer set — Dock, Meet Here, Reply Arc — and the Signal Relay game.** These are
  the design answer to "why not a screensaver" and they are the next real feature work, ahead of
  any further visual polish. Each needs presence state the client does not yet have.
- **A real transport.** Everything above is ordering. Wire the IRC session, and the demo label
  comes off.
