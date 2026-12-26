# Shattermate

Cinematic 3D chess in the browser. Glass against obsidian, on a floating board above the clouds, and a captured piece really shatters.

![A glass king and an obsidian king on a floating chess board above the clouds](public/images/hero.webp)

- Play the computer at three levels, somebody beside you, or a friend far away through a link
- Four places: Dusk, Night, Aurora and the Marble Hall
- Clocks, a daily puzzle, and every game kept with replay and analysis
- Works on computers and phones, and can be installed like an app
- No accounts. Your games and settings stay on your own device

## Run it

You need [Node.js](https://nodejs.org) 22.22 or newer.

```
npm install
npm run dev
```

Then open http://localhost:5173. To play a friend online, also run `npm run server` in a second terminal.

| Command | What it does |
|---|---|
| `npm run phone` | Opens the game to a phone on the same Wi-Fi |
| `npm test` | Tests the rules and the online server |
| `npm run test:browser` | Builds the game and plays it in Chrome |
| `npm run build` | Makes the finished version in `dist` |

## How it is built

React, three.js with React Three Fiber, and TypeScript. The rules come from chess.js, the computer opponent is Stockfish. The online server is Node.js with Socket.IO; it runs the same game code as the browser and checks every move.

[SRS.md](SRS.md) holds the requirements, [CLAUDE.md](CLAUDE.md) the working rules.

## Credits and licences

Made by Muhammad Ayan, together with Claude.

Music by Scott Buckley (CC BY 4.0), the knight after Riley Queen's horse from Poly Haven (CC0), puzzles from Lichess (CC0). Stockfish is under the GPL v3: its licence and a link to its source are in [public/engine](public/engine). Everything is listed in [CREDITS.md](CREDITS.md).

No licence has been chosen for Shattermate's own code and pictures yet, so all rights are reserved.
