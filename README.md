# Gift Exchange Live Draw

A gift exchange where everyone watches the draw together, live.

The host types in the names, picks a look, and shares one link. When the host presses **Start**, every viewer sees the same 3D reveal at the same moment, one pairing at a time: who is buying for whom.

It runs entirely in the browser. There is no server of its own, no account to make, and nothing to pay for.

## Contents

- [How to run a draw](#how-to-run-a-draw)
- [Rules and fairness](#rules-and-fairness)
- [Themes and scenes](#themes-and-scenes)
- [Where to host it](#where-to-host-it)
- [Troubleshooting](#troubleshooting)
- [Privacy](#privacy)
- [Develop](#develop)
- [Project layout](#project-layout)

## How to run a draw

**As the host**

1. Open the app on a laptop or desktop.
2. Type everyone's name, one per line (3 to 30 people, up to 20 characters each).
3. Optionally add rules: partners, or other pairs who should not draw each other.
4. Pick a theme and a scene, then press **Create draw room**.
5. Copy the link from the waiting room and send it to everyone (text, email, the video call chat). You can see who has joined and remove anyone.
6. When everyone is here, press **Start the draw** and confirm. The reveal runs by itself, about 12 seconds per pairing. You can **Pause** and **Resume**.
7. At the end, copy the **results link** so people can look up the final list later.

Keep the host tab open until the draw finishes. The room lives in the host's browser.

**As a viewer**

1. Open the link the host sent you and type your name (optional).
2. Wait in the waiting room. When the host starts, you will see the same reveal as everyone else.
3. At the end you get the full list.

## Rules and fairness

- Everyone gives to exactly one person and receives from exactly one person.
- Nobody draws themselves.
- Partners and excluded pairs never draw each other, in either direction. If your rules make a draw impossible, the setup screen tells you which people are the problem and does not let you start.
- Two people can draw each other (A buys for B and B buys for A) unless you add a rule against it.
- Names must be different (ignoring capital letters and spaces).
- The draw is made once, at the moment the host presses Start, using the browser's secure random number generator. Every valid arrangement is equally likely.

## Themes and scenes

| Theme | Scenes |
|---|---|
| Cozy Holiday | Names from a hat, or a **fireplace** where each name rises out of the smoke |
| Game Show | Lottery ball machine |
| Minimal | Names from a hat, or the ball machine (in black and white) |
| Playful Pastel | Unwrapping a gift |

### What the reveals look like

| Names from a hat (Cozy Holiday) | Fireplace (Cozy Holiday) |
|---|---|
| ![A folded slip rises from a felt hat and opens to reveal the name](docs/media/hat-holiday.gif) | ![A name emerges in the smoke above a flickering hearth](docs/media/fireplace-holiday.gif) |

| Lottery ball machine (Game Show) | Unwrapping a gift (Playful Pastel) |
|---|---|
| ![Numbered balls tumble in a lottery machine before one opens to reveal the name](docs/media/ball-machine-game-show.gif) | ![A gift box opens in a burst of confetti and a name card rises out](docs/media/gift-box-pastel.gif) |

The GIFs show sample names at 8 frames per second. The live app plays the Blender renders at 24 frames per second and adds the recipient's name in the browser. The Minimal theme shows the hat and ball machine in black and white. If a video cannot play, the app uses the real-time version of the scene.

Devices without 3D support, and people who have asked their computer for reduced motion, get a simple text reveal instead, so nobody is locked out.

## Where to host it

You need to put the app somewhere people can open it. Pick one.

### Option A: GitHub Pages (free, always on)

1. Push this project to a GitHub repository whose default branch is `main`.
2. In the repository settings, open **Pages** and set **Source** to **GitHub Actions**.
3. Every push to `main` runs the tests, builds, and publishes the site. Share the address GitHub gives you.

### Option B: From your own computer

1. Install [Node.js](https://nodejs.org) (version 20 or newer), then in this folder run `npm install`.
2. Run `npm run host`. The first run builds the site. Add `-- --rebuild` after code changes, or `-- --port 8080` to change the port.
3. It prints one or more network addresses, such as `http://192.168.1.20:4173/`. **Open the app on your computer using one of those addresses, not `localhost`.** The viewer link is built from the address you opened, and a `localhost` link only works on your own computer. The waiting room warns you if you do this by mistake.
4. Share the viewer link from the waiting room.

Who can join:

- **People on the same Wi-Fi or network** can open the link right away. If it does not load, allow Node.js through your computer's firewall for private networks.
- **People elsewhere** need a way to reach your computer. The simplest is a tunnel tool such as Cloudflare Tunnel (`cloudflared tunnel --url http://localhost:4173`) or ngrok. Open the public address it prints on your computer, then create the room there, and share the link from the waiting room.

Copy buttons may ask you to press Ctrl+C on plain `http` addresses, because browsers only allow automatic copying on secure pages.

## Troubleshooting

**A viewer cannot connect.** The app connects browsers directly to each other. A few strict work or school networks block that. The viewer sees a message saying so. The easy fix is for the host to **share their screen** on the video call, since everyone is on one anyway. The host can also send the results link afterwards.

**The host refreshed the page.** The draw room comes back with the same link. If a draw was running, it comes back **paused** and replays the current pairing from its start. Press **Resume**. Viewers reconnect by themselves.

**The host closed the tab.** Viewers see "The host disconnected". If the draw had finished, the results link still works.

**The waiting room warns that the link only works on this computer.** You opened the app through `localhost`. Open it using the network address printed by `npm run host`, or your tunnel address, and create the room again.

**"This draw room is full."** A room holds up to 100 viewers.

**The results link is missing and a plain list is shown instead.** The list was too long to fit in a link. Copy the list and send it as text.

## Privacy

- Names are never sent to any server. They travel from the host's browser straight to the viewers' browsers, or live inside the `#` part of a results link, which browsers do not send anywhere.
- The only outside service is the free public PeerJS broker, which introduces browsers to each other. It sees connection details, not names.
- Viewer names are cleaned (control characters and text-direction tricks are removed) and shown as plain text everywhere.
- The results link is public: anyone who has it can see the list. The draw itself is public by design.

## Develop

```
npm install
npm run dev      # http://localhost:5173
npm test         # unit and flow tests
npm run build    # outputs dist/
npm run host     # serve the built site from this computer
```

While developing, `#/preview/<theme>/<scene>?step=0&t=4000` shows one scene without a live session. Themes: `holiday`, `game-show`, `minimal`, `pastel`. Scenes: `hat`, `fireplace`, `ball-machine`, `gift-box`.

The editable Blender scenes are [Hat](docs/media/hat.blend), [Fireplace](docs/media/fireplace.blend), [Ball machine](docs/media/ball-machine.blend), and [Gift box](docs/media/gift-box.blend). To rebuild a scene and its bundled MP4 with Blender 5.3, run `blender -b -t 12 --python-exit-code 1 --python scripts/gift_box.py` from the repository root. Use `hat.py`, `fireplace.py`, or `ball_machine.py` in place of `gift_box.py` for the corresponding reveal. Substitute the Blender executable path if Blender is outside your PATH.

Built with Vite, TypeScript, three.js (3D), cannon-es (physics), PeerJS (connections) and Vitest (tests).

## Project layout

- `src/draw`: the draw rules, validation and the fair shuffle
- `src/session`: the session state shared by host and viewers
- `src/net`: host and viewer connections (PeerJS, plus an in-memory network for tests)
- `src/scenes`: the 3D scenes
- `src/flow`, `src/ui`: the host, viewer and results screens
- `src/share`: the results link
- `scripts/serve.mjs`: the `npm run host` command
- `docs/superpowers`: the design and build plan
