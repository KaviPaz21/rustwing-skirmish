# Operation Iron Veil

A first-person stealth campaign in 15 missions that runs in the browser, with the Cinder Ridge maps for playing with friends. Play it at
https://kavipaz21.github.io/rustwing-skirmish/

It is an original game. The control layout and the pace come from classic tactical shooters of around 2000, and it uses no names, maps, characters or files from any of them.

## The campaign

- Fifteen missions in five chapters, each with its own place, briefing, opening and closing scene, objectives, side goals and intelligence files
- Soldiers that fight as a group: one keeps you busy from behind cover while another goes round, they duck under fire, call to each other, limp and fall back
- Houses, shops, offices and flats you can walk into, furnished with scanned objects
- Steps, breath, the weight of the weapon and landings carry your view, and you can climb over walls, cars and crates
- Guards that patrol, look, listen, search, call for help and run for the alarm; cameras; bodies that get found; clerks and scientists who must not be hurt
- Three difficulty levels, checkpoints, up to three stars for each mission, and an intelligence database that fills up as you find files
- Progress is saved in the browser you play in

The story, people, places and technology are invented. It is a work of fiction.

## Playing with friends

- Three maps, each with its own mission: Ridge Outpost, Saltpan Depot and Pinewatch
- Missions alone or together, free for all, and two teams, with computer soldiers in all of them
- Rooms by four-letter code for up to 12 people. The host's browser runs the match and friends connect straight to it, so there is no server to pay for. The free PeerJS service introduces the browsers to each other. When the host leaves, the room closes.
- Pistol, submachine gun, shotgun, two rifles, a sniper rifle, knife, grenades and proximity mines, with armour vests and medipacks
- Binoculars, a map computer, peeking, ladders, and an alarm that brings more soldiers unless you switch it off

## Controls

The first choice is the key layout of Call of Duty: Warzone on a PC: W A S D, right mouse to aim, Shift to sprint, C to crouch or slide, left Ctrl to lie down, V for the knife, Q for smoke or flash, E for the grenade, G for an armour plate, X for binoculars, M for the map. Mouse sensitivity uses the same scale too. "IGI classic" is a second layout: arrow keys, right mouse for the next weapon, right Ctrl to crouch, Enter to reload. Both are listed in the game under Controls.

## Run it on your computer

    npm install
    npm start

Then open http://localhost:8080. `npm test` plays computer soldiers against each other on every map and checks that each mission can be finished.

`node tools/campaign-check.mjs` checks that every place in every mission can be reached, and `node tools/campaign-play.mjs ghost 1` plays the whole campaign without a screen.

## Update the live site

Build with `npm run build`, then put everything in `public/` on the `gh-pages` branch.

## Where things are

- `src/shared` is the match itself: maps, movement, weapons, computer soldiers and rules. The host and every player run the same code.
- `src/campaign` is the campaign: `story.js` has the text, goals and conversations, `levels.js` the 15 places, `kit.js` the building blocks, `ops.js` the mission rules and `campaign.js` the menus and scenes.
- `src/client` is the picture, sound, menus and connections.
- `tools` holds the build and the scripts that prepared the models, textures and sounds. The scripts need the original downloads, which are not kept here.

## Credits

- Soldiers: Microsoft Rocketbox avatars, © 2020 Microsoft, MIT licence, uniforms repainted
- Soldier movement: motion capture of the Microsoft Rocketbox library, MIT licence, and the Universal Animation Library by Quaternius, CC0
- Furniture, tools, household things, trees, rocks, props, pistol, sniper rifle, knife, grenade, textures and skies: Poly Haven, CC0
- Gunshots, reloads and gun actions: The Free Firearm Sound Library by Ben Jaszczak and contributors, CC0
- The other weapons, off-road vehicle and other sounds: OpenGameArt contributors, CC0
- Voices and soldiers' calls: made with the Kokoro speech model, Apache 2.0
- Campaign music, room sounds, level scenery and vehicles: made for this game
- three.js, PeerJS and meshoptimizer (MIT), Barlow (SIL Open Font License)

The full texts are in `public/licences.txt`. The first version of this repository was a 2D game; it is still in the git history and on the `2d-version` branch.
