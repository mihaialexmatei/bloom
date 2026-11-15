# Living window browser checks

These checks cover the selected interactive frontend using real browser clicks, keyboard input,
reloads and resize events. They map to the original daily loop, proactive choices and UC6 trace
in `diagrams/flows.js`. They do not call an AI model, write to the API, or claim that the planned
backend, authentication, workout progression or clinical checks are implemented. Manual movement
logging is covered by the activity suite below.

Serve the preview from the repository root in one terminal:

```sh
python3 -m http.server 8766 --bind 127.0.0.1 --directory design
```

In another terminal, use an existing Playwright installation and Chromium browser:

```sh
BLOOM_PLAYWRIGHT_MODULE=/path/to/node_modules/playwright \
BLOOM_BROWSER_PATH=/usr/bin/google-chrome \
node design/tests/living.e2e.cjs
```

When `playwright` resolves normally and its bundled Chromium is available, both environment
variables may be omitted. No installation or network-dependent package download is performed.

Other optional settings:

| Variable | Default | Purpose |
| --- | --- | --- |
| `BLOOM_PREVIEW_URL` | `http://127.0.0.1:8766/room/?motion=living` | Preview to test. |
| `BLOOM_E2E_OUTPUT` | `.verification/living-e2e` | JSON report and screenshots. |
| `BLOOM_E2E_FILTER` | All checks | Case-insensitive regular expression matching check names. |

Each check gets a fresh browser context so a failed flow, saved draft or setting cannot leak
into another check. The suite continues after failures, writes diagnostic screenshots, and exits
nonzero if any check fails. Artifacts are ignored by Git. The report records the browser version
and operating system; mobile checks use browser viewports, not physical-phone hardware.

Coverage includes the four destinations at 320, 390, 768 and 1440 px; repeated resizing across
the navigation breakpoint; automatic decision summaries; question and diary drafts; shopping;
recipe selection, explicit cooking-note confirmation, duplicate prevention and undo; proactive
dismiss/undo and quiet preferences; modal keyboard focus; browser Back; night mode; 200% text;
scrolling; scenery pause; reduced motion; and skip navigation. Network writes and uncaught browser
errors are failures in the relevant local-preview journeys. Scrollbars remain enabled in Chrome
so the preview's reported scrollbar and resize issues are visible during these checks. A dedicated
long-recipe regression scrolls to the bottom in portrait and landscape, then checks that the
close control is physically visible and hit-testable before clicking it.

The activity logging journeys have a separate runner, using the same environment variables:

```sh
BLOOM_PLAYWRIGHT_MODULE=/path/to/node_modules/playwright \
BLOOM_BROWSER_PATH=/usr/bin/google-chrome \
node design/tests/activity.e2e.cjs
```

Its default report directory is `.verification/activity-e2e`. It checks the four-way navigation
selection through resize breakpoints; walks, runs, workouts and custom activities; required fields
and bounds; review before save; editing, removal and Undo; optional exercise sets/reps/load;
refresh persistence; keyboard focus; long sheets; 200% text; reduced motion; and storage-disabled
fallback. Logs remain local to the preview and the checks assert that no network writes occur.
