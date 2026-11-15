# Bloom — development handoff

Updated **30 October 2026**. Implementation and browser-test results below were last recorded on
**28 October 2026**. This handoff was checked against the current files and saved reports; tests
and preview reachability were not rerun while writing it.

## Start here

The user selected **Living window**, the first of three design options. The latest app is the
static, interactive frontend in [`design/room/`](design/room/), on branch **`design/mockups`**.
Open it with **`?motion=living`** so a previous session preference cannot restore another style.
The latest completed feature adds food illustrations and a **Log** screen for walks, workouts,
runs and other movement. It was opened in **Google Chrome on the user's MacBook**.

The latest implementation requests are complete. The explicit UI-development goal is marked
complete; no goal is currently awaiting implementation. The latest request was to save this
handoff. No commits, pushes, PRs, deployments or paid model calls were made during this UI work.

This is an interactive local preview with authored sample content, not a connected AI coach.
User state stays in the current tab's session storage. The backend currently exposes only
`/health`, `/ready` and `/version`.

## User decisions and preferences

- Keep Bloom cozy and calm, with Apple-like simplicity, while respecting its existing visual style.
- Initial versions were too crowded; later versions became slightly too simple. The accepted
  balance is one clear suggestion on Today, with useful detail and gentle illustrated icons.
- Selected **Living window**, not Paper & ink or Ripple room. Continue this direction rather than
  restarting the three-way comparison unless asked.
- Mobile first, also genuinely responsive on desktop. Watch native scrollbars, breakpoint changes,
  small landscape windows, enlarged text and navigation covering the last control.
- Rain, water, reflections and coffee steam should move efficiently. The diary and mug should be
  tappable. The moving selection in the bottom navigation is particularly liked.
- **How Bloom decided must be open by default**, showing short, understandable steps.
- Follow the original charts in [`diagrams/flows.js`](diagrams/flows.js), rather than inventing a
  separate product. Preserve confirmation before saving a log.
- User prefers **Chrome on the MacBook** for reviewing the latest version. Local browser testing
  runs on Fedora. Proceed with authorized work without repeatedly asking permission.

## Repository and working-tree state

Workspace: `/home/alex/Desktop/University/genai/bloom`

Branch: `design/mockups`

Current HEAD: `be39e63` — `Add round 3 of the mockups: three variations each of Window seat and Ikebana`

At handoff, the design implementation is present on disk but **not committed**:

| State | Paths |
| --- | --- |
| Modified tracked files | `design/README.md`, `design/mockups/index.html` |
| New implementation directories | `design/room/`, `design/motion/`, `design/tests/` |
| Existing untracked work to preserve | `.claude/`, `design/mockups/round-4/` |
| This handoff | `HANDOFF.md` |
| Ignored local evidence | `.verification/` |

Do not discard untracked files or blindly stage unrelated directories. The round-4 drafts and
`.claude/` were already present before the latest implementation work. This handoff does not
create a Git backup or commit.

Read [`AGENTS.md`](AGENTS.md) before further work. Key constraints:

- English code, comments and identifiers. User-facing copy can be English or Dutch.
- GitHub account/repository is personal `mihaialexmatei`, not the Howest organization.
- Repository commit author: `mihaialexmate <mihai.matei@student.howest.be>`.
- Alex reviews and merges PRs himself. Infrastructure changes require Bicep, what-if, a PR and
  application through CI on main. Do not apply infrastructure directly.
- Before Azure operations, verify the **Azure for Students** subscription for
  `mihai.matei@student.howest.be`; other subscriptions belong to other work.
- Paid model loops, batches or evaluations need a cost estimate and Alex's approval first.
- Never commit secrets or `.env*`. Applied numbered migrations must not be edited.
- Practice defense: **17 November 2026**. Prototype/report deadline: **6 December 2026, 23:59**.

## Current product behavior

### Today and the room

- One seasonal suggestion with a short explanation, main Food action and optional Why sheet.
- Later, Pause food ideas, quiet preferences and Undo are implemented locally.
- The room uses Young Serif and Lexend, lavender accents, warm cream backgrounds and native SVG.
- Supports morning/day/evening/night, four seasons, and Kortrijk or Valencia.
- Diary hotspot opens a note sheet; the coffee mug opens the Ask composer.
- Bounded CSS transform/opacity animations move rain, water, steam and clouds. There is no
  JavaScript animation frame loop. Motion pauses when offscreen, on another route, behind a
  dialog, in a hidden document, through the pause control, or with reduced motion enabled.

### Ask and reasoning

- Typed questions are local drafts, with honest feedback that live answers are not connected.
  They must not silently receive the unrelated sample answer.
- “Explore a sample answer” opens the authored protein example with a linked EFSA reference.
- The five default-visible steps are **Understand → Look up → Choose → Answer → Check**, mapping
  to the original **Plan → Search → Select → Answer → Check** chart. Deeper details are expandable.
- The example distinguishes the adult reference from an individual lifting target. It explicitly
  does not claim live retrieval, actual source rejections or automated safety checks.
- Browser Back, reading-state focus and returning to the question composer are handled.

### Food and cooking notes

- All **24 seasonal meal ideas** have authored ingredients, quantities, cooking steps, portions
  and durations. These are example recipes, not personalized nutrition recommendations.
- Native SVG ingredient/dish badges replace the numbered meal markers. Default autumn meals
  have distinct pumpkin, leek and mushroom icons with restrained colour washes.
- Each recipe can be included in/excluded from the shopping list. Ingredients are combined by
  store section; quantities and checkbox state are preserved appropriately across navigation.
- “I made this” opens a confirmation; only Save creates a cooking note. Cancel/Escape do not save.
- Cooking notes appear in Food and the diary, survive refresh in the tab, and support Undo.
  The same recipe cannot be recorded twice on the same day through this preview flow.

### Log and movement

- Four destinations now exist, in this order: **Today, Ask, Food, Log**.
- Log offers **Walk, Workout, Run, Something else** with illustrated activity choices.
- Enter minutes, date and effort; distance is optional for walks/runs. Custom movement requires
  a name. A personal note is optional.
- Workouts optionally record up to ten exercises with name, sets, reps and optional kilograms.
  **0 kg is valid** for bodyweight; blank weight is distinct from zero.
- Details → Review → explicit Save; closing either stage does not save. Existing entries can be
  edited. Remove supports Undo of the latest removal. Entries survive refresh within the tab.
- Date/duration/effort/distance/exercise constraints are validated. Invalid exercise fields inside
  a collapsed disclosure are revealed before focus/error reporting.
- No invented calories, MET values, training targets or progression recommendations are shown.
- Movement records and cooking records remain separate stores/UI areas; there is no unified
  account-backed activity timeline yet.

### Interaction and accessibility fixes to preserve

- The navigation pill uses route-derived count/index, with four equal destinations and labelled
  controls. Mobile icons stack above labels; desktop keeps a horizontal arrangement.
- Root routing state is **`data-page`**. **`data-view` belongs only to view sections**; using it on
  the root breaks section selection.
- Native dialog headers use **`.sheet-tools`** plus **`.sheet-body`**. Keep the full-width opaque
  sticky header: a floating sticky close button previously covered recipe instructions.
- Dialog focus is trapped/restored. Delayed close events must not steal focus after the user
  has moved to another control or opened another sheet. Preserve the guards in `app.js`.
- Thin native scrollbars remain usable; stable scrollbar space prevents width jumps. Do not hide
  overflow to conceal layout problems.
- Activity choices use an adaptive grid, falling to one column at enlarged text sizes.
- Reduced motion affects ambient and interaction effects. Close glyphs remain centered in their
  44 px controls even at enlarged text sizes.

## File map

| File | Responsibility |
| --- | --- |
| `design/room/index.html` | Four view sections, shared navigation, native dialog shells, automatic sample trace |
| `design/room/app.js` | Routing/history, preferences, main rendering, shopping state, question drafts, dialog focus |
| `design/room/style.css` | Core responsive layout, tokens, typography, navigation and dialog structure |
| `design/room/scenery.js` | SVG seasonal room illustration |
| `design/room/interactions.js` | Ambient lifecycle, style switching, diary note and scene hotspots |
| `design/room/motion.css` | Scene animation and navigation/interaction motion |
| `design/room/content.js` | Original regional/seasonal sample names and copy |
| `design/room/recipes.js` | Recipe catalogue and aggregated shopping ingredients |
| `design/room/food.js` | Recipe selection, confirmation and local cooking notes |
| `design/room/details.css` | Recipe, shopping and cooking-note presentation |
| `design/room/activity.js` | Movement entry, validation, review, editing, removal, Undo and local state |
| `design/room/activity.css` | Log choices, forms, review and recent-entry layout |
| `design/room/icons.js`, `icons.css` | Decorative food/activity SVGs and badges |
| `design/room/paper.css`, `ripple.css` | Preserved alternative direction styles |
| `design/room/preview.webp` | Gallery image, refreshed after four-tab navigation |
| `design/motion/index.html` | Three-direction comparison, using one live iframe at a time |
| `design/mockups/index.html` | Gallery; selected Living window is first, earlier rounds preserved |
| `design/tests/living.e2e.cjs` | Reusable existing-flow browser regression suite |
| `design/tests/activity.e2e.cjs` | Reusable movement/browser suite |
| `design/tests/README.md` | Test setup and configuration |
| `diagrams/flows.js`, `arch.js`, `audit.js`, `index.html` | Original flows, architecture, decisions/audit/plan |

The comparison options originally differed too subtly. They were made visibly distinct before
the user chose Living: open lavender room; compact olive/parchment notebook; teal scene-first
floating card. They share app logic, so preserved comparison pages are not frozen implementations.
Some historical comparison prose still says “Today, Ask and Food”; the current app has Log too.

## Local preview and MacBook Chrome

No frontend build step or package installation is needed. From the repository root:

```sh
python3 -m http.server 8766 --bind 127.0.0.1 --directory design
```

| Preview | URL |
| --- | --- |
| Latest selected app | `http://127.0.0.1:8766/room/?motion=living` |
| Movement screen | `http://127.0.0.1:8766/room/?motion=living#view=log&time=evening&season=autumn&region=kortrijk` |
| Earlier three-direction comparison | `http://127.0.0.1:8766/motion/` |
| Gallery | `http://127.0.0.1:8766/mockups/#latest` |
| Original diagrams | Serve `diagrams/` separately on port 8765 |

The last working Mac setup used SSH host **`alex@alexs-macbook-air-1`** and a reverse tunnel from
**Mac 18767 → Fedora 8766**. Port 18766 previously had a stale connection. Do not assume either
the server or tunnel survived between sessions. Reachability was not checked on 30 October.

Start a persistent foreground server session, then a separate tunnel session when needed:

```sh
ssh -N -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=yes \
  -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
  -R 18767:127.0.0.1:8766 alex@alexs-macbook-air-1
```

Verify the Mac-side URL before opening Chrome:

```sh
ssh -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=yes \
  alex@alexs-macbook-air-1 \
  'curl -fsS -o /dev/null -w "Preview HTTP %{http_code}\n" "http://127.0.0.1:18767/room/?motion=living" && open -a "Google Chrome" "http://127.0.0.1:18767/room/?motion=living#view=log&time=evening&season=autumn&region=kortrijk"'
```

If forwarding fails because the port is already used, inspect/check the existing connection or
use another free loopback port and update the URL. Do not kill an unknown service. A detached
`nohup` server did not reliably survive the execution environment; foreground tool sessions
worked. Old process/session IDs are not reliable handoff state.

Terminal tools required sandbox escalation for local network binding, Chrome and SSH in this
session. CUA was unavailable earlier (`CUA_REPL_ENABLED_SURFACES` missing), so browser verification
used local Playwright/Chrome and Mac opening used SSH. Tool availability can change later.

## Verification and evidence

Recorded environment: **Fedora 44, Chrome 156.0.8078.47**. Tests use real browser interactions with
phone-sized viewports; they are not physical-phone or Safari verification. No battery/FPS,
clinical, live-AI or backend correctness claim follows from these frontend checks.

| Recorded check | Result | Evidence |
| --- | --- | --- |
| Final movement suite | 10/10 | `.verification/activity-e2e-final/results.json` |
| Final keyboard/enlarged-text polish | 2/2 | `.verification/activity-e2e-final-polish/results.json` |
| Living suite after adding fourth tab | 20/21 initially; 200% Log overflow identified | `.verification/living-e2e-four-tabs/results.json` |
| Corrected enlarged-text case | 1/1 | `.verification/living-e2e-four-tabs-final/results.json` |
| Earlier Living full suite, before Log | 21/21 | `.verification/living-e2e/results.json` |
| Sticky dialog header regression | 6/6 | `.verification/living-e2e-dialog-final/results.json` |
| Immediate close/new-focus regression | 2/2 | `.verification/living-e2e-focus-final/results.json` |
| Earlier ambient motion suite | 36/36, no page errors | `.verification/bloom-motion/results.json` |
| Recipe catalogue/browser checks | All 24 opened; confirmation, Undo, storage fallback passed | `.verification/living-food/results.json` |
| Food/Log visual review | Six size/view checks; no page errors | `.verification/food-log-visual/results.json` |

Do not describe these as one newly executed full 31-check run. The current four-tab coverage is
the 20 passing Living checks plus its targeted fixed case, and the final 10-check activity suite.
The latest results were recorded on 28 October. Initial failing reports are retained as evidence.

Reusable runners use an existing Playwright installation. On this Fedora host, the working paths
were `/home/alex/.npm/_npx/e41f203b7505f1fb/node_modules/playwright` and `/usr/bin/google-chrome`:

```sh
BLOOM_PLAYWRIGHT_MODULE=/home/alex/.npm/_npx/e41f203b7505f1fb/node_modules/playwright \
BLOOM_BROWSER_PATH=/usr/bin/google-chrome \
node design/tests/living.e2e.cjs

BLOOM_PLAYWRIGHT_MODULE=/home/alex/.npm/_npx/e41f203b7505f1fb/node_modules/playwright \
BLOOM_BROWSER_PATH=/usr/bin/google-chrome \
node design/tests/activity.e2e.cjs
```

Both runners support `BLOOM_PREVIEW_URL`, `BLOOM_E2E_OUTPUT` and `BLOOM_E2E_FILTER`. Use a new output
directory to preserve earlier evidence. The cached Playwright path may need rediscovery on another
machine. Native scrollbars are deliberately enabled with
`ignoreDefaultArgs: ['--hide-scrollbars']`; otherwise Chrome screenshots conceal the reported bars.

Useful screenshots:

- `.verification/activity-e2e-final/`: latest Log, saved activity and workout checks.
- `.verification/food-log-visual/`: Food/Log at 320, 390 and 1440 px, plus the walk sheet.
- `.verification/living-final-review/`: selected room, automatic trace and corrected recipe sheets.
- `.verification/variant-clarity/`: before/after evidence of the three distinct directions.
- `.verification/icons/`: icon contact sheets.

Syntax and `git diff --check` passed after the latest feature. API verification was not rerun for
frontend-only changes. Follow AGENTS.md's backend checks if backend work is later undertaken.

## Local state and implementation limits

All current user state uses `sessionStorage` with in-memory fallback:

| Key | Contents |
| --- | --- |
| `bloom-room-preview-v1` | Appearance, coaching pace and suggestion state |
| `bloom-room-motion-v1` | Style and motion-pause preference |
| `bloom-room-diary-v1` | Explicitly saved diary text |
| `bloom-room-question-v1` | Question draft |
| `bloom-room-shopping-v1` | Shopping checkmarks |
| `bloom-room-food-selection-v1` | Excluded recipes |
| `bloom-room-meals-v1` | Confirmed cooking notes |
| `bloom-room-activities-v1` | Confirmed movement entries |

Refresh in the same tab preserves confirmed records. New tabs/accounts/devices are not a durable
shared store. Unconfirmed activity forms are not persisted. If storage is disabled, messages state
that entries remain only while the page stays open. User strings are rendered as text, not HTML.
Google Fonts is currently external; this is not a fully offline app or installed PWA.

Not implemented: live chat/retrieval, actual automated trace checks, authentication, cloud data
persistence, notifications, a unified food/movement server log, workout progression, cycle tracking,
weekly reviews, nutrition/energy calculations and MCP coaching integration. These are future
integration work, not hidden functioning features.

## Continuing from here

1. Read this file, AGENTS.md and `git status`; preserve all existing work.
2. Restore/check the local preview and Mac Chrome link if the user wants to inspect it.
3. Continue from the accepted Living window and its four tabs. The latest user feedback asked for
   more character through icons and an activity logging screen; those changes are now implemented.
4. For further UI changes, update the relevant source modules, visually inspect real scrollbars,
   then run the affected E2E journeys. Preserve automatic reasoning and confirmation semantics.
5. If asked to make this production-connected, plan the backend/authentication/persistence slice
   from the original charts and existing API. Do not fake live answers or silently reinterpret
   authored examples as completed model/guard work.
6. If asked to commit or prepare a PR, review the untracked directories deliberately. No commit
   or PR has yet captured this UI implementation.

Background decisions and research references remain in [`design/room/README.md`](design/room/README.md).
The original proposal/pitch are in `docs/source/`; architecture and plans remain in `diagrams/`.
