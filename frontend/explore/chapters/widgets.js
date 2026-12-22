// The interactive widgets inside chapter cards, by the chapter's `interactive` name in content.js. Prompts 9 to 13
// add them here (strike, payoff, momentum, claim, killSwitch, finale); a name without a widget shows nothing.
//
// Widgets that show a payoff, backtest, equity line or signal end with <ExploreNote /> (the historical note).
import ClaimWidget from "./ClaimWidget";
import FinaleWidget from "./FinaleWidget";
import KillSwitchWidget from "./KillSwitchWidget";
import MomentumWidget from "./MomentumWidget";
import PayoffWidget from "./PayoffWidget";
import StrikeWidget from "./StrikeWidget";

export const WIDGETS = {
  strike: StrikeWidget,
  payoff: PayoffWidget,
  momentum: MomentumWidget,
  claim: ClaimWidget,
  killSwitch: KillSwitchWidget,
  finale: FinaleWidget,
};

// Widgets that need room (charts): on wide screens their card sits on the left instead of in the middle.
export const WIDE_WIDGETS = new Set(["payoff", "momentum", "claim"]);

// Widgets with their own numbers: the chapter's stats row (and its period line) is left out, so the card stays short.
export const OWN_STATS = new Set(["payoff", "claim"]);

// Widgets that draw the whole chapter themselves (header included): the card only gives them room, up to 1100px wide.
export const FULL_WIDGETS = new Set(["finale"]);
