# Alcove verification

Rendered with the supplied round-4 helper at 1680 × 1100. Each phone's content
area is 390 × 844 CSS pixels. All 23 distinct states below passed the shared
fit checker, and every render was visually inspected after the final code changes.
The default was checked in both batches; `preview.webp` is its 1260px export.

| URL hash state | Result |
| --- | --- |
| Default (evening, autumn, Kortrijk; trace step 4 open) | FIT OK |
| `time=night&season=winter&region=valencia` | FIT OK |
| `time=morning&season=summer` | FIT OK |
| `open=1` | FIT OK |
| `open=2` | FIT OK |
| `open=3` | FIT OK |
| `open=5` | FIT OK |
| `list=open` | FIT OK |
| `follow=open` | FIT OK |
| `session=swap` | FIT OK |
| `session=tired` | FIT OK |
| `session=pain` | FIT OK |
| `action=later` | FIT OK |
| `action=dismiss` | FIT OK |
| `session=start` | FIT OK |
| `session=busy` | FIT OK |
| `session=rest` | FIT OK |
| `pace=few&saved=yes` | FIT OK |
| `pace=sunday&saved=yes` | FIT OK |
| `pace=off&saved=yes` | FIT OK |
| `time=day&season=spring&region=valencia` | FIT OK |
| `time=day&season=winter` | FIT OK |
| `time=night&season=autumn&list=open` | FIT OK |

Also checked: JavaScript syntax, unique HTML IDs, accessibility control references,
four screen identifiers and local asset paths. The shared checker was unchanged.

No remaining clipping or overlap was found in these renders. This is a static
prototype: navigation moves between board screens, follow-up text is not sent,
and choices are represented in the URL without a backend or persistent profile.
