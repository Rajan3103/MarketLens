// Small helpers for ticker symbols.
//
//   typedToYahoo("irctc")   -> "IRCTC.NS"     (an NSE share)
//   typedToYahoo("^NSEI")   -> "^NSEI"        (an index: kept)
//   typedToYahoo("TCS.NS")  -> "TCS.NS"       (already has a market ending: kept)

// The Yahoo Finance ticker for a symbol typed by hand: kept as it is when it has a dot or starts with ^,
// otherwise treated as an NSE share and given ".NS".
export function typedToYahoo(symbol) {
  const text = String(symbol || "").trim().toUpperCase();
  if (!text) return "";
  return text.includes(".") || text.startsWith("^") ? text : `${text}.NS`;
}
