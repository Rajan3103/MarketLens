"""Tests for marketlens/fmt.py: Indian number grouping in sentences."""
import pytest

from marketlens.fmt import indian


@pytest.mark.parametrize("value, decimals, text", [
    (0, 0, "0"), (999, 0, "999"), (1000, 0, "1,000"), (99999.6, 0, "1,00,000"), (500000, 0, "5,00,000"),
    (12345678.5, 2, "1,23,45,678.50"), (-250000, 0, "-2,50,000"), (-0.2, 0, "0"), (1234.5, 1, "1,234.5")])
def test_indian(value, decimals, text):
    assert indian(value, decimals) == text
