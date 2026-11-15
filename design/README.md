# Bloom design previews

The selected direction is **Living window**, developed into a responsive interactive version at
http://localhost:8766/room/?motion=living. Open it directly to try resizing the app without a phone
frame. It keeps Today simple, shows the decision trace automatically, and adds recipes, a selectable
shopping list, confirmed cooking notes and a movement log. Food and activity icons add a little
more character. See [`room/README.md`](room/README.md).

**A little room for you**, the interactive preview in `room/`, combines Window wall's atmosphere
with Vessel's clearer navigation, organized into Today, Ask, Food and Log. The earlier three-direction
comparison remains at http://localhost:8766/motion/; see [`motion/README.md`](motion/README.md).

The home view has one seasonal scene and one suggestion. Rain, water and steam move gently;
the diary and mug on the sill are tappable. Simple reasoning appears with the sample answer;
deeper evidence, recipes, the shopping list and preferences open on demand. Questions and settings
stay in the preview; there is no AI backend.
See [`room/README.md`](room/README.md) for the design decisions and verification status.

## Style lab

A static page for trying out Bloom's look before it goes into the app. No build step:

```sh
python3 -m http.server 8766 --directory design
```

Then open http://localhost:8766 and switch time of day, season and region.

- `tokens.css` holds every colour, font, size and spacing value. Time of day sets the light and
  the sky; season sets the accent colours. Tune here first.
- `index.html` shows three sample pieces: a proactive idea, a coach answer with
  the steps behind it, and a seasonal meal idea.
- `lab.js` only drives the preview switches and the regional meal examples.

## Mockups

`mockups/` holds the original ten directions and later variations, each a board of four phone screens built from the user flows
in `diagrams/`: Today, a coach answer with its reasoning trace, this week's food, and one more flow.
Open http://localhost:8766/mockups/ for the gallery. Every board takes a URL hash such as
`#time=night&season=winter&region=valencia`, and its `preview.webp` is the default view.

Round 1 (the `NN-slug/` folders, tagged `mockups-round-1`) is kept as it was. Feedback: the styles
work, but the screens hold too much, and the layouts are too alike. Round 2 (`mockups/round-2/`)
keeps each style but gives every screen one job and every direction its own layout and navigation.
Each round-2 screen must fit without scrolling: add `check` to the hash (`#check` or
`#time=night&check`) and `fit-check.js` reports any screen that overflows, cuts text off or uses text
smaller than 13px.

Round 3 (`mockups/round-3/`) keeps two families from round 2, Window seat and Ikebana, and builds
three variations of each (02a to 02c, 09a to 09c). Each variation changes the layout, the navigation
and the way the reasoning trace is drawn. Codex built them; every board was reviewed and sent back
at least once before it was kept.

Round 4 (`mockups/round-4/`) contains six shortlisted drafts: Window wall (02a1), Walk around
the room (02a2), Big pane (02c1), One long window (02c2), Vessel and colour, refined (09b1), and
Alcove (09b2). These explore The room, Through the day, and Vessel and colour from round 3 in more
detail. Open http://localhost:8766/mockups/#round-4-drafts to compare their previews and open each
board. Living window appears first at http://localhost:8766/mockups/#latest; the direction
comparison follows it at http://localhost:8766/mockups/#motion-comparison, then all earlier rounds.

The mockups are for choosing, not for shipping: the guideline passages in them are paraphrased and
must be checked against the source documents before they are shown as quotes.

Current design work is on `design/mockups`; `design/style-lab` preserves the earlier lab work.
Alex reviews and merges project pull requests. When the design is ready for implementation,
its tokens and components can move into `web/`.
