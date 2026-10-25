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

The mockups are for choosing, not for shipping: the guideline passages in them are paraphrased and
must be checked against the source documents before they are shown as quotes.

Work on the `design/style-lab` branch. Open a pull request into it for changes you want the
other person to look at. When a direction is settled, the tokens move into `web/`.
