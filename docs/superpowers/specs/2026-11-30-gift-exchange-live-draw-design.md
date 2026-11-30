# Gift Exchange Live Draw: Design

Date: 2026-11-30
Status: Draft for review (not yet approved)

## Intent and why

A host gathers a group of friends, family or coworkers who are in different places, usually on a video call. The host enters the names, shares a link, and everyone opens it. When the host presses **Start**, everyone watches the same draw, live and together, as it reveals who is buying a gift for whom, one pairing at a time. The reveal is a public show, like a raffle drawing. It should feel like an event: realistic 3D scenes, themed looks, and suspense.

The goal is the shared moment. A spreadsheet or "secret santa" email can already produce the pairings. This tool exists to make the reveal fun to watch together.

## Goals

- The host enters the names (and optional rules) and can start a live draw whenever they choose, with no scheduled time or countdown.
- Everyone with the link watches the same reveal at the same moment on their own device.
- The draw is fair, and honors the exclusion and partner rules.
- Realistic-looking 3D animated scenes, in four selectable themes.
- Hosted entirely on GitHub Pages: no server of our own, no accounts, no cost.

## Non-goals (v1)

- **Private or secret draws** where each person learns only their own match. The reveal is public by design.
- Accounts, logins, or any persistent server-side storage.
- Editing the guest list after the draw starts.
- Wish lists, budgets, or messaging between participants.
- Sound and music (a possible later addition).

## Anti-goals (a failure even if it technically works)

- Viewers seeing different results from each other.
- A draw that quietly violates a rule (someone drawing themselves, or a partner or excluded pair drawing each other).
- Animations that look cheap or janky. The point is the show.
- A setup so fiddly that the host needs technical help.

## Rules of the draw

1. Everyone gives to exactly one person and receives from exactly one person.
2. Nobody draws themselves.
3. The host can mark **partners** (significant others) and other **excluded pairs**. A marked pair can never draw each other, in either direction. (My call: both kinds behave identically and are mutual. They are separate labels in the UI only for clarity.)
4. If the rules make a valid draw impossible, the host sees that before starting, with a plain message saying which rules are the problem. Nothing is drawn.
5. The draw is computed once, when the host presses Start, and is fixed from then on.
6. Supported group size: 3 to 30 people. (My call.)

## How it works

### Host flow

1. Open the site and pick a theme and scene.
2. Enter names, and optionally mark partners and excluded pairs.
3. The host receives a **viewer link**. They share it (text, email, the video call chat). The page then shows a **lobby** listing who has joined.
4. When ready, the host presses **Start**. The draw is computed and the reveal begins on every connected screen.
5. After the final pairing, the host can copy a **results link** (see below) so people can look it up later.

### Viewer flow

1. Open the viewer link. Optionally enter a display name to appear in the lobby.
2. Wait in the lobby with a themed "waiting for the host" scene.
3. Watch the reveal when the host starts it.
4. Someone who joins mid-draw sees the pairings revealed so far and then catches up to the current moment.

### Reveal

Pairings are revealed one at a time: the giver is shown, then the 3D scene reveals who they are buying for. A running list of completed pairings sits beside the scene. The draw auto-advances with a pause between pairings (pacing is the builder's call; roughly 10 to 15 seconds each). The host can pause and resume. The finale shows the full list.

### Results link

The live draw leaves nothing stored anywhere once the host closes their tab. To let people check later, the finale offers a **results link**: the final pairings encoded into the link's `#` fragment, which browsers never send to any server. Anyone who opens it sees the final list, with no live session needed. This is my addition and I'd like it checked.

## Themes and scenes

A theme sets the colors, fonts, lighting and the scene options. The host picks a theme, then a scene within it.

| Theme | Look (from the approved mockups) | Scenes |
|---|---|---|
| **Cozy Holiday** | Deep green (`#14301f`), cream (`#f6ead2`), red (`#7a1f1f`), gold (`#d9b36b`); serif type; snow | Names from a hat; **Fireplace** |
| **Game Show** | Purple (`#4b1d8f` to `#1a0a3d`) with yellow (`#ffd23f`); bold display type | Lottery ball machine |
| **Minimal** | Off-white (`#f7f5f0`), ink (`#1b1b1b`); quiet fades | Names from a hat; Lottery ball machine (monochrome sets) |
| **Playful Pastel** | Pink (`#ffe8f0`), magenta and blue accents; rounded, friendly | Gift box |

Scene descriptions:

- **Names from a hat:** paper slips flutter and shuffle in a hat. One is pulled out, unfolds and shows the name.
- **Lottery ball machine:** colored balls collide and tumble in a glass globe. One rolls down the chute and opens to show the name.
- **Gift box:** a wrapped box shakes, the lid swings off, and a name card rises out.
- **Fireplace (Holiday only, added at the host's request):** a crackling fire in a hearth. Names emerge from the smoke: smoke wisps drift up and gather into the letters of the name, hold for a moment, then disperse. The fire and smoke are particle effects, lit warmly and flickering.

The slot-machine spin from the early mockups is dropped, since it isn't 3D.

## Approaches considered

### How viewers see the same draw live

- **Seeded link, no server.** Names, a seed and a start time go in the link and every browser computes the same draw. Free and simple, but it only supports a scheduled start. The host asked for a live Start button, so this was rejected.
- **A. Peer-to-peer, host as the hub (chosen).** The host's browser is the hub. Viewers connect directly through the link using WebRTC, via the free public PeerJS signaling broker. Free, no accounts, stays on GitHub Pages. Trade-offs: the host must keep their tab open; some strict networks block peer connections; the free broker has no uptime guarantee.
- **B. Free realtime service (Firebase or Supabase).** Sturdier (the draw survives the host dropping), but needs an account and a key. Not chosen. The host picked A.

### How the 3D is built

- **Chosen (my call):** three.js for rendering and a physics engine (e.g. Rapier or cannon-es) for the tumbling balls, slips, and lids, with a particle system for fire, smoke and snow.
- **Result is predetermined:** the draw is computed first. The physics is staging only: the animation is guided so the chosen ball, slip, card or smoke name is always the one revealed. This keeps every viewer on the same result even if their browsers simulate physics slightly differently.

## Decisions made with the host

- Public reveal, scheduled-time idea dropped in favor of a live Start button.
- Peer-to-peer sync (approach A).
- Four themes with the scene pairings above, plus the Holiday fireplace.
- Default rules plus excluded pairs and partners.
- **Connection reliability is best effort.** No relay service. Some viewers on strict networks may not connect live. The fallbacks are the host sharing their screen on the video call and the results link afterward.

## My calls (please check these)

- Partners and excluded pairs behave the same and are mutual.
- Group size from 3 to 30. Names are capped at about 20 characters. Duplicate names are rejected.
- Pairs like A buying for B while B buys for A are allowed.
- Auto-advancing reveal with host pause and resume.
- Optional display name for viewers in the lobby. The lobby is a "who's here" list only, and the host can remove people from it.
- The host is in the draw only if they type their own name.
- The host needs a laptop or desktop (phones suspend background tabs). Phones are supported for viewers.
- Sync: the host broadcasts events and each screen animates locally. A one- to two-second difference between viewers is acceptable. Late joiners and reconnecting viewers jump to the current moment.
- The host's viewer link survives a refresh (the connection ID is saved), and only one host tab is supported.
- Start asks for confirmation. After it begins, a restart means a new draw.
- Randomness uses the browser's secure random source. The draw is not independently verifiable.
- The results link at the finale. Names are compressed to keep it short. If it is still too long, the finale offers the list as plain text. The link is public, like the draw.
- If the rules make a draw impossible, the message names the pairs that conflict where practical, or otherwise asks the host to remove some rules.
- The Minimal theme offers both the hat and the ball machine.
- Delivery is incremental: the draw engine and live connection first, then the Holiday theme end to end, then the other themes. Target a mid-range phone from the last few years at a smooth frame rate, with the 2D fallback below that.
- Sound is out of scope for v1.
- Build with a static bundler (Vite) and deploy the built output to GitHub Pages.

## Constraints

- GitHub Pages: static files only, so no server code and no secrets.
- The only third-party service is the PeerJS public broker, used just to connect browsers. It sees connection details, not names, which pass directly between browsers.
- Names are never put in any request to a service. They live in the host's browser and travel peer-to-peer.
- Must run on current Chrome, Safari, Firefox and Edge, on both desktop and phones, since viewers will join from whatever they have.

## Failure behavior

- **Host refreshes or briefly disconnects:** the draw state is saved in the host's browser, and the host resumes where it left off. Viewers reconnect automatically and catch up.
- **Host closes the tab for good mid-draw:** viewers see a clear "host disconnected" message and, if the draw had finished, can still use the results link.
- **A viewer can't connect** (blocked network, flaky broker): they see a plain explanation that suggests watching the host's screen share on the video call, and the host can send them the results link after the finale.
- **No WebGL or very weak device:** a simple 2D version of the reveal (names appear in the theme's colors) so nobody is locked out.
- **Reduced-motion preference:** gentler motion and no flashing effects.

## Left to the builder

- The exact 3D art: models, materials, camera moves, lighting, particle tuning.
- Choice of physics library and rendering details.
- Reveal pacing and timing.
- The layout of the setup, lobby and finale screens (within each theme's look).
- Wording of messages and errors.
- The shuffle algorithm, as long as it meets the rules and is fair. A random assignment that retries or backtracks is fine.
- Testing approach, including how to test the draw rules thoroughly.
