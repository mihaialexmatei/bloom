"""A scanned product as a meal card: its own label numbers, never the closest catalog food."""

from typing import Literal

from bloom.meal_card import LINES, MAX_GRAMS, PROTEIN_LINE_G, CardItem, Lang, MealCard
from bloom.product_lookup import Product

AmountRule = Literal["serving", "package", "100g"]
# A whole pack is a likely amount only when it is small (a bar, a cup, a small bag).
PACKAGE_MAX_G = 250
SOURCE = "Open Food Facts (ODbL)"


def product_amount(product: Product) -> tuple[float, AmountRule]:
    """The amount a new card starts with: one serving, else a small whole pack, else 100 g."""
    if product.serving_g:
        return min(product.serving_g, MAX_GRAMS), "serving"
    if product.package_g and product.package_g <= PACKAGE_MAX_G:
        return product.package_g, "package"
    return 100, "100g"


def product_nutrition(product: Product, grams: float) -> tuple[float, float | None]:
    """kcal and protein for an amount of a product; protein is None when the label lacks it."""
    kcal = round((product.kcal_100g or 0) * grams / 100)
    if product.protein_g_100g is None:
        return kcal, None
    return kcal, round(product.protein_g_100g * grams / 100, 1)


def product_name(product: Product) -> str:
    return f"{product.name} ({product.brand})" if product.brand else product.name


def product_card(product: Product, lang: Lang) -> tuple[MealCard, AmountRule]:
    """One product item at its starting amount, and the rule that picked the amount."""
    grams, rule = product_amount(product)
    kcal, protein = product_nutrition(product, grams)
    name = product_name(product)
    item = CardItem(
        catalog_id=None,
        barcode=product.barcode,
        name=name,
        grams=grams,
        amount_source="assumed",
        kcal=kcal,
        protein_g=protein,
        portion_g=round(grams),
        source=SOURCE,
    )
    # Products have no food group, so only the protein line can fit.
    protein_line = protein is not None and protein >= PROTEIN_LINE_G
    return (
        MealCard(
            title=name,
            line=LINES["protein"][lang] if protein_line else None,
            line_rule="protein" if protein_line else None,
            items=[item],
        ),
        rule,
    )
