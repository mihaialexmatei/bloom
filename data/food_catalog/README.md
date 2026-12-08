# food_catalog.csv: sources

Version 5: 168 foods, updated 8 December 2026. Added beef steak (rump, raw, NEVO 1400), because
a meal photo with a steak had no catalog food to match. Synonyms: steak, beef steak, grilled steak,
rump steak, sirloin steak, biefstuk.

Version 4: 167 foods, updated 1 December 2026. Added 11 everyday Dutch/Belgian foods and dishes
that the food suggestions eval missed because the catalog had nothing close: hagelslag (1311), vla
(282), ontbijtkoek (240), croissant (2818), pancake (467), kibbeling/lekkerbekje (818; NEVO has no
kibbeling, lekkerbekje is the same battered fried white fish), rookworst (324), frikandel (322),
bitterballen (5560), sushi (5360) and burrito (5457). They were chosen from that eval's misses.
Green pesto (2178) was tried and left out: in the photo eval, matching by meaning sent "mixed green
salad" and "pasta with pesto sauce" to it, at 444 kcal per 100 g.

Version 3: 156 foods, updated 8 November 2026 (added `mixed_vegetables`, NEVO 5268, for meals that
only say "vegetables").

The catalog the app uses is `api/src/bloom/data/food_catalog.csv`. It is validated by
`api/src/bloom/food_catalog.py`, which runs with the API tests in CI, so a bad row fails the build.

## Rebuilding the catalog

Download `NEVO2025_v9.0.csv` from NEVO-online (it is not stored in this repository), then run from
the repository root:

```sh
python3 data/food_catalog/build_catalog.py path/to/NEVO2025_v9.0.csv \
  data/food_catalog/season_testaankoop.json api/src/bloom/data/food_catalog.csv
```

To add or change a food, edit the `FOODS` list in `build_catalog.py` and rebuild.
`season_testaankoop.json` holds the original-season months per vegetable or fruit from the
Test-Aankoop calendar.

## Nutrient values
- Source: **NEVO-online 2025, version 9.0**, the Dutch Food Composition Database from RIVM (Bilthoven). We used the CSV download `NEVO2025_v9.0.csv`. Background: https://www.rivm.nl/nederlands-voedingsstoffenbestand
- Values are per 100 g of the food as bought. That means raw for fresh foods, drained for canned beans, fish and corn, and unprepared for frozen foods.
  - Drinks are also per 100 g.
  - For beer, kcal includes the energy from alcohol.
- `nutrient_source` holds the NEVO code. The script `build_catalog.py` copies every number straight from the official file, so no values were typed or estimated.
  - Every row has all 8 nutrient values filled in.
  - A second check compared every value with the NEVO file and found 0 differences.

## Food groups and triangle zones
- `food_group` follows the food categories of the Flemish food triangle (voedingsdriehoek, 2017 version) from the Vlaams Instituut Gezond Leven: https://www.gezondleven.be/themas/voeding/voedingsdriehoek
- `triangle_zone` follows the explanation on this page: https://www.gezondleven.be/themas/voeding/voedingsdriehoek/de-voedingsdriehoek-uit-de-doeken
  - dark_green, light_green and orange are the three zones of the triangle.
  - red is the rest group: ultra-processed foods, sugary drinks, alcohol and processed meats such as ham.
  - grey is for refined or derived products, which are "not preferred, but not rest group" (white bread, white rice, fruit juice, hummus, meat substitutes).
- A few placements are our own reading of the guidelines.

## Processing level (NOVA)
- Source: Monteiro C.A. et al. (2019), *Ultra-processed foods, diet quality, and health using the NOVA classification system*, FAO, Rome: https://www.fao.org/3/ca5644en/ca5644en.pdf
- The value describes the typical product. Real products can differ by brand.

## Seasons
- Fresh Belgian fruit and vegetables use the Test-Aankoop *Seizoenskalender groenten en fruit*: https://www.test-aankoop.be/gezond/extra/seizoens-groenten-en-fruit (read on 29 October 2026).
  - Only the **original season** months are used (grown outdoors or in an unheated greenhouse).
  - The extended season (heated greenhouse or long cold storage) is left out.
- Imported fruit uses its main import months, which is our own judgement: banana, orange, mandarin, kiwi, lemon, melon, pineapple, mango and grapefruit.
- Garlic and sauerkraut count as all-year staples.
- Frozen, canned, pantry, dairy, meat and fish items use `1;2;3;4;5;6;7;8;9;10;11;12`.

## Our own judgement (not from an official source)
- `store_types`, `price_tier` and `portion_g` were judged for a Belgian student.
- `diet_tags` and `allergens` describe the typical product. Always check the label.
- Cheeses usually made with animal rennet have no vegetarian tag: Gouda, mozzarella, feta, Parmesan and cheese spread.
