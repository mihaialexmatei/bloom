# Window wall

Local, static round-4 child of `round-3/02a-the-room`. Open `index.html` directly.

Kept Young Serif and Lexend, the lavender accents, flat room illustrations, mug, recipe book,
wall calendar and steam trace. The camera is closer: a large window and a deep sill replace the
wide room scene. Kortrijk has canal-side roofs and rain; Valencia has palms and warm plaster.
Seasonal branches, flowers, snow, oranges and changing light carry the context without relying
only on colour. Small paper notes leave the main Today view open.

The five visible decision checkpoints curl up from the mug. One step opens at a time; the source
passages are open by default. The selected curl turns lavender. Source links and short excerpts
are retained from the parent and checked against the EFSA and WHO documents. The answer separates
the adult protein reference from a lifting target.

## Verification

All twelve states were rendered through the supplied helper and visually inspected after the
layout corrections. Each of the four content areas is 390 × 844 CSS px with measurable overflow.

| State | URL hash, without `#` | Fit | Visual review |
| --- | --- | --- | --- |
| 1 | Default: evening, autumn, Kortrijk; source passages open | FIT OK | Clean |
| 2 | `time=night&season=winter&region=valencia` | FIT OK | Clean |
| 3 | `time=morning&season=summer` | FIT OK | Clean |
| 4 | `trace=question&week=open` | FIT OK | Clean |
| 5 | `trace=profile&time=night&season=winter&region=valencia&food=list` | FIT OK | Clean |
| 6 | `trace=sources&time=day&season=spring&region=valencia` | FIT OK | Clean |
| 7 | `trace=safety&time=day&season=winter` | FIT OK | Clean |
| 8 | `ask=compose&view=ask` | FIT OK | Clean |
| 9 | `welcome=ready&view=food` | FIT OK | Clean |
| 10 | `idea=later&session=swap&view=today` | FIT OK | Clean |
| 11 | `idea=mute&session=ready&season=summer&region=valencia` | FIT OK | Clean |
| 12 | `trace=none&time=morning&season=spring` | FIT OK | Clean |

`preview.webp` comes from state 1, resized to 1260 px wide at quality 82. Full-size render evidence
is in `.verification/design-mockups/round-4/02a1-window-wall/`. JavaScript syntax check passed.
The board wraps to two columns, then one, at narrower widths; these helper renders use 1680 × 1100.
There are no known remaining layout issues in the rendered states. All interactions stay local.
