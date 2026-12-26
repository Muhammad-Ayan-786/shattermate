# Shattermate (began as Skygambit): working rules

Cinematic 3D chess for the browser. Requirements, folders, versions and phases are in `SRS.md`: read it first.

## Rules
- One phase at a time. At the end say how to run it and what to check, then stop until the user approves.
- Recommend one way forward. Do not offer lists of options. The knight and the music were the exceptions: the user picked those.
- Commit after each approved phase, not before. Never push or deploy unless asked.
- Before downloading any model, sound, music or font, show its source and licence and wait for approval. Record it in `CREDITS.md`.
- Check official docs for library behaviour instead of guessing. Pin exact versions.
- three stays on 0.187.0 until `postprocessing` supports a newer one.
- Report only measured frame rates and Lighthouse scores, with screen size, quality level and device.
- Use plain words with the user.

## Code
- `src/core` is plain TypeScript. It never imports React, three.js or anything from `src/scene`.
- Every move is a `MoveMessage` that goes through the core. The scene, HUD, sound and saves only react to state.
- The game state updates at once; animation catches up. An animation must never decide what is legal, or block play for more than 2 seconds.
- `state` also changes when the clocks stop or start. To notice a move or a new game, compare `state.moves`, not `state`.
- The layer over the board lets clicks through (`pointer-events-none`). Anything pressable in it needs `pointer-events-auto`.
- Who plays each side is `state.seats`. The computer is a seat that offers a `MoveMessage`, like any other player; it never moves pieces itself.
- Replays and puzzles borrow the board: `mode` in the game store says whose position is shown. `leave()` gives it back. Only `mode === 'game'` is saved, clocked or answered by the computer.
- The landing page (`Landing.tsx`) is a film in six scenes. One wheel turn, swipe or key is one scene; it writes the place in the film to `stores/tour.ts`, and the camera (`camera/tour.ts`) and the pieces follow. The scenes are in `STOPS`; if they change, change both files. Its theme is `place` in the view store, so the player's choice is untouched.
- The name and its maker are in `src/core/brand.ts` (and `index.html`). The maker stands on the first and last scene of the landing page and in Settings. The logo is five pictures (whole in two sizes, letters, left king, right king) made from the real pieces; `ui/Logo.tsx` stacks them and lets the kings meet. In the main menu it leads to the front page. For another name, change the brand, then run `python tools/build_logo.py "NEW**NAME"` (`*` is a king) and the `logo` photos. Storage keys keep `skygambit`, or players lose their games.
- The camera's limits are in `camera/limits.ts` (tested): never into the board or a piece. Players may turn all the way round (the user's wish: the Moon may stand on the other side). In a two-player game each turn begins at that player's own front view, however the last one looked.
- `Taken.tsx` sets the taken pieces on two ledges beside the board, strongest first.
- The opening: `opening` in the view store says where it is (waiting, clash, blast, after). `stores/opening.ts` decides when it plays, `scene/pieces/Clash.ts` moves the real pieces, `app/Opening.tsx` holds the dark, the flash and Skip. It borrows the pieces through `PieceSet.interrupt`, so any move or new position ends it cleanly.
- A `requestAnimationFrame` loop on a page can run once more while the page is being removed, when its size is 0. Dividing by that size gave the camera no position, for good (fixed in phase 9).
- The game can be installed like an app: `public/manifest.webmanifest`, the icons and `src/app/install.ts`. There is no service worker, so it needs the internet. Browsers only allow it on https or localhost, so not through `npm run phone`.
- Panels are centred with the CSS `translate` property, so animations on them use `transform`.
- Share geometry and materials. No allocations inside the frame loop.
- Render passes run in `src/scene/passes.ts`: clouds, board reflection, far glass walls, then the scene without glass. The glass bends light using the last two.
- A theme is one entry in `src/scene/themes/themes.ts` (light, clouds, reflections, cameras) and its sky in `skies.ts`. The hall has no clouds: its stones are made in `Hall.tsx`. The board and pieces are the same in all four.
- Anything new in the scene is prepared by `Passes.prepare` before it is first drawn. A program that is missing there, or whose settings differ, is made during play and freezes the page: compare `skygambit.gl.info.programs.length` before and after, it must not grow. The surroundings do the same with a first run that draws nothing (`sky.ts`).
- Auto quality: the rules are in `src/scene/judge.ts` (tested), the watching in `auto.ts`, what counts as a phone in `device.ts`. A phone starts on `lite`, a level players cannot pick, and goes no higher than Low by itself.
- Every piece has a light twin with a fifth of the triangles, made by `pack_models.mjs` (`pawn_light` and so on). Reflections always use it, phones and Low use it for everything. Reflections and glass insides are only drawn again when the camera or a piece moves (`Passes.render`); High draws all of it every time. Whatever moves a piece must set `gl.shadowMap.needsUpdate`, or its reflection stays behind. Use `useQuality()`, not the setting itself.
- The sun is drawn in `sky/clouds.ts` (`SUN`). Its colours only show while the sky round it stays calmer than it is: more glow there turns it back into a white circle.
- Whatever a theme creates it must also dispose. Check `skygambit.gl.info.memory` after changing themes a few times: it must not grow.
- After changing a shader, check that its code really runs. three.js renames shader parts between versions, and an `#ifdef` on an old name is skipped without an error.

## Online (version 2)
- `server/` is a workspace with its own `package.json`. It runs the same `Game` from `src/core` as the browser. The game never imports from `server/`.
- Everything either side can say is in `src/core/online.ts`. A new message also needs its shape in `server/messages.ts`; one that is not there is refused. If an old page could not talk to a new server any more, raise `PROTOCOL`.
- The rules of a room are in `server/rooms.ts`: no network code, and the time comes from outside, so `tests/server/rooms.test.ts` uses a pretend clock. `server/server.ts` is the network part.
- In the browser, `src/online/online.ts` holds the connection and the room beside the pages, so Settings does not end a game. A move shows at once, then goes to the server; `take` puts the server's whole position back after any doubt. `game.keepsTime` is false online: only the server ends a game on time.
- What happens when somebody leaves is in `SRS.md`, 10.1 and 10.2. The times are `PATIENCE` in `src/core/online.ts`, used by the server to decide and by the page to count down. `src/pages/Messages.tsx` shows one message at a time, the most important first.
- Socket.IO forgets a message that arrives together with the end of the line. `leave` in `online.ts` therefore waits for the answer before it disconnects.
- A rematch swaps the seats in the room; a connection keeps its `Place`, whose side changes with it. Never copy the side out of it for later.
- Ending an attempt to connect by hand (`disconnect()` then `connect()`) left the line dead when tried: let Socket.IO try again by itself.
- `isComputer(seat)` asks whether a seat is an engine. `human`, `friend` and the levels are the seats.
- To test a bad connection for real, put a small relay between the page and the server that can refuse or go silent. Closing it in the browser's tools only shows part of it.
- The server uses its own time for every move, never the player's. A player never learns the other one's seat key.
- Browsers do not apply CORS to WebSockets: `allowRequest` in `server.ts` checks the site. The list is `SITE`; without it only this computer's own ports may connect.

## Look
- Obsidian #0B0B0D, ivory #EDE6D6, gold #C6A15B, ember #E0702F (sparingly). No purple, indigo, neon or gradient text. Blue only in the sky.
- All text in Hanken Grotesk: `font-title` for titles (light, close), `herald` for Check and Checkmate (capitals, wide). Bodoni Moda only on the board. The logo is a picture, not typed.
- Text over the scene has a soft shadow: `lifted`, or `lifted-title` for large titles. Never cut it off with `overflow` or `clip-path` close to the letters: the cut edge shows as a box.
- Smoked glass panels (`smoked`), ivory hairlines, gold only for what is chosen or lit. Controls live in `ui/controls.tsx`: Choices, Tiles, Slider, Switch, Action (gold), Quiet. Generous space, very little text. No card grids, no emoji.
- `design/*.html` gives layout, menus, fonts and colours only. Never copy its board, pieces or positions.
- `design/1image.png` sets the mood, clouds and edge glow. `2image.png` and `3image.png` set the glass and obsidian. These three are on the user's computer only: we do not know who owns them, so git ignores them.

## Checking
- Look at the result at 1920×1080, 1280×800, 768×1024 and 375×812 before calling it done.
- Test with real clicks and real touches. A tap that opens a panel can also click what appears under the finger.
- Test timings in a visible page: a hidden tab slows its timers.
- `tools/playtest.js` plays random games and compares the board with the rules. Rerun it after any change to movement: with the dev server running, enter `(await import('/tools/playtest.js')).run()` in the browser console.
- `window.skygambit` (pieces, game store, settings, camera) exists only on the dev server, for tests.
- Test 3D pages one browser at a time for speed or pictures: several at once can make the graphics card drop a page.
- Sound effects are made in `src/audio/synth.ts` from maths. Claude cannot hear them: measure them, and ask the user how they sound.
- Music by Scott Buckley is CC BY 4.0. The user wants no credit in the Sound panel; it lives in Settings, under Credits, and must stay in the game.
- Music never ends by itself: the next piece starts before the last one fades. Only the player stops it.
- The pictures in `public/images` are photographs of the game, taken by `node tools/photos.mjs [address] [hero|skies|themes|logo]` with the dev server running. Take `hero` again whenever the landing page's first camera changes, or the live board will jump as it fades in; all of them when a theme changes. In the Night picture the Moon is moved into view. `logo` also makes the tab and app icons (`public/icon-*.png`; on `icon-full.png` the kings must stay inside the middle four fifths); judge those at 16 and 32 dots, on white and on black.
- When measuring speed, make sure nothing else is drawing the scene, such as an open preview pane. Wait 8 seconds after opening a page: the first seconds are always slower. This laptop also slows down when warm, so compare two versions in turns, never against an older number.
- After changing `src/engine/levels.ts`, play the levels against each other: `node tools/match.mjs hard medium 20`.

## Commands
- `npm run dev` starts the game at http://localhost:5173. `npm run build` checks the types and makes the finished version.
- `npm test` runs the rules and tap tests. `npm run test:browser` builds the game and plays it in Chrome (about six minutes; `npx playwright test online` or `game` plays one half). `npm run dev:pane` (port 5178, its own cache) is for Claude's preview, so it never blocks `npm run dev`.
- `npm run server` starts the online server at http://localhost:3001 (`/health` shows it is awake). `npm run test:server` tests it, naming every test; `npm test` includes them. To play online on this computer, run it beside `npm run dev`. The browser tests start it themselves. `tests/server/play.ts` plays whole games over real connections.
- `npm run phone` builds the game and opens it, with its server, to a phone on the same Wi-Fi. It prints the address. `npm run server` must be stopped first. Nothing goes on the internet.
- `/play/game` takes `?view=seat|low|close|above`, `&side=b` `&theme=dusk|night|aurora|hall` and `&quality=low|medium|high`, for quick comparisons. The theme and quality are remembered.
- `python tools/build_pieces.py` rebuilds the piece shapes, `python tools/build_board.py` the frame and stone textures, `python tools/build_noise.py` the cloud texture. All need numpy and scipy; the first two also need manifold3d, the second also Pillow.
- The knight's horse comes from Poly Haven: `python tools/import_knight.py <folder with its files>` makes `tools/knight.npz`, which `build_pieces.py` reads. Its carving was only a picture of surface directions; the script turns it into real shape, because glass needs real edges.
- `python tools/build_shards.py` cuts the pieces into the chunks they break into (`shards.glb`). Rerun it whenever a piece's shape changes, the knight included.
- `python tools/build_moon.py` paints the Moon (`public/textures/moon.webp`).
- `node tools/pack_models.mjs` packs the shapes and makes the light twins. Run it after `build_pieces.py`, `build_board.py` or `build_shards.py`.
- `node tools/build_puzzles.mjs` picks the daily puzzles again from Lichess (`src/data/puzzles.json`). It reads 9 MB from the internet. `/puzzle?ahead=3` shows the puzzle of three days on, on the dev server only.
- `python tools/build_icons.py` traces the small piece icons (`src/ui/outlines.ts`). Rerun it after the same changes.

## Progress
- [x] Prototype committed (`9569c9c`): plain JavaScript, used as a source to port from
- [x] Phase 0: documents, approved 24 December 2026
- [x] Phase 1: look test, approved 24 December 2026 (the user chose the Poly Haven knight on 25 December 2026, after phase 10)
- [x] Phase 2: rules, marks, movement, two players, approved 24 December 2026
- [x] Phase 3: captures, special moves, sound, music, approved 24 December 2026
- [x] Phase 4: menu, HUD, clocks, settings, autosave, approved 24 December 2026
- [x] Phase 5: computer opponent, approved 25 December 2026
- [x] Phase 6: Night, Aurora, Marble Hall, approved 25 December 2026
- [x] Phase 7: history, replay, analysis, daily puzzle, approved 25 December 2026
- [x] Phase 8: landing page, approved 25 December 2026
- [x] Phase 9: phones, quality, tests, speed, approved 25 December 2026. Not published: only when the user says so
- [x] Phase 10: opening, two kings clash, approved 25 December 2026
- [x] Phase 11: new look, name (Shattermate), logo and landing page, approved 25 December 2026
- [x] Plan for version 2, online play with a friend (`SRS.md`, section 10), approved 26 December 2026
- [x] Phase 12: online server, rooms, server-checked moves, approved 26 December 2026
- [x] Phase 13: invite, waiting room, live play, approved 26 December 2026
- [x] Phase 14: leaving, reconnecting, resign, draw, rematch, reactions, History, approved 26 December 2026
- [ ] Phase 15: two browsers and a real phone (done: the user's phone and tablet run well, 26 December 2026), the code on GitHub, `Muhammad-Ayan-786/shattermate`, without the user's email (done; commits use GitHub's private address, set in this folder's git settings), then publishing: the game on Vercel, the server on a host the user confirms (`SRS.md`, 10.7)
