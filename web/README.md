# Bloom's web app

A static app without a build step. Home is a room, and its objects open the other screens: Chat, Log,
Food, Cycle and Settings. It is designed for a phone; on a wide screen `boot.js` shows it in a phone
frame.

The API serves it under `/app/` when `BLOOM_WEB_DIR` points here (see "Run the web app" in
`AGENTS.md`). The room and the cycle screen work without signing in; the chat and logging need the
API and a sign-in.

- `boot.js`, `app.js`: start the app, the screens, the menu and the settings.
- `room.js`, `room-art.js`, `room-events.js`: the room, its drawings and one small event per open.
- `signin.js`, `account.js`: the Howest sign-in (authorization code with PKCE) and its cards.
- `chat.js`: one thread to ask questions or to log a meal, a sport or a goal.
- `cycle.js`: cycle tracking, off until switched on. The dates stay on this device; the estimated
  phase is sent with a chat message.
- `profile.js`, `connect.js`: "About you" and "Use Bloom from Claude" in Settings.
- `food.js`, `recipes.js`, `content.js`: the Food screen and its authored seasonal recipes.
- `activity.js`: the Log screen.
- `photo.js`: shrinks a meal photo in the browser before it is sent.
- `api.js`: sign-in and calls to the API. The dev token lives in memory only.
- `coach.js`: draws an answer, its quoted sources and "How Bloom decided".
- `meal-card.js`: the meal confirm card (`POST /meals/parse`, then `POST /meals` on Save), used by
  the Food tab box, a photo, a barcode and "I made this".
- `barcode.js`: the "Scan a barcode" sheet in the Food tab: the live camera picture, read by the
  browser's `BarcodeDetector` or the vendored reader in `vendor/` (see `vendor/README.md`), and a typed
  number. Only the number leaves the device; `meal-card.js` then opens the card from `POST /meals/barcode`.
- `sport-card.js`: the sport confirm card (`POST /sport/parse`, then `POST /sport` on Save), used by
  the Activity tab box and to correct a saved session (`PUT /sport/{id}`).
- `workout.js`: the live workout (start from a routine, the last workout or blank; tick sets; rate
  each exercise), saved with `POST /gym`; the answer shows next time's numbers and "Why?".
- `gym-progress.js`: this week's sets per muscle, the split, records, one exercise's line (plain
  SVG with text labels) and routines.
- `goals.js`: "Your goals" in the Log screen (`GET /goals` with the local Monday), the new-goal card
  (`POST /goals/draft`, then `POST /goals`), the weekly check-in, "Not feeling it today" and archive
  or delete. The chat opens the same card for a `set_goal` reply.
- `proactive.js`: draws the Today card from `POST /proactive/today`. No screen loads it at the moment.
- `scenery.js`: draws the window scene; `life.js`: the people outside, on a daily rhythm, with
  `walkers.js`, `dogs.js`, `birds.js` and `animals.js`; `weather.js` and `live.js`: the real weather and
  clock. `lab.html` shows the characters up close.
