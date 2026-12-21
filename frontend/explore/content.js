// Every word and number of the 3D story at /explore comes from this file (the 20 chapters are added in Prompt 2).
// Numbers that MarketLens calculates (payoffs, backtests) come from explore/data.json, made by
// scripts/build_explore_data.py, never typed here.

// The name in the top bar.
export const brand = { name: "MARKETLENS", sub: "MARKET CONNECTOME" };

// Where the buttons go.
export const links = { github: "https://github.com/Rajan3103/MarketLens", dashboard: "/" };

// The fixed note under every payoff, backtest, equity line or signal (the same sentence as the dashboard's).
export const historicalNote = "Historical analysis for learning, not a live trading recommendation.";

// The longer note at the end of the story.
export const disclaimer = "Historical analysis for learning. Not investment advice. Past backtests do not guarantee "
  + "future returns.";

// The first screen while the story is being built.
export const intro = {
  kicker: "00 // MARKETLENS",
  title: "The Market Connectome.",
  lead: "12 modules for Indian markets, one living picture.",
  body: "A 3D tour of MarketLens: data, options, signals, momentum and the safety rails, chapter by chapter.",
};
