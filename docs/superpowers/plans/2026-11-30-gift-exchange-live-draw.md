# Gift Exchange Live Draw Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A GitHub Pages site where a host enters names and rules, shares a link, and presses Start to run a live, public, 3D-animated gift draw that every connected viewer watches at once.

**Architecture:** A pure TypeScript core (draw engine, results-link codec, session state reducer) is tested with Vitest. A thin PeerJS adapter makes the host's browser the hub: it holds the authoritative `SessionState` and broadcasts it to viewers. Three.js scenes (with cannon-es physics and particle effects) only stage a result that is already decided.

**Tech Stack:** Vite, TypeScript, Vitest, three, cannon-es, peerjs, lz-string. Deployed as static files via GitHub Actions to GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-11-30-gift-exchange-live-draw-design.md`

## Global Constraints

- Static hosting only (GitHub Pages): no server code, no secrets; Vite `base: './'`.
- Group size 3 to 30 (`MIN_PEOPLE = 3`, `MAX_PEOPLE = 30`); names max 20 characters (`MAX_NAME_LENGTH = 20`); duplicate names (case-insensitive, trimmed) rejected.
- Rules: everyone gives to one and receives from one; nobody draws themselves; `blocked` pairs (partners and excluded pairs) are mutual; A to B and B to A is allowed.
- Draw computed once at Start; randomness from `crypto.getRandomValues`.
- Names never go into any request; they travel peer-to-peer or inside the URL `#` fragment only.
- Themes and exact colors: Cozy Holiday (`#14301f`, `#f6ead2`, `#7a1f1f`, `#d9b36b`, serif), Game Show (`#4b1d8f`, `#1a0a3d`, `#ffd23f`, bold display), Minimal (`#f7f5f0`, `#1b1b1b`), Playful Pastel (`#ffe8f0`, `#d6336c`, `#339af0`, rounded).
- Scenes per theme: Holiday = hat + fireplace; Game Show = ball machine; Minimal = hat + ball machine (monochrome); Pastel = gift box.
- Render all user text with `textContent` or canvas text, never `innerHTML`.
- Reveal step length `STEP_DURATION_MS = 12000`; host can pause and resume; Start asks for confirmation.
- Host needs desktop; phones supported for viewers. Reduced-motion and no-WebGL get a 2D reveal.

## Review Focus

- Names with emoji, apostrophes, accents, or `<script>` text: shown literally everywhere (lists, textures, lobby), never executed. Pinned in Tasks 6 and 7.
- Three people with one blocked pair (or every pair blocked): Start is disabled with a message naming the conflict. Pinned in Task 2.
- Host refreshes mid-draw: same viewer link, draw resumes at the same step, viewers catch up. Pinned in Task 5.
- Viewer joins after the draw finished or while paused: sees the final list or the paused step, not a blank screen. Pinned in Task 4.
- 30 names of 20 characters each: results link either stays under `MAX_LINK_LENGTH = 2000` or falls back to plain text. Pinned in Task 3.

## File Structure

- `src/draw/types.ts`, `src/draw/draw.ts`: `Person`, `Setup`, `Assignment`, `validateSetup`, `computeDraw`
- `src/share/results.ts`: results-link codec and plain-text export
- `src/session/state.ts`: `SessionState` and the pure `reduce`
- `src/net/transport.ts`: `Transport` interface, in-memory fake in `src/net/memoryTransport.ts`; `src/net/peerTransport.ts` (PeerJS adapter); `src/net/host.ts`, `src/net/viewer.ts`
- `src/themes/themes.ts`: `Theme` definitions and the theme-to-scene map
- `src/scenes/scene.ts` (interface, factory), `textTexture.ts`, `fallback2d.ts`, `hat.ts`, `fireplace.ts`, `ballMachine.ts`, `giftBox.ts`
- `src/ui/setup.ts`, `lobby.ts`, `stage.ts`, `finale.ts`, `resultsPage.ts`; `src/main.ts` (hash router); `styles.css`
- `.github/workflows/deploy.yml`, `README.md`

### Task 1: Project scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.ts`, `.gitignore`, `src/smoke.test.ts`

**Interfaces:**
- Produces: `npm test` (Vitest, jsdom), `npm run build` (outputs `dist/`), `npm run dev`.

- [ ] **Step 1:** `git init`; add `.gitignore` containing `node_modules`, `dist`, `.superpowers/`.
- [ ] **Step 2:** Write `src/smoke.test.ts` asserting `1 + 1 === 2`; run `npx vitest run` and expect it to fail because Vitest is not installed.
- [ ] **Step 3:** `npm init`, install `three cannon-es peerjs lz-string` and dev deps `vite typescript vitest jsdom @types/three`; configure `vite.config.ts` with `base: './'` and Vitest `environment: 'jsdom'`; `index.html` mounts `<div id="app">`.
- [ ] **Step 4:** Run `npm test` (PASS) and `npm run build` (succeeds).
- [ ] **Step 5:** Commit `chore: scaffold vite typescript project`.

### Task 2: Draw engine

**Files:**
- Create: `src/draw/types.ts`, `src/draw/draw.ts`
- Test: `src/draw/draw.test.ts`

**Interfaces:**
- Produces: `Person { id: string; name: string }`; `Setup { people: Person[]; blocked: [string, string][] }`; `Assignment { giverId: string; receiverId: string }`; constants `MIN_PEOPLE`, `MAX_PEOPLE`, `MAX_NAME_LENGTH`;
  `validateSetup(setup: Setup): { ok: true } | { ok: false; code: 'too-few' | 'too-many' | 'duplicate-name' | 'empty-name' | 'name-too-long' | 'unknown-person' | 'infeasible'; message: string; names?: string[] }`;
  `computeDraw(setup: Setup, random?: () => number): Assignment[]` (throws if `validateSetup` fails; result is in reveal order).

- [ ] **Step 1: Failing tests** in `draw.test.ts`: for 100 random seeds with 6 people and blocked pairs `[a,b],[c,d]`, every person appears once as giver and once as receiver, nobody gives to self, no blocked pair in either direction; `validateSetup` returns `too-few` for 2 people, `too-many` for 31, `duplicate-name` for "Sam" and " sam ", `name-too-long` for 21 characters, `unknown-person` for a blocked id not in people; three people with blocked `[a,b]` is `infeasible` (message names "a"'s and "b"'s names); a person blocked from everyone else returns `infeasible` and `names` contains that person; A-to-B plus B-to-A is accepted for 4 people; with a fixed `random` the result is deterministic.
- [ ] **Step 2:** Run `npx vitest run src/draw`; expect FAIL (module missing).
- [ ] **Step 3:** Implement per signatures. Algorithm: shuffle givers (Fisher-Yates using `random`), depth-first assign each a random unused allowed receiver, backtrack on dead ends; default `random` built on `crypto.getRandomValues`. `infeasible` is detected by running the DFS to exhaustion (bounded because n ≤ 30 and constraint density is low; add a node-count cap that treats exhaustion as infeasible).
- [ ] **Step 4:** Run tests; expect PASS.
- [ ] **Step 5:** Commit `feat: draw engine with rules and validation`.

### Task 3: Results link codec

**Files:**
- Create: `src/share/results.ts`
- Test: `src/share/results.test.ts`

**Interfaces:**
- Consumes: `Person`, `Assignment` from Task 2.
- Produces: `MAX_LINK_LENGTH = 2000`; `encodeResults(people: Person[], assignments: Assignment[]): string` (fragment value); `decodeResults(fragment: string): { people: Person[]; assignments: Assignment[] } | null`; `buildResultsLink(baseUrl: string, people: Person[], assignments: Assignment[]): { kind: 'link'; url: string } | { kind: 'text'; text: string }`; `resultsAsText(people: Person[], assignments: Assignment[]): string` (one "Giver -> Receiver" line each).

- [ ] **Step 1: Failing tests:** round trip preserves names (including `"Zoë 🎁"` and `"O'Brien"`) and pairings; `decodeResults("garbage")` is `null`; 30 people with 20-character names yields `kind: 'link'` whose url length ≤ 2000 or `kind: 'text'` whose text lists 30 lines.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Encode `[names, [giverIndex, receiverIndex]...]` as JSON compressed with `LZString.compressToEncodedURIComponent`; ids regenerated by index on decode.
- [ ] **Step 4:** Run; expect PASS.
- [ ] **Step 5:** Commit `feat: results link codec`.

### Task 4: Session state reducer

**Files:**
- Create: `src/session/state.ts`
- Test: `src/session/state.test.ts`

**Interfaces:**
- Consumes: `Person`, `Assignment`.
- Produces: `SceneId = 'hat' | 'fireplace' | 'ball-machine' | 'gift-box'`; `ThemeId = 'holiday' | 'game-show' | 'minimal' | 'pastel'`;
  `SessionState { phase: 'lobby' | 'live' | 'done'; themeId: ThemeId; sceneId: SceneId; people: Person[]; assignments: Assignment[]; stepIndex: number; stepStartedAt: number; paused: boolean; pausedElapsedMs: number; viewers: { id: string; name: string }[] }`;
  `SessionAction = { type: 'viewer-joined'; id: string; name: string } | { type: 'viewer-left'; id: string } | { type: 'viewer-removed'; id: string } | { type: 'start'; assignments: Assignment[]; now: number } | { type: 'advance'; now: number } | { type: 'pause'; now: number } | { type: 'resume'; now: number }`;
  `reduce(state: SessionState, action: SessionAction): SessionState` (returns a new object, never mutates);
  `currentStepOffsetMs(state: SessionState, now: number): number`; `initialState(themeId: ThemeId, sceneId: SceneId, people: Person[]): SessionState`.

- [ ] **Step 1: Failing tests:** `start` moves to `live` at `stepIndex 0`; `advance` on the last step sets `done`; `pause` then `resume` preserves the elapsed offset (`currentStepOffsetMs` is unchanged across a 5000 ms pause); a `viewer-joined` after `done` leaves the phase `done` and keeps all assignments; `reduce` does not mutate the input (deep-frozen state passes); two viewers with the same name both appear (unique ids).
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement as a pure function with immutable updates.
- [ ] **Step 4:** Run; expect PASS.
- [ ] **Step 5:** Commit `feat: session state reducer`.

### Task 5: Networking (host and viewer)

**Files:**
- Create: `src/net/transport.ts`, `src/net/memoryTransport.ts`, `src/net/peerTransport.ts`, `src/net/host.ts`, `src/net/viewer.ts`
- Test: `src/net/session.test.ts`

**Interfaces:**
- Consumes: `SessionState`, `SessionAction`, `reduce` (Task 4); `computeDraw` (Task 2).
- Produces: `Transport { hostId: string; broadcast(msg: WireMessage): void; sendTo(peerId: string, msg: WireMessage): void; onMessage(cb: (from: string, msg: WireMessage) => void): void; onPeerJoin(cb: (peerId: string) => void): void; onPeerLeave(cb: (peerId: string) => void): void; close(): void }`;
  `WireMessage = { t: 'hello'; name: string } | { t: 'state'; state: SessionState; sentAt: number } | { t: 'bye' }`;
  `createHostSession(transport: Transport, initial: SessionState, deps: { now: () => number; setTimer: (fn: () => void, ms: number) => unknown; store: Storage }): HostSession` where `HostSession { getState(): SessionState; start(): void; pause(): void; resume(): void; removeViewer(id: string): void; subscribe(cb: (s: SessionState) => void): () => void }`;
  `joinSession(transport: Transport, name: string, now: () => number): ViewerSession` where `ViewerSession { subscribe(cb: (s: SessionState, offsetMs: number) => void): () => void; status(): 'connecting' | 'connected' | 'host-lost' }`;
  `createPeerTransportHost(savedId: string | null): Promise<Transport>` and `createPeerTransportViewer(hostId: string): Promise<Transport>` (PeerJS wrappers); `loadSavedHost(store: Storage): { hostId: string; state: SessionState } | null`.

- [ ] **Step 1: Failing tests** using the in-memory transport: a viewer receives the current state on `hello`; after `start()` every viewer sees `phase: 'live'` with identical `assignments`; auto-advance fires after `STEP_DURATION_MS` through the injected `setTimer` and finishes in `done`; a viewer joining mid-step receives an offset ≈ the elapsed time; a viewer joining while paused receives `paused: true`; simulating a host restart with `loadSavedHost` restores the same `hostId` and `stepIndex`, and viewers resume updates; closing the host transport sets viewer `status()` to `host-lost`.
- [ ] **Step 2:** Run `npx vitest run src/net`; expect FAIL.
- [ ] **Step 3:** Implement host as the single reducer owner that broadcasts `state` on every change and persists `{ hostId, state }` to `store`; viewer applies messages and computes offset as `now() - sentAt + (live ? currentStepOffsetMs : 0)` via the `sentAt` field. The PeerJS adapter wraps `Peer` and `DataConnection` behind `Transport`, reusing the saved id; it is exercised in the browser check in Task 12, not unit tests.
- [ ] **Step 4:** Run; expect PASS.
- [ ] **Step 5:** Commit `feat: host and viewer sessions over transport`.

### Task 6: Themes, screens and routing

**Files:**
- Create: `src/themes/themes.ts`, `src/ui/setup.ts`, `src/ui/lobby.ts`, `src/ui/finale.ts`, `src/ui/resultsPage.ts`, `src/ui/dom.ts`, `styles.css`; modify `src/main.ts`
- Test: `src/themes/themes.test.ts`, `src/ui/setup.test.ts`

**Interfaces:**
- Consumes: `validateSetup`, `computeDraw`, `buildResultsLink`, `createHostSession`, `joinSession`.
- Produces: `Theme { id: ThemeId; label: string; colors: Record<string, string>; fontFamily: string; scenes: SceneId[]; defaultScene: SceneId }`; `THEMES: Theme[]`; `applyTheme(theme: Theme, root: HTMLElement): void`; `el(tag: string, props?: Record<string, string>, ...children: (string | Node)[]): HTMLElement` (text children via `textContent`); `renderSetup(root: HTMLElement, onReady: (setup: Setup, themeId: ThemeId, sceneId: SceneId) => void): void`; `renderLobby`, `renderFinale`, `renderResultsPage`; routes: `#/` (setup, then host lobby), `#/watch/<hostId>` (viewer), `#/results/<fragment>` (static results).

- [ ] **Step 1: Failing tests:** `THEMES` has exactly the four ids with scene lists from the spec (Holiday `['hat','fireplace']`, Game Show `['ball-machine']`, Minimal `['hat','ball-machine']`, Pastel `['gift-box']`) and the exact hex colors in Global Constraints; the setup screen with the name `<img src=x onerror=alert(1)>` creates no `img` element in the DOM and shows the text literally; the Start button is disabled and shows the `infeasible` message for the 3-person blocked case.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement screens with `el()` only; setup collects names, partner and exclusion pairs, theme, scene; lobby shows the viewer link with Copy, the viewer list with Remove buttons, and Start behind a `confirm`-style in-page dialog; finale shows the list, Copy results link, and a plain-text fallback when `buildResultsLink` returns `kind: 'text'`.
- [ ] **Step 4:** Run; expect PASS. Run `npm run build`.
- [ ] **Step 5:** Commit `feat: themes, setup, lobby, finale and routing`.

### Task 7: Scene framework and Holiday hat scene

**Files:**
- Create: `src/scenes/scene.ts`, `src/scenes/textTexture.ts`, `src/scenes/fallback2d.ts`, `src/scenes/hat.ts`, `src/ui/stage.ts`
- Test: `src/scenes/textTexture.test.ts`, `src/scenes/scene.test.ts`

**Interfaces:**
- Consumes: `Theme`, `SceneId`.
- Produces: `Scene { mount(container: HTMLElement, theme: Theme): void; showIdle(): void; reveal(giver: string, receiver: string, startOffsetMs: number): Promise<void>; dispose(): void }`; `createScene(id: SceneId, opts: { webgl: boolean; reducedMotion: boolean }): Scene` (falls back to `Fallback2dScene` when `webgl` is false or `reducedMotion` is true); `fitText(text: string, maxWidth: number, measure: (s: string) => number): { lines: string[]; fontScale: number }`; `drawNameTexture(text: string, theme: Theme): HTMLCanvasElement`; `hasWebGL(): boolean`; `renderStage(root: HTMLElement, state: SessionState, offsetMs: number, theme: Theme): void`.

- [ ] **Step 1: Failing tests:** `fitText` keeps a 20-character name within `maxWidth` by shrinking `fontScale` or wrapping, never returns empty `lines` for non-empty input, and handles `"🎁🎁🎁"` without throwing; `createScene('hat', { webgl: false, reducedMotion: false })` returns the 2D fallback and its `reveal` resolves and puts both names into the container via `textContent`.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement the factory and the 2D fallback first; then the hat scene in three.js with cannon-es: slips with simple rigid bodies tumbling in a hat, the chosen slip (given by `receiver`) is nudged out by an applied impulse, unfolds (scale and rotation tween) and shows the `drawNameTexture`. `startOffsetMs` skips ahead by fast-forwarding the tween clock. Idle state shuffles gently. Snow particles for Holiday.
- [ ] **Step 4:** Run tests; expect PASS. Run `npm run dev` and use the browser to confirm the hat reveal shows "Jordan" for a test pairing and that opening mid-step jumps ahead.
- [ ] **Step 5:** Commit `feat: scene framework, fallback and hat scene`.

### Task 8: Fireplace scene

**Files:**
- Create: `src/scenes/fireplace.ts`
- Test: `src/scenes/fireplace.test.ts`

**Interfaces:**
- Consumes: `Scene`, `drawNameTexture`, `fitText`.
- Produces: `class FireplaceScene implements Scene`; `sampleTextPoints(canvas: HTMLCanvasElement, count: number): { x: number; y: number }[]` (points inside the glyphs, normalized to 0..1).

- [ ] **Step 1: Failing test:** `sampleTextPoints` on a canvas with text returns `count` points all within 0..1 and none for an empty canvas (returns `[]`); jsdom canvas is stubbed with a fake pixel buffer.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement `FireplaceScene`: hearth geometry, flickering warm point light, fire as additive-blended sprite particles; for a reveal, smoke particles rise and move toward the sampled glyph points, hold about 3 seconds, then disperse. Idle shows the fire only.
- [ ] **Step 4:** Run; expect PASS. Check in the browser that the name is legible out of smoke, on both a short and a 20-character name.
- [ ] **Step 5:** Commit `feat: fireplace scene with smoke names`.

### Task 9: Ball machine scene

**Files:**
- Create: `src/scenes/ballMachine.ts`
- Test: `src/scenes/ballMachine.test.ts`

**Interfaces:**
- Consumes: `Scene`, `Theme`.
- Produces: `class BallMachineScene implements Scene`; `ballColors(theme: Theme, count: number): string[]` (multicolor for Game Show, grayscale for Minimal).

- [ ] **Step 1: Failing tests:** `ballColors` returns `count` strings, all grayscale hex for the Minimal theme and not all gray for Game Show.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement a glass sphere with cannon-es balls tumbling under a rotating agitation force, a chute, and the chosen ball guided out and opened to show the name texture.
- [ ] **Step 4:** Run; expect PASS. Verify in the browser under both themes.
- [ ] **Step 5:** Commit `feat: ball machine scene`.

### Task 10: Gift box scene

**Files:**
- Create: `src/scenes/giftBox.ts`
- Test: `src/scenes/giftBox.test.ts`

**Interfaces:**
- Consumes: `Scene`, `Theme`.
- Produces: `class GiftBoxScene implements Scene`; `shakeAngle(tMs: number): number` (radians, zero outside the shake window).

- [ ] **Step 1: Failing tests:** `shakeAngle(0)` is `0`, nonzero inside the shake window (about 1000 to 2000 ms), and `0` after 2500 ms.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement: wrapped box with ribbon, shake, lid swinging off with weight, and the name card rising with a soft glow.
- [ ] **Step 4:** Run; expect PASS. Verify in the browser.
- [ ] **Step 5:** Commit `feat: gift box scene`.

### Task 11: Wire the live flow

**Files:**
- Modify: `src/main.ts`, `src/ui/stage.ts`, `src/ui/lobby.ts`, `src/ui/finale.ts`
- Test: `src/ui/flow.test.ts`

**Interfaces:**
- Consumes: everything above.
- Produces: end-to-end host and viewer flow with a waiting scene in the lobby, the stage with a running pairings list, host pause and resume controls, the finale, "host disconnected" and "can't connect, ask the host to share their screen" messages.

- [ ] **Step 1: Failing test** using the in-memory transport: a host and two viewers go from lobby to `done`; each viewer's rendered list ends with the same pairings; a viewer joining after `done` sees the finale list; removing a viewer drops it from the host's lobby.
- [ ] **Step 2:** Run; expect FAIL.
- [ ] **Step 3:** Implement the wiring: `main.ts` routes, builds the PeerJS transports, instantiates `createHostSession`/`joinSession`, and drives `renderStage` from state updates.
- [ ] **Step 4:** Run `npm test` and `npm run build`; expect PASS.
- [ ] **Step 5:** Commit `feat: wire live draw flow`.

### Task 12: Deploy, docs and real-browser check

**Files:**
- Create: `.github/workflows/deploy.yml`, `README.md`

- [ ] **Step 1:** Add the Pages workflow (checkout, Node, `npm ci`, `npm test`, `npm run build`, upload `dist`, deploy).
- [ ] **Step 2:** README: what it is, how to run, how to deploy, the connection limits, and the screen-share fallback.
- [ ] **Step 3:** Run `npm run build` and `npm run dev`; in two browser windows (host and viewer) confirm the lobby, Start, all four themes' scenes, and the results link.
- [ ] **Step 4:** Commit `docs: readme and pages deploy`.
