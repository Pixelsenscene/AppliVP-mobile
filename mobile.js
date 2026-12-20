/* VP – coque iPhone / iPad (portrait). Remplace la mise en page « bureau » (fenêtres libres, mosaïques, vues enregistrées) par une disposition fixe :

     ┌───────────────────────────────────────────────────────────────────────┐
     │            FENÊTRE PRINCIPALE (≈ 4/5) : vue 3D, ou vue 2D              │
     ├───────────────────────────────────────────────────────────────────────┤
     │ fenêtre inférieure : Données · Calculs · Réglages · Optique avancée · Choix VP │
     ├───────────────────────────────────────────────────────────────────────┤
     │ barre du bas (fixe) : Menu · 3D · 2D · Réglages · Données et calculs · V │
     └───────────────────────────────────────────────────────────────────────┘

   « Réglages » et « Données et calculs » sont des fenêtres à part entière, chargées depuis la barre du bas (rien ne se déploie sur les côtés) ; la croix de leur
   barre de titre, ou le bouton 3D / 2D, revient au graphique. Glisser le doigt d'un bouton de la barre à l'autre les active.
   Rien ne se redimensionne ni ne se déplace : tout est donné tel quel.
   Le module ne calcule rien : il range les éléments d'index.html (déplacés dans le DOM, jamais recréés), recopie les indicateurs, les favoris et les réglages de position dans la
   fenêtre inférieure et la fenêtre Données et calculs (événements vp:render et vp:sim d'app.js), et pilote les règles d'affichage de view3d.js (View3D.show).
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
   Coque : fenêtres, fenêtre inférieure, menus
   ====================================================================== */
let page = 'calc', lastGfx = '3d', v2 = store.v2 || 'face', held = false;
const app = () => root.VPApp;

/* ---------- menu (feuille de 4 boutons) ---------- */
function closeMenu() { $('menuSheet').hidden = true; $('mMenuBtn').classList.remove('act'); $('mMenuBtn').setAttribute('aria-expanded', 'false'); }
function toggleMenu() {
  const show = $('menuSheet').hidden;
  $('menuSheet').hidden = !show; $('mMenuBtn').classList.toggle('act', show); $('mMenuBtn').setAttribute('aria-expanded', String(show));
}

/* barre du bas : un appui active le bouton ; glisser le doigt sur un autre bouton l'active à son tour (le clic qui suit un geste est avalé) */
function buildNav() {
  const nav = $('nav'); let down = false, cur = null, lastPtr = 0;
  const btnAt = (x, y) => { const e = document.elementFromPoint(x, y), b = e && e.closest('#nav button'); return b || null; };
  const fire = b => {
    const k = b.dataset.p;
    if (k && k !== '3d' && k !== 'calc' && page === k) { app().navTo(lastGfx); return; }      // Réglages / Données et calculs déjà chargés : un nouvel appui ramène au graphique
    b.click();
  };
  nav.addEventListener('pointerdown', e => { if (!e.isPrimary) return; const b = btnAt(e.clientX, e.clientY); if (!b) return; down = true; lastPtr = Date.now(); cur = b; fire(b); });
  nav.addEventListener('pointermove', e => { if (!down) return; lastPtr = Date.now(); const b = btnAt(e.clientX, e.clientY); if (b && b !== cur) { cur = b; fire(b); } });
  ['pointerup', 'pointercancel'].forEach(t => nav.addEventListener(t, () => { down = false; cur = null; lastPtr = Date.now(); }));
  nav.addEventListener('click', e => { if (e.isTrusted && Date.now() - lastPtr < 800) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);      // le clic « réel » est déjà pris en compte à l'appui
  nav.addEventListener('contextmenu', e => e.preventDefault());
}

function buildShell() {
  document.addEventListener('click', e => {
    if (!e.target.closest('#menuSheet, #mMenuBtn')) closeMenu();
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  buildNav();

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

  /* fenêtre inférieure : onglets des cinq pages (le défilement latéral les suit) */
  const tr = $('bandTrack'), dots = $('bandDots'), NAMES = ['Données', 'Calculs', 'Réglages', 'Optique avancée', 'Choix VP'];
  dots.innerHTML = NAMES.map((n, i) => `<button type="button" data-i="${i}"${i === 0 ? ' class="on"' : ''}>${n}</button>`).join('');
  dots.onclick = e => { const b = e.target.closest('[data-i]'); if (b) tr.scrollTo({ left: tr.clientWidth * +b.dataset.i, behavior: 'smooth' }); };
  let rafB = 0;
  tr.addEventListener('scroll', () => { cancelAnimationFrame(rafB); rafB = requestAnimationFrame(() => { const i = Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)); qa('button', dots).forEach((b, k) => b.classList.toggle('on', k === i)); store.bp = i; const ob = dots.children[i]; if (ob) dots.scrollTo({ left: ob.offsetLeft - (dots.clientWidth - ob.offsetWidth) / 2, behavior: 'smooth' }); }); }, { passive: true });
  if (store.bp) requestAnimationFrame(() => { tr.scrollLeft = tr.clientWidth * store.bp; });

  /* fenêtre Données et calculs : données / calculs / les deux */
  $('dlSeg').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; setLeft(b.dataset.s); };
  setLeft(store.dl || 'both');
  /* fenêtre Réglages : tous les réglages ou un seul bloc */
  $('drSeg').onclick = e => {      // sélection multiple : chaque bloc se coche / décoche ; « Tous » les sélectionne tous
    const b = e.target.closest('[data-s]'); if (!b) return;
    const k = b.dataset.s, cur = new Set(selRight());
    if (k === 'all') RBLOCKS.forEach(x => cur.add(x)); else if (cur.has(k)) cur.delete(k); else cur.add(k);
    setRight([...cur]);
  };
  setRight(selRight());

  /* pages hors graphique (Vidéo-projecteurs, Écrans, Préférences) : une barre de titre avec la croix de retour */
  const bar = mk('pgBar'); bar.id = 'pgBar'; bar.innerHTML = '<b id="pgTitle"></b><button type="button" id="pgBack" aria-label="Retour au graphique"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
  bar.querySelector('#pgBack').onclick = () => app().navTo(lastGfx); main.prepend(bar);

  /* appui sur la zone 2D : les vues */
  buildPager();
}

function applyBand() {
  const on = store.band !== false;
  document.body.classList.toggle('noBand', !on);
  const b = $('mBandBtn'); b.classList.toggle('act', on); b.setAttribute('aria-pressed', String(on)); b.classList.toggle('up', !on);      // flèche vers le bas : la fenêtre est ouverte ; vers le haut : elle va se déployer
  b.setAttribute('aria-label', on ? 'Replier la fenêtre inférieure' : 'Déployer la fenêtre inférieure');
  relayout();
}
function setLeft(s) { store.dl = s; save(); $('p-data').dataset.show = s; qa('#dlSeg button').forEach(b => b.classList.toggle('on', b.dataset.s === s)); }
const RBLOCKS = ['vp', 'ecran', 'pos', 'zoom', 'adv'];      // Projecteur, Écran, Position VP, Optique, Optique avancée
function selRight() {      // blocs affichés dans la fenêtre Réglages (mémorisés) ; ancien format : un seul nom, ou « all »
  const d = store.dr; if (Array.isArray(d)) return d.filter(x => RBLOCKS.includes(x));
  return RBLOCKS.includes(d) ? [d] : RBLOCKS.slice();
}
function setRight(list) {
  const sel = RBLOCKS.filter(k => list.includes(k)); store.dr = sel; save();
  $('params').dataset.sel = sel.join(' ');
  qa('#drSeg button').forEach(b => { const on = b.dataset.s === 'all' ? sel.length === RBLOCKS.length : sel.includes(b.dataset.s); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  $('drBody').scrollTop = 0;
}

/* ---------- navigation (événement vp:nav d'app.js) ---------- */
document.addEventListener('vp:nav', e => {
  dom();
  const { key } = e.detail, gfx = key === '3d' || key === 'calc';
  page = gfx ? 'calc' : key; if (gfx) lastGfx = key;
  document.body.dataset.page = page;
  document.body.classList.toggle('pgOther', !gfx);
  { const t = $('pgTitle'); if (t) t.textContent = { vp: 'Vidéo-projecteurs', ecran: 'Écrans', set: 'Préférences', reg: 'Réglages', data: 'Données et calculs' }[key] || ''; }
  qa('#nav [data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === key));
  closeMenu(); $('mMenuBtn').classList.toggle('act', ['vp', 'ecran', 'set'].includes(key));      // Menu allumé tant qu'une de ses pages est chargée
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
   2D : les trois vues (face, côté, dessus), une seule à la fois, choisie par les boutons Face / Côté / Dessus (pas de balayage)
   ====================================================================== */
const V2 = ['face', 'side', 'top'];
function buildPager() {
  $('v2bar').onclick = e => { const b = e.target.closest('[data-v]'); if (b) setV2(b.dataset.v); };
  setV2(v2, 0, true);
}
function setV2(v, dir = 0, init) {      // seuls les trois boutons Face / Côté / Dessus changent de vue (pas de balayage : on risquerait de déplacer le VP par mégarde)
  if (!V2.includes(v)) v = 'face';      // une seule vue à la fois (face, côté ou dessus)
  v2 = v; store.v2 = v; save();
  vizEl.dataset.v = v; vizEl.dataset.dir = dir > 0 ? 'l' : dir < 0 ? 'r' : '';
  qa('#v2bar button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (!init) { vizEl.classList.remove('slide'); void vizEl.offsetWidth; if (dir) vizEl.classList.add('slide'); relayout(); }
}

/* ======================================================================
   Affichage (barre d'icônes en bas de la fenêtre principale) : verrous · faisceau · coordonnées du VP
   ====================================================================== */
const VIEWS = ['3d', 'face', 'side', 'top'];
const showV = () => root.View3D && root.View3D.show;
function setAll(k, on) { const sh = showV(); if (!sh) return; for (const w of VIEWS) if (k in (sh.defs()[w] || {})) sh.set(w, k, on); }
function buildOptions() {
  const lk = $('oLock'); let t = 0;
  lk.addEventListener('pointerdown', e => {
    held = false; clearTimeout(t);
    t = setTimeout(() => {
      held = true; app().openLockPanel();
      const eat = ev => { ev.stopPropagation(); ev.preventDefault(); };      // le relâchement qui suit l'appui long ne doit pas fermer aussitôt la fenêtre (clic sur son fond)
      document.addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => document.removeEventListener('click', eat, true), 1500);
    }, 600);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => lk.addEventListener(n, () => clearTimeout(t)));
  lk.addEventListener('contextmenu', e => e.preventDefault());
  lk.onclick = () => { if (held) { held = false; return; } store.lk = !store.lk; save(); syncOptions(); };
  $('oBeam').onclick = () => { const sh = showV(); setAll('beam', !sh.get('3d', 'beam')); syncOptions(); };      // faisceau : vue 3D, vue de côté et vue de dessus (la vue de face montre toujours pixels utiles / perdus)
  { const sh = showV(); if (sh) for (const w of ['3d', 'face']) if (!sh.get(w, 'adv')) sh.set(w, 'adv', true); }      // les boutons d'optique avancée vivent désormais dans leur page : la poignée du faisceau reste disponible dans la vue
  $('oEye').onclick = () => { const sh = showV(); setAll('pos', !sh.get('face', 'pos')); syncOptions(); };
  /* π : calculs en surbrillance. Activé = « Calcul config » coché sur toutes les vues (la valeur choisie s'écrit dans le graphique) ; on déploie la fenêtre inférieure sur la page Calculs. Réappui : désactivé. */
  $('oPi').onclick = () => {
    const sh = showV(), a = app(), on = sh.get('3d', 'calc') && a.simHl() != null;
    setAll('calc', !on);
    if (!on) { store.band = true; save(); applyBand(); const tr = $('bandTrack'); tr.scrollTo({ left: tr.clientWidth * 1, behavior: 'smooth' }); }
    syncOptions();
  };
  /* languette de gauche : rétracte (ou déploie) la ligne des cinq boutons d'affichage */
  const applyAff = () => { const off = !!store.aff; $('affBar').classList.toggle('off', off); const t = $('affTab'); t.setAttribute('aria-expanded', String(!off)); t.setAttribute('aria-label', off ? 'Déployer les boutons d\u2019affichage' : 'Rétracter les boutons d\u2019affichage'); };
  $('affTab').onclick = () => { store.aff = !store.aff; save(); applyAff(); };
  applyAff();
}
function syncOptions() {
  const a = app(), sh = showV(); if (!a || !sh) return;
  const set = (id, on) => { const b = $(id); if (!b) return; b.classList.toggle('act', !!on); b.setAttribute('aria-pressed', String(!!on)); };
  set('oBeam', sh.get('3d', 'beam')); set('oPi', sh.get('3d', 'calc') && a.simHl() != null); set('oEye', sh.get('face', 'pos')); set('oLock', store.lk);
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
  const box = $('mBand');      // curseurs de position (page Réglages) et choix du VP (page Choix VP)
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
  { const i = $('mInfo'), t = $('vpinfo') ? $('vpinfo').textContent : ''; if (i && i.textContent !== t) i.textContent = t; }      // ratio, format, résolution, luminosité du VP choisi
  qa('#bpVp .mvp').forEach(e => e.classList.toggle('locked', !!L.vp));
  const vl = $('bpVp').querySelector('.mvLk'); vl.innerHTML = L.vp ? ICON_L : ICON_U; vl.classList.toggle('on', !!L.vp);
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
