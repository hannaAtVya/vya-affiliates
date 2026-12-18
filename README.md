# VYA Affiliates
A static page (no build step) on GitHub Pages. All data is in a Supabase database and can only be read after the owner signs in.

- `js/logic.js` pure functions, `js/db.js` database calls, `js/app.js` screens
- `npm test` logic tests, `npm run e2e` clicks through the app in Chrome with made-up people
- `npm run serve`, then open http://127.0.0.1:4173/?demo

Rules: never commit names, phone numbers, emails or secret keys. The publishable key in `js/config.js` is meant to be public. Changes go on a branch, tests must pass, and `main` is live.
