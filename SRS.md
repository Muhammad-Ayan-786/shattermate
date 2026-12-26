# Shattermate: requirements and design

The project began as Skygambit; the folder and the saves on players' devices keep that name. The name was approved on 25 December 2026.

Version 1, finished 25 December 2026: a cinematic 3D chess game for the browser, with no backend.
Version 2, planned in section 10 and approved on 26 December 2026: online play with a friend through a link.
Working rules and progress live in `CLAUDE.md`. Credits and licences live in `CREDITS.md`.

## 1. Where the project stands

A prototype already exists (commit `9569c9c`). It was built before this plan, in plain JavaScript and three.js.
It is a source to port from, not the final structure.

| Phase | Already in the prototype | Still missing |
|---|---|---|
| 0 Documents | – | Both files (this phase) |
| 1 Look test | Block board, six modelled pieces, glass and obsidian, volumetric dusk clouds, ember glow, camera views | The chosen stack; carved frame, lit coordinates, gold inlay, frosted white marble; mist over the edges; true refraction; your choice of knight |
| 2 Play | All rules, legal-move marks, movement, promotion, two-player camera turn, keyboard play | TypeScript port, ember capture rings, last-move trail, pulsing check, swing setting, handoff dim |
| 3 Captures and sound | A simple shatter; castling, en passant and promotion move correctly | Lunge, freeze, cracks, slow motion, skip, ghost shards, all sound and music |
| 4 Menu and HUD | Status line, new game | Everything else |
| 5 to 8 | – | Everything |
| 9 Release | Phone and tablet framing, three manual quality levels, a random-game test | Everything else |

**The first unfinished phase is 0, then 1.** Phases 2 and 3 have a head start but count as unfinished.

## 2. Decisions

Where your plan, the Stitch designs, the pictures and the prototype disagree, this is what will be built. The plan wins.

1. **Stack:** the app moves to TypeScript, React and React Three Fiber in phase 1. Piece shapes, cloud and stone shaders, and the rules layer are ported, not rewritten from nothing.
2. **three.js 0.187.0, not 0.188.0.** The current post-processing package does not support 0.188 yet.
3. **Board:** a carved frame with softly lit coordinates and thin gold inlay. Picture 1 has no frame; it still sets the mood, the clouds and the edge glow.
4. **Difficulty:** Easy, Medium, Hard. The Stitch screen shows five levels.
5. **Quality:** Low, Medium, High, plus Auto. The Stitch screen also shows Ultra.
6. **Takebacks:** only against the computer, off by default. The prototype's Undo leaves the two-player game.
7. **Stitch screens** set layout, menus, fonts and colours only. Their board, pieces, chess positions and web-hosted pictures are never used.
8. **Knight:** you choose from two or three open-licence models in phase 1. Nothing is downloaded before you agree.

## 3. Features

### 3.1 Scene
- Thick slab: frosted white marble and polished black stone, gold inlay, carved frame, lit coordinates, warm glow spilling into the clouds, mist curling over the edges.
- One side is clear glass with real refraction and reflections, the other polished obsidian. They must be easy to tell apart in every theme and from every seat.
- Pawn, rook, bishop, queen and king are modelled in code. The knight's horse is Riley Queen's from Poly Haven (CC0), chosen by the user on 25 December 2026, on the foot of the other pieces.
- Themes, with the same board and pieces: Dusk Clouds (default), Night, Aurora, Ruined Marble Hall.
- Colours: obsidian #0B0B0D, ivory #EDE6D6, antique gold #C6A15B, ember #E0702F (sparingly). No purple, indigo, neon or gradient text. Blue only in the sky.

### 3.2 Play
- Modes: Play Computer, Two Players, Daily Puzzle.
- Full rules: castling, en passant, promotion, check, checkmate, stalemate, too few pieces, threefold repetition, fifty moves. The game declares every draw itself.
- Extra endings: resignation, and running out of time. Time out is a draw if the opponent cannot possibly mate.
- Tap to select, tap to move. Drag orbits, pinch or wheel zooms, "Reset view" returns to the seat. The keyboard can play a whole game. Phones work in portrait and landscape.
- Seats: each player sees the board from their own side. Everybody may turn the board all the way round. In two-player games the camera glides in an arc after each move to the next player's own front view, wherever the last one was looking from, with an optional short dim. Against the computer and online it stays where the player puts it.
- Clocks: Untimed, Blitz 5+0, Rapid 10+0, Custom (1 to 180 minutes, 0 to 60 seconds added per move).
- Computer: Easy, Medium, Hard, with clearly different strength. A beginner can beat Easy.

### 3.3 Feedback
- Gold rings on legal squares, ember rings on captures, a faint last-move trail, a red pulse and deep hit on check.
- Pieces lift and glide, knights hop. Castling, en passant and promotion are all animated.
- Captures: lunge, freeze, cracks (obsidian glows orange inside, glass flashes white), shatter, shards fly into the clouds, small shake. Major pieces get a slow-motion beat.
- A capture never blocks the next move for more than 2 seconds, and a click skips it.
- Taken pieces rest beside the board as small ghostly shards.
- Sound effects generated in code where that sounds good. Calm ambient music from a track you approve. Separate volumes.

### 3.4 Pages
| Route | Page | Design file |
|---|---|---|
| `/` | Landing: a film in six scenes, with Play now | 01, 02 |
| `/play` | Main menu: the floating board itself, camera drifting | 03, 08 |
| `/play/new`, `/play/new/computer` | Setup: clock and theme; against the computer also difficulty and side | 04 |
| `/online`, `/online/:code` | Play Online: a new game or a code; then the invitation, the waiting room and the game at one address | none, follows 04 and 05 |
| `/play/game` | The game, HUD and game over | 05, 06, 09 |
| `/puzzle` | Daily puzzle | none, follows 05 |
| `/history`, `/history/:id` | Saved games, resume, replay, analysis | none, follows 03 and 05 |
| `/settings` | Quality, sound, music, theme, takebacks, camera swing, handoff dim | 07 |

The landing page is a film in six scenes: the two kings before the sun, glass, obsidian, a rook shattering a rook in slow motion, the same board under four skies, and the board from high above. One turn of the wheel, one swipe or one key is one scene; the camera flies there and stays a moment, so nobody can rush past the capture. The bar at the side goes to any scene. It opens with a photograph of the game at once and the live board fades in over it. The four skies are photographs from one camera; they always take turns. Picking one shows it at once and makes it the player's theme; the round goes on from there. With reduced motion the camera goes from scene to scene without flying.

One 3D scene stays mounted behind every page, so moving between pages is a camera move and not a reload.

### 3.5 Saves
- Autosave after every move, on this device only. A refresh returns to the same position, clocks included. The clocks stand still while the page is closed, hidden or behind the menu.
- The game in progress and the settings are kept in localStorage, which still works while a page is closing. History uses idb-keyval, in the browser's own database on this device.
- History keeps finished and unfinished games that have at least one move. Unfinished games can be resumed, any game can be deleted, one at a time or all together, after one more question; an unfinished one also leaves the board. A damaged record is left out of the list. Starting a new game no longer drops the old one.
- Replay steps or plays through a game with a free camera: drag, scroll or pinch, and W A S D with E and Q to fly. It ignores the clocks.
- Analysis adds an evaluation, the best move as an arrow, what the last move was worth and a line of White's chances. The engine runs at full strength over 60,000 positions per move, the position on screen first. What it finds is kept.
- A move is "not the best", "a mistake" or "a big mistake" when it gives away 10, 20 or 30 of 100 winning chances.
- Daily puzzles: 735 from the CC0 Lichess database, bundled, chosen by the date on the player's device, easy on Monday and very hard on Sunday. The set repeats after 735 days. A wrong move is taken back; any checkmate counts. A puzzle is only marked solved if the answer was not shown.

## 4. Architecture

The rule that matters most: **the game does not know that 3D exists.** Moves are small messages, so an online player can be added in version 2 without a rewrite.

```ts
type MoveMessage = {
  v: 1
  gameId: string
  ply: number                      // rejects repeats and out-of-order moves
  by: 'w' | 'b'
  from: Square
  to: Square
  promotion?: 'q' | 'r' | 'b' | 'n'
  sentAt: number
  clock?: { w: number; b: number } // milliseconds left
}

interface Seat {                   // human, computer, and later a network player
  requestMove(state: GameState, signal: AbortSignal): Promise<MoveMessage>
}
```

A seat offers a message. The core checks it with chess.js, applies it and publishes the new state.
The scene, HUD, sound and autosave each react to that. None of them can change a game directly.

### Folders
```
design/            Stitch screens and reference pictures (reference only)
public/            models, textures, engine, audio
src/
  app/             routes, layout, loading screen, WebGL fallback
  core/            rules, clocks, messages, game records. Plain TypeScript: no React, no three.js
  seats/           human, computer
  engine/          Stockfish worker and difficulty levels
  scene/           React Three Fiber
    board/  pieces/  sky/  effects/  camera/  themes/
  audio/           generated effects, music
  stores/          game, settings and view state (zustand)
  storage/         saves (idb-keyval), with versioned records
  pages/           landing, menu, setup, game, puzzle, history, settings
  ui/              shared controls
  styles/
tests/
  unit/            vitest
  browser/         Playwright, playing the finished game in Chrome
tools/             model, texture and puzzle builders
```

## 5. Dependencies

Latest stable versions and their stated requirements, checked in the npm registry on 24 December 2026. Exact versions are pinned when installed.

| Purpose | Package | Version | Licence |
|---|---|---|---|
| Language | typescript | 7.1.2 | Apache-2.0 |
| App | react, react-dom | 19.3.1 | MIT |
| Build | vite, @vitejs/plugin-react | 8.4.6, 6.4.0 | MIT |
| Styling | tailwindcss, @tailwindcss/vite | 4.3.5 | MIT |
| Routes | react-router | 8.5.5 | MIT |
| 3D | **three, @types/three** | **0.187.0** | MIT |
| 3D in React | @react-three/fiber, @react-three/drei | 9.8.2, 10.7.9 | MIT |
| Effects | @react-three/postprocessing, postprocessing | 3.2.2, 6.39.6 | MIT, Zlib |
| State, saves | zustand, idb-keyval | 5.1.1, 6.3.0 | MIT, Apache-2.0 |
| Rules | chess.js | 1.4.0 | BSD-2-Clause |
| Computer | stockfish (lite, single-threaded) | 19.0.2 | **GPL-3.0** |
| Motion | gsap, motion | 3.15.1, 15.0.3 | GSAP standard (free), MIT |
| Sound | howler | 2.2.4 | MIT |
| Testing | vitest, @playwright/test, lighthouse (not installed, run with npx) | 5.1.2, 1.66.1, 13.9.1 | MIT, Apache-2.0, Apache-2.0 |
| Packing shapes (a tool, not shipped) | meshoptimizer | 1.3.0 | MIT |
| Measuring | stats-gl | 4.2.3 | MIT |

- A trial install of this set resolved without conflicts. drei otherwise brings in a second, older three.js, so `package.json` gets an override that keeps a single copy.
- React Router needs Node 22.22 or newer. This computer has 24.18.
- React Three Fiber supports React below 19.4, so React stays on 19.3.
- The engine is about 1.9 MB and needs no special hosting. Only that build is shipped, and it loads when a computer game or analysis starts. Only its two files and its licence are kept, in `public/engine`, copied from the npm package `stockfish` 19.0.2 after checking its fingerprint. The full package is 205 MB and is not installed.
- React Bits components are copied in only where they fit a design. Their licence (MIT with Commons Clause) allows use in an app but not reselling the components.
- **Stockfish is GPL v3.** Whoever publishes the game must (sections 4 to 6 of the licence, `public/engine/Copying.txt`): keep its copyright and no-warranty notices, give the licence text, and say next to it where the source of exactly this version is, for as long as the game is online. `public/engine/README.txt` and Settings, under Credits, do that. If the engine is ever changed, the changed source must be published too. The engine is an unchanged program of its own that runs in a worker and exchanges short text messages with the game. The licence says that being shipped side by side with separate, independent works does not put them under the GPL (end of section 5), and that is how the game is built; this is a reading of the licence, not legal advice.

## 6. Performance

Targets: 60 fps on a normal laptop, at least 30 fps on a mid-range phone.

| | Light (phones, by itself) | Low | Medium | High |
|---|---|---|---|---|
| Pixel ratio, at most | 0.75 | 1 | 1.25 | 2 |
| Pieces | A fifth of the triangles | A fifth | Full | Full |
| Glass | Real refraction, under a third | Real refraction, third size | Real refraction, half size | Full size, with a slight colour split |
| Clouds | A sixth of full size | A fifth of full size | A quarter | Two fifths |
| Board reflection | Under a quarter | Quarter size | Third size | Two-thirds size |
| Post-processing | None | None | None | Bloom, depth of field in the close view |

- Auto is the default. It watches the frame rate once a second: three slow seconds (under 45, or 28 on a phone) and it goes down a level at once. Tablets start on Low and go up to Medium when that runs smoothly. Phones start on Light, go up to Low when that is smooth, and come back as soon as it falls under 50; they go no higher by themselves. High is chosen only when the graphics card has plenty to spare, and starts at the next visit because it needs a new canvas. The player can always override it.
- Changed on 26 December 2026, after the user's phone lagged and the tablet did not: a frame at phone size took 1,319,000 triangles at every level. On a phone it now takes 317,000 while the camera turns and 142,000 at rest (Medium: 985,000 and 531,000).
- A small screen is drawn at up to twice its size on Medium, as phones have finer screens and fewer points in all.
- All drawing programs are given to the graphics driver at once and it prepares them side by side while the page stays free. Shapes are packed with meshopt: 3.2 MB became 1.4 MB.
- Geometry and materials are shared, shards are instanced and reused, and drawing pauses when the tab is hidden.
- The 3D scene and the engine load after the first screen, behind a styled loading screen. The opening follows it on the main menu: after Play Now, and when the menu's address is opened or refreshed. Any click, tap or key skips it. Without WebGL 2 there is a clear message.
- Phase 1 on this laptop (Intel Iris Xe), headless Chrome, capped at 60, at 1920 × 1080: Low 60 fps (seat view), Medium 60 fps in all four views, High 39 fps (low view). High at 1280 × 800: 60 fps. No real phone has been measured yet.
- Phase 2, same laptop and method, 1920 × 1080, seat view, standing still / while a piece is taken and the camera swings: Low 60 / 60 fps, Medium 60 / 57 fps, High 36 / 33 fps with one 100 ms frame. No real phone has been measured yet.
- Phase 3, same laptop and method, standing still / while a queen breaks and the camera swings: Low 60 / 60 fps, Medium 60 / 60 fps, High 34 / 34 fps. Longest capture 1.9 seconds (a pawn takes a rook and becomes a queen); a pawn capture takes 1.0.
- Phase 4, same laptop and method, later the same day: Low 53 / 48 fps, Medium 52 / 43 fps, High 26 / 23 fps. The laptop was slower by then: the finished phase 3 and phase 4 versions, measured in turn on Medium, both gave 40 to 58 fps.
- Phase 5, same laptop: while Hard plays, 60 fps on Medium at 1280 × 800 (slowest frame 100 ms), and 53 fps in the finished build at 1920 × 1080 with the preview pane also open. Hard answers 1.0 to 1.4 seconds after a move, most of it a pause so that the last move can be seen.
- Phase 5 levels, measured with `tools/match.mjs`: Medium beat Easy 54 to 0, Hard beat Medium 33 to 0. Medium scored 32% against the engine held to 1320 Elo (14 games); Hard won 4 of 4 against 1800. A simple program that plays like a beginner won 43 of 108 games against Easy, with 15 draws. No real beginner has tried it yet.
- Phase 6, same laptop, 1920 × 1080, low view, frames a second standing still / camera circling. Test pages are capped at 60.

  | | Dusk | Night | Aurora | Marble Hall |
  |---|---|---|---|---|
  | Low | 60 / 60 | 60 / 60 | 60 / 50 | 54 / 60 |
  | Medium | 59 / 55 | 56 / 54 | 60 / 60 | 60 / 60 |
  | High | 31 / 27 | 27 / 25 | 30 / 32 | 32 / 33 |
- Phase 7, same laptop and method, 1920 × 1080: puzzle, replay during analysis and replay playing by itself: Medium 60 / 60 / 60 fps, High 37 / 34 / 36 fps. The engine took 0.5 to 1.3 seconds a position at 100,000 positions, before that was lowered to 60,000. No real phone has been measured yet.
- Phase 8, same laptop and method, 1920 × 1080, scrolling the landing page (still / dive / capture / themes / end): Medium 54 / 59 / 54 / 56 / 60 fps, longest frame 97 ms. Low, measured before the last improvements and with another copy of the game open: 60 / 56 / 48 / 51 / 60. High 25 / 25 / 21 / 20 / 30.
- Phase 8 loading, finished version, 1280 × 800, first visit: first screen after 0.3 s, or 0.5 s on a 10 megabit connection. The live board follows after 6 s, or 11 s. The main menu waits about as long for its board. Shortening that belongs to phase 9.
- Phase 9, same laptop, finished version, Lighthouse 13.9.1 (performance / accessibility / best practices / SEO): landing page on a computer 100 / 100 / 100 / 100, landing page on its imitated phone 81 / 100 / 100 / 100, main menu on a computer 84 / 100 / 100 / 100. Before this phase the landing page scored 64 for performance on a computer.
- Phase 9 loading, finished version, 1280 × 800, first visit: live board after 3.1 to 3.8 s (was 6), or 5.3 s on a 10 megabit connection (was 11).
- Phase 9 frame rates in a two-player game, standing still / during moves, captures and swings: Low 58 / 53, Medium 54 / 50, High 29 / 23 at 1920 × 1080; High 59 / 52 at 1280 × 800.
- Phase 9, 375 × 812 with the processor slowed four times: Low 59 fps, Medium 47 fps. This imitates a phone's processor but not its graphics chip. No real phone has been measured yet: Settings shows the frame rate, so opening it on a phone gives the answer.
- Phase 10, same laptop: the opening lasts 3.9 seconds. Kings meeting / blast / pieces landing, 1920 × 1080: Low 60 / 57 / 51 fps, Medium 55 / 43 / 38, High 28 / 26 / 21; 1280 × 800 Medium 59 / 53 / 60. Main menu in Lighthouse on a computer 88 / 100 / 100 / 100, landing page 100 / 100 / 100 / 100.
- After the new look (phase 11), same laptop, 1920 × 1080, two-player game, standing still / captures and swings: Low 60 / 59, Medium 60 / 55, High 31 / 26 fps. Landing page at Medium: 60 fps at rest, 48 to 57 while the camera flies, about 37 in the first three seconds. Lighthouse 13.9.1: landing page on a computer 100 / 100 / 100 / 100, on its imitated phone 78 / 100 / 100 / 100, main menu on a computer 70 / 100 / 100 / 100. The menu was 88 before: the logo on the loading screen is now a drawing, which Lighthouse does not count as content, so it waits for the menu itself.
- Touch-ups after that (picture logo, new button, old walls), same laptop, finished version, Medium, 1920 × 1080, three / nine seconds after opening: landing page 31 / 54 fps, choosing a game 46 / 56, computer setup 51 / 59, history 39 / 60, puzzle 55 / 60. Two-player game standing still / captures and swings: 60 / 51 on Medium and on Low at first; later, with the laptop warm, 50 to 58 / 40 to 44, while the version committed before the new look gave 59 to 60 / 44 to 47 in the same minutes. Screens are ready after 0.1 to 2.6 s. Lighthouse 13.9.1: landing page on a computer 95 / 100 / 100 / 100, on its imitated phone 77 to 79 / 100 / 100 / 100, main menu on a computer 98 / 100 / 100 / 100 (70 before, now that the logo is a picture).
- With the new sun, same laptop and method, Medium, 1920 × 1080, three / nine seconds after opening: landing page 30 / 52 fps, history 55 / 57, game 60 / 60.
- Only measured numbers are reported.

## 7. Accessibility
- The whole game works by keyboard, and moves are announced to screen readers.
- The system's reduced-motion setting shortens the camera swing, shake and slow motion. The opening then shows the two kings standing still, without the clash or the flash.
- No state is shown by colour alone: captures use a different ring shape as well as ember.

## 8. Phases and what you check

Each phase ends with how to run it, what to look at, and a stop until you approve. An approved phase is then committed.

| # | Phase | Done when |
|---|---|---|
| 0 | Documents | You approve this file and `CLAUDE.md` |
| 1 | Look test, no game logic | You approve the board, all pieces, clouds, light and camera. You have chosen a knight. Speed is measured |
| 2 | Rules, marks, movement, two players | Two people can finish a game; every draw type is tested; random games match the rules |
| 3 | Captures, special moves, sound, music | Captures follow 3.3, can be skipped, and never block beyond 2 seconds. You have approved the music |
| 4 | Menu, HUD, clocks, settings, autosave | Screens match the designs; a refresh resumes the game; settings persist |
| 5 | Computer opponent | Hard beats Medium and Medium beats Easy over a measured match; the screen never freezes while it thinks |
| 6 | Night, Aurora, Marble Hall | Both sides are easy to tell apart in all four; speed is measured in each |
| 7 | History, replay, analysis, daily puzzle | Games can be resumed, replayed and analysed; the puzzle changes daily |
| 8 | Landing page (made new in phase 11) | Scrolling plays the full sequence; the first screen appears before the 3D loads |
| 9 | Phones, quality, tests, speed, release | Targets measured; tests pass; Stockfish's licence duties explained; deployed free on Cloudflare Pages, only after you say so |
| 10 | Opening: the glass king slides in from one side and the obsidian king from the other, both in full 3D. They clash in the middle, a big blast, and the game opens out of it. Replaces the plain loading screen | You approve it. It can be skipped, and is calm when the system asks for less motion |
| 11 | New look: name, logo, tab icon, landing page, clouds, sun and Moon, taken pieces, camera limits, all panels and controls, move list on or off | You approve it, the name included |
| 12 | Online: the server, rooms and server-checked moves, with tests. Nothing new to see in the game yet | Tests play whole games through the server; every wrong, repeated, oversized or foreign message is refused; a third visitor is refused |
| 13 | Online: invite, waiting room and live play | You play a game between two browsers on this computer, each from their own side |
| 14 | Online: clocks, reconnecting, resign, draw, rematch, reactions, History | You refresh in the middle of a game and nothing is lost; closing one browser ends the game after a minute; a rematch swaps the colours |
| 15 | Online: two browsers and a real phone, then publishing | You have played on your phone. You choose the host from the free ones, with their limits explained. Online only after you say so |

## 9. Publishing
Cloudflare Pages, free plan, only when the user says so. Checked against its documentation on 25 December 2026: files up to 25 MB (the largest here is 10 MB) and 20,000 files (here about 45). Addresses such as `/play` work without any setting because there is no `404.html`. `public/_headers` lets browsers keep the fingerprinted files. A project made by uploading a folder cannot be joined to Git later.

## 10. Online play (version 2)

Two friends play each other over the internet. One makes a game and sends the link; the other opens it. No accounts, no names, no database.
What version 1 does stays as it is. Online play is added beside it.

### 10.1 What the players see

**Making a game.** "Play Online" on the main menu opens the same panel as the other games: clock (Untimed, Blitz, Rapid, Custom), colour (White, Black, Either) and theme. The theme is each player's own and is not sent.

**Waiting room.** The floating board with a small panel: the link, a Copy button, a Share button where the device has one, and the code. The game begins by itself when the friend joins. The person waiting may switch to another app to send the link: the room stays open for 30 minutes.

**Joining.** The link shows the clock and the colour, and a Join button. Opening the link does not take the seat, so a chat app that looks at the link cannot take it either. A code can also be typed under Play Online. If the person who made the game opens their own link, they return to their own seat.

**Playing.** Each player sees the board from their own side and the camera never swings. The plates say "You" and "Friend", with "to move", "reconnecting" and the seconds left. The clocks begin with White's first move, as in the other games, and **do not stop** when a menu is open or the page is hidden.

**When somebody goes.** Nobody waits for ever, and both players are told what is happening:

| What happens | The one who stays | The one who went |
|---|---|---|
| The line breaks, or the window is closed | "Your friend lost the connection", with 60 seconds counting down | "Reconnecting", with the same countdown |
| Back in time | "Your friend is back" | "You are connected again" |
| Not back in time | "Your friend left. You win" | On return: "You were away" |
| Leaves on purpose, after a warning that this loses | "Your friend left. You win", at once | The main menu |
| Goes before both have moved | Called off after 3 minutes, or at once if on purpose. Nobody loses | The same |
| Is there but does not move, and no clock runs | After 5 minutes: "End the game" or "Keep waiting" | "You were away" if the friend ends it |

**In the game menu:** offer a draw, resign, settings, leave. Reactions have their own small button beside the camera, with a switch to hide the friend's. No takebacks online.
- A draw offer shows as a small panel with Accept and Decline. It lapses when the other player moves. One offer for each move made.
- Six reactions, words only, shown beside the plate for three seconds: "Good luck", "Good move", "Oops", "Thinking", "Thank you", "Good game". One every three seconds at most.

**The end.** The same ending as now, with two new ones: "Draw, agreed" and "Your friend left". Rematch asks the friend, who sees it at once; either may still leave. When both want it, a new game begins in the same room with the colours swapped.

**When something is wrong,** in plain words with one button:

| What happened | What the player reads |
|---|---|
| The server is waking up | "Connecting" at once; after four seconds also that the first visit can take a moment |
| Own connection lost | "Reconnecting", with the board still there but not playable. A move made just as the line broke is sent again |
| Room gone, or wrong code | "This game is no longer here" |
| Third visitor | "This game already has two players" |
| Same game opened in a second window | The newest window plays; the older one says so |
| The page is older than the server | "Please refresh the page" |

### 10.2 The rules of a room

| | |
|---|---|
| Room code | 12 characters from 32 that cannot be mistaken for each other, shown as `K7QM-4XRD-9TNB`. That is 60 random bits, so guessing is hopeless |
| Seat key | A second random secret, 128 bits, kept only in that player's browser. It proves whose seat it is after a refresh. The code alone never gives back a seat |
| Players | Two. No spectators |
| Away for 60 seconds | The player loses, if the friend is still there. The time only counts while the friend is there, so after both lost the line, whoever is back first still waits a full minute. Their clock keeps running meanwhile. It can take up to 20 seconds more before a silent connection is noticed |
| Away before both have moved once | After 3 minutes the game is called off. Nobody loses. The longer time is for the one who sent the link from another app |
| Leaves on purpose | Loses at once if both have moved, otherwise the game is called off |
| No clock running and the friend does not move for 5 minutes | The one who waits may end the game and wins it, or it is closed if it had not begun |
| Both away for 5 minutes | The room is removed, without a winner |
| Nobody joins for 30 minutes | The room is removed |
| No clock running and no move for 2 hours | The room is removed, without a winner |
| Game over | The room stays 10 minutes for a rematch |

### 10.3 How it works

The server decides. It keeps one `Game` from `src/core` for each room, the same code that runs in the browser. Tried on 26 December 2026: it runs on Node unchanged.

1. A player's move shows at once on their own board and goes to the server.
2. The server checks who sent it, whose turn it is, the move number and the rules. It writes its **own** time on the message, never the player's, and takes the time from the clock.
3. If the move is good, the server sends it to the friend and confirms it to the sender, with both clocks. If not, the sender gets the true position back and the board returns to it.
4. After any interruption the player gets the whole game again: all moves, clocks, offers. Socket.IO's documentation says its own recovery is not always successful, so the game does not rely on it.

- Clocks travel as "milliseconds left", so it does not matter if a player's device shows the wrong time.
- The time a message spends travelling counts for the player who is moving. With Blitz and longer this is small; there is no correction for it.
- Online is a third thing that can borrow the board (`mode: 'online'`), like puzzles and replays. A game against the computer or on one screen waits underneath, untouched.
- A new kind of seat, `friend`, joins `human` and the computer's levels.
- The network part of the page (13 KB packed) loads only when a game is created or joined. The rest of online play adds about 8 KB packed to the first load.
- The page tries again every few seconds by itself. Measured on this computer on 26 December 2026: back 0.1 to 1.4 seconds after a broken line is whole again, and within 3.2 seconds after one that had gone silent, as when a phone finds its signal. A silent line is noticed after at most 18 seconds.
- The published page is told the server's address when it is built (`VITE_SERVER`). Without it, it looks on the computer it came from, port 3001.

**Messages**, all defined once in `src/core/online.ts` and used by both sides:

| From the player | From the server |
|---|---|
| create, look (clock and colour of a room), join, return | room (everything, after joining or returning) |
| move, resign | move, end |
| draw (offers or accepts), decline, rematch, react | draw offered or gone, rematch wanted, reaction |
| finish (stops waiting for a friend who does not move) | closed, with the reason |
| leave | friend here, away or gone, with the time that is left |

**Folders**
```
server/            its own package.json, so the game never carries server packages
  index.ts         settings from the host, starting and stopping
  server.ts        Express (a health page), Socket.IO, who may connect, answering messages
  limits.ts        how often, and whose address
  rooms.ts         rooms, seats, timers. No network code, so tests can run it with a pretend clock
  messages.ts      zod checks for everything that arrives
src/core/online.ts   the messages, shared. Plain TypeScript, like the rest of core
src/online/          the connection in the browser, and the keys to this player's seats
src/pages/Room.tsx   joining, the waiting room and the game, all at /online/CODE
tests/server/        rooms, then whole games over a real connection
```

### 10.4 Safety
- Every message is checked for shape and size before anything reads it. More than 4 KB closes the connection. Unknown fields are refused.
- Only my site may connect. Browsers do not apply CORS to WebSocket connections, so the server also checks the address itself on every connection. This stops other websites, not a program that lies about where it comes from; the limits below are for that.
- Limits for each internet address: 10 new rooms in 10 minutes, 30 wrong codes or keys in 10 minutes, 10 connections at once. For each connection: 20 messages in 10 seconds, and who sends 20 more is cut off. For the whole server: 500 rooms.
- Measured on this laptop on 26 December 2026: checking a move takes the server 1.4 milliseconds, 99 of 100 under 4.2, and a new room about 10 KB of memory.
- Nothing about a player is stored. Internet addresses are held in memory for the limits only and are not written to the log.
- A friend could use a chess engine elsewhere. Nothing here can notice that.

### 10.5 What this cannot do
- **Rooms live in memory.** If the server restarts, or a free host puts it to sleep, games in progress end. The moves played so far are then kept in both players' History as "Stopped early", to look at but not to continue.
- Every online game goes to each player's own History on their own device once both have moved, with replay and analysis like the others. One that broke off says "Stopped early" and cannot be resumed.

### 10.6 New packages

Checked in the npm registry on 26 December 2026. A trial install found no known weaknesses.

| Purpose | Package | Version | Licence |
|---|---|---|---|
| Server | express | 5.3.0 | MIT |
| Live connection | socket.io, socket.io-client | 4.8.4 | MIT |
| Checking messages | zod | 4.6.7 | MIT |
| Running TypeScript on the server | tsx | 4.23.16 | MIT |
| Types, not shipped | @types/node, @types/express | 24.19.5 (to match Node here), 5.0.6 | MIT |

chess.js stays at 1.4.0 on both sides. No fonts, sounds, pictures or models are needed.

### 10.7 Where it can live for free

Read on the hosts' own pages on 26 December 2026. Such offers change: check again before publishing.

**The game itself** (30 MB of files): Cloudflare Pages. Visits to files are free and without a limit, 25 MB for one file at most, uploaded straight from this computer, and every address leads to the game, which `/online/CODE` needs. The address is `NAME.pages.dev`.

**The online server** needs a computer that keeps running and holds connections open:

| | Railway, Free | Render, Free |
|---|---|---|
| Payment card | Not needed | Its pages do not say. None is mentioned |
| How the code gets there | Straight from this computer | From a Git website such as GitHub; private is allowed |
| Falls asleep | 5 to 10 minutes after the last player has gone | After 15 minutes without a player |
| Wakes up | After a short delay; the page gives no time | In about one minute |
| Limit each month | $5 of use. By its page that is enough for 500 MB of memory all month; this server takes about 98 MB | 750 hours, enough for one server all month, and 5 GB of traffic |
| When the limit is reached | It stops until the next month. No bill | It stops until the next month. No bill without a card |
| Place | Chosen by Railway | Chosen by us: Frankfurt, Singapore or three in the USA |
| Restarts | Possible | "At any time" |

Every connected page exchanges a small sign of life with the server each 10 seconds, which keeps either of them awake during a game.
Not chosen: Northflank and Fly.io ask for a payment card, and Fly.io sends a bill when the free part is used up. Koyeb's pages leave too much open. Cloudflare's own way of doing this would need the server written anew.

**Vercel** (looked at on 26 December 2026, as the user already has an account). Its free plan suits the game files: 100 GB of traffic a month, personal and non-commercial use only, and it pauses the site when that is used up. It does not suit the server: a connection is cut after 5 minutes, and two players of one room can end up on different machines, while our rooms live in the memory of one. So: Vercel for the game, Railway for the server. `vercel.json` holds what it needs: every page leads to `index.html`, and the same as `public/_headers` says for Cloudflare. It builds with Node 24, as here (`engines` in `package.json`). The server's address goes into `VITE_SERVER` there; after changing it, the game must be deployed again.

### 10.8 Installing it like an app

Asked for on 26 December 2026. The published game can be put on a phone's home screen or a computer's desktop, with its own icon and window, from the same address and without a shop.
- Chrome, Edge and Samsung's browser: "Install" in Settings, or the browser's own menu. iPhone and iPad: "Add to Home Screen" in the Share menu; Settings says so there. Safari on a Mac: "Add to Dock". Firefox does not offer it.
- It needs the internet, as the web page does. It opens on the main menu.
- A real app in Google Play is an idea for later, not part of version 2.

### 10.9 Tests
- **Rooms, with a pretend clock:** every row of 10.2, clocks, both players away, draw and rematch in every order.
- **Over a real connection:** whole games, two moves at once, moves out of turn, repeated and malformed messages, a third visitor, a foreign website, too many messages, returning in the middle of a game.
- **In Chrome:** two separate windows play a game, refresh, lose the connection, resign, agree a draw and play a rematch.
- **By hand:** a real phone on the same Wi-Fi, then over the internet.
- Everything that tests version 1 must still pass after each phase.

## 11. Not planned
Accounts, rankings, strangers playing each other, spectators, free-text chat, chess variants.
