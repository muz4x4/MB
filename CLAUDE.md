# MB

Three separate small web pages, hosted on GitHub Pages from `main`. A merge to `main` is a release.

- `index.html`: BTC Board, a Bitcoin price display. The site's home page.
- `muz-bass-trainer.html`: bass scales and modes.
- `muz-holdem-trainer.html`: poker trainer. Its code is in `src/muz-holdem-trainer.jsx`.
- `poker-trainer.html` only forwards old bookmarks to the poker trainer. Keep it.

## Commands
- After editing `src/`: `node tools/build.mjs`. It rebuilds `muz-holdem-trainer.js`, which is generated, so never edit that file by hand. Needs TypeScript installed globally.
- There are no automated tests yet. Open the changed page at phone size, use it, and check for console errors. Say what you checked and what still needs a real device.

## Every change
1. Raise the version shown on the page you changed: `VERSION` in the poker source, the `v` number on the bass trainer, the build date on BTC Board.
2. Work on a branch and open a pull request that says which page changed and how, never just "Update". Muz merges it.
3. Update `README.md` if a page is added, removed or renamed.

## Rules
- Never load scripts from another site. Libraries go in `vendor/`. All of Muz's apps share the `muz4x4.github.io` browser storage, including one that holds bank transactions, so outside code here could reach them.
- The only outside connections allowed are CoinGecko prices on BTC Board and Google Fonts styles. Ask Muz before adding another.
- Keep the Content Security Policy on the poker trainer.
- Never clear or rename saved settings you did not create. Keys in use: `btcboard-v3-settings`, `bassFretboard.v4`, `holdem-trainer-settings`.
- Do not rename pages or the repo. It breaks Home Screen icons.
- This repo is public. No API keys or personal details.

## Working with Muz
- Australian English. Short, direct answers with numbered points.
- Say plainly when something is untested or a bad idea.
