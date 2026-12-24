# Jot It

Write course notes in your browser. They are saved as Markdown files in `notes/`.

    npm install      # first time only
    npm start        # then open http://localhost:4321

`npm start` applies code changes while it runs. Restart it only after installing
packages.

To try the app with made-up courses, run `npm run demo` and open
http://localhost:4322. Your own notes aren't touched. See [samples](samples/README.md).

- `npm test`: rules, storage and autosave tests
- `npm run test:e2e`: full test at computer and phone sizes, using temporary
  folders. Needs Google Chrome, and `npx playwright install webkit` once.
- `npm run serve`: a fixed, built copy of the app, without live updates

Set `NOTES_DIR` to keep notes in another folder, or `PORT` to use another port.
`notes/` is git-ignored, so back it up separately.

To use it on your phone, see [docs/phone-setup.md](docs/phone-setup.md).

See [docs/architecture.md](docs/architecture.md) for how it works and how to add to it.
