"""Checks on the web pages' source files (frontend/app and lib/modules.js), read as text: no browser needed.

Every module page starts with its title and a help note, and every number box, slider and time box says its unit.
The browser tests that open each page are in frontend/tests/smoke.spec.js.
"""
import re
from pathlib import Path

import pytest

from marketlens import home

FRONTEND = Path(__file__).resolve().parent.parent / "frontend"
MODULES_JS = (FRONTEND / "lib" / "modules.js").read_text(encoding="utf-8")
PAGES = re.findall(r'num: (\d+), title: "([^"]+)", href: "/([a-z-]+)"', MODULES_JS)
INPUTS = re.compile(r'<(?:NumberInput|Slider|SliderField)\b|<Input\b[^>]*?type="time"')
# A unit: the unit badge, or a unit word in the label, the hint or the aria-label.
WORDS = re.compile(r"""(?:label|hint|help|aria-valuetext)=(?:"([^"]*)"|\{`([^`]*)`\}|\{label\("([^"]*)"\)\})""")
UNIT = re.compile(r"\(|%|\bRs\b|\bIST\b|\bdays\b|\blots?\b|\bstrikes?\b|\bminute", re.IGNORECASE)


# All code of one page folder.
def code_of(page: str) -> str:
    return "\n".join(p.read_text(encoding="utf-8") for p in sorted((FRONTEND / "app" / page).glob("*.jsx")))


# The menu has the 12 modules of the Home page, in order, all ready, and each has its page file.
def test_menu_has_the_twelve_modules():
    assert [int(n) for n, _, _ in PAGES] == [row["number"] for row in home.module_rows()] == list(range(1, 13))
    assert MODULES_JS.count('web: "ready"') == 13 and 'web: "soon"' not in MODULES_JS        # + Settings & Status
    assert all((FRONTEND / "app" / page / "page.jsx").is_file() for _, _, page in PAGES)


# Every module page has the shared title with its number and a help note: what the page does, how to read it.
@pytest.mark.parametrize("number, page", [(n, p) for n, _, p in PAGES])
def test_help_note_under_the_title(number, page):
    code = code_of(page)
    title = re.search(r"<PageHeader\b.*?/>", code, re.DOTALL).group(0)
    assert f"number={{{number}}}" in title and "help={HELP}" in title
    note = code[code.index("const HELP = {"):]
    assert re.search(r"\bwhat:", note) and re.search(r"\bhow:", note)


# The code of an input and of the label around it: from the nearest <FormField before it (if any) to its own "/>".
def label_and_input(code: str, at: int) -> str:
    field = code.rfind("<FormField", 0, at)
    closed = code.rfind("</FormField>", 0, at)
    return code[field if field > closed else at:code.index("/>", at)]


# Every number box, slider and time box on every page says its unit (Rs, %, days, lots, IST, strikes ...).
def test_every_number_input_has_a_unit():
    missing = []
    for path in sorted((FRONTEND / "app").glob("*/*.jsx")):
        if path.parent.name == "ui-kit":                       # the component samples, not a page for trading
            continue
        code = path.read_text(encoding="utf-8")
        for found in INPUTS.finditer(code):
            text = label_and_input(code, found.start())
            words = " ".join("".join(pair) for pair in WORDS.findall(text))
            if not re.search(r"\bunit=", text) and not UNIT.search(words):
                missing.append(f"{path.parent.name}/{path.name}:{code.count(chr(10), 0, found.start()) + 1}")
    assert missing == [], "inputs without a unit: " + ", ".join(missing)
