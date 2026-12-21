// The three samples in the top bar's "</> Code" dialog, and a tiny syntax colourer (plain JS, tested).
// No key, password or real secret is ever written here: the webhook secret is a placeholder, and the API sample
// says where the password lives (.env) instead of showing one.
//
//   highlight('fast = ta.ema(close, 9)', "pine") -> [{ text: "fast", kind: null }, ..., { text: "9", kind: "num" }]

export const CODE_SAMPLES = [
  {
    id: "pine",
    label: "Pine Script v6",
    code: `//@version=6
// EMA 9 / 21 cross: a sample strategy, like the ones MarketLens exports
strategy("EMA 9/21 cross", overlay = true)
fast = ta.ema(close, 9)
slow = ta.ema(close, 21)
if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)
if ta.crossunder(fast, slow)
    strategy.close("Long")
plot(fast, "EMA 9", color.aqua)
plot(slow, "EMA 21", color.orange)`,
  },
  {
    id: "python",
    label: "Python API",
    code: `# Daily prices with 20 / 50-day averages and their crossovers, from your own MarketLens API.
# If you set DASHBOARD_PASSWORD in .env, log in first (POST /api/auth/login); never paste it into code.
import requests

reply = requests.get(
    "http://localhost:8000/api/market/history",
    params={"symbol": "RELIANCE.NS", "period": "1y", "fast": 20, "slow": 50, "chart": False},
    timeout=30,
)
for signal in reply.json()["signals"]:
    print(signal["date"], signal["type"], signal["close"])`,
  },
  {
    id: "webhook",
    label: "Webhook JSON",
    code: `{
  "secret": "<your WEBHOOK_SECRET>",
  "strategy": "EMA 9/21",
  "symbol": "RELIANCE",
  "action": "BUY",
  "qty": 10,
  "price": 2501.5,
  "note": "EMA cross"
}`,
  },
];

const KEYWORDS = {
  pine: ["if", "else", "for", "while", "and", "or", "not", "true", "false", "var", "strategy", "ta", "color", "close",
    "open", "high", "low", "overlay"],
  python: ["import", "from", "for", "in", "if", "else", "def", "return", "True", "False", "None", "print"],
  webhook: ["true", "false", "null"],
};
const COMMENT = { pine: /^\/\/[^\n]*/, python: /^#[^\n]*/, webhook: null };

// Split `code` into pieces with a colour kind: "comment", "str", "key" (a JSON key), "num", "kw" (keyword),
// "fn" (a name before "(") or null (plain). Joining the pieces' text gives back exactly `code`.
export function highlight(code, language) {
  const out = [];
  const push = (text, kind) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind && kind === null) last.text += text;
    else out.push({ text, kind });
  };
  const keywords = new Set(KEYWORDS[language] || []);
  let rest = code;
  while (rest.length) {
    let m;
    if (COMMENT[language] && (m = rest.match(COMMENT[language]))) {
      push(m[0], "comment");
    } else if ((m = rest.match(/^"(?:[^"\\\n]|\\.)*"|^'(?:[^'\\\n]|\\.)*'/))) {
      const isKey = language === "webhook" && /^\s*:/.test(rest.slice(m[0].length));
      push(m[0], isKey ? "key" : "str");
    } else if ((m = rest.match(/^\d+(?:\.\d+)?/))) {
      push(m[0], "num");
    } else if ((m = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/))) {
      const word = m[0];
      const kind = keywords.has(word) ? "kw" : /^\s*\(/.test(rest.slice(word.length)) ? "fn" : null;
      push(word, kind);
    } else {
      m = [rest[0]];
      push(rest[0], null);
    }
    rest = rest.slice(m[0].length);
  }
  return out;
}
