from bloom.barcode import gtin_ok, normalise, upce_to_upca


def test_gtin_ok() -> None:
    assert gtin_ok("5411188112709")
    assert not gtin_ok("5411188112708")
    assert gtin_ok("96385074")
    assert not gtin_ok("12a4567890128")
    assert not gtin_ok("123")


def test_upca_becomes_ean13() -> None:
    assert normalise("012345678905") == "0012345678905"


def test_upce_expands() -> None:
    assert upce_to_upca("04252614") == "042100005264"
    # Not a valid EAN-8, but valid UPC-E: stored as the EAN-13 of its UPC-A.
    assert not gtin_ok("04252614")
    assert normalise("04252614") == "0042100005264"


def test_valid_ean8_stays() -> None:
    assert normalise("96385074") == "96385074"


def test_gtin14_with_leading_zero() -> None:
    assert normalise("05411188112709") == "5411188112709"


def test_spaces_are_ignored() -> None:
    assert normalise(" 5411188 112709 ") == "5411188112709"


def test_bad_codes_are_none() -> None:
    assert normalise("5411188112708") is None
    assert normalise("54111881127ab") is None
    assert normalise("541118811") is None
    assert upce_to_upca("12345678") is None
