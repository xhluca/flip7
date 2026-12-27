import { MODS, blank, isFlip7, score, total, result, stats } from './rules.js';
import * as store from './store.js';

const $app = document.getElementById('app'), $toast = document.getElementById('toast');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const buzz = ms => navigator.vibrate && navigator.vibrate(ms);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const day = t => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const icon = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>', more: '<svg viewBox="0 0 24 24"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>',
  grip: '<svg viewBox="0 0 24 24"><path d="M5 8h14M5 12h14M5 16h14"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>', erase: '<svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7zM12 9.5l5 5M17 9.5l-5 5"/></svg>',
};

let games = new Map(), saved = Promise.resolve();
let setup = { names: [], target: 200 }, tab = 'games', view = null, pref = 'cards', celebrate = '';

function save(g) {
  g.updated = Date.now(); games.set(g.id, g);
  const copy = structuredClone(g);
  saved = saved.then(() => store.put(copy)).catch(() => toast("Couldn't save on this phone. Is storage full?"));
}
try { if (localStorage.getItem('flip7.entry') === 'type') pref = 'type'; } catch {}
let toastTimer;
function toast(msg, label, fn) {
  $toast.innerHTML = `<span>${esc(msg)}</span>${label ? `<button>${esc(label)}</button>` : ''}`;
  $toast.className = 'on';
  if (label) $toast.querySelector('button').onclick = () => { $toast.className = ''; fn(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $toast.className = '', label ? 6000 : 3000);
}

/* ---- routing: #/  #/new  #/g/ID  #/g/ID/ROUND/PLAYER ---- */
const route = () => location.hash.replace(/^#\/?/, '').split('/');
const go = h => { location.hash = h; };
const swap = h => { history.replaceState(history.state, '', '#' + h); view = null; render(); };
const up = h => { if (history.state && history.state.in) history.back(); else swap(h); };
if (!history.state) history.replaceState({ in: false }, ''); // where the app was opened: nothing to go back to
addEventListener('hashchange', () => {
  if (!history.state) history.replaceState({ in: true }, '');
  view = null; render();
});

/* ---- pieces ---- */
const badge = (p, extra = '') => `<span class="badge c${p.c}${extra}">${esc([...p.name][0].toUpperCase())}</span>`;
const bar = (title, right = '', back = '/') => `<header class="bar"><button class="ic" data-do="up" data-to="${back}" aria-label="Back">${icon.back}</button><h1>${title}</h1>${right || '<span class="ic"></span>'}</header>`;

function home() {
  const all = [...games.values()].sort((a, b) => b.updated - a.updated);
  const live = all.filter(g => !result(g).winner), past = all.filter(g => result(g).winner);
  const row = g => {
    const r = result(g), s = r.standings;
    return `<li><button class="game" data-go="/g/${g.id}"><span class="fan">${s.slice(0, 4).map(x => badge(x.p)).join('')}</span>
      <span class="grow"><b>${r.winner ? esc(r.winner.name) + ' won' : s.slice(0, 3).map(x => esc(x.p.name)).join(', ') + (s.length > 3 ? ` +${s.length - 3}` : '')}</b>
      <small>${r.winner ? plural(g.players.length, 'player') + ', ' + plural(g.rounds.length, 'round') : `Round ${g.rounds.length + 1}`} · ${day(g.updated)}</small></span>
      <span class="num">${s[0].t}</span></button></li>`;
  };
  let body;
  if (!all.length) body = `<div class="empty"><p>Add who's playing, then tap the cards in front of each person. The scores add themselves up.</p></div>`;
  else if (tab === 'players') {
    const st = stats(all);
    body = st.length ? `<ul class="list">${st.map(s => `<li class="stat"><div class="top"><b>${esc(s.name)}</b><span>${plural(s.wins, 'win')} in ${plural(s.games, 'game')}</span></div>
      <dl><div><dt>Average</dt><dd>${Math.round(s.points / s.rounds)}</dd></div><div><dt>Best round</dt><dd>${s.best}</dd></div><div><dt>Flip 7s</dt><dd>${s.flips}</dd></div><div><dt>Busts</dt><dd>${Math.round(100 * s.busts / s.rounds)}%</dd></div></dl></li>`).join('')}</ul>`
      : `<div class="empty"><p>Player stats show up after your first finished round.</p></div>`;
  } else body = (live.length ? `<h2>In progress</h2><ul class="list">${live.map(row).join('')}</ul>` : '') + (past.length ? `<h2>Finished</h2><ul class="list">${past.map(row).join('')}</ul>` : '');
  return `<section class="screen home"><div class="scroll">
    <div class="hero"><div class="cards" aria-hidden="true"><i class="k5">5</i><i class="k7">7</i><i class="k12">12</i></div><h1>Flip 7</h1></div>
    ${all.length ? `<div class="tabs"><button data-do="tab" data-tab="games" aria-pressed="${tab === 'games'}">Games</button><button data-do="tab" data-tab="players" aria-pressed="${tab === 'players'}">Players</button></div>` : ''}
    ${body}
    <div class="backup">${all.length ? '<button data-do="export">Back up games</button>' : ''}<button data-do="import">Restore a backup</button></div>
  </div><footer><button class="go" data-go="/new">New game</button></footer></section>`;
}

function known() {
  const c = new Map();
  for (const g of [...games.values()].sort((a, b) => b.updated - a.updated)) for (const p of g.players) {
    const k = p.name.toLowerCase(), v = c.get(k) || { name: p.name, n: 0 }; v.n++; c.set(k, v);
  }
  return [...c.values()].sort((a, b) => b.n - a.n).map(v => v.name);
}
const has = n => setup.names.some(x => x.name.toLowerCase() === n.toLowerCase());
const seats = (list, removable) => `<p class="hint">Drag to match how you sit around the table. ${removable ? 'The first player deals first, then dealing moves down the list.' : 'Dealing moves down the list each round.'}</p>
  <ol class="seats">${list.map((p, i) => `<li>${badge(p)}<b class="grow">${esc(p.name)}</b>
    ${removable ? `<button class="ic" data-do="drop" data-i="${i}" aria-label="Remove ${esc(p.name)}">${icon.x}</button>` : p.deals ? '<em>Dealer</em>' : ''}<button class="ic grip" data-do="grip" data-i="${i}" aria-label="Move ${esc(p.name)}, use the up and down arrow keys">${icon.grip}</button></li>`).join('')}</ol>`;
function order(g) {
  const d = dealerAt(g);
  return `<section class="screen">${bar('Seating order', '', `/g/${g.id}`)}<div class="scroll">${seats(g.players.map((p, i) => ({ ...p, deals: i === d })), false)}</div>
    <footer><button class="go" data-do="up" data-to="/g/${g.id}">Done</button></footer></section>`;
}
function newGame() {
  const rest = known().filter(n => !has(n)).slice(0, 16), n = setup.names.length;
  return `<section class="screen">${bar('New game')}<div class="scroll">
    <form id="add"><input id="name" maxlength="20" placeholder="Player name" autocomplete="off" autocapitalize="words" enterkeyhint="done" aria-label="Player name"><button>Add</button></form>
    ${rest.length ? `<div class="chips">${rest.map(x => `<button data-do="pick" data-name="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
    ${n ? `<h2>Seating order</h2>${seats(setup.names, true)}` : ''}
    <h2>Play to</h2><div class="tabs">${[100, 200, 300].map(t => `<button data-do="target" data-t="${t}" aria-pressed="${setup.target === t}">${t}</button>`).join('')}</div>
  </div><footer><button class="go" data-do="start" ${n < 2 ? 'disabled' : ''}>${n < 2 ? 'Add at least 2 players' : `Start with ${n} players`}</button></footer></section>`;
}

// The deal passes one seat each round; shift keeps the dealer the same person when seats change mid-game.
const dealerAt = g => (g.rounds.length + (g.shift || 0)) % g.players.length;
function board(g) {
  const r = result(g), n = g.rounds.length, dealer = g.players[dealerAt(g)], started = Object.keys(g.draft).length > 0;
  const rows = r.standings.map(({ p, t }, i) => {
    const e = g.draft[p.id], st = r.winner ? '' : e && e.done ? (e.bust ? '<em class="bust">Bust</em>' : `<em class="${isFlip7(e) ? 'f7' : ''}">+${score(e)}</em>`) : dealer.id === p.id ? '<em class="deal">Dealer</em>' : '';
    const inner = `${badge(p)}<span class="grow"><span class="nm"><b>${esc(p.name)}</b>${st}</span><span class="track"><i class="c${p.c}" style="width:${Math.min(100, 100 * t / g.target)}%"></i></span></span><span class="num">${t}</span>`;
    return `<li class="${r.winner && !i ? 'first' : ''}">${r.winner ? `<div class="prow">${inner}</div>` : `<button class="prow" data-go="/g/${g.id}/${n}/${p.id}">${inner}</button>`}</li>`;
  }).join('');
  const table = n ? `<h2>Rounds <small>tap a score to fix it</small></h2><div class="tw"><table><thead><tr><th></th>${g.players.map(p => `<th>${badge(p)}<span class="sr">${esc(p.name)}</span></th>`).join('')}</tr></thead>
    <tbody>${g.rounds.map((x, i) => `<tr><th>${i + 1}</th>${g.players.map(p => { const e = x[p.id]; return `<td><button class="${e && e.bust ? 'bust' : isFlip7(e) ? 'f7' : ''}" data-go="/g/${g.id}/${i}/${p.id}" aria-label="${esc(p.name)}, round ${i + 1}">${e && e.bust ? 'Bust' : score(e)}</button></td>`; }).join('')}</tr>`).reverse().join('')}</tbody></table></div>` : '';
  const head = r.winner ? `<div class="win">${celebrate === g.id ? '<div class="confetti" aria-hidden="true">' + Array.from({ length: 28 }, (_, i) => `<i class="c${i % 8}" style="left:${(i * 37) % 100}%;animation-delay:${(i % 9) * .12}s"></i>`).join('') + '</div>' : ''}<p>${esc(r.winner.name)} wins!</p><small>${r.standings[0].t} points in ${plural(n, 'round')}</small></div>`
    : `<p class="lead">${r.tiebreak ? "It's a tie at the top. Play one more round." : `First to ${g.target}`}</p>`;
  return `<section class="screen">${bar(r.winner ? 'Final score' : `Round ${n + 1}`, `<button class="ic" data-do="menu" aria-label="Game options">${icon.more}</button>`)}
    <div class="scroll">${head}<ol class="list players">${rows}</ol>${table}</div>
    <footer>${r.winner ? '<button class="go" data-do="rematch">Play again</button>' : `<button class="go" data-do="play">${started ? 'Continue' : 'Score'} round ${n + 1}</button>`}</footer>
    <dialog id="menu">${r.winner ? '' : `<button data-go="/g/${g.id}/order">Change seating order</button>`}<button data-do="undo" ${n ? '' : 'disabled'}>Undo last round</button><button data-do="delete" class="bust">Delete game</button><button data-do="close">Cancel</button></dialog></section>`;
}

const entryOf = (g, i, pid) => (i < g.rounds.length ? g.rounds[i][pid] : g.draft[pid]) || blank();
const nextUp = (g, pid) => {
  // Play starts left of the dealer.
  const k = g.players.length, from = pid ? g.players.findIndex(p => p.id === pid) : dealerAt(g);
  for (let j = 1; j <= k; j++) { const p = g.players[(from + j) % k]; if (!(g.draft[p.id] || {}).done && p.id !== pid) return p; }
  return null;
};
function entry(g, i, p) {
  const e = entryOf(g, i, p.id), edit = i < g.rounds.length, f7 = isFlip7(e), full = e.n.length === 7, mode = view || (e.typed != null ? 'type' : e.n.length || e.m.length || e.x2 ? 'cards' : pref), nx = edit ? null : nextUp(g, p.id);
  const strip = g.players.map(q => { const d = entryOf(g, i, q.id); return `<button data-do="who" data-p="${q.id}" aria-pressed="${q.id === p.id}">${badge(q, d.done ? ' ok' : '')}<small>${d.done ? (d.bust ? 'Bust' : score(d)) : esc(q.name)}</small></button>`; }).join('');
  const how = e.bust ? 'No points this round' : e.typed != null ? 'Points this round' : f7 ? 'Flip 7! 15 bonus points' : e.n.length ? `${plural(e.n.length, 'number card')}${e.x2 ? ', doubled' : ''}` : mode === 'type' ? 'Type their points' : 'Tap the cards they kept';
  return `<section class="screen entry">${bar(`${esc(p.name)}<small>Round ${i + 1}</small>`, '', `/g/${g.id}`)}
    <div class="strip">${strip}</div>
    <div class="sum ${e.bust ? 'isbust' : f7 ? 'isf7' : ''}"><output>${e.bust ? 'Bust' : score(e)}</output><span>${how}</span>
      <div class="tabs">${[['cards', 'Cards'], ['type', 'Type']].map(([k, t]) => `<button data-do="mode" data-m="${k}" aria-pressed="${mode === k}">${t}</button>`).join('')}</div></div>
    ${mode === 'type' ? `<div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<button class="card" data-do="key" data-k="${k}">${k}</button>`).join('')}
      <button class="card bustcard" data-do="bust" aria-pressed="${e.bust}">Bust</button><button class="card" data-do="key" data-k="0">0</button><button class="card erase" data-do="key" data-k="x" aria-label="Erase">${icon.erase}</button></div>`
    : `<div class="pad">${Array.from({ length: 13 }, (_, k) => `<button class="card k${k}" data-do="n" data-v="${k}" aria-pressed="${e.n.includes(k)}" ${full && !e.n.includes(k) ? 'disabled' : ''}>${k}</button>`).join('')}
      <button class="card bustcard" data-do="bust" aria-pressed="${e.bust}">Bust</button></div>
    <div class="mods">${MODS.map(m => `<button class="card mod" data-do="m" data-v="${m}" aria-pressed="${e.m.includes(m)}">+${m}</button>`).join('')}<button class="card mod" data-do="x2" aria-pressed="${e.x2}" aria-label="Times 2">×2</button></div>`}
    <footer><button class="go" data-do="next">${edit ? 'Save' : nx ? `Next: ${esc(nx.name)}` : `Finish round ${i + 1}`}</button></footer></section>`;
}

/* ---- render ---- */
let lastPath = '';
function render() {
  const [a, id, i, pid] = route(), path = location.hash, g = games.get(id), y = $app.querySelector('.scroll')?.scrollTop, sx = $app.querySelector('.strip')?.scrollLeft;
  let html;
  if (a === 'new') html = newGame();
  else if (a === 'g' && g) {
    const p = pid && g.players.find(q => q.id === pid);
    html = i === 'order' && !result(g).winner ? order(g) : p && +i >= 0 && +i <= g.rounds.length ? entry(g, +i, p) : board(g);
  } else html = home();
  $app.innerHTML = html;
  const sc = $app.querySelector('.scroll'), st = $app.querySelector('.strip');
  if (path === lastPath && sc && y) sc.scrollTop = y;
  if (st) { st.scrollLeft = sx || 0; const b = st.querySelector('[aria-pressed=true]'); if (b.offsetLeft < st.scrollLeft || b.offsetLeft + b.offsetWidth > st.scrollLeft + st.clientWidth) st.scrollLeft = b.offsetLeft - 40; }
  if (path !== lastPath) $app.firstElementChild.classList.add('enter');
  lastPath = path;
  awake(a === 'g');
}
let lock;
async function awake(on) {
  try {
    if (on && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => lock = null); }
    else if (!on && lock) lock.release();
  } catch { lock = null; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) awake(route()[0] === 'g'); });

/* ---- actions ---- */
function change(fn) {
  const [, id, i, pid] = route(), g = games.get(id), e = structuredClone(entryOf(g, +i, pid));
  fn(e); if (+i < g.rounds.length) g.rounds[+i][pid] = e; else g.draft[pid] = e;
  save(g); return g;
}
const toggle = (a, v) => a.includes(v) ? a.filter(x => x !== v) : [...a, v];
function addName(name) {
  name = name.trim().replace(/\s+/g, ' ').slice(0, 20);
  if (!name) return;
  if (has(name)) return toast(`${name} is already in`);
  if (setup.names.length >= 18) return toast('18 players is the most');
  let c = 0; while (c < 7 && setup.names.some(p => p.c === c)) c++;
  setup.names.push({ name, c: setup.names.length < 8 ? c : setup.names.length % 8 });
}
function create(names, target) {
  const g = { id: uid(), created: Date.now(), updated: 0, target, players: names.map(({ name, c }, i) => ({ id: 'p' + i, name, c })), rounds: [], draft: {} };
  save(g); navigator.storage?.persist?.(); return g;
}
const touch = e => { e.bust = false; e.typed = null; };
const act = {
  up: d => up(d.to),
  tab: d => { tab = d.tab; render(); },
  pick: d => { addName(d.name); render(); },
  drop: d => { setup.names.splice(+d.i, 1); render(); },
  grip: () => toast('Hold the handle and drag up or down'),
  target: d => { setup.target = +d.t; render(); },
  start: () => { const g = create(setup.names, setup.target); setup = { names: [], target: g.target }; swap('/g/' + g.id); },
  play: () => { const g = games.get(route()[1]); go(`/g/${g.id}/${g.rounds.length}/${(nextUp(g) || g.players[0]).id}`); },
  who: d => { const [, id, i] = route(); swap(`/g/${id}/${i}/${d.p}`); },
  n: d => { change(e => { touch(e); e.n = toggle(e.n, +d.v); if (isFlip7(e)) buzz([30, 40, 30, 40, 80]); }); render(); },
  m: d => { change(e => { touch(e); e.m = toggle(e.m, +d.v); }); render(); },
  x2: () => { change(e => { touch(e); e.x2 = !e.x2; }); render(); },
  bust: () => { change(e => { e.typed = null; e.bust = !e.bust; }); render(); },
  mode: d => { view = pref = d.m; try { localStorage.setItem('flip7.entry', pref); } catch {} render(); },
  key: d => {
    change(e => {
      const was = e.typed == null ? '' : String(e.typed), now = d.k === 'x' ? was.slice(0, -1) : was + d.k;
      if (now.length <= 3) Object.assign(e, blank(), { typed: now === '' ? null : Number(now), done: e.done });
    });
    view = 'type'; render();
  },
  next: () => {
    const [, id, i, pid] = route(), g = change(e => { e.done = true; }), back = '/g/' + id;
    if (+i < g.rounds.length) return up(back);
    const nx = nextUp(g, pid);
    if (nx) return swap(`/g/${id}/${i}/${nx.id}`);
    g.rounds.push(g.draft); g.draft = {}; save(g);
    if (result(g).winner) { celebrate = id; buzz([60, 60, 60, 60, 200]); }
    up(back);
  },
  menu: () => document.getElementById('menu').showModal(),
  close: () => document.getElementById('menu').close(),
  undo: () => {
    const g = games.get(route()[1]), before = structuredClone(g); g.rounds.pop(); g.draft = {}; save(g); render();
    toast('Round removed', 'Put back', () => { save(before); render(); });
  },
  delete: () => {
    const g = games.get(route()[1]); games.delete(g.id); saved = saved.then(() => store.remove(g.id)); up('/');
    toast('Game deleted', 'Undo', () => { const u = g.updated; save(g); g.updated = u; saved = saved.then(() => store.put(structuredClone(g))); render(); });
  },
  rematch: () => { const g = games.get(route()[1]), n = g.players; swap('/g/' + create(n, g.target).id); },
  export: async () => {
    const name = `flip7-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const f = new File([JSON.stringify({ app: 'flip7-tracker', games: [...games.values()] })], name, { type: 'application/json' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) { try { return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9e3);
  },
  import: () => {
    const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
    f.onchange = async () => {
      try {
        const list = store.parseBackup(await f.files[0].text()); let n = 0;
        for (const g of list) if (!games.has(g.id) || games.get(g.id).updated < g.updated) { await store.put(g); games.set(g.id, g); n++; }
        toast(n ? `${plural(n, 'game')} restored` : 'Those games are already here'); render();
      } catch { toast("That file isn't a Flip 7 backup"); }
    };
    f.click();
  },
};
/* ---- drag to reorder ---- */
function move(from, to) {
  const g = games.get(route()[1]), list = g ? g.players : setup.names;
  if (from === to || to < 0 || to >= list.length) return render();
  const dealer = g && list[dealerAt(g)];
  list.splice(to, 0, list.splice(from, 1)[0]);
  if (g) { const k = list.length; g.shift = ((list.indexOf(dealer) - g.rounds.length) % k + k) % k; save(g); }
  buzz(8); render();
}
let drag = null;
document.addEventListener('pointerdown', ev => {
  const grip = ev.target.closest('.grip');
  if (!grip || drag || ev.button) return;
  const li = grip.closest('li'), rows = [...li.parentNode.children], sc = li.closest('.scroll'), from = rows.indexOf(li);
  const step = li.offsetHeight + 6, y0 = ev.clientY, top0 = sc.scrollTop, box = sc.getBoundingClientRect();
  let y = y0, to = from, raf;
  grip.setPointerCapture(ev.pointerId); li.classList.add('held'); buzz(8);
  const frame = () => {
    if (y < box.top + 50) sc.scrollTop -= 6; else if (y > box.bottom - 50) sc.scrollTop += 6; // long lists scroll at the edges
    const dy = Math.max(-from * step, Math.min((rows.length - 1 - from) * step, y - y0 + sc.scrollTop - top0));
    to = from + Math.round(dy / step);
    rows.forEach((x, i) => x.style.transform = x === li ? `translateY(${dy}px)` : i > from && i <= to ? `translateY(${-step}px)` : i < from && i >= to ? `translateY(${step}px)` : '');
    raf = requestAnimationFrame(frame);
  };
  const end = ok => {
    if (!drag) return;
    cancelAnimationFrame(raf); drag = null;
    if (ok) frame(), cancelAnimationFrame(raf);
    if (li.isConnected && (!ok || to !== from)) move(from, ok ? to : from);
    else { li.classList.remove('held'); rows.forEach(x => x.style.transform = ''); }
  };
  drag = { id: ev.pointerId, move: v => { y = v; }, end };
  frame();
});
document.addEventListener('pointermove', ev => { if (drag && ev.pointerId === drag.id) drag.move(ev.clientY); });
document.addEventListener('pointerup', ev => { if (drag && ev.pointerId === drag.id) { drag.move(ev.clientY); drag.end(true); } });
document.addEventListener('pointercancel', ev => { if (drag && ev.pointerId === drag.id) drag.end(false); });
document.addEventListener('keydown', ev => {
  const grip = ev.target.closest?.('.grip'), by = { ArrowUp: -1, ArrowDown: 1 }[ev.key];
  if (!grip || !by || drag) return;
  ev.preventDefault(); const i = +grip.dataset.i, n = $app.querySelectorAll('.grip').length, to = Math.max(0, Math.min(n - 1, i + by));
  move(i, to); $app.querySelectorAll('.grip')[to].focus();
});

document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-do],[data-go]');
  if (!b || b.disabled) return;
  if (b.classList.contains('card')) buzz(8);
  if (b.dataset.go) { celebrate = ''; go(b.dataset.go); } else act[b.dataset.do](b.dataset);
});
document.addEventListener('keydown', ev => { // a real keyboard works on the number pad too
  if (!$app.querySelector('.keys') || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const k = ev.key === 'Backspace' ? 'x' : /^\d$/.test(ev.key) ? ev.key : null;
  if (k) { ev.preventDefault(); act.key({ k }); }
});
document.addEventListener('submit', ev => {
  ev.preventDefault();
  addName(document.getElementById('name').value); render(); document.getElementById('name').focus();
});

try { for (const g of await store.load()) games.set(g.id, g); } catch { toast("This browser won't let the app save games (private window?)"); }
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
