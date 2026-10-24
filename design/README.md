# Style lab

A static page for trying out Bloom's look before it goes into the app. No build step:

```sh
python3 -m http.server 8766 --directory design
```

Then open http://localhost:8766 and switch time of day, season and region.

- `tokens.css` holds every colour, font, size and spacing value. Time of day sets the light and
  the sky; season sets the accent colours. Tune here first.
- `index.html` shows three sample pieces: a proactive idea with its "why", a coach answer with
  the steps behind it, and a seasonal meal idea.
- `lab.js` only drives the preview switches and the regional meal examples.

Work on the `design/style-lab` branch. Open a pull request into it for changes you want the
other person to look at. When a direction is settled, the tokens move into `web/`.
