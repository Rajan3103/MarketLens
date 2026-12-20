"""Numbers as text, the Indian way: 1234567.5 -> "12,34,567.50" (lakhs and crores).

    from marketlens.fmt import indian
    f"Rs {indian(500000)}"          # Rs 5,00,000
    indian(1234567.5, 2)            # 12,34,567.50

The web pages do the same in frontend/lib/format.js; this one is for sentences written by Python
(API texts, Telegram messages, notes in reports).
"""


# A number with Indian grouping and `decimals` digits after the point.
def indian(value, decimals: int = 0) -> str:
    text = f"{abs(float(value)):.{decimals}f}"
    whole, _, rest = text.partition(".")
    head, tail = whole[:-3], whole[-3:]
    while head:
        head, tail = head[:-2], f"{head[-2:]},{tail}"
    sign = "-" if float(value) < 0 and float(text) else ""
    return f"{sign}{tail}{'.' + rest if rest else ''}"
