// All games live on this device, in IndexedDB: one record per game, written after every tap.
const open = new Promise((res, rej) => {
  const r = indexedDB.open('flip7', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('games', { keyPath: 'id' });
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
async function tx(mode, fn) {
  const db = await open;
  return new Promise((res, rej) => {
    const t = db.transaction('games', mode), q = fn(t.objectStore('games'));
    t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error);
  });
}
export const load = () => tx('readonly', s => s.getAll());
export const put = g => tx('readwrite', s => s.put(g));
export const remove = id => tx('readwrite', s => s.delete(id));

// Checks a backup file before anything from it is stored. Returns clean games or throws.
export function parseBackup(text) {
  const d = JSON.parse(text);
  if (d.app !== 'flip7-tracker' || !Array.isArray(d.games)) throw new Error('not a backup');
  const int = (v, lo, hi) => { if (!Number.isInteger(v) || v < lo || v > hi) throw new Error('bad number'); return v; };
  const id = v => { if (typeof v !== 'string' || !/^[\w-]{1,40}$/.test(v)) throw new Error('bad id'); return v; };
  const list = (a, ok) => { if (!Array.isArray(a) || new Set(a).size !== a.length || !a.every(ok)) throw new Error('bad cards'); return a; };
  const entry = e => ({
    n: list(e.n, x => Number.isInteger(x) && x >= 0 && x <= 12).slice(0, 7), m: list(e.m, x => [2, 4, 6, 8, 10].includes(x)),
    x2: !!e.x2, bust: !!e.bust, typed: e.typed == null ? null : int(e.typed, 0, 999), done: !!e.done });
  return d.games.map(g => {
    const players = g.players.map(p => ({ id: id(p.id), name: String(p.name).slice(0, 20), c: int(p.c, 0, 7) }));
    if (!players.length || players.length > 18) throw new Error('bad players');
    const round = r => Object.fromEntries(players.filter(p => r[p.id]).map(p => [p.id, entry(r[p.id])]));
    return { id: id(g.id), created: int(g.created, 0, 9e15), updated: int(g.updated, 0, 9e15), target: int(g.target, 1, 9999), shift: int(g.shift ?? 0, 0, 17),
      players, rounds: g.rounds.map(round), draft: round(g.draft || {}) };
  });
}
