# Rustwing Skirmish

An original 2D jetpack arena shooter for the browser. Clockwork birds fight with 11 guns, grenades, proximity mines and fire flasks on five maps. Play alone against bots, every pilot for themselves, or in two teams, with up to 12 pilots in a room.

## Run it on your computer

You need Node.js 18 or newer.

    npm install
    npm start

Open http://localhost:3000. Other people on the same Wi-Fi can open your computer's network address with `:3000` on the end and join with the room code.

## Put it online for free: GitHub Pages

The site on the `gh-pages` branch needs no server. When someone creates a room, their browser runs the match and friends connect straight to it with the code. The free PeerJS service introduces the browsers to each other, and `public/lib/peerjs.min.js` is its MIT-licensed library.

- The host has to keep the page open. When the host leaves, the room closes.
- The host's connection carries the whole match, so the person with the best internet should host.
- Some strict office, school and mobile networks block direct connections.

To update the site, run `npm run pages` and put the contents of the `site` folder on the `gh-pages` branch.

## Put it online with a game server

A server adds quick match, and rooms that survive the host leaving. It has to keep one Node process running and allow WebSockets. `Dockerfile` and `render.yaml` are ready for that. Run a single instance, because rooms live in its memory. `PORT` and `MAX_ROOMS` (40 by default) can be set as environment variables.

## Where things are

| File | What it holds |
| --- | --- |
| `shared/core.js` | Guns, maps, movement and collision, used by both sides |
| `shared/room.js` | One match: damage, scoring, pickups and bots |
| `server.js` | Web server, room codes and the match clock |
| `public/game.js` | Prediction, smoothing, effects and drawing |
| `public/p2p.js` | Rooms that run in the host's browser |
| `public/art.js` | All artwork, drawn in code |
| `public/audio.js` | All sounds and music, synthesised in code |
| `public/ui.js` | Menus, heads-up display and controls |

Gun damage, fire rate and ammo are the table at the top of `shared/core.js`. Maps are the `MAPS` list in the same file.

## Tests

`npm test` plays every map with bots, then starts a server and checks rooms, teams, prediction under lag and bad input.
