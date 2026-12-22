"use client";
// The chapter 17 widget: a kill switch SIMULATION. It never calls the API; it only changes the 3D creature.
//   - 6 sample strategy chips, all RUNNING. Clicking one stops it (rose, "■ STOPPED") and dims the tentacle of the
//     module that runs it; the other tentacles keep pulsing.
//   - The big round KILL SWITCH works only after "I understand" is ticked (like the real app's confirm). It stops
//     every chip, freezes all pulses and turns the creature rose for 3 seconds.
//   - Reset brings everything back. Leaving the chapter also brings everything back.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { killSwitchWidget as text } from "../content";
import { sceneBridge } from "../sceneBridge";
import { TENTACLES } from "../scene/layout";
import { dimmedTentacles, killAll, startState, stopOne } from "./killSwitchState";

const ALERT_MS = 3000;
const STRATEGIES = text.strategies;

// Put the creature back to normal: nothing frozen, no rose, every tentacle lit.
function restore(connectome) {
  if (!connectome) return;
  connectome.setFrozen(false);
  connectome.setAlert(false);
  for (let k = 0; k < TENTACLES; k++) connectome.setTentacleDim(k, false);
}

export default function KillSwitchWidget() {
  const stage = useSyncExternalStore(sceneBridge.subscribe, sceneBridge.get, () => null);
  const connectome = stage?.connectome ?? null;
  const [state, setState] = useState(() => startState(STRATEGIES.length));
  const [understood, setUnderstood] = useState(false);
  const alertTimer = useRef(0);

  // Dim the tentacles of the strategies stopped one by one (after the kill switch the creature is frozen instead).
  useEffect(() => {
    if (!connectome || state.killed) return;
    const dim = new Set(dimmedTentacles(state, STRATEGIES));
    for (let k = 0; k < TENTACLES; k++) connectome.setTentacleDim(k, dim.has(k));
  }, [connectome, state]);

  // When the chapter closes (or the 3D scene changes), stop the rose timer and put the creature back.
  useEffect(() => () => {
    clearTimeout(alertTimer.current);
    restore(connectome);
  }, [connectome]);

  // Press the kill switch: every chip stops, all pulses freeze, the creature is rose for 3 seconds.
  function onKill() {
    if (!understood || state.killed) return;
    setState((s) => killAll(s, true));
    if (!connectome) return;
    connectome.setFrozen(true);
    connectome.setAlert(true);
    clearTimeout(alertTimer.current);
    alertTimer.current = setTimeout(() => connectome.setAlert(false), ALERT_MS);
  }

  // Reset: every strategy running again, the box unticked, the creature back to normal.
  function onReset() {
    clearTimeout(alertTimer.current);
    setState(startState(STRATEGIES.length));
    setUnderstood(false);
    restore(connectome);
  }

  const anyStopped = state.stopped.some(Boolean);
  return (
    <div className="explore-kill">
      <p className="explore-kill-hint">{text.hint}</p>
      <ul className="explore-kill-chips">
        {STRATEGIES.map((s, i) => {
          const stopped = state.stopped[i];
          return (
            <li key={s.name}>
              <button type="button" className={`explore-kill-chip${stopped ? " is-stopped" : ""}`}
                disabled={stopped} onClick={() => setState((st) => stopOne(st, i))}
                aria-label={stopped ? `${s.name}: ${text.stopped}` : `Stop ${s.name} (${text.running})`}>
                <span className="explore-kill-name">{s.name}</span>
                <span className="explore-kill-status">
                  <span aria-hidden="true">{stopped ? "■" : "●"}</span> {stopped ? text.stopped : text.running}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="explore-kill-panel">
        <button type="button" className="explore-kill-button" onClick={onKill}
          disabled={!understood || state.killed} aria-describedby="explore-kill-confirm">
          {text.button}
        </button>
        <div className="explore-kill-side">
          <label className="explore-kill-confirm" id="explore-kill-confirm">
            <input type="checkbox" checked={understood} disabled={state.killed}
              onChange={(e) => setUnderstood(e.target.checked)} />
            {text.understand}
          </label>
          <p className="explore-kill-done" role="status">{state.killed ? text.done : ""}</p>
          {(anyStopped || understood) && (
            <button type="button" className="explore-kill-reset" onClick={onReset}>{text.reset}</button>
          )}
          <p className="explore-kill-sample">{text.sample}</p>
        </div>
      </div>
    </div>
  );
}
