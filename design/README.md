# Style lab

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

`mockups/` holds ten more directions, each a board of four phone screens built from the user flows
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

The mockups are for choosing, not for shipping: the guideline passages in them are paraphrased and
must be checked against the source documents before they are shown as quotes.

Work on the `design/style-lab` branch. Open a pull request into it for changes you want the
other person to look at. When a direction is settled, the tokens move into `web/`.
