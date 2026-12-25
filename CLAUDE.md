# Muz Simple Apps

Muz's small single-page apps, for his own use, hosted on GitHub Pages from `main`. A merge to `main` is a release.

- `index.html`: the menu, one tile per app.
- `btc-board.html`: Bitcoin price display.
- `bass-trainer.html`: bass scales and modes.
- `holdem-trainer.html`: poker trainer. Its code is in `src/holdem-trainer.jsx`.
- `muz-4x4.html`: 3D four-wheel-drive training game, using three.js from `vendor/three/`. Each car's specs and fit-out options are in the `CARS` list at the top of its script, and its body shape is in `SHAPES`. The trailer's sizes are in `TOW`. Body pieces that can come off in a crash are added inside `as(name, ...)` or between `PART = name` and `PART = ''`, and named in `COMES_OFF`. The two road cars (`road: true`) are built from a smooth shell described in `EV3` and `MZ2`, and take their own branches for drive, coaching, lessons and dashboard. Damage from below, torn tyres and doors left hanging are in `crash`, `tear` and `hang`. The welded body under the panels is `innards`, tagged `core`, which never comes off; things that leave with another part are in `goesWith`. Other cars get the same tyres through `raceTyre`. Scenery that can break is drawn through `reg()` and handled in `hitTree` and `hitThing`. Engine sounds are worked out in code from the `ENGINES` list, with no sound files. Ground photos are in `textures/muz-4x4/`. Track shapes (Loop, Big loop, Snake) are in `SHAPE` and `buildScene`; every one heads the same general way and repeats: the car is moved back one lap past the join, so anything placed near either end must match the other end. Racing the computer needs no relay: `botTick` moves the computer cars and fills in the same numbers another phone would send, and `RACE.local` marks such a race. How well they drive is in `DRIVERS`. `botLook` finds them a way round the cars ahead. Two cars touching is worked out by `carsMeet`, for phones and computer cars alike; a car that others can pass through (just rebuilt, or finished) flashes its paint, by `glowTick`. How crazy a race is comes from `WILD`: Easy is last in that list because the choice is saved by number. In Crazy mode, Easy there or Difficulty Easy builds the track with nothing on it to hit (`clearRun`, and `clear` in `buildPart`). In `crazyStep`, Easy also slows the car for bends, follows the track until the driver steers, and keeps it off the trees. Crazy mode keeps its own tilt choice, `crazyTilt`, off to start with. Tyre sizes come from `TYRES`: `needLift` and `maxTyre` tie them to the lift, `fitCard` draws the two sliders, and `fitTyres` works out width, track, gearing and brakes from the size (the car's own numbers are kept in `std`). The front diff, drive shafts and steering are drawn by `buildFront` and moved by `poseFront`, in muted bronze for drive and blue-grey for steering. Each phone in a race sends its tyre size and lift with its car and colour (`raceFit`). Tyre pressure there is `myPsi` (null means the best for the ground, `bestPsi`) and `pressure` turns it into grip and speed. A tyre leaves its rim in `popTyre`, and `DMG.tyres` 3 is a bare rim (on other phones `raceTyre` calls that 4, as 3 is a lost wheel). `C.spin` is wheelspin on take-off, `slide` in `crazyStep` is a handbrake skid, `C.slick` lowers the real tyre grip during both, and `skidMarks` draws the marks. Its thumb accelerator is `#go`: `goAt` runs from 1, flat out forward, to -1, the fastest reverse. A thumb resting on its middle (`goMid`) is the handbrake, `inp.hb`. With tilt on, `#tiltBox` takes the place of the arrows. Its usual camera is `drone`, which picks an angle, checks no tree is in the way, and never lets the car or the road ahead leave the picture. Splashes in water and mud are `splashCar`; its drops share one allowance, so six cars in a river can't swamp a phone. Racing other phones is in the "Racing other phones" part of the script: each phone drives and dents only its own car and tells the others about it, and everyone's own settings come back when they leave. On iPhones and iPads `raceLink` leaves the race in the page's address, so a Home Screen icon added from it opens that race; adding a web app manifest would break this. The QR code for joining is drawn on the device by `qrCode`, because the link holds the relay address; never send it to an outside QR service. Damage slows the car, then it burns and explodes, and is rebuilt after five seconds: see `wreckage`, `burn` and `startRebuild`. Add `#test` to the address to get `window.game` for test scripts.

- `relay/`: the meeting place for races in the 4x4 game, a Cloudflare Worker that runs on Muz's free Cloudflare account, not on GitHub Pages. Its **Deploy to Cloudflare** button copies this folder into its own repo, so a change here does not reach the live relay by itself. It keeps no player data. The game has no relay address in it: the person who starts races saves theirs on their own device, and the race link carries it. Never write anyone's relay address in this repo. `relay/README.md` is the setup guide, with pictures in `relay/help/`. Muz turns it on and off with a code at the relay's own address; never ask for that code or write it down.

An app belongs here if it is small and holds nothing important. Anything that stores important data, syncs, or has other users gets its own repo.

## Adding an app
1. One HTML file with a short, clear name, with its styles and scripts inside it.
2. A 180 x 180 icon in `icons/`, linked as `apple-touch-icon`.
3. A tile in `index.html` and a row in `README.md`.
4. Prefix its saved settings with the app's name, and add the key to the list below.

## Commands
- After editing `src/`: `node tools/build.mjs`. It rebuilds `holdem-trainer.js`, which is generated, so never edit that file by hand. Needs TypeScript installed globally.
- There are no automated tests yet. Open the changed page at phone size, use it, and check for console errors. In the 4x4 game, also press each button while a second touch holds a pedal: a browser sends no click then, so a one-finger test misses it. Say what you checked and what still needs a real device.

## Every change
1. Raise the version shown on the page you changed: `VERSION` in the poker source, the `v` number on the bass trainer, `VERSION` in the 4x4 game (its Update button reads that line from the published page, so keep its form), the build date on BTC Board.
2. Work on a branch and open a pull request that says which page changed and how, never just "Update". Muz merges it.
3. Update `README.md` if a page is added, removed or renamed.

## Rules
- Never load scripts from another site. Libraries go in `vendor/`. All of Muz's apps share the `muz4x4.github.io` browser storage, including one that holds bank transactions, so outside code here could reach them.
- The only outside connections allowed are CoinGecko prices on BTC Board, Google Fonts styles, and the 4x4 game's race relay (`wss://*.workers.dev`, only while someone is racing). Ask Muz before adding another.
- Keep the Content Security Policy on the poker trainer and the 4x4 game.
- Never clear or rename saved settings you did not create. Keys in use: `btcboard-v3-settings`, `bassFretboard.v4`, `holdem-trainer-settings`, `muz-4x4-settings`, `muz-4x4-scenes`, `muz-4x4-meta`, `muz-4x4-race`, `muz-4x4-best`.
- Do not rename pages or the repo without asking Muz. It breaks Home Screen icons.
- This repo is public. No API keys or personal details.

## Working with Muz
- Australian English. Short, direct answers with numbered points.
- Say plainly when something is untested or a bad idea.
