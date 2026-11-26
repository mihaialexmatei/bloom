from bloom.product_card import product_amount, product_card, product_name, product_nutrition
from bloom.product_lookup import Product

SOYA = Product(
    barcode="5411188112709",
    name="Alpro Soya Plain",
    brand="Alpro",
    kcal_100g=39,
    protein_g_100g=3.0,
    serving_g=250,
    package_g=1000,
)


def test_product_amount_rules() -> None:
    assert product_amount(SOYA.model_copy(update={"serving_g": 30})) == (30, "serving")
    small_pack = SOYA.model_copy(update={"serving_g": None, "package_g": 200})
    assert product_amount(small_pack) == (200, "package")
    big_pack = SOYA.model_copy(update={"serving_g": None, "package_g": 400})
    assert product_amount(big_pack) == (100, "100g")
    assert product_amount(SOYA.model_copy(update={"serving_g": None, "package_g": None})) == (
        100,
        "100g",
    )


def test_product_name_and_nutrition() -> None:
    assert product_name(SOYA) == "Alpro Soya Plain (Alpro)"
    assert product_name(SOYA.model_copy(update={"brand": None})) == "Alpro Soya Plain"
    assert product_nutrition(SOYA, 125) == (49, 3.8)
    assert product_nutrition(SOYA.model_copy(update={"protein_g_100g": None}), 100) == (39, None)


def test_product_card() -> None:
    card, rule = product_card(SOYA, "en")
    assert rule == "serving"
    assert card.title == "Alpro Soya Plain (Alpro)"
    assert card.line is None
    [item] = card.items
    assert item.catalog_id is None
    assert item.barcode == "5411188112709"
    assert item.grams == 250
    assert item.kcal == 98
    assert item.protein_g == 7.5
    assert item.amount_source == "assumed"
    assert item.portion_g == 250
    assert item.source == "Open Food Facts (ODbL)"


def test_protein_rich_product_gets_the_protein_line() -> None:
    bar = SOYA.model_copy(update={"protein_g_100g": 40.0, "serving_g": 70})
    card, _ = product_card(bar, "en")
    assert card.line_rule == "protein"
