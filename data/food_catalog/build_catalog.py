"""Build food_catalog.csv for Bloom.

Nutrient numbers are copied by this script from the official NEVO-online 2025 (v9.0)
file (RIVM), matched by NEVO code. Nothing is typed by hand.
Usage: python3 build_catalog.py path/to/NEVO2025_v9.0.csv season.json out.csv
"""
import csv, json, sys

NEVO_FILE, SEASON_FILE, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
ALL = "1;2;3;4;5;6;7;8;9;10;11;12"

NUTRIENTS = {  # catalog column -> NEVO column
    "kcal_100g": "ENERCC (kcal)",
    "protein_g_100g": "PROT (g)",
    "carbs_g_100g": "CHO (g)",
    "fat_g_100g": "FAT (g)",
    "fibre_g_100g": "FIBT (g)",
    "iron_mg_100g": "FE (mg)",
    "calcium_mg_100g": "CA (mg)",
    "vitamin_c_mg_100g": "VITC (mg)",
}

V, VG = "vegetarian;vegan", "vegetarian"
DS, D, S, M, O = "discounter;supermarket", "discounter", "supermarket", "market", "organic_shop"
DSM = "discounter;supermarket;market"

# season: a key from the Test-Aankoop calendar (original season only), a list of keys
# (union), "ALL", or an explicit month string for imported fruit.
# fields: id, name_en, name_nl, food_group, triangle_zone, nova_group, season, store_types,
#         price_tier, nevo_code, portion_g, diet_tags, allergens, storage
FOODS = [
    # --- vegetables ---
    ("pumpkin", "Pumpkin", "Pompoen", "vegetables", "dark_green", 1, "Pompoen", DSM, 1, 682, 200, V, "", "fresh"),
    ("leek", "Leek", "Prei", "vegetables", "dark_green", 1, "Prei", DSM, 1, 562, 150, V, "", "fresh"),
    ("carrot", "Carrots", "Wortelen", "vegetables", "dark_green", 1, ["Wortel (bewaar)", "Wortel (bussel)"], DSM, 1, 71, 150, V, "", "fresh"),
    ("red_cabbage", "Red cabbage", "Rode kool", "vegetables", "dark_green", 1, "Rode kool", DSM, 1, 41, 150, V, "", "fresh"),
    ("white_cabbage", "White cabbage", "Witte kool", "vegetables", "dark_green", 1, "Witte kool", DSM, 1, 69, 150, V, "", "fresh"),
    ("brussels_sprouts", "Brussels sprouts", "Spruitjes", "vegetables", "dark_green", 1, "Spruitjes", DSM, 1, 564, 150, V, "", "fresh"),
    ("spinach", "Spinach", "Spinazie", "vegetables", "dark_green", 1, "Spinazie", DSM, 2, 51, 150, V, "", "fresh"),
    ("tomato", "Tomatoes", "Tomaten", "vegetables", "dark_green", 1, "Tomaat", DSM, 1, 2734, 100, V, "", "fresh"),
    ("courgette", "Courgette", "Courgette", "vegetables", "dark_green", 1, "Courgette", DSM, 1, 922, 150, V, "", "fresh"),
    ("onion", "Onions", "Uien", "vegetables", "dark_green", 1, "Ui", DSM, 1, 63, 75, V, "", "fresh"),
    ("red_pepper", "Red bell pepper", "Rode paprika", "vegetables", "dark_green", 1, "Paprika", DSM, 2, 884, 120, V, "", "fresh"),
    ("broccoli", "Broccoli", "Broccoli", "vegetables", "dark_green", 1, "Broccoli", DSM, 1, 921, 150, V, "", "fresh"),
    ("cauliflower", "Cauliflower", "Bloemkool", "vegetables", "dark_green", 1, "Bloemkool", DSM, 1, 14, 150, V, "", "fresh"),
    ("mushrooms", "Mushrooms", "Champignons", "vegetables", "dark_green", 1, "Champignons", DS, 1, 19, 100, V, "", "fresh"),
    ("chicory", "Chicory (Belgian endive)", "Witloof", "vegetables", "dark_green", 1, "Witlof", DSM, 2, 67, 150, V, "", "fresh"),
    ("cucumber", "Cucumber", "Komkommer", "vegetables", "dark_green", 1, "Komkommer", DSM, 1, 2739, 100, V, "", "fresh"),
    ("beetroot", "Beetroot", "Rode biet", "vegetables", "dark_green", 1, "Rode biet", DSM, 1, 12, 100, V, "", "fresh"),
    ("frozen_spinach", "Frozen spinach (chopped)", "Diepvriesspinazie", "vegetables", "dark_green", 1, "ALL", DS, 1, 1146, 150, V, "", "frozen"),
    ("frozen_peas_carrots", "Frozen peas and carrots", "Diepvries erwtjes en wortelen", "vegetables", "dark_green", 1, "ALL", DS, 1, 1139, 150, V, "", "frozen"),
    # The match for a meal that only says "vegetables" or "groenten".
    ("mixed_vegetables", "Mixed vegetables (stir-fry mix)", "Gemengde groenten (roerbakmix)", "vegetables", "dark_green", 1, "ALL", DS, 1, 5268, 150, V, "", "fresh"),
    ("canned_tomatoes", "Canned tomatoes", "Tomaten in blik", "vegetables", "dark_green", 3, "ALL", DS, 1, 2293, 200, V, "", "pantry"),
    # --- fruit ---
    ("apple", "Apple", "Appel", "fruit", "dark_green", 1, "Appel", DSM, 1, 875, 150, V, "", "fresh"),
    ("pear", "Pear", "Peer", "fruit", "dark_green", 1, "Peer", DSM, 1, 2748, 150, V, "", "fresh"),
    ("banana", "Banana", "Banaan", "fruit", "dark_green", 1, ALL, DSM, 1, 151, 120, V, "", "fresh"),
    ("strawberries", "Strawberries", "Aardbeien", "fruit", "dark_green", 1, "Aardbei", DSM, 2, 148, 125, V, "", "fresh"),
    ("raspberries", "Raspberries", "Frambozen", "fruit", "dark_green", 1, "Framboos", "supermarket;market", 3, 161, 125, V, "", "fresh"),
    ("orange", "Orange", "Sinaasappel", "fruit", "dark_green", 1, "11;12;1;2;3;4;5", DSM, 1, 171, 150, V, "", "fresh"),
    ("mandarin", "Mandarin", "Mandarijn", "fruit", "dark_green", 1, "10;11;12;1;2", DSM, 1, 165, 80, V, "", "fresh"),
    ("kiwi", "Kiwi", "Kiwi", "fruit", "dark_green", 1, "11;12;1;2;3;4;5", DSM, 1, 5120, 75, V, "", "fresh"),
    ("lemon", "Lemon", "Citroen", "fruit", "dark_green", 1, ALL, DSM, 1, 158, 15, V, "", "fresh"),
    ("frozen_berries", "Frozen mixed berries", "Diepvries bosvruchten", "fruit", "dark_green", 1, "ALL", DS, 2, 5279, 100, V, "", "frozen"),
    ("raisins", "Raisins", "Rozijnen", "fruit", "dark_green", 1, "ALL", DS, 1, 33, 25, V, "", "pantry"),
    # --- grains and potatoes ---
    ("oats", "Oats", "Havermout", "grains_potatoes", "dark_green", 1, "ALL", DS, 1, 213, 50, V, "gluten", "pantry"),
    ("wholemeal_bread", "Wholemeal bread", "Volkorenbrood", "grains_potatoes", "dark_green", 3, "ALL", DS, 1, 246, 70, V, "gluten", "fresh"),
    ("brown_rice", "Brown rice", "Volkoren rijst", "grains_potatoes", "dark_green", 1, "ALL", DS, 1, 712, 75, V, "", "pantry"),
    ("wholewheat_pasta", "Wholewheat pasta", "Volkorenpasta", "grains_potatoes", "dark_green", 1, "ALL", DS, 1, 811, 80, V, "gluten", "pantry"),
    ("pasta", "Pasta (white)", "Pasta (wit)", "grains_potatoes", "grey", 1, "ALL", DS, 1, 4, 80, V, "gluten", "pantry"),
    ("potatoes", "Potatoes", "Aardappelen", "grains_potatoes", "dark_green", 1, "Aardappel", DSM, 1, 1, 250, V, "", "fresh"),
    ("couscous", "Couscous", "Couscous", "grains_potatoes", "grey", 1, "ALL", DS, 1, 1889, 70, V, "gluten", "pantry"),
    ("wholewheat_couscous", "Wholewheat couscous", "Volkoren couscous", "grains_potatoes", "dark_green", 1, "ALL", S, 2, 5518, 70, V, "gluten", "pantry"),
    ("bulgur", "Bulgur", "Bulgur", "grains_potatoes", "dark_green", 1, "ALL", DS, 1, 1015, 70, V, "gluten", "pantry"),
    ("fortified_cereal", "Fortified breakfast cereal (cornflakes type)", "Verrijkte ontbijtgranen (cornflakes)", "grains_potatoes", "grey", 4, "ALL", DS, 1, 5126, 30, V, "gluten", "pantry"),
    # --- legumes ---
    ("dried_lentils", "Dried lentils (green/brown)", "Gedroogde linzen (groen/bruin)", "legumes", "dark_green", 1, "ALL", DS, 1, 120, 60, V, "", "pantry"),
    ("canned_lentils", "Canned lentils (drained)", "Linzen in blik (uitgelekt)", "legumes", "dark_green", 3, "ALL", DS, 1, 5169, 125, V, "", "pantry"),
    ("canned_chickpeas", "Canned chickpeas (drained)", "Kikkererwten in blik (uitgelekt)", "legumes", "dark_green", 3, "ALL", DS, 1, 3185, 125, V, "", "pantry"),
    ("canned_black_beans", "Canned black beans (drained)", "Zwarte bonen in blik (uitgelekt)", "legumes", "dark_green", 3, "ALL", DS, 1, 5176, 125, V, "", "pantry"),
    ("canned_kidney_beans", "Canned red kidney beans (drained)", "Rode kidneybonen in blik (uitgelekt)", "legumes", "dark_green", 3, "ALL", DS, 1, 3184, 125, V, "", "pantry"),
    ("dried_split_peas", "Dried split peas", "Gedroogde spliterwten", "legumes", "dark_green", 1, "ALL", DS, 1, 686, 60, V, "", "pantry"),
    ("tofu", "Tofu (plain)", "Tofu (naturel)", "legumes", "dark_green", 3, "ALL", DS, 2, 5519, 100, V, "soy", "fresh"),
    ("tempeh", "Tempeh", "Tempeh", "legumes", "dark_green", 1, "ALL", "supermarket;organic_shop", 2, 5573, 100, V, "soy", "fresh"),
    # --- nuts and seeds ---
    ("pumpkin_seeds", "Pumpkin seeds", "Pompoenpitten", "nuts_seeds", "dark_green", 1, "ALL", DS, 2, 2806, 20, V, "", "pantry"),
    ("sunflower_seeds", "Sunflower seeds", "Zonnebloempitten", "nuts_seeds", "dark_green", 1, "ALL", DS, 1, 872, 20, V, "", "pantry"),
    ("walnuts", "Walnuts (unsalted)", "Walnoten (ongezouten)", "nuts_seeds", "dark_green", 1, "ALL", DS, 3, 206, 20, V, "nuts", "pantry"),
    ("almonds", "Almonds (unsalted with skin)", "Amandelen (ongezouten met vlies)", "nuts_seeds", "dark_green", 1, "ALL", DS, 3, 5049, 20, V, "nuts", "pantry"),
    ("peanut_butter", "Peanut butter (100% peanuts)", "Pindakaas (100% pinda's)", "nuts_seeds", "dark_green", 1, "ALL", DS, 2, 5275, 15, V, "peanuts", "pantry"),
    ("linseed", "Linseed (flaxseed)", "Lijnzaad", "nuts_seeds", "dark_green", 1, "ALL", "supermarket;organic_shop", 2, 867, 10, V, "", "pantry"),
    ("chia_seeds", "Chia seeds", "Chiazaad", "nuts_seeds", "dark_green", 1, "ALL", "supermarket;organic_shop", 3, 3447, 10, V, "", "pantry"),
    # --- milk and alternatives / cheese ---
    ("milk", "Semi-skimmed milk", "Halfvolle melk", "milk_alternatives", "light_green", 1, "ALL", DS, 1, 286, 250, VG, "milk", "fresh"),
    ("yoghurt", "Plain yoghurt (semi-skimmed)", "Halfvolle yoghurt (natuur)", "milk_alternatives", "light_green", 1, "ALL", DS, 1, 1502, 150, VG, "milk", "fresh"),
    ("skyr", "Skyr (plain)", "Skyr (natuur)", "milk_alternatives", "light_green", 1, "ALL", DS, 2, 5295, 150, VG, "milk", "fresh"),
    ("quark", "Quark (low fat plain)", "Magere platte kaas (kwark)", "milk_alternatives", "light_green", 1, "ALL", DS, 1, 305, 150, VG, "milk", "fresh"),
    ("soy_drink", "Soy drink (unsweetened calcium-enriched)", "Sojadrink (ongezoet verrijkt met calcium)", "milk_alternatives", "light_green", 4, "ALL", DS, 2, 3180, 250, V, "soy", "pantry"),
    ("soy_yoghurt", "Soy yoghurt alternative (unsweetened calcium-enriched)", "Sojayoghurt (ongezoet verrijkt met calcium)", "milk_alternatives", "light_green", 4, "ALL", S, 2, 5247, 150, V, "soy", "fresh"),
    ("gouda_cheese", "Gouda-type cheese", "Goudse kaas", "cheese", "light_green", 3, "ALL", DS, 2, 513, 30, "", "milk", "fresh"),
    ("mozzarella", "Mozzarella", "Mozzarella", "cheese", "light_green", 3, "ALL", DS, 2, 1955, 60, "", "milk", "fresh"),
    # --- eggs, fish, meat ---
    ("eggs", "Eggs", "Eieren", "eggs", "light_green", 1, "ALL", DSM, 1, 83, 120, VG, "eggs", "fresh"),
    ("chicken_breast", "Chicken breast fillet", "Kipfilet", "meat", "light_green", 1, "ALL", DS, 2, 1634, 125, "", "", "fresh"),
    ("turkey_fillet", "Turkey breast fillet", "Kalkoenfilet", "meat", "light_green", 1, "ALL", DS, 2, 1936, 125, "", "", "fresh"),
    ("canned_tuna", "Canned tuna in water (drained)", "Tonijn in water uit blik (uitgelekt)", "fish", "light_green", 3, "ALL", DS, 2, 1590, 80, "", "fish", "pantry"),
    ("salmon", "Salmon fillet (farmed)", "Zalmfilet (kweek)", "fish", "light_green", 1, "ALL", DS, 3, 1587, 125, "", "fish", "fresh"),
    ("smoked_mackerel", "Smoked mackerel fillet", "Gerookte makreelfilet", "fish", "grey", 3, "ALL", DS, 2, 1586, 75, "", "fish", "fresh"),
    ("frozen_white_fish", "Frozen white fish (Alaska pollock)", "Diepvries witvis (Alaska koolvis)", "fish", "light_green", 1, "ALL", DS, 2, 3318, 125, "", "fish", "frozen"),
    ("minced_beef", "Minced beef", "Rundergehakt", "meat", "orange", 1, "ALL", DS, 2, 1405, 100, "", "", "fresh"),
    ("mixed_mince", "Mixed minced meat (beef and pork)", "Gemengd gehakt (varken en rund)", "meat", "orange", 1, "ALL", DS, 1, 1434, 100, "", "", "fresh"),
    # --- fats and oils ---
    ("olive_oil", "Olive oil", "Olijfolie", "fats_oils", "dark_green", 2, "ALL", DS, 2, 601, 10, V, "", "pantry"),
    ("rapeseed_oil", "Rapeseed oil", "Koolzaadolie", "fats_oils", "dark_green", 2, "ALL", DS, 1, 3449, 10, V, "", "pantry"),
    ("sunflower_oil", "Sunflower oil", "Zonnebloemolie", "fats_oils", "dark_green", 2, "ALL", DS, 1, 317, 10, V, "", "pantry"),
    ("soft_margarine", "Soft spread / low-fat margarine", "Halvarine (smeervet)", "fats_oils", "dark_green", 4, "ALL", DS, 1, 2566, 5, VG, "", "fresh"),
    ("butter", "Butter", "Boter", "fats_oils", "orange", 2, "ALL", DS, 2, 310, 5, VG, "milk", "fresh"),
    # --- treats (rest group) ---
    ("dark_chocolate", "Dark chocolate", "Pure chocolade", "rest_group", "red", 4, "ALL", DS, 2, 432, 20, VG, "soy", "pantry"),
    ("milk_chocolate", "Milk chocolate", "Melkchocolade", "rest_group", "red", 4, "ALL", DS, 2, 431, 20, VG, "milk;soy", "pantry"),
    ("crisps", "Potato crisps (plain salted)", "Chips (naturel)", "rest_group", "red", 3, "ALL", DS, 1, 2923, 30, V, "", "pantry"),
    ("speculoos", "Speculoos biscuits", "Speculoos", "rest_group", "red", 4, "ALL", DS, 1, 261, 15, VG, "gluten;soy", "pantry"),
    ("ice_cream", "Vanilla ice cream", "Vanille-ijs", "rest_group", "red", 4, "ALL", DS, 1, 303, 75, VG, "milk", "frozen"),
    ("liege_waffle", "Liège waffle", "Luikse wafel", "rest_group", "red", 4, "ALL", DS, 1, 2661, 90, VG, "gluten;eggs;milk", "pantry"),
    # ===== v2 additions =====
    # --- vegetables ---
    ("parsnip", "Parsnip", "Pastinaak", "vegetables", "dark_green", 1, "Pastinaak", DSM, 1, 3127, 150, V, "", "fresh"),
    ("celeriac", "Celeriac", "Knolselder", "vegetables", "dark_green", 1, "Knolselder", DSM, 1, 558, 150, V, "celery", "fresh"),
    ("fennel", "Fennel", "Venkel", "vegetables", "dark_green", 1, "Venkel", DSM, 2, 849, 150, V, "", "fresh"),
    ("green_beans", "Green beans", "Sperziebonen (boontjes)", "vegetables", "dark_green", 1, "Boontjes", DSM, 2, 50, 150, V, "", "fresh"),
    ("sweet_potato", "Sweet potato", "Zoete aardappel", "vegetables", "dark_green", 1, "Zoete aardappel (bataat)", DS, 2, 671, 200, V, "", "fresh"),
    ("garlic", "Garlic", "Look", "vegetables", "dark_green", 1, "ALL", DSM, 1, 830, 5, V, "", "fresh"),
    ("celery", "Celery", "Selder (bleekselder)", "vegetables", "dark_green", 1, "Bleekselderij", DSM, 1, 557, 100, V, "celery", "fresh"),
    ("lambs_lettuce", "Lamb's lettuce", "Veldsla", "vegetables", "dark_green", 1, "Veldsla", DSM, 2, 65, 50, V, "", "fresh"),
    ("iceberg_lettuce", "Iceberg lettuce", "IJsbergsla", "vegetables", "dark_green", 1, "Sla", DSM, 1, 1399, 75, V, "", "fresh"),
    ("white_asparagus", "White asparagus", "Witte asperges", "vegetables", "dark_green", 1, "Witte asperges", "supermarket;market", 3, 9, 200, V, "", "fresh"),
    ("radish", "Radishes", "Radijsjes", "vegetables", "dark_green", 1, "Radijs", DSM, 1, 124, 50, V, "", "fresh"),
    ("chinese_cabbage", "Chinese cabbage", "Chinese kool", "vegetables", "dark_green", 1, "Chinese kool", DSM, 1, 21, 150, V, "", "fresh"),
    ("swiss_chard", "Swiss chard", "Snijbiet (warmoes)", "vegetables", "dark_green", 1, "Warmoes (snijbiet)", "supermarket;market", 2, 563, 150, V, "", "fresh"),
    ("sauerkraut", "Sauerkraut", "Zuurkool", "vegetables", "dark_green", 3, "ALL", DS, 1, 73, 150, V, "", "fresh"),
    ("frozen_runner_beans", "Frozen sliced runner beans", "Diepvries snijbonen", "vegetables", "dark_green", 1, "ALL", DS, 1, 1143, 150, V, "", "frozen"),
    ("frozen_broad_beans", "Frozen broad beans", "Diepvries tuinbonen", "vegetables", "dark_green", 1, "ALL", DS, 1, 1148, 150, V, "", "frozen"),
    ("canned_sweetcorn", "Canned sweetcorn (drained)", "Maïs uit blik (uitgelekt)", "vegetables", "dark_green", 3, "ALL", DS, 1, 2900, 75, V, "", "pantry"),
    ("tomato_passata", "Tomato passata", "Gezeefde tomaten (passata)", "vegetables", "dark_green", 1, "ALL", DS, 1, 2498, 150, V, "", "pantry"),
    # --- fruit ---
    ("grapes", "Grapes", "Druiven", "fruit", "dark_green", 1, "Druiven", DSM, 2, 160, 125, V, "", "fresh"),
    ("plums", "Plums", "Pruimen", "fruit", "dark_green", 1, "Pruim", DSM, 2, 170, 125, V, "", "fresh"),
    ("cherries", "Cherries", "Kersen", "fruit", "dark_green", 1, "Kersen", "supermarket;market", 3, 163, 125, V, "", "fresh"),
    ("blueberries", "Blueberries", "Blauwe bessen", "fruit", "dark_green", 1, "Blauwe bessen", DSM, 3, 152, 125, V, "", "fresh"),
    ("blackberries", "Blackberries", "Bramen", "fruit", "dark_green", 1, "Braambessen", "supermarket;market", 3, 157, 125, V, "", "fresh"),
    ("melon", "Melon", "Meloen", "fruit", "dark_green", 1, "5;6;7;8;9", DSM, 2, 5369, 200, V, "", "fresh"),
    ("pineapple", "Pineapple", "Ananas", "fruit", "dark_green", 1, ALL, DSM, 2, 150, 150, V, "", "fresh"),
    ("mango", "Mango", "Mango", "fruit", "dark_green", 1, ALL, DSM, 2, 692, 150, V, "", "fresh"),
    ("grapefruit", "Grapefruit", "Pompelmoes", "fruit", "dark_green", 1, "11;12;1;2;3;4", DSM, 1, 162, 150, V, "", "fresh"),
    ("dried_apricots", "Dried apricots", "Gedroogde abrikozen", "fruit", "dark_green", 1, "ALL", DS, 2, 175, 30, V, "sulphites", "pantry"),
    ("dates", "Dates (dried)", "Dadels (gedroogd)", "fruit", "dark_green", 1, "ALL", DS, 2, 181, 30, V, "", "pantry"),
    ("prunes", "Prunes", "Gedroogde pruimen", "fruit", "dark_green", 1, "ALL", DS, 2, 190, 30, V, "", "pantry"),
    ("dried_figs", "Dried figs", "Gedroogde vijgen", "fruit", "dark_green", 1, "ALL", DS, 2, 193, 30, V, "", "pantry"),
    ("apple_sauce", "Apple sauce (no added sugar)", "Appelmoes (zonder suiker)", "fruit", "dark_green", 1, "ALL", DS, 1, 1182, 100, V, "", "pantry"),
    ("orange_juice", "Orange juice (pasteurised)", "Sinaasappelsap", "fruit", "grey", 1, "ALL", DS, 1, 410, 150, V, "", "pantry"),
    # --- grains and potatoes ---
    ("white_rice", "White rice", "Witte rijst", "grains_potatoes", "grey", 1, "ALL", DS, 1, 5, 75, V, "", "pantry"),
    ("white_bread", "White bread", "Wit brood", "grains_potatoes", "grey", 3, "ALL", DS, 1, 2351, 70, V, "gluten", "fresh"),
    ("rye_bread", "Wholemeal rye bread", "Volkoren roggebrood", "grains_potatoes", "dark_green", 3, "ALL", DS, 2, 242, 70, V, "gluten", "fresh"),
    ("wholemeal_wrap", "Wholemeal wraps", "Volkoren wraps", "grains_potatoes", "dark_green", 4, "ALL", DS, 1, 5482, 60, V, "gluten", "pantry"),
    ("rice_cakes", "Rice cakes (unsalted)", "Rijstwafels (zonder zout)", "grains_potatoes", "dark_green", 1, "ALL", DS, 1, 3325, 20, V, "", "pantry"),
    ("muesli", "Muesli with fruit (not crunchy)", "Muesli met fruit (niet krokant)", "grains_potatoes", "dark_green", 1, "ALL", DS, 2, 2809, 50, V, "gluten", "pantry"),
    ("quinoa", "Quinoa", "Quinoa", "grains_potatoes", "dark_green", 1, "ALL", DS, 3, 3153, 70, V, "", "pantry"),
    # --- legumes and plant-based protein ---
    ("canned_white_beans", "Canned white beans (drained)", "Witte bonen in blik (uitgelekt)", "legumes", "dark_green", 3, "ALL", DS, 1, 3049, 125, V, "", "pantry"),
    ("canned_brown_beans", "Canned brown beans (drained)", "Bruine bonen in blik (uitgelekt)", "legumes", "dark_green", 3, "ALL", DS, 1, 660, 125, V, "", "pantry"),
    ("baked_beans", "White beans in tomato sauce (canned)", "Witte bonen in tomatensaus (blik)", "legumes", "grey", 4, "ALL", DS, 1, 197, 200, V, "", "pantry"),
    ("hummus", "Hummus (plain)", "Hummus (naturel)", "legumes", "grey", 3, "ALL", DS, 2, 3207, 50, V, "sesame", "fresh"),
    ("falafel", "Falafel (chilled or frozen)", "Falafel (koel of diepvries)", "legumes", "grey", 4, "ALL", DS, 2, 5547, 100, V, "gluten", "fresh"),
    ("veggie_mince", "Vegetarian soy mince (iron-fortified)", "Vegetarisch gehakt op basis van soja (verrijkt met ijzer)", "legumes", "grey", 4, "ALL", DS, 2, 5561, 100, V, "soy", "fresh"),
    # --- nuts and seeds ---
    ("peanuts", "Peanuts (unsalted)", "Pinda's (ongezouten)", "nuts_seeds", "dark_green", 1, "ALL", DS, 1, 204, 20, V, "peanuts", "pantry"),
    ("hazelnuts", "Hazelnuts (unsalted)", "Hazelnoten (ongezouten)", "nuts_seeds", "dark_green", 1, "ALL", DS, 3, 200, 20, V, "nuts", "pantry"),
    ("cashews", "Cashew nuts (unsalted)", "Cashewnoten (ongezouten)", "nuts_seeds", "dark_green", 1, "ALL", DS, 3, 199, 20, V, "nuts", "pantry"),
    ("sesame_seeds", "Sesame seeds", "Sesamzaad", "nuts_seeds", "dark_green", 1, "ALL", DS, 2, 838, 10, V, "sesame", "pantry"),
    ("tahini", "Tahini (sesame paste)", "Tahin (sesampasta)", "nuts_seeds", "dark_green", 3, "ALL", "supermarket;organic_shop", 2, 1461, 15, V, "sesame", "pantry"),
    # --- milk and alternatives / cheese ---
    ("buttermilk", "Buttermilk", "Karnemelk", "milk_alternatives", "light_green", 1, "ALL", DS, 1, 289, 250, VG, "milk", "fresh"),
    ("kefir", "Kefir (plain)", "Kefir (natuur)", "milk_alternatives", "light_green", 1, "ALL", S, 2, 1076, 200, VG, "milk", "fresh"),
    ("oat_drink", "Oat drink (unsweetened calcium-enriched)", "Haverdrink (ongezoet verrijkt met calcium)", "milk_alternatives", "light_green", 4, "ALL", DS, 2, 5427, 250, V, "gluten", "pantry"),
    ("cottage_cheese", "Cottage cheese", "Hüttenkäse (cottage cheese)", "cheese", "light_green", 3, "ALL", DS, 2, 654, 100, VG, "milk", "fresh"),
    ("cheese_spread", "Cheese spread (40+)", "Smeerkaas (40+)", "cheese", "light_green", 4, "ALL", DS, 1, 516, 20, "", "milk", "fresh"),
    ("feta", "Feta", "Feta", "cheese", "light_green", 3, "ALL", DS, 2, 3362, 40, "", "milk", "fresh"),
    ("parmesan", "Parmesan", "Parmezaanse kaas", "cheese", "light_green", 3, "ALL", DS, 3, 718, 10, "", "milk", "fresh"),
    # --- fish and meat ---
    ("canned_sardines", "Canned sardines in oil (drained)", "Sardines in olie uit blik (uitgelekt)", "fish", "light_green", 3, "ALL", DS, 1, 355, 90, "", "fish", "pantry"),
    ("canned_salmon", "Canned salmon (drained)", "Zalm uit blik (uitgelekt)", "fish", "light_green", 3, "ALL", DS, 2, 602, 90, "", "fish", "pantry"),
    ("grey_shrimps", "Grey shrimps (peeled cooked)", "Grijze garnalen (gepeld gekookt)", "fish", "light_green", 3, "ALL", "supermarket;market", 3, 348, 75, "", "crustaceans", "fresh"),
    ("chicken_drumsticks", "Chicken drumsticks (with skin)", "Kippenboutjes (met vel)", "meat", "light_green", 1, "ALL", DS, 1, 2090, 150, "", "", "fresh"),
    ("pork_chop", "Pork loin chop", "Varkenskotelet (haaskarbonade)", "meat", "orange", 1, "ALL", DS, 2, 1424, 125, "", "", "fresh"),
    ("beef_steak", "Beef steak (rump)", "Biefstuk (rund)", "meat", "orange", 1, "ALL", DS, 3, 1400, 150, "", "", "fresh"),
    ("cooked_ham", "Cooked ham (lean)", "Gekookte ham (mager)", "meat", "red", 4, "ALL", DS, 2, 784, 30, "", "", "fresh"),
    # --- treats and drinks (rest group) ---
    ("frozen_fries", "Frozen oven fries (pre-fried)", "Diepvries frieten (voorgebakken)", "rest_group", "red", 4, "ALL", DS, 1, 1456, 200, V, "", "frozen"),
    ("cookies", "Biscuits / cookies (assorted)", "Koekjes (gemiddeld)", "rest_group", "red", 4, "ALL", DS, 1, 258, 20, VG, "gluten;milk;eggs", "pantry"),
    ("cake", "Plain cake (pound-cake type)", "Cake (naturel)", "rest_group", "red", 4, "ALL", DS, 1, 5237, 50, VG, "gluten;eggs;milk", "pantry"),
    ("chocolate_spread", "Chocolate hazelnut spread", "Chocopasta (hazelnoot)", "rest_group", "red", 4, "ALL", DS, 1, 436, 15, VG, "nuts;milk;soy", "pantry"),
    ("instant_noodles", "Instant noodles", "Instantnoedels", "rest_group", "red", 4, "ALL", DS, 1, 5397, 75, "", "gluten", "pantry"),
    ("soft_drink", "Cola-type soft drink (with sugar)", "Frisdrank cola (met suiker)", "rest_group", "red", 4, "ALL", DS, 1, 395, 330, V, "", "pantry"),
    ("beer", "Pilsner beer", "Pils (bier)", "rest_group", "red", 3, "ALL", DS, 1, 390, 250, V, "gluten", "pantry"),
    # --- everyday Dutch/Belgian foods and dishes (v4: words the food suggestions missed) ---
    ("chocolate_sprinkles", "Chocolate sprinkles", "Hagelslag (chocolade)", "rest_group", "red", 4, "ALL", DS, 1, 1311, 15, VG, "milk;soy", "pantry"),
    ("custard_vla", "Custard dessert (vla, full fat)", "Vla (vanille, vol)", "rest_group", "red", 4, "ALL", DS, 1, 282, 150, VG, "milk", "fresh"),
    ("ontbijtkoek", "Dutch spiced breakfast cake", "Ontbijtkoek", "rest_group", "red", 4, "ALL", DS, 1, 240, 25, VG, "gluten", "pantry"),
    ("croissant", "Croissant", "Croissant", "rest_group", "red", 4, "ALL", DS, 1, 2818, 60, VG, "gluten;milk;eggs", "fresh"),
    ("pancake", "Pancake (homemade)", "Pannenkoek", "grains_potatoes", "grey", 3, "ALL", DS, 1, 467, 150, VG, "gluten;milk;eggs", "fresh"),
    ("fried_battered_fish", "Battered fried white fish", "Kibbeling / lekkerbekje", "rest_group", "red", 4, "ALL", "supermarket;market", 2, 818, 150, "", "fish;gluten", "fresh"),
    ("smoked_sausage", "Smoked sausage (cooked)", "Rookworst", "meat", "red", 4, "ALL", DS, 2, 324, 100, "", "", "fresh"),
    ("frikandel", "Frikandel (deep-fried)", "Frikandel", "meat", "red", 4, "ALL", DS, 1, 322, 70, "", "", "frozen"),
    ("bitterbal", "Bitterballen (deep-fried)", "Bitterballen", "rest_group", "red", 4, "ALL", DS, 1, 5560, 60, "", "gluten;milk", "frozen"),
    ("sushi", "Sushi (salmon and cucumber)", "Sushi (zalm en komkommer)", "grains_potatoes", "grey", 3, "ALL", S, 3, 5360, 200, "", "fish", "fresh"),
    ("burrito", "Burrito with minced meat", "Burrito met gehakt", "grains_potatoes", "grey", 4, "ALL", S, 2, 5457, 250, "", "gluten;milk", "fresh"),
]

HEADER = ["id", "name_en", "name_nl", "food_group", "triangle_zone", "nova_group", "season_months",
          "store_types", "price_tier", *NUTRIENTS, "portion_g", "diet_tags", "allergens", "storage",
          "nutrient_source"]

with open(NEVO_FILE, encoding="utf-8") as f:
    nevo = {r["NEVO-code"]: r for r in csv.DictReader(f, delimiter="|")}
version = next(iter(nevo.values()))["NEVO-versie/NEVO-version"]
assert "2025" in version, version
season = json.load(open(SEASON_FILE, encoding="utf-8"))


def months(spec):
    if spec == "ALL":
        return ALL
    if isinstance(spec, str) and spec in season:
        spec = [spec]
    if isinstance(spec, list):
        ms = sorted({m for key in spec for m in season[key]["O"]})
        return ";".join(map(str, ms))
    return spec  # explicit month string


out_rows, empties = [], []
for (fid, en, nl, grp, zone, nova, seas, stores, price, code, portion, diet, allergens, storage) in FOODS:
    row = dict(id=fid, name_en=en, name_nl=nl, food_group=grp, triangle_zone=zone, nova_group=nova,
               season_months=months(seas), store_types=stores, price_tier=price, portion_g=portion,
               diet_tags=diet, allergens=allergens, storage=storage)
    if code is None:
        for c in NUTRIENTS:
            row[c] = ""
        row["nutrient_source"] = "TODO check"
        empties.append((fid, "all nutrients (no matching NEVO entry)"))
    else:
        r = nevo[str(code)]
        for c, nc in NUTRIENTS.items():
            v = r[nc].strip().replace(",", ".")
            row[c] = v
            if v == "":
                empties.append((fid, c))
        row["nutrient_source"] = f"NEVO 2025 code {code}"
    out_rows.append(row)

ids = [r["id"] for r in out_rows]
assert len(ids) == len(set(ids)), "duplicate ids"
with open(OUT, "w", encoding="utf-8", newline="") as f:
    w = csv.DictWriter(f, fieldnames=HEADER, lineterminator="\n")
    w.writeheader()
    w.writerows(out_rows)
print(len(out_rows), "rows written; empty nutrient cells:", empties)
