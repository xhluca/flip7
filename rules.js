// Flip 7 scoring. An entry is one player's round:
//   {n:[0..12], m:[2,4,6,8,10], x2:bool, bust:bool, typed:number|null, done:bool}
export const MODS = [2, 4, 6, 8, 10];
export const blank = () => ({ n: [], m: [], x2: false, bust: false, typed: null, done: false });
export const isFlip7 = e => !!e && !e.bust && e.typed == null && e.n.length === 7;
export function score(e) {
  if (!e || e.bust) return 0;
  if (e.typed != null) return e.typed;
  const sum = a => a.reduce((x, y) => x + y, 0);
  // x2 doubles the number cards only; the + cards and the Flip 7 bonus come after.
  return sum(e.n) * (e.x2 ? 2 : 1) + sum(e.m) + (isFlip7(e) ? 15 : 0);
}
export const total = (g, pid) => g.rounds.reduce((t, r) => t + score(r[pid]), 0);
// The game ends after a full round once someone reaches the target; a tie at the top plays on.
export function result(g) {
  const s = g.players.map(p => ({ p, t: total(g, p.id) })).sort((a, b) => b.t - a.t);
  const reached = g.rounds.length > 0 && s[0].t >= g.target, tie = s.length > 1 && s[0].t === s[1].t;
  return { standings: s, winner: reached && !tie ? s[0].p : null, tiebreak: reached && tie };
}
export function stats(games) {
  const by = new Map();
  for (const g of games) {
    if (!g.rounds.length) continue;
    const w = result(g).winner;
    for (const p of g.players) {
      const k = p.name.toLowerCase();
      const s = by.get(k) || { name: p.name, games: 0, wins: 0, rounds: 0, points: 0, busts: 0, flips: 0, best: 0 };
      if (w) { s.games++; if (w.id === p.id) s.wins++; }
      for (const r of g.rounds) {
        const e = r[p.id]; if (!e) continue;
        const v = score(e); s.rounds++; s.points += v; s.best = Math.max(s.best, v);
        if (e.bust) s.busts++; if (isFlip7(e)) s.flips++;
      }
      by.set(k, s);
    }
  }
  return [...by.values()].sort((a, b) => b.wins - a.wins || b.points / b.rounds - a.points / a.rounds);
}
