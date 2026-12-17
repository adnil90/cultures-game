# Cultures

A deck builder card game for the browser, built mobile first and installable as a
progressive web app. The game rules live in `src/engine` as pure, deterministic
TypeScript; the React interface lives in `src/ui`.

Interface and themed texts live in JSON files named by language tag: interface
texts in `src/ui/locales`, the game title and term names in `src/pack/locales`.
A new file adds its language to the game.

## Scripts

| Script                  | What it does                                                    |
| ----------------------- | --------------------------------------------------------------- |
| `npm run dev`           | Serve the app with Vite on this machine                         |
| `npm run dev:lan`       | Serve the app to other devices on the local network             |
| `npm run build`         | Typecheck, then build the app and its service worker to `dist/` |
| `npm run preview`       | Serve the built app from `dist/`                                |
| `npm run typecheck`     | Typecheck app, tests and config with `tsc -b`                   |
| `npm run lint`          | Lint with ESLint and typescript-eslint's type-checked rules     |
| `npm run format`        | Format with Prettier                                            |
| `npm run format:check`  | Report files Prettier would change                              |
| `npm test`              | Run the Vitest suite once                                       |
| `npm run test:mutation` | Mutation-test `src/engine` with Stryker                         |
| `npm run prepare`       | Install the git hooks; npm runs it after `npm install`          |
