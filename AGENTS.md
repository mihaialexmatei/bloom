# Bloom

Howest MCT Generative AI pair project (Alex Matei + Ada López González): a cozy, calm AI health coach
for students covering training, food and, optionally, the menstrual cycle. The core is a visible
decision trace (how the system picked its sources and reached each answer) and proactive, gentle
coaching. ChatGPT / Claude over MCP is an add-on.

## Where things are

- `docs/source/`: the submitted proposal and pitch deck (4 Oct 2026).
- `diagrams/`: the interactive design site (user flows, architecture, decisions log, audit, plan).
  Open `diagrams/index.html` through any static server, for example
  `python3 -m http.server 8765 --directory diagrams`.

## Accounts (do not mix them)

- **GitHub:** `mihaialexmatei`, personal repository (not the `howest-mct` org). Commit author is set
  per repository: `mihaialexmate <mihai.matei@student.howest.be>`.
- **Azure:** the "Azure for Students" subscription (`mihai.matei@student.howest.be`). Check
  `az account show` before any Azure command; other subscriptions on the same machines belong to
  other work and must never be used here.
- **Allowed regions** (subscription policy): switzerlandnorth, italynorth, norwayeast, uksouth,
  polandcentral. Poland Central and Italy North offer EU Data Zone deployments for GPT-4.1 mini,
  GPT-4.1 nano and text-embedding-3-small (checked 23 Oct 2026).

## Working rules

- All code, comments and identifiers in English; user-facing copy may be Dutch or English.
- Infrastructure only through Bicep in a PR: what-if first, apply from CI on `main`. Alex reviews and
  merges all PRs for this project himself, infrastructure included.
- Paid model calls in a loop, batch or evaluation run get a cost estimate and Alex's approval first.
- Never commit `.env*` files or secrets. The app uses managed identity, so it should need none.

## Key dates

- Practice defense: 17 Nov 2026 (5 min presenting + 5 min questions).
- Prototype + report (about 3 pages): 6 Dec 2026 23:59.
