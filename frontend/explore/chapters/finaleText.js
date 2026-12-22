// Small pure helpers for chapter 20's dashboard card (chapters/FinaleWidget.jsx), tested with node --test.

// The 12 module cards: number, name, nickname, group, group colour and metric, in module order.
export function moduleCards(chapters, metrics) {
  return chapters
    .filter((c) => Number.isInteger(c.module))
    .sort((a, b) => a.module - b.module)
    .map((c) => ({
      module: c.module,
      number: String(c.module + 1).padStart(2, "0"),
      name: c.name,
      nickname: c.nickname,
      group: c.group,
      colour: c.accent,
      metric: metrics[c.module],
    }));
}

// The feed after adding `line`: the newest `max` lines, oldest first.
export function pushLine(lines, line, max) {
  const next = [...lines, line];
  return next.length > max ? next.slice(next.length - max) : next;
}

// Which of `dots` dots along tentacle `t` have a pulse on them now. `pulse` is the creature's pulse pool
// ({ alive, tentacle, progress }, progress 0 at the core .. 1 at the tip). Returns an array of true/false.
export function litDots(pulse, t, dots) {
  const lit = new Array(dots).fill(false);
  const { alive, tentacle, progress } = pulse;
  for (let p = 0; p < alive.length; p++) {
    if (!alive[p] || tentacle[p] !== t) continue;
    const d = Math.min(dots - 1, Math.max(0, Math.floor(progress[p] * dots)));
    lit[d] = true;
  }
  return lit;
}
