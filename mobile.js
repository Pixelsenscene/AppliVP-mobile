/* VP – coque iPhone / iPad (portrait). Remplace la mise en page « bureau » (fenêtres libres, mosaïques, vues enregistrées) par une disposition fixe :

     ┌────────────── barre d'options (volet du haut, rétracté) ──────────────┐
     │ volet gauche : données et calculs      volet droit : réglages complets │
     │            FENÊTRE PRINCIPALE (≈ 4/5) : vue 3D, ou vues 2D             │
     ├───────────────────────────────────────────────────────────────────────┤
     │ bandeau secondaire : 3 pages qui défilent  (données · calculs · réglages VP) │
     ├───────────────────────────────────────────────────────────────────────┤
     │ menus : 3D · 2D · Menu · bandeau                                       │
     └───────────────────────────────────────────────────────────────────────┘

   Un seul volet est ouvert à la fois. Rien ne se redimensionne ni ne se déplace : tout est donné tel quel.
   Le module ne calcule rien : il range les éléments d'index.html (déplacés dans le DOM, jamais recréés), recopie les indicateurs, les favoris et les réglages de position dans le
   bandeau et le volet de gauche (événements vp:render et vp:sim d'app.js), et pilote les règles d'affichage de view3d.js (View3D.show).
   Il expose aussi, sous le nom Layout3D, la petite interface que view3d.js et app.js attendent de l'ancienne mise en page. */
(function (root) {
'use strict';

const $ = id => document.getElementById(id);
const qa = (s, r = document) => [...r.querySelectorAll(s)];
const mk = (cls, tag = 'div') => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const store = (() => { try { return JSON.parse(localStorage.getItem('m.vpm') || '{}'); } catch (_) { return {}; } })();
const save = () => { try { localStorage.setItem('m.vpm', JSON.stringify(store)); } catch (_) { /* stockage indisponible */ } };
const relayout = () => requestAnimationFrame(() => requestAnimationFrame(() => dispatchEvent(new Event('resize'))));

let calc, main, stage, colOut, vizEl, on3d = false, cb = null;
const dom = () => { if (calc) return; calc = $('p-calc'); main = $('mMain'); stage = $('stage3d'); colOut = calc.querySelector('.col.out'); vizEl = $('viz'); };

/* ======================================================================
   Interface attendue par view3d.js et app.js (ancienne mise en page)
   ====================================================================== */
const KP = ['util', 'perdus', 'couvert', 'ratio', 'lux', 'forme'];
const Layout3D = {
  init(c) { cb = c; dom(); },
  enter() { dom(); if (on3d) return; on3d = true; calc.classList.add('m3d', 'm3n'); main.classList.add('m3d', 'm3n'); stage.append(colOut); calc.insertBefore(stage, calc.firstChild); document.body.classList.add('is3d'); document.body.classList.remove('is2d'); syncMode(); },
  leave() { dom(); if (!on3d) return; on3d = false; calc.insertBefore(colOut, $('v2bar')); calc.classList.remove('m3d', 'm3n'); main.classList.remove('m3d', 'm3n'); document.body.classList.remove('is3d'); document.body.classList.add('is2d'); syncMode(); },
  vars() {}, kick() {}, setMode() {}, simSwitch() {}, setBand() {}, snapshot() { return null; }, restore() {},
  kpi: { list: () => KP.slice(), get: () => true, set() {} },
  bandOpen: true, mode: 'normal', active: null,
  bigView: () => null, floatParams() {}, scrollInset: () => 0, setActive() {},
};
root.Layout3D = Layout3D;

/* ======================================================================
   Coque : volets, bandeau, menus
   ====================================================================== */
let page = 'calc', lastGfx = '3d', openD = null, v2 = store.v2 || 'face', held = false;
const app = () => root.VPApp;

/* ---------- volets rétractés (un seul ouvert à la fois) ---------- */
function setDrawer(name) {
  if (name === openD) name = null;
  openD = name;
  qa('.drawer').forEach(d => d.classList.toggle('open', d.dataset.d === name));
  $('dScrim').hidden = !name; document.body.dataset.drawer = name || '';
  if (name) closeMenu();
  if (name === 'right') revealRight();
}
function closeDrawer() { if (openD) setDrawer(openD); }
function openMenuState() { return !$('menuSheet').hidden; }
function closeMenu() { $('menuSheet').hidden = true; $('mMenuBtn').classList.remove('on'); $('mMenuBtn').setAttribute('aria-expanded', 'false'); }
function toggleMenu() {
  const show = $('menuSheet').hidden;
  closeDrawer();
  $('menuSheet').hidden = !show; $('mMenuBtn').classList.toggle('on', show); $('mMenuBtn').setAttribute('aria-expanded', String(show));
}

/* glisser vers le bord = refermer ; glisser depuis un bord de la fenêtre principale = ouvrir le volet (le bord gauche peut aussi servir au retour de Safari : les onglets restent le geste sûr) */
function swipe(el, accept, onSwipe) {
  let p0 = null;      // écoute en phase de capture : la scène 3D garde le pointeur pour elle (caméra, VP), le balayage depuis le bord doit tout de même être vu
  el.addEventListener('pointerdown', e => { if (e.isPrimary && accept(e)) p0 = { x: e.clientX, y: e.clientY, id: e.pointerId }; }, true);
  el.addEventListener('pointermove', e => {
    if (!p0 || e.pointerId !== p0.id) return;
    const dx = e.clientX - p0.x, dy = e.clientY - p0.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 44) return;
    const horiz = Math.abs(dx) > Math.abs(dy) * 1.4, vert = Math.abs(dy) > Math.abs(dx) * 1.4;
    if (!horiz && !vert) return;
    const d = horiz ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); p0 = null; onSwipe(d);
  }, true);
  ['pointerup', 'pointercancel'].forEach(t => el.addEventListener(t, () => { p0 = null; }, true));
}

function buildShell() {
  document.addEventListener('click', e => {
    const t = e.target.closest('.dTab'); if (t) { setDrawer(t.dataset.open); return; }
    if (e.target.closest('#dScrim')) { closeDrawer(); return; }
    if (!e.target.closest('#menuSheet, #mMenuBtn')) closeMenu();
  });
  swipe($('mMain'), e => { if (openD || page !== 'calc') return false; const r = $('mMain').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return x < 16 || x > r.width - 16 || y < 16; },
    d => { const e = lastEdge; if (d === 'right' && e === 'l') setDrawer('left'); else if (d === 'left' && e === 'r') setDrawer('right'); else if (d === 'down' && e === 't') setDrawer('top'); });
  let lastEdge = null;
  $('mMain').addEventListener('pointerdown', e => { const r = $('mMain').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; lastEdge = x < 16 ? 'l' : x > r.width - 16 ? 'r' : y < 16 ? 't' : null; }, true);
  /* l'onglet de chaque volet suit aussi le doigt : vers l'intérieur = ouvrir, vers le bord = refermer */
  const IN = { left: 'right', right: 'left', top: 'down' };
  qa('.dTab').forEach(t => swipe(t, () => true, d => { const n = t.dataset.open; if (d === IN[n]) { if (openD !== n) setDrawer(n); } else if (openD === n) setDrawer(n); }));
  addEventListener('keydown', e => { if (e.key === 'Escape') { closeDrawer(); closeMenu(); } });

  /* menu du bas */
  $('mMenuBtn').onclick = toggleMenu;
  $('menuSheet').onclick = e => {
    const b = e.target.closest('[data-go]'); if (!b) return; closeMenu();
    const g = b.dataset.go;
    if (g === 'calculs') {
      if (page !== 'calc') app().navTo(lastGfx);
      setTimeout(() => { if (!$('details').classList.contains('open')) $('detBtn').click(); }, 30);
    } else app().navTo(g);
  };
  $('mBandBtn').onclick = () => { store.band = store.band === false ? true : false; save(); applyBand(); };
  applyBand();

  /* bandeau : onglets des trois pages (le défilement latéral les suit) */
  const tr = $('bandTrack'), dots = $('bandDots'), NAMES = ['Données', 'Calculs', 'Réglages'];
  dots.innerHTML = NAMES.map((n, i) => `<button type="button" data-i="${i}"${i === 0 ? ' class="on"' : ''}>${n}</button>`).join('');
  dots.onclick = e => { const b = e.target.closest('[data-i]'); if (b) tr.scrollTo({ left: tr.clientWidth * +b.dataset.i, behavior: 'smooth' }); };
  let rafB = 0;
  tr.addEventListener('scroll', () => { cancelAnimationFrame(rafB); rafB = requestAnimationFrame(() => { const i = Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)); qa('button', dots).forEach((b, k) => b.classList.toggle('on', k === i)); store.bp = i; }); }, { passive: true });
  if (store.bp) requestAnimationFrame(() => { tr.scrollLeft = tr.clientWidth * store.bp; });

  /* volet gauche : données / calculs / les deux */
  $('dlSeg').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; setLeft(b.dataset.s); };
  setLeft(store.dl || 'both');
  /* volet droit : tous les réglages ou un seul bloc */
  $('drSeg').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; setRight(b.dataset.s); };
  setRight(store.dr || 'all');

  /* pages hors graphique (Vidéo-projecteurs, Écrans, Préférences) : une barre de titre avec la croix de retour */
  const bar = mk('pgBar'); bar.id = 'pgBar'; bar.innerHTML = '<b id="pgTitle"></b><button type="button" id="pgBack" aria-label="Retour au graphique"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
  bar.querySelector('#pgBack').onclick = () => app().navTo(lastGfx); main.prepend(bar);

  /* appui sur la zone 2D : les vues */
  buildPager();
}
let lastEdgeDummy;

function applyBand() {
  const on = store.band !== false;
  document.body.classList.toggle('noBand', !on);
  const b = $('mBandBtn'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
  relayout();
}
function setLeft(s) { store.dl = s; save(); $('dLeft').dataset.show = s; qa('#dlSeg button').forEach(b => b.classList.toggle('on', b.dataset.s === s)); }
function setRight(s) {
  store.dr = s; save(); $('params').dataset.sel = s; qa('#drSeg button').forEach(b => b.classList.toggle('on', b.dataset.s === s));
  $('drBody').scrollTop = 0;
}
function revealRight() { const on = $('drSeg').querySelector('.on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' }); }

/* ---------- navigation (événement vp:nav d'app.js) ---------- */
document.addEventListener('vp:nav', e => {
  dom();
  const { key } = e.detail, gfx = key === '3d' || key === 'calc';
  page = gfx ? 'calc' : key; if (gfx) lastGfx = key;
  document.body.dataset.page = page;
  document.body.classList.toggle('pgOther', !gfx);
  { const t = $('pgTitle'); if (t) t.textContent = { vp: 'Vidéo-projecteurs', ecran: 'Écrans', set: 'Préférences' }[key] || ''; }
  qa('#nav [data-p]').forEach(b => b.classList.toggle('on', gfx && b.dataset.p === key));
  closeDrawer(); closeMenu();
  syncMode();
});
function syncMode() {
  dom();
  const is2d = page === 'calc' && !on3d;
  $('v2bar').hidden = !is2d;
  document.body.classList.toggle('is2d', is2d); document.body.classList.toggle('is3d', page === 'calc' && on3d);
  syncOptions();
  relayout();
}

/* ======================================================================
   2D : les trois vues (face, côté, dessus), une seule à la fois ; balayer pour passer à la suivante
   ====================================================================== */
const V2 = ['face', 'side', 'top'];
function buildPager() {
  $('v2bar').onclick = e => { const b = e.target.closest('[data-v]'); if (b) setV2(b.dataset.v); };
  /* balayage horizontal sur les vues (un glisser sur une poignée, une icône ou un bouton n'en est pas un) */
  let p0 = null;
  vizEl.addEventListener('pointerdown', e => { p0 = e.isPrimary && !e.target.closest('.handle, .vpHandle, .beamHandle, button, .dragSel, .dispSel, .refSel, .hud, .faceRef') ? { x: e.clientX, y: e.clientY } : null; }, true);
  vizEl.addEventListener('pointermove', e => {
    if (!p0 || document.body.classList.contains('dragging')) return;
    const dx = e.clientX - p0.x, dy = e.clientY - p0.y;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) { const d = dx < 0 ? 1 : -1; p0 = null; setV2(V2[(V2.indexOf(v2) + d + V2.length) % V2.length], d); }
  }, true);
  ['pointerup', 'pointercancel'].forEach(t => vizEl.addEventListener(t, () => { p0 = null; }, true));
  setV2(v2, 0, true);
}
function setV2(v, dir = 0, init) {
  if (!V2.includes(v)) v = 'face';      // une seule vue à la fois (face, côté ou dessus)
  v2 = v; store.v2 = v; save();
  vizEl.dataset.v = v; vizEl.dataset.dir = dir > 0 ? 'l' : dir < 0 ? 'r' : '';
  qa('#v2bar button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (!init) { vizEl.classList.remove('slide'); void vizEl.offsetWidth; if (dir) vizEl.classList.add('slide'); relayout(); }
}

/* ======================================================================
   Barre d'options (volet du haut) : cadenas · optique avancée · œil · Ω
   ====================================================================== */
const VIEWS = ['3d', 'face', 'side', 'top'];
const showV = () => root.View3D && root.View3D.show;
function setAll(k, on) { const sh = showV(); if (!sh) return; for (const w of VIEWS) if (k in (sh.defs()[w] || {})) sh.set(w, k, on); }
const advView = () => on3d ? '3d' : 'face';
function buildOptions() {
  const lk = $('oLock'); let t = 0;
  lk.addEventListener('pointerdown', e => { held = false; clearTimeout(t); t = setTimeout(() => { held = true; app().openLockPanel(); }, 600); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => lk.addEventListener(n, () => clearTimeout(t)));
  lk.addEventListener('contextmenu', e => e.preventDefault());
  lk.onclick = () => { if (held) { held = false; return; } store.lk = !store.lk; save(); syncOptions(); closeDrawer(); };
  $('oAdv').onclick = () => { const sh = showV(), w = advView(); sh.set(w, 'adv', !sh.get(w, 'adv')); syncOptions(); };
  $('oEye').onclick = () => { const sh = showV(); setAll('pos', !sh.get('face', 'pos')); syncOptions(); };
  $('oOmega').onclick = () => {
    const a = app();
    if (a.simHl() != null) a.calcOff();
    else if (!a.favCount()) { toast('Aucun calcul sélectionné : Menu › Calculs'); return; }
    else a.calcOn();
    syncOptions();
  };
}
function syncOptions() {
  const a = app(), sh = showV(); if (!a || !sh) return;
  const set = (id, on) => { const b = $(id); if (!b) return; b.classList.toggle('on', !!on); b.setAttribute('aria-pressed', String(!!on)); };
  set('oAdv', sh.get(advView(), 'adv')); set('oEye', sh.get('face', 'pos')); set('oOmega', a.simHl() != null); set('oLock', store.lk);
  document.body.classList.toggle('lkShow', !!store.lk);
  const n = a.lockedItems().length; $('oLock').classList.toggle('has', n > 0);
  paintLockList();
}
let toastT = 0, toastEl = null;
function toast(t) {
  if (!toastEl) { toastEl = mk('m3toast'); document.body.append(toastEl); }
  toastEl.textContent = t; toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2400);
}
/* cadenas, appui simple : les valeurs et paramètres cadenassés s'affichent (puces violettes sur la vue) et se colorent en violet partout */
function paintLockList() {
  const el = $('lkList'); if (!el) return;
  const items = store.lk && app() ? app().lockedItems() : [];
  const html = items.map(i => `<span class="lkChip"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>${esc(i.label)} <b>${i.value}</b></span>`).join('');
  el.hidden = !items.length; if (el._h !== html) { el._h = html; el.innerHTML = html; }
}

/* ======================================================================
   Bandeau et volet de gauche : recopies (indicateurs, favoris) et réglages de position
   ====================================================================== */
let lastK = null, lastS = null;
function mirrorKpis() {
  const h = $('kpis').innerHTML; if (h === lastK) return; lastK = h;
  qa('.mKpis').forEach(e => { e.innerHTML = h || '<p class="mEmpty">Calcul impossible avec ces réglages</p>'; });
}
function mirrorSim() {
  const g = $('simVals').querySelector(':scope > .simGrn'), h = g ? g.innerHTML : '';
  const out = h || '<p class="mEmpty">Aucun calcul sélectionné.<br>Menu › Calculs : cocher des lignes de calcul pour les retrouver ici.</p>';
  if (out === lastS) return; lastS = out;
  qa('.mSim').forEach(e => { e.innerHTML = out; e.classList.toggle('empty', !h); });
  const a = app(); if (a) { const hl = a.simHl(); qa('.mSim .simItem').forEach(x => x.classList.toggle('simSel', x.dataset.k === hl)); }
  syncOptions();
}
document.addEventListener('vp:sim', () => { if (root.VPApp) mirrorSim(); });

/* réglages de position du VP (y, x, z) et choix du projecteur : curseurs propres au bandeau (le volet de droite garde les curseurs d'origine, tous deux restent à jour) */
const POS = [['y', 'Recul', 'y'], ['x', 'Centrage', 'x'], ['z', 'Hauteur', 'z']];
const ICON_L = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const ICON_U = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.6-1.7"/></svg>';
const magnet = (k, v) => k === 'z' ? (Math.abs(v) <= .08 ? 0 : v) : k === 'x' ? (Math.abs(v) <= .1 ? 0 : v) : v;
function buildSet() {
  const a = app(), P = a.PARAMS;
  $('mPos').innerHTML = POS.map(([k, lab, sym]) => `<div class="mrow" data-mk="${k}"><button type="button" class="mlk" data-lk="${k}" aria-label="Verrouiller ${lab}"></button><label>${lab} <i>${sym}</i></label>`
    + `<button type="button" class="msq" data-s="${k}" data-d="-1" aria-label="Moins">−</button><input type="range" min="${P[k].min}" max="${P[k].max}" step="${P[k].step}" data-k="${k}"><button type="button" class="msq" data-s="${k}" data-d="1" aria-label="Plus">+</button>`
    + `<input class="mval" type="text" data-k="${k}" inputmode="${k === 'x' ? 'text' : 'decimal'}" autocomplete="off" autocapitalize="off" spellcheck="false"></div>`).join('');
  const box = $('bpSet');
  box.addEventListener('input', e => { const i = e.target.closest('input[type=range][data-k]'); if (i) a.setParam(i.dataset.k, magnet(i.dataset.k, +i.value)); });
  box.addEventListener('click', e => {
    const s = e.target.closest('[data-s]'), l = e.target.closest('[data-lk]'), v = e.target.closest('[data-vp]');
    if (s) { const k = s.dataset.s; a.setParam(k, a.S[k] + (+s.dataset.d) * P[k].step); }
    else if (l) { a.locks[l.dataset.lk] = !a.locks[l.dataset.lk]; a.render(); }
    else if (v) { const n = a.vpNames(), i = n.indexOf(a.S.vp); a.setVP(n[(i + (+v.dataset.vp) + n.length) % n.length]); }
  });
  $('mVpSel').onchange = e => a.setVP(e.target.value);
  box.querySelectorAll('.mval').forEach(inp => {
    const k = inp.dataset.k;
    inp.onfocus = () => { if (a.locks[k]) { inp.blur(); return; } inp.value = a.fm(a.S[k], 2); setTimeout(() => inp.select(), 0); };
    inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.dataset.cancel = 1; inp.blur(); } };
    inp.onblur = () => {
      const cancel = inp.dataset.cancel; delete inp.dataset.cancel;
      const v = parseFloat(inp.value.replace(/\s/g, '').replace(',', '.').replace('−', '-'));
      if (!cancel && isFinite(v)) a.setParam(k, v); else a.render();
    };
  });
}
function syncSet() {
  const a = app(), S = a.S, L = a.locks;
  const sel = $('mVpSel'), names = a.vpNames();
  if (sel._n !== names.join('|')) { sel._n = names.join('|'); sel.innerHTML = names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join(''); }
  if (sel.value !== S.vp) sel.value = S.vp;
  sel.disabled = !!L.vp;
  qa('#bpSet .mvp').forEach(e => e.classList.toggle('locked', !!L.vp));
  const vl = $('bpSet').querySelector('.mvLk'); vl.innerHTML = L.vp ? ICON_L : ICON_U; vl.classList.toggle('on', !!L.vp);
  for (const [k] of POS) {
    const row = $('bpSet').querySelector(`.mrow[data-mk="${k}"]`); if (!row) continue;
    const r = row.querySelector('input[type=range]'); if (+r.value !== S[k] && !row.classList.contains('drag')) r.value = S[k];
    const v = row.querySelector('.mval'); if (document.activeElement !== v) v.value = a.fm(S[k]) + ' m';
    row.classList.toggle('locked', !!L[k]); r.disabled = !!L[k];
    const b = row.querySelector('.mlk'); b.innerHTML = L[k] ? ICON_L : ICON_U; b.classList.toggle('on', !!L[k]);
  }
}
document.addEventListener('vp:render', () => { if (!root.VPApp) return; mirrorKpis(); syncSet(); syncOptions(); });

/* ======================================================================
   Préférences › Mise à jour : forcer le rechargement de l'application
   Le navigateur (Safari surtout) garde les fichiers en cache : on les redemande un à un en ignorant le cache, on vide les caches d'application éventuels, puis on recharge.
   Les données (parc, écrans, configurations, préférences) ne sont pas touchées.
   ====================================================================== */
const verOf = t => { const m = /VP_APP_VERSION\s*=\s*'([^']*)'/.exec(t || ''); return m ? m[1] : null; };
async function latestVersion() {
  try { const r = await fetch('version.js?_=' + Date.now(), { cache: 'no-store' }); return r.ok ? verOf(await r.text()) : null; } catch (_) { return null; }
}
function buildUpdate() {
  const box = $('updateBox'); if (!box) return;
  box.innerHTML = '<h3>Mise à jour</h3><p class="sub subS" id="updNote"></p><button type="button" class="hbtn" id="updBtn">Forcer la mise à jour</button>'
    + '<p class="sub subS">Recharge l\u2019application avec les derniers fichiers publiés. Vos projecteurs, écrans et configurations sont conservés.</p>';
  const note = $('updNote'), btn = $('updBtn'), cur = root.VP_APP_VERSION || '?';
  const check = async () => {
    note.textContent = 'Version installée : ' + cur + ' — recherche d\u2019une mise à jour…';
    const v = await latestVersion();
    note.textContent = v == null ? 'Version installée : ' + cur + ' (impossible de joindre le serveur : hors connexion ?)'
      : v === cur ? 'Version installée : ' + cur + ' — vous avez la dernière version.' : 'Version installée : ' + cur + ' — la version ' + v + ' est disponible.';
  };
  btn.onclick = async () => {
    btn.disabled = true; note.textContent = 'Mise à jour en cours…';
    try {
      const urls = new Set([location.pathname, 'version.js', 'manifest.webmanifest']);
      qa('script[src], link[rel=stylesheet][href], link[rel=manifest][href]').forEach(e => urls.add(e.getAttribute('src') || e.getAttribute('href')));
      await Promise.all([...urls].map(u => fetch(u, { cache: 'reload' }).catch(() => null)));      // remplace les copies gardées par le navigateur
      if (root.caches && caches.keys) await Promise.all((await caches.keys()).map(k => caches.delete(k)));
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) await Promise.all((await navigator.serviceWorker.getRegistrations()).map(r => r.unregister()));
    } catch (_) { /* on recharge quand même */ }
    note.textContent = 'Rechargement…';
    location.replace(location.pathname + '?maj=' + Date.now());
  };
  document.addEventListener('vp:nav', e => { if (e.detail.key === 'set') check(); });
}

/* ======================================================================
   Démarrage (après app.js)
   ====================================================================== */
function start() {
  dom();
  const a = app(); if (!a) return;
  document.body.classList.add('is2d');
  buildShell(); buildOptions(); buildSet(); buildUpdate();
  /* Réglages : les blocs restent toujours déployés (plus de repli par appui sur le titre) */
  const par = $('params');
  par.addEventListener('click', e => { if (e.target.closest('.card > h2') && !e.target.closest('button')) { e.stopPropagation(); } }, true);
  const unfold = () => qa('#params .card.collapsed').forEach(c => c.classList.remove('collapsed'));
  new MutationObserver(unfold).observe(par, { subtree: true, attributes: true, attributeFilter: ['class'] }); unfold();
  new MutationObserver(() => document.body.classList.toggle('detOpen', $('details').classList.contains('open'))).observe($('details'), { attributes: true, attributeFilter: ['class'] });
  /* les calculs sont toujours actifs (plus d'interrupteur vert) */
  a.setSim(true);
  a.navTo('3d');
  mirrorKpis(); mirrorSim(); syncSet(); syncOptions();
  addEventListener('orientationchange', relayout);
  if (/[?&]maj=/.test(location.search)) history.replaceState(null, '', location.pathname);      // retour d'une mise à jour forcée : on retire le paramètre de l'adresse
}
document.addEventListener('DOMContentLoaded', start);
})(window);
