// The pure state of the chapter 17 kill switch simulation (no React, no 3D), so it can be tested with node --test.
// The state is { stopped: [true/false for each strategy], killed: true/false }.

// The starting state: every strategy running, kill switch not pressed.
export function startState(count) {
  return { stopped: new Array(count).fill(false), killed: false };
}

// Stop one strategy (clicking its chip). Stopping a stopped one changes nothing.
export function stopOne(state, index) {
  if (state.stopped[index]) return state;
  const stopped = state.stopped.slice();
  stopped[index] = true;
  return { ...state, stopped };
}

// The kill switch: works only when "I understand" is ticked; then every strategy stops.
export function killAll(state, understood) {
  if (!understood) return state;
  return { stopped: state.stopped.map(() => true), killed: true };
}

// The tentacle (0 to 11) of a strategy's module (1 to 12).
export function tentacleOf(strategy) {
  return strategy.module - 1;
}

// The tentacles that must be dimmed for this state: those of every stopped strategy (no repeats).
export function dimmedTentacles(state, strategies) {
  const out = new Set();
  strategies.forEach((s, i) => {
    if (state.stopped[i]) out.add(tentacleOf(s));
  });
  return [...out].sort((a, b) => a - b);
}
