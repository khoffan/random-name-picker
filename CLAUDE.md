# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Lucky draw name picker for Satun PAO (อบจ.สตูล), forked from icelam/random-name-picker. All user-facing text is Thai. Production: https://randomname.satunpao.go.th/

## Commands

Node 24 (`.nvmrc`), Yarn 1.

```bash
yarn install
yarn start        # dev server on port 8888, opens a browser
yarn build        # production build into dist/
yarn eslint src *.js *.ts --report-unused-disable-directives   # same check as CI
yarn tsc --skipLibCheck   # type check only; without the flag, @types/ws in node_modules fails
```

- On a Windows checkout with CRLF line endings, ESLint reports `linebreak-style` on every line. Add `--rule "linebreak-style: off"` to see the real errors.
- There is no test suite. Check behaviour in a browser against the built `dist/`.
- Commit messages must follow Conventional Commits (commitlint hook). The pre-commit hook runs ESLint/Prettier with autofix on staged `src/` files.

## Architecture

A static single page with no backend or framework: Pug + SCSS + TypeScript, bundled by webpack (`webpack/webpack.{base,dev,prod}.conf.js`).

- **Markup:** `src/index.pug` includes everything in `src/pages/`. Settings and report are not routes: they are overlays in the same document, toggled through `style.display`.
- **`src/assets/js/app.ts`** owns all DOM wiring, the winners list and persistence. It looks up every element by ID at the top and **exits before attaching any handler if one is missing**, so an ID renamed or removed in Pug must be changed there too.
- **`src/assets/js/Slot.ts`** owns the name lists, winner selection and reel animation, and reports back through the `onSpinStart`, `onSpinEnd(winner)` and `onNameListChanged` callbacks.
- **`src/assets/js/SoundEffects.ts`** synthesises sounds with AudioContext; there are no audio files.

### Name lists and saved state

`Slot` keeps two lists: `names` (still in the draw) and `allNames` (also includes removed winners, used by "นำชื่อกลับมาทั้งหมด"). Assigning `slot.names` **resets both**. To change the draw without losing removed winners, use `slot.restoreNames(names, allNames)`, as `updateNames` in `app.ts` does.

`saveState` overwrites one localStorage key, `random-name-picker`, with `{ names, allNames, removeWinner, mute, winners }`. Browsers in use already hold this data, so `restoreState` needs a fallback for any new field (see `winners ?? []`). `winners` is the draw history for the report and the list beside the slot; restoring or deleting names deliberately leaves it alone.

State is saved when a spin ends, not when it starts, so refreshing mid-spin discards that draw.

### Environment and CSP

- `.env` is committed and holds only public values. `APP_*` variables fill `%APP_...%` placeholders in the Pug templates at build time. `APP_DOMAIN` must stay the production domain, because it goes into the canonical and Open Graph URLs.
- `src/partials/csp.pug` sets a strict CSP. Any new external script, font or API origin must be added there or the browser blocks it.

## Deployment

There is no automatic deploy: the contents of `dist/` are uploaded by hand to Plesk, whose Document Root is the site's `dist` folder.

- `yarn start` also empties `dist/` (`CleanWebpackPlugin` is in the base config). Run `yarn build` again before uploading.
- The production build generates a Workbox service worker with `skipWaiting: false`, so returning visitors keep the old version until every tab of the site is closed.
- Cloudflare caches `/service-worker.js` for 4 hours. Purge that URL after each upload.
- Pushing a `v*` tag only creates a GitHub release from `CHANGELOG.md` (`yarn release` bumps the version and changelog).
