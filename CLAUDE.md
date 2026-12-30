# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Lucky draw name picker for Satun PAO (อบจ.สตูล), forked from icelam/random-name-picker. All user-facing text is Thai. Production: https://randomname.satunpao.go.th/

## Commands

Node 24 (`.nvmrc`) and npm.

```bash
npm ci
npm run server    # API and built pages on port 3000 (app.js), needs ADMIN_PASSWORD in .env.local
npm start         # dev server on port 8888, proxies /api to npm run server
npm run build     # production build into dist/
npm test          # API tests (app.test.js), one test: node --test --test-name-pattern="..." app.test.js
npx eslint src *.js *.ts --report-unused-disable-directives   # same check as CI
npx tsc --skipLibCheck   # type check only; without the flag, @types/ws in node_modules fails
```

- On a Windows checkout with CRLF line endings, ESLint reports `linebreak-style` on every line. Add `--rule "linebreak-style: off"` to see the real errors.
- Only the API has tests. Check the pages in a browser against the built `dist/`, served by `npm run server`.
- Commit messages must follow Conventional Commits (commitlint hook). The pre-commit hook runs ESLint/Prettier with autofix on staged `src/` files.

## Architecture

Static pages (Pug + SCSS + TypeScript, webpack, no framework) and one Node service with SQLite. The site has two parts: preparing events (`/manage`, `/manage/:id`) and using them (`/`, `/draw/:id`, `/report/:id`), behind one shared password (`/login`).

- **`app.js`** is the whole server: login, API, database schema and page routes. It only uses Node built-ins (`node:http`, `node:sqlite`), so nothing has to be installed on the server. The database is `data/random-name.db` (`DB_FILE` overrides it).
- **Pages:** each `src/pages/<page>.pug` extends `src/layout.pug` and is paired with `src/assets/js/pages/<page>.ts`. `app.ts` picks the script by `body[data-page]`; all pages share one bundle. A new page has to be added to `PAGES` in `webpack.base.conf.js`, `PAGES` in `app.js`, the rewrites in `webpack.dev.conf.js` and `app.ts`.
- **`src/assets/js/Slot.ts`** picks the winner in the browser and animates the reel. It changes its own copy of the names; the server marks the name as removed when the winner is saved.
- **`src/assets/js/SoundEffects.ts`** synthesises sounds with AudioContext; there are no audio files.

### Saving winners

The draw must go on when the connection drops. `draw.ts` puts every winner in localStorage (`pending-winners-<event id>`) before sending it, and retries until the server has it. `POST winners` therefore has to stay safe to repeat: the unique key (event, time, name) ignores a winner that is already saved.

`winners` holds copies of the name and prize, so deleting names or prizes does not change past results.

`manage.ts` offers to import the `random-name-picker` localStorage key, which is where versions without a server kept the draw.

### Environment and CSP

- `.env` is committed and holds only public values. `APP_*` variables fill `%APP_...%` placeholders in the Pug templates at build time. `APP_DOMAIN` must stay the production domain, because it goes into the canonical and Open Graph URLs.
- `ADMIN_PASSWORD` is a secret: set it in Plesk, or in the ignored `.env.local` for development. Never prefix a secret with `APP_`, those values are built into the public bundle.
- `src/partials/csp.pug` sets a strict CSP. Any new external script, font or API origin must be added there or the browser blocks it.

## Deployment

Plesk runs `app.js` with Passenger. Application root is the site folder, Document Root is its `dist` folder, startup file is `app.js`, and `ADMIN_PASSWORD` is a custom environment variable. It pulls this repository from GitHub and runs `npm run deploy` on the server (Node.js > Deployment > Deployment Steps): install, build, then restart through `tmp/restart.txt`. A failing step stops the ones after it.

- Never delete `data/` on the server, it holds the database. Back it up by downloading the file.
- `npm start` and `npm run build` empty `dist/` first (`CleanWebpackPlugin`), so the site is unavailable while the server builds. Do not deploy during an event.
- `src/service-worker.js` only removes the service worker of earlier versions from returning browsers. Keep it at that URL, and do not register it.
- Pushing a `v*` tag only creates a GitHub release from `CHANGELOG.md` (`npm run release` bumps the version and changelog).
