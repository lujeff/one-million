// Shared by every prototype. Games draw in a 900x600 space; Q is the size of one "game pixel" in that space.
const $ = id => document.getElementById(id), cv = $('c'), g = cv.getContext('2d'), Q = +cv.dataset.q || 3;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), any = list => list[Math.random() * list.length | 0];
const fmt = n => n < 1e4 ? String(Math.floor(n)) : n < 1e6 ? (n / 1e3).toFixed(1) + 'k' : (n / 1e6).toFixed(2) + 'M';
const put = (el, h) => { if (el._h !== h) el.innerHTML = el._h = h; };
const pos = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * 900 / r.width, y: (e.clientY - r.top) * 600 / r.height }; };

// Pick the largest scale K where a game pixel covers a whole number of screen pixels, so nothing is resampled.
let K = 1;
function fit() {
  const d = devicePixelRatio, w = document.documentElement.clientWidth, narrow = w <= 800;
  const room = Math.min((w - (narrow ? 32 : 348)) / 900, narrow ? 9 : (innerHeight - 32) / 600) * d;
  K = Math.max(1, Math.floor(room * Q + 1e-6)) / Q;
  cv.width = Math.round(900 * K); cv.height = Math.round(600 * K);
  cv.style.width = cv.width / d + 'px'; cv.style.height = cv.height / d + 'px';
}
fit(); addEventListener('resize', fit);

// Pixel drawing. Everything snaps to the game-pixel grid.
const snap = v => Math.round(v / Q) * Q;
function box(x, y, w, h, c) { if (c) g.fillStyle = c; g.fillRect(snap(x), snap(y), snap(w), snap(h)); }
function outline(x, y, w, h, t, c) { g.fillStyle = c; g.fillRect(x, y, w, t); g.fillRect(x, y + h - t, w, t); g.fillRect(x, y + t, t, h - 2 * t); g.fillRect(x + w - t, y + t, t, h - 2 * t); }
const inset = (D, j) => { const c = j + .5 - D / 2; return Math.max(0, Math.ceil(D / 2 - Math.sqrt(Math.max(0, D * D / 4 - c * c)) - .5)); };
function disc(x, y, r, c) {
  if (r <= 0) return; g.fillStyle = c; const D = Math.max(1, Math.round(2 * r / Q)), l = Math.round(x / Q - D / 2), t = Math.round(y / Q - D / 2);
  for (let j = 0; j < D; j++) { const a = inset(D, j); g.fillRect((l + a) * Q, (t + j) * Q, (D - 2 * a) * Q, Q); }
}
function ring(x, y, r, c) { // one game pixel thick
  if (r <= 0) return; g.fillStyle = c; const D = Math.max(1, Math.round(2 * r / Q)), l = Math.round(x / Q - D / 2), t = Math.round(y / Q - D / 2);
  for (let j = 0; j < D; j++) {
    const a = inset(D, j), outer = j < D / 2 ? j - 1 : j + 1, n = outer < 0 || outer >= D ? D - 2 * a : Math.max(1, inset(D, outer) - a);
    if (n * 2 >= D - 2 * a) g.fillRect((l + a) * Q, (t + j) * Q, (D - 2 * a) * Q, Q);
    else { g.fillRect((l + a) * Q, (t + j) * Q, n * Q, Q); g.fillRect((l + D - a - n) * Q, (t + j) * Q, n * Q, Q); }
  }
}
// rows is an array of strings; '#' uses colour c, other characters look up a colour in pal.
function sprite(rows, x, y, c, size = Q, pal = {}) {
  const l = snap(x - rows[0].length * size / 2), t = snap(y - rows.length * size / 2);
  rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const f = row[i] === '#' ? c : pal[row[i]]; if (f) { g.fillStyle = f; g.fillRect(l + i * size, t + j * size, size, size); } } });
}
function label(s, x, y, c = '#fff', font = 'bold 13px system-ui', align = 'center') { g.font = font; g.textAlign = align; g.fillStyle = c; g.fillText(s, x, y); }
function tag(s, x, y, c = '#fff') { g.font = 'bold 12px system-ui'; const w = g.measureText(s).width + 10; box(x - w / 2, y - 12, w, 17, 'rgba(8,10,14,.8)'); label(s, x, y, c, g.font); }

// Upgrades: {name, desc(), base, grow, max}
const cost = u => Math.ceil(u.base * u.grow ** u.lvl);
function makeShop(list, el) { for (const u of list) { u.lvl = 0; u.btn = document.createElement('button'); u.btn.onclick = () => buy(u); el.append(u.btn); } }
function drawShop(list, unit) {
  for (const u of list) {
    const full = u.lvl >= u.max;
    put(u.btn, `<b><span>${u.name} ${u.lvl || ''}</span><span>${full ? 'MAX' : unit + fmt(cost(u))}</span></b><small>${u.desc()}</small>`);
    u.btn.disabled = full || money < cost(u);
  }
}
function buy(u) { const c = cost(u); if (u.lvl >= u.max || money < c) return false; money -= c; u.lvl++; u.onbuy && u.onbuy(); return true; }

// Two players on one keyboard. Player 2 is a helper until one of its keys is pressed.
const keys = {}, PADS = [{ l: 'KeyA', r: 'KeyD', u: 'KeyW', d: 'KeyS', a: 'KeyE', s: 'KeyQ' }, { l: 'ArrowLeft', r: 'ArrowRight', u: 'ArrowUp', d: 'ArrowDown', a: 'Enter', s: 'Slash' }];
function twoPlayers(P, press) {
  addEventListener('keydown', e => {
    const i = PADS.findIndex(k => Object.values(k).includes(e.code)); if (i < 0 || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'BUTTON' && e.code === 'Enter') return;
    e.preventDefault(); if (P[i].ai) P[i].ai = P[i].help = false; if (e.repeat) return; keys[e.code] = 1;
    press(P[i], e.code === PADS[i].a ? 'a' : e.code === PADS[i].s ? 's' : '');
  });
  addEventListener('keyup', e => keys[e.code] = 0); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
}

let last = performance.now();
function loop(t) { const dt = Math.max(0, Math.min(.05, (t - last) / 1000)); last = t; step(dt); g.setTransform(K, 0, 0, K, 0, 0); draw(); requestAnimationFrame(loop); }
