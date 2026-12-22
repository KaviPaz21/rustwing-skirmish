# Rustwing Skirmish

An original 2D jetpack arena shooter for the browser. Clockwork birds fight with 11 guns, grenades, proximity mines and fire flasks on five maps. Play alone against bots, every pilot for themselves, or in two teams, with up to 12 pilots in a room.

## Run it on your computer

You need Node.js 18 or newer.

    npm install
    npm start

Open http://localhost:3000. Other people on the same Wi-Fi can open your computer's network address with `:3000` on the end and join with the room code.

## Put it online

The game needs a host that keeps one Node process running and allows WebSockets. Static hosts cannot run the rooms.

- **Render:** push this folder to a Git repository, then choose New, Blueprint, and pick the repository. `render.yaml` holds the settings. Free services sleep when nobody is playing, so the first visit after a break is slow.
- **Anywhere with Docker:** `docker build -t rustwing .` and `docker run -p 3000:3000 rustwing`.

Run a single instance, because rooms live in its memory. A restart ends the matches in progress. Pick a region close to your players. `PORT` and `MAX_ROOMS` (40 by default) can be set as environment variables.

## Where things are

| File | What it holds |
| --- | --- |
| `shared/core.js` | Guns, maps, movement and collision, used by both sides |
| `shared/room.js` | One match: damage, scoring, pickups and bots |
| `server.js` | Web server, room codes and the match clock |
| `public/game.js` | Prediction, smoothing, effects and drawing |
| `public/art.js` | All artwork, drawn in code |
| `public/audio.js` | All sounds and music, synthesised in code |
| `public/ui.js` | Menus, heads-up display and controls |

Gun damage, fire rate and ammo are the table at the top of `shared/core.js`. Maps are the `MAPS` list in the same file.

## Tests

`npm test` plays every map with bots, then starts a server and checks rooms, teams, prediction under lag and bad input.
