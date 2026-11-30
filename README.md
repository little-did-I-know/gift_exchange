# Gift Exchange Live Draw

A gift exchange where everyone watches the draw together, live.

The host types in the names, picks a look, and shares one link. When the host presses **Start**, every viewer sees the same 3D reveal at the same moment, one pairing at a time: who is buying for whom.

## Features

- Rules: nobody draws themselves, and you can mark partners or other pairs who should never draw each other.
- Four themes and four 3D scenes: Cozy Holiday (names from a hat, or names rising out of fireplace smoke), Game Show (lottery ball machine), Minimal (hat or ball machine), Playful Pastel (unwrapping a gift).
- Runs entirely in the browser and is hosted as static files, so there is no server and no account.
- A results link at the end lets people look up the final list later.

## How it works

The host's browser is the hub. Viewers connect to it directly (peer-to-peer, using the free public PeerJS broker only to introduce the browsers). Names are never sent to any server: they travel from the host to the viewers directly, or live inside the `#` part of a results link, which browsers do not send anywhere.

**Limits to know about**

- The host must keep their tab open for the whole draw, and should use a laptop or desktop.
- Some strict work or school networks block peer-to-peer connections. A viewer who cannot connect is told to watch the host's screen share on the video call instead.
- If the host refreshes, the draw room comes back with the same link, paused on the same step. The host presses Resume.

## Develop

```
npm install
npm run dev      # http://localhost:5173
npm test         # unit and flow tests
npm run build    # outputs dist/
```

While developing, `#/preview/<theme>/<scene>?step=0&t=4000` shows one scene without a live session. Themes: `holiday`, `game-show`, `minimal`, `pastel`. Scenes: `hat`, `fireplace`, `ball-machine`, `gift-box`.

## Host from your own computer

You do not need GitHub Pages. You can serve the app from your own computer instead.

1. Install [Node.js](https://nodejs.org) (version 20 or newer), then in this folder run `npm install`.
2. Run `npm run host`. The first run builds the site; add `-- --rebuild` after code changes, or `-- --port 8080` to change the port.
3. It prints one or more network addresses, such as `http://192.168.1.20:4173/`. **Open the app on your computer using one of those addresses, not `localhost`.** The viewer link is built from the address you opened, and a `localhost` link only works on your own computer. The waiting room warns you if you do this by mistake.
4. Share the viewer link from the waiting room.

Who can join:

- **People on the same Wi-Fi or network** can open the link right away. If it does not load, allow Node.js through your computer's firewall for private networks.
- **People elsewhere** need a way to reach your computer. The simplest is a tunnel tool such as Cloudflare Tunnel (`cloudflared tunnel --url http://localhost:4173`) or ngrok. Open the public address it prints on your computer, then create the room there, and share the link from the waiting room.

Notes: the draw itself still connects browsers directly through the free PeerJS broker, so everyone needs an internet connection. Copy buttons may ask you to press Ctrl+C on plain `http` addresses, because browsers only allow automatic copying on secure pages.
## Deploy to GitHub Pages

1. Push this project to a GitHub repository whose default branch is `main`.
2. In the repository settings, open **Pages** and set **Source** to **GitHub Actions**.
3. Every push to `main` runs the tests, builds, and publishes the site.

## Project layout

- `src/draw`: the draw rules and validation
- `src/session`: the session state shared by host and viewers
- `src/net`: host and viewer connections (PeerJS, plus an in-memory network for tests)
- `src/scenes`: the 3D scenes (three.js and cannon-es)
- `src/flow`, `src/ui`: the screens
- `docs/superpowers`: the design and build plan