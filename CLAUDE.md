# Skygambit: working rules

Cinematic 3D chess for the browser. Requirements, folders, versions and phases are in `SRS.md`: read it first.

## Rules
- One phase at a time. At the end say how to run it and what to check, then stop until the user approves.
- Recommend one way forward. Do not offer lists of options. The knight and the music are the exceptions: the user picks those.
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
- Share geometry and materials. No allocations inside the frame loop.
- After changing a shader, check that its code really runs. three.js renames shader parts between versions, and an `#ifdef` on an old name is skipped without an error.

## Look
- Obsidian #0B0B0D, ivory #EDE6D6, gold #C6A15B, ember #E0702F (sparingly). No purple, indigo, neon or gradient text. Blue only in the sky.
- Titles in Bodoni Moda, controls in Hanken Grotesk.
- Smoked glass panels, thin gold lines, generous space, very little text. No card grids, no emoji.
- `design/*.html` gives layout, menus, fonts and colours only. Never copy its board, pieces or positions.
- `design/1image.png` sets the mood, clouds and edge glow. `2image.png` and `3image.png` set the glass and obsidian.

## Checking
- Look at the result at 1920×1080, 1280×800, 768×1024 and 375×812 before calling it done.
- Test with real clicks and real touches. A tap that opens a panel can also click what appears under the finger.
- Test timings in a visible page: a hidden tab slows its timers.
- `tools/playtest.js` plays random games and compares the board with the rules. Rerun it after any change to movement.

## Commands
- `npm run dev` starts the game. `npm run build` makes the finished version.
- `python tools/build_pieces.py` rebuilds the piece shapes, `python tools/build_noise.py` the cloud texture. Both need numpy and scipy; the pieces also need scikit-image and manifold3d.

## Progress
- [x] Prototype committed (`9569c9c`): plain JavaScript, used as a source to port from
- [x] Phase 0: documents, approved 24 December 2026
- [ ] Phase 1: look test, **in progress**
- [ ] Phase 2: rules, marks, movement, two players
- [ ] Phase 3: captures, special moves, sound, music
- [ ] Phase 4: menu, HUD, clocks, settings, autosave
- [ ] Phase 5: computer opponent
- [ ] Phase 6: Night, Aurora, Marble Hall
- [ ] Phase 7: history, replay, analysis, daily puzzle
- [ ] Phase 8: landing page
- [ ] Phase 9: phones, quality, tests, speed, release
