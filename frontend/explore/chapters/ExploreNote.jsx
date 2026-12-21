// The historical note that ends every /explore widget showing a payoff, backtest, equity line or signal:
// "Historical analysis for learning, not a live trading recommendation." (muted mono, 12px).
import { historicalNote } from "../content";

export default function ExploreNote() {
  return <p className="explore-note">{historicalNote}</p>;
}
