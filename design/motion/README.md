# Bloom design directions

**Living window is selected.** The latest developed version opens directly at
http://localhost:8766/room/?motion=living. This page retains the three-direction comparison;
the shared app now includes visible reasoning, recipes and confirmed cooking notes.

Open http://localhost:8766/motion/ after serving `design/` on port 8766. The comparison keeps one
live phone iframe mounted; selecting a style replaces its source instead of running three rooms.

| Option | What changes | What to try |
| --- | --- | --- |
| **Living window** | The original spacious lavender room and large window; scene and suggestion sit side by side on desktop. | Watch the rain, canal reflections and coffee steam. Tap the diary for a gentle lift. |
| **Paper & ink** | A parchment notebook, olive ink and compact window; plain text navigation uses an underline. | Open the ruled diary with a page-like motion; change destinations to see the ink underline. |
| **Ripple room** | A scene-first composition with teal accents and a rounded, floating card below the window. | Tap the canal for a ripple, open the rounded diary sheet, and try the moving navigation pill. |

All options share the room illustration, typefaces, one suggestion and three destinations in
[`../room/`](../room/). Their layout and colour differences are visible immediately, including
with reduced motion enabled. Tap the mug to open Ask. The diary saves its draft in session storage.
Main scene targets are at least 44 px at tested phone widths. Each full preview accepts
`?motion=living`, `?motion=paper` or `?motion=ripple` before its state hash; these URLs are unchanged.

Motion uses bounded CSS transform/opacity animations without a JavaScript animation loop. It
pauses offscreen, in a hidden document, outside Today, or behind a modal. The pause control and
reduced-motion preference remain available. See [room notes](../room/README.md#three-design-directions)
for the lifecycle and source references.

The earlier motion suite passed 36/36 checks. Extra checks passed for comparison switching,
mid-animation reduced motion, effect cleanup, history and 200% diary text. That iteration's
existing-flow regression rerun passed 16/16; evidence lives in `.verification/bloom-motion/`.

For the distinct layouts, 9/9 checks passed across all three directions at 320, 390 and 1440 px.
Six further checks passed for night and 200% text, including the diary. The full motion suite
passed 36/36 again and the existing-flow regression passed 16/16 after these layout changes.
Extra checks revalidated comparison switching, direct URLs at 320 px, finite water effects,
mid-animation reduced motion, browser history and 200% text. Current layout evidence lives in
`.verification/variant-clarity/`; see the [verification notes](../room/README.md#iteration-and-verification)
for scope. Results are from desktop Chrome, not a real-phone battery or frame-rate benchmark.

`preview.webp` is the gallery thumbnail. The static comparison page has no build step.
