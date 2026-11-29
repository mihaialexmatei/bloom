# Bloom's web app

The Living window room: Today, Ask, Food and Log in one responsive, static app (no build step).
It came out of the design rounds on `design/mockups`.

The API serves it under `/app/` when `BLOOM_WEB_DIR` points here. With the local sign-in on, Ask
uses `POST /coach/ask` and Today uses `POST /proactive/today`; see "Run the web app" in
`AGENTS.md`. Opened without the API, the screens fall back to their authored preview content.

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
- `proactive.js`: fills the Today card and "Why this idea?" from the engine.
- `scenery.js`: draws the window scene; `life.js`: the people outside, on a daily rhythm.

## What changed

- **Four destinations:** Today, Ask, Food and Log share the same labelled navigation. The design
  is one responsive interface, with content in normal document flow, rather than scaled phone
  boards with fixed positions.
- **A quiet home:** one window scene and one seasonal suggestion. Tap the diary to write a note,
  or the mug to open Ask. These optional shortcuts keep the labelled navigation available.
  “Why this idea?” opens the explanation
  and the options to set it aside or pause it, with an undo action.
- **Visible reasoning:** “How Bloom decided” is open whenever the sample answer appears. Five
  short steps explain Understand, Look up, Choose, Answer and Check. Each step can reveal deeper
  evidence. This maps to the original Plan → Search → Select → Answer → Check chart.
- **Useful food ideas:** each meal opens ingredients, quantities and cooking steps. Choose the
  recipes on your shopping list, with ingredient amounts combined by store section. “What did
  you eat?” and “I made this” both open the meal confirm card; nothing is saved before Save.
  Today's meals come from `GET /meals`, so they survive a reload, and appear in the Food tab and
  the diary, each with Remove (and a short Undo). Tapping a meal in the Food tab opens it in the
  card to correct amounts or leave a food out (`PUT /meals/{id}`). Logging needs the API; without it the box is off. The seasonal catalogue covers all 24 ideas across two regions and four seasons.
- **Movement:** "What did you do?" turns a sentence into the sport card (sport, minutes, effort,
  distance where it fits, a note; values Bloom guessed are marked). Walk, Workout and Run open a
  quick form that saves without a model; Something else points at the sentence box. The last 7
  days come from `GET /sport`, newest first, with Edit (the card, `PUT /sport/{id}`) and Remove
  with Undo. Logging needs the API; without it the box and buttons are off.
- **Gym (UC2):** Workout opens the live workout: last time's numbers filled in, a tick per set,
  Easy / Good / Hard / Too much and "It hurt" per exercise. Finish shows next time's target with
  "Why?" (the rule that chose it) and new records, and offers to save it as a routine. "Just log
  minutes" keeps the quick form. A sentence like "bench 3x8 at 40, easy" also works in the box.
  Your strength shows sets per muscle this week, the split, records, a line per exercise and
  routines.
- **A little more character:** food illustrations replace the numbered meal badges. Movement
  choices have matching icons; all use native SVG with restrained colour and tap/hover feedback.
- **Preferences in one sheet:** the avatar opens the coaching frequency settings. Light, season
  and region sit under a further disclosure. The main screen stays focused on the current task.
- **Calm interaction:** short transitions and subtle scenery motion respect reduced-motion
  preferences. Native dialogs provide modal keyboard behaviour; focus returns to the opener
  when they close. Clear focus styles and labelled controls support keyboard use.
- **Responsive polish:** a sliding navigation selection, restrained tap feedback, thin native
  scrollbars, stable page width and safe-area clearance. Content continues to scroll naturally
  in small windows, landscape and with enlarged text.

## Alignment with the original flows

The slice follows [`../../diagrams/flows.js`](../../diagrams/flows.js): UC6's answer and trace,
the proactive card's Try/Later/Pause/Why paths, and weekly food ideas → shopping list → confirmed
cooking note. It intentionally keeps one suggestion on Today. Source selection and checks are
illustrated with authored sample content; no live search or automated verification is claimed.
The existing API exposes health/readiness/version only. Authentication, live coaching, database
logs, workout progression, cycle tracking and weekly reviews remain backend/product integration
work. Activity logging follows UC3: a sentence or a quick form, a confirm card, a saved entry on
the server. The gym log follows UC2 and the progression rule flow.

The seasonal scene supports morning, day, evening and night, all four seasons, and Kortrijk or
Valencia. A state can be opened directly, for example
`#view=today&time=night&season=winter&region=valencia`.

## Three design directions

| Option | Layout and colour | Distinctive interaction |
| --- | --- | --- |
| `?motion=living` — Living window | The original spacious lavender room, with a large window beside the suggestion on desktop. | Falling rain, drifting reflections, rising steam and a diary that lifts from the sill. |
| `?motion=paper` — Paper & ink | Warm parchment and olive ink, a notebook page and compact window. Text sits left of the window on desktop; mobile navigation is a full-width text bar with an underline. | A page-opening diary, ruled paper and an ink underline for navigation. |
| `?motion=ripple` — Ripple room | The scene leads into one rounded, floating card, with teal accents and centred content on phone and desktop. | Tap the canal to make a ripple; a rounded diary sheet and moving navigation pill. |

All three keep the same Young Serif and Lexend typefaces, one seasonal suggestion, and Today,
Ask and Food. Their colours, scene size and composition now differ before any animation plays.
The `motion` URL parameter is retained for existing links.

The diary, mug and scene pause control have at least 44 px touch targets at the tested phone
widths. Diary text stays in session storage for this visit. The water shortcut is available only
in Ripple room; the other options keep that area decorative.

Ambient motion uses a bounded set of CSS transform/opacity animations, with no JavaScript
animation loop. It pauses when the scene is offscreen, the document is hidden, another route is
open, or a modal covers the room. The scene pause button and reduced-motion preference also stop
ambient movement. One-off interaction effects are cleaned up after finishing.

The implementation follows the [animation performance guide](https://web.dev/articles/animations-guide),
[Intersection Observer](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API)
and [Page Visibility](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API) guidance.
No phone battery or frame-rate claim is made; those need real-device measurement.

## Research decisions

These references informed specific choices during the iteration; the result retains Bloom's own
colours, type and room illustration.

| Reference | Decision applied to Bloom |
| --- | --- |
| [Apple design session](https://developer.apple.com/videos/play/wwdc2026/250/) | Reduce competing elements and give navigation and content a clear hierarchy. |
| [Headspace: everyday mindfulness](https://www.headspace.com/content/video/how-to-practice-mindfulness-every-day/7747) | Give Today a pre-selected starting point, separate from browsing. |
| [Gentler: a more intuitive streak](https://docs.gentler.app/release-notes-and-announcements/a-more-intuitive-streak) | Prioritise a relevant suggestion and reduce navigation choices. |
| [Calm Scenes guide](https://support.calm.com/hc/en-us/articles/115002474307-Calm-Scenes-Guide-Change-Background-Volume-Playback-Timer) | Keep the atmosphere adjustable while putting those controls in preferences instead of around the main content. |

## Preview scope

This is a local design preview with sample content, not a connected coach. There are no model calls
or notifications. Entered questions remain in this tab; they are not sent to an AI service. The
sample conversation is explicitly separate from the question composer. Drafts, shopping choices,
checkmarks, diary/cooking notes and preferences use session storage for this visit; storage failure
leaves the page usable in memory. Google Fonts supplies the typefaces.

The sample protein answer demonstrates source attribution, a calculation and a visible limitation.
It is fixed example content, not a personalised recommendation. Food examples reuse the seasonal
sample names from the Window wall draft in `content.js`; `recipes.js` adds authored quantities and
methods. `food.js` implements selection and confirmed local cooking notes.
The adult reference and calculation were checked against the linked
[EFSA publication](https://www.efsa.europa.eu/en/press/news/120209). This is a summary of that
source, not a live retrieval or a claim that a safety check ran.

## Iteration and verification

1. **Round 4:** compared Window wall's seasonal room with Vessel's clearer navigation.
2. **Single interface:** combined those strengths into one responsive shell with three destinations.
3. **Simplicity pass:** reduced the home view to the scene and one suggestion; moved secondary
   controls and explanations behind labelled disclosures or sheets.
4. **Independent critique:** removed the repeated mood copy and preview footer; gave the sample
   answer its own reading state. Reviewed desktop, phone, food and expanded-trace renders.
5. **Keyboard fixes:** contained focus in dialogs, restored focus after dismissing an idea,
   preserved routes when using the skip link, and focused the visible answer after browser Back.
6. **Clean-layout QA:** the earlier pass completed 16/16 browser smoke checks in Chrome. Today, Ask and Food fit at 320,
   390, 768 and 1440 px without horizontal overflow. Checked 200% text, night/winter/Valencia,
   reduced motion, all trace steps, shopping toggles/checkmarks, dismiss/undo, quiet preferences,
   question drafts, browser Back, keyboard dialogs and skip navigation. No JavaScript page errors.
7. **Earlier motion iteration:** 36/36 motion checks passed across all three options: visible movement,
   bounded animated layers, 320/390/1440 px layouts, touch targets, diary keyboard/draft behaviour,
   pause controls, route/modal/offscreen/visibility suspension and reduced motion. Additional
   checks passed for the single-frame comparison, mid-motion preference changes, effect cleanup,
   browser history and the diary at 200% text. The existing-flow regression rerun also passed
   16/16 after the motion changes.
8. **Distinct directions:** the shared layout made the first motion options too similar. Kept
   Living window and gave Paper & ink and Ripple room their own palettes and compositions.
   The current layout-and-diary checks passed 9/9: all three directions at 320, 390 and 1440 px,
   with no horizontal overflow, scene controls at least 44 px, and focus restored after closing
   the diary. There were no JavaScript page errors. Six further checks passed across all three
   directions: night at 390 px and 200% text at 320 px, including home and diary layouts.
   After this layout pass, the full motion suite passed 36/36 again and the existing-flow
   regression passed 16/16. Extra checks revalidated comparison switching, direct URLs at 320 px,
   finite water effects, changing reduced motion during animation, browser history and 200% text.
9. **Selected Living window:** added the automatic five-step decision summary, 24 recipe details,
   selectable shopping ingredients and confirmed cooking notes with Undo. Question drafts and
   shopping checkmarks survive a reload for the current visit. Resize review fixed tablet label
   wrapping, enlarged-text sheets, scrollbar width jumps and a close control that scrolled away.
   The final sheets have a solid sticky header, keeping their close control clear of the content.

The reusable frontend suite is [`../tests/living.e2e.cjs`](../tests/living.e2e.cjs), with run
instructions in [`../tests/README.md`](../tests/README.md). It passed **21/21** on Fedora 44 with
Chrome 156 and native scrollbars enabled. It covers real clicks, keyboard input, reloads,
confirmation/Undo, the automatic trace, 320/390/768/1440 px layouts, repeated resizing,
landscape, 200% text, motion controls and reduced motion. Six affected checks passed again after
the sticky header refinement. The existing ambient-motion suite passed **36/36**. Separate food
checks opened all 24 recipes and exercised storage failure. No page errors were reported.
The final focus guard also passed the keyboard and dismiss/Undo checks, including an immediate
preferences-close → diary-focus switch; delayed close events preserve the user's new focus.

The movement iteration adds [`../tests/activity.e2e.cjs`](../tests/activity.e2e.cjs): **10/10**
checks passed for four-tab navigation, all movement types, validation, confirmation, editing,
Undo, refresh, keyboard controls, storage failure, reduced motion and enlarged text. The existing
Living suite was updated for four destinations: 20 checks passed initially, and the remaining
200% text check passed after the activity choices were made adaptive. Evidence is in
`.verification/activity-e2e-final/` and `.verification/living-e2e-four-tabs-final/`.

Current reports are in `.verification/living-e2e/results.json` and
`.verification/living-e2e-dialog-final/results.json`; visual review is in
`.verification/living-final-review/`. Browser viewports simulate mobile dimensions; these results
do not claim physical-phone, Safari, backend or clinical validation.

Local evidence is in `.verification/room-iterations/` (two design passes) and
`.verification/bloom-room/` (screenshots and `results.json`). The smoke script is
`.verification/bloom-room-check.cjs`; it uses the host's existing Playwright/Chrome installation.
These are design checks, not backend or clinical validation. Safari has not been tested.

Motion evidence is in `.verification/bloom-motion/`; the extra interaction checks are in
`.verification/bloom-motion-final.cjs`.

The current direction comparison is recorded in `.verification/variant-clarity/`: before/after
screenshots, `after-results.json` for the nine layout-and-diary checks, and `edge-results.json`
for night and enlarged-text checks. These checks ran in desktop Chrome with phone-sized viewports.

`preview.webp` is the gallery image. The HTML, CSS and JavaScript files in this directory contain
the preview; no build step is required.
