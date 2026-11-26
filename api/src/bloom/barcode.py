"""Product barcodes: check the GS1 check digit and keep one form per product.

A phone may read the same pack as UPC-A (12 digits), EAN-13 or, on small packs, UPC-E (8 digits).
`normalise` turns each into the form Open Food Facts uses as its key, so one product has one row.
"""

from typing import Literal

LENGTHS = (8, 12, 13, 14)
# The format a scanner reported; a typed number has none.
BarcodeFormat = Literal["ean_13", "ean_8", "upc_a", "upc_e"]


def gtin_ok(code: str) -> bool:
    """True for 8, 12, 13 or 14 digits whose last digit is the GS1 check digit."""
    if len(code) not in LENGTHS or not code.isascii() or not code.isdigit():
        return False
    body = [int(digit) for digit in code[:-1]]
    # Weights 3, 1, 3, ... from the right, the check digit left out.
    total = sum(digit * (3 if i % 2 == 0 else 1) for i, digit in enumerate(reversed(body)))
    return (10 - total % 10) % 10 == int(code[-1])


def upce_to_upca(code: str) -> str | None:
    """The 12-digit UPC-A that an 8-digit UPC-E stands for, or None when it isn't valid UPC-E."""
    if len(code) != 8 or not code.isascii() or not code.isdigit() or code[0] not in "01":
        return None
    system, d, check = code[0], code[1:7], code[7]
    last = d[5]
    if last in "012":
        middle = d[0:2] + last + "0000" + d[2:5]
    elif last == "3":
        middle = d[0:3] + "00000" + d[3:5]
    elif last == "4":
        middle = d[0:4] + "00000" + d[4]
    else:
        middle = d[0:5] + "0000" + last
    upca = system + middle + check
    return upca if gtin_ok(upca) else None


def normalise(code: str, scanned: BarcodeFormat | None = None) -> str | None:
    """The code as stored: EAN-13 for UPC-A, UPC-E and GTIN-14 with a leading 0; None if invalid.

    Many 8-digit codes are valid both as EAN-8 and as UPC-E. A scanner says which it read; a typed
    number is taken as EAN-8 first (the common form in Belgium)."""
    code = "".join(code.split())
    if len(code) == 8:
        if scanned == "upc_e":
            upca = upce_to_upca(code)
            return "0" + upca if upca else None
        if gtin_ok(code):
            return code
        upca = upce_to_upca(code)
        return "0" + upca if upca else None
    if not gtin_ok(code):
        return None
    if len(code) == 12:
        return "0" + code
    if len(code) == 14 and code.startswith("0"):
        return code[1:]
    return code
