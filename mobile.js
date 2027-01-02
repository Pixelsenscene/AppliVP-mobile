/* VP – coque iPhone / iPad (portrait). Remplace la mise en page « bureau » (fenêtres libres, mosaïques, vues enregistrées) par une disposition fixe :

     ┌───────────────────────────────────────────────────────────────────────┐
     │            FENÊTRE PRINCIPALE (≈ 4/5) : vue 3D, ou vue 2D              │
     ├───────────────────────────────────────────────────────────────────────┤
     │ fenêtre inférieure : Données · Calculs · Réglages · Optique + · Choix VP │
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
let bandPin = -1;      // onglet de la fenêtre inférieure maintenu par un appui d'1 s (-1 = aucun)
let ev2 = true;      // œil en 2D : actif à chaque arrivée en 2D, puis il garde le choix de l'utilisateur tant qu'on reste en 2D (pas mémorisé)
const dom = () => { if (calc) return; calc = $('p-calc'); main = $('mMain'); stage = $('stage3d'); colOut = calc.querySelector('.col.out'); vizEl = $('viz'); };

/* ======================================================================
   Interface attendue par view3d.js et app.js (ancienne mise en page)
   ====================================================================== */
const KP = ['util', 'perdus', 'couvert', 'ratio', 'lux', 'forme'];
const Layout3D = {
  init(c) { cb = c; dom(); },
  enter() { dom(); if (on3d) return; on3d = true; calc.classList.add('m3d', 'm3n'); main.classList.add('m3d', 'm3n'); stage.append(colOut); calc.insertBefore(stage, calc.firstChild); document.body.classList.add('is3d'); document.body.classList.remove('is2d'); syncMode(); },
  leave() { dom(); if (!on3d) return; on3d = false; ev2 = true; calc.insertBefore(colOut, $('v2bar')); calc.classList.remove('m3d', 'm3n'); main.classList.remove('m3d', 'm3n'); document.body.classList.remove('is3d'); document.body.classList.add('is2d'); syncMode(); },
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
let bandH = 0;      // dernière hauteur connue de la fenêtre inférieure : la feuille Menu a la même (et la recouvre)
function toggleMenu() {
  const show = $('menuSheet').hidden, b = $('mBand');
  if (show && b && b.offsetHeight) bandH = b.offsetHeight;
  if (show && bandH) $('menuSheet').style.setProperty('--mh', bandH + 'px');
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
  buildPxFx();

  function goCalculs() {      // ouvre la fenêtre Calculs (page graphique + panneau vert)
    if (page !== 'calc') app().navTo(lastGfx);
    setTimeout(() => { if (!$('details').classList.contains('open')) $('detBtn').click(); }, 30);
  }
  window.vpGoCalculs = goCalculs;
  /* menu du bas */
  $('mMenuBtn').onclick = () => { resetRight(false); toggleMenu(); };      // le bouton Menu remet aussi l'affichage de la fenêtre Réglages par défaut
  $('menuSheet').onclick = e => {
    const b = e.target.closest('[data-go]'); if (!b) return; closeMenu();
    const g = b.dataset.go;
    if (g === 'calculs') goCalculs(); else app().navTo(g);
  };
  $('mBandBtn').onclick = () => { store.band = store.band === false ? true : false; save(); applyBand(); };
  applyBand();

  /* fenêtre inférieure : onglets des cinq pages (le défilement latéral les suit) */
  const tr = $('bandTrack'), dots = $('bandDots'), NAMES = ['Données', 'Calculs', 'Réglages', 'Optique +', 'Choix VP'];
  dots.innerHTML = NAMES.map((n, i) => `<button type="button" data-i="${i}"${i === 0 ? ' class="on"' : ''}>${n}</button>`).join('');
  /* appui d'1 s sur un onglet : la page est maintenue (la fenêtre ne bascule plus d'elle-même vers Réglages ou Optique +) ; un appui sur un autre onglet (ou un défilement à la main vers une autre page) lève le maintien */
  const setPin = i => { bandPin = i; qa('button', dots).forEach((b, k) => b.classList.toggle('pin', k === i)); };
  let pinT = 0, pinFired = false, pinX = 0, pinY = 0, settleT = 0;
  const pinStop = () => { clearTimeout(pinT); qa('.holding', dots).forEach(b => b.classList.remove('holding')); };
  /* appui long (1 s) sur l'onglet « Optique + » : fenêtre « afficher constamment les valeurs » (au-dessus des icônes) ; le choix du moment n'est conservé que par « mémoriser ce choix » */
  const dvc = { v: store.dvmem ? store.dvmem.on !== false : true };
  const applyDv = () => document.body.classList.toggle('dvConst', dvc.v); applyDv();
  const openDv = () => {
    const d = document.createElement('div'); d.className = 'valDlg';
    const draw = () => { const same = store.dvmem && store.dvmem.on === dvc.v;
      d.innerHTML = `<div class="valCard" role="dialog" aria-label="Optique +"><b>Optique +</b><label><input type="checkbox" data-dv${dvc.v ? ' checked' : ''}> afficher constamment les valeurs</label><button type="button" class="valMem">${same ? 'Choix mémorisé ✓' : 'Mémoriser ce choix'}</button><button type="button" class="valOk">Fermer</button></div>`; };
    draw();
    d.addEventListener('change', e => { if (e.target.closest('[data-dv]')) { dvc.v = e.target.checked; applyDv(); draw(); } });
    d.addEventListener('click', e => {
      if (e.target.closest('.valMem')) { store.dvmem = { on: dvc.v }; save(); draw(); return; }
      if (e.target === d || e.target.closest('.valOk')) d.remove();
    });
    document.body.append(d);
  };
  dots.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    pinFired = false; pinX = e.clientX; pinY = e.clientY; pinStop(); b.classList.add('holding');
    pinT = setTimeout(() => {
      pinFired = true; pinStop(); const i = +b.dataset.i;
      if (i === 3) { try { navigator.vibrate && navigator.vibrate(30); } catch (_) { /* pas de vibration */ } openDv(); return; }      // Optique + : la fenêtre remplace le maintien de page
      setPin(i);
      tr.scrollTo({ left: tr.clientWidth * i, behavior: 'smooth' }); try { navigator.vibrate && navigator.vibrate(30); } catch (_) { /* pas de vibration */ }
    }, 1000);
  });
  let dragI = -1, dragged = false;      // glisser d'un onglet à l'autre : la page sous le doigt s'affiche
  dots.addEventListener('pointerdown', e => { dragged = false; dragI = e.target.closest('[data-i]') ? +e.target.closest('[data-i]').dataset.i : -1; });
  dots.addEventListener('pointermove', e => {
    if (dragI < 0 || e.buttons === 0 && e.pointerType === 'mouse') return;
    if (!dragged && Math.hypot(e.clientX - pinX, e.clientY - pinY) < 10) return;
    const b = document.elementFromPoint(e.clientX, e.clientY), t = b && b.closest && b.closest('#bandDots [data-i]'); if (!t) return;
    dragged = true; const i = +t.dataset.i; if (i === dragI) return; dragI = i;
    if (bandPin >= 0 && i !== bandPin) setPin(-1);
    tr.scrollTo({ left: tr.clientWidth * i, behavior: 'smooth' }); try { navigator.vibrate && navigator.vibrate(10); } catch (_) { /* pas de vibration */ }
  });
  dots.addEventListener('pointermove', e => { if (pinT && Math.hypot(e.clientX - pinX, e.clientY - pinY) > 10) pinStop(); });
  ['pointerup', 'pointercancel'].forEach(t => dots.addEventListener(t, pinStop));
  dots.addEventListener('contextmenu', e => e.preventDefault());
  dots.onclick = e => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    if (dragged) { dragged = false; return; }
    if (pinFired) { pinFired = false; return; }      // l'appui long vient de maintenir la page : pas de clic en plus
    const i = +b.dataset.i; if (bandPin >= 0 && i !== bandPin) setPin(-1);
    tr.scrollTo({ left: tr.clientWidth * i, behavior: 'smooth' });
  };
  tr.addEventListener('scroll', () => { clearTimeout(settleT); settleT = setTimeout(() => { if (bandPin >= 0 && Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)) !== bandPin) setPin(-1); }, 200); }, { passive: true });      // défilement à la main vers une autre page : fin du maintien
  let rafB = 0;
  tr.addEventListener('scroll', () => { cancelAnimationFrame(rafB); rafB = requestAnimationFrame(() => { const i = Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)); qa('button', dots).forEach((b, k) => b.classList.toggle('on', k === i)); store.bp = i; const ob = dots.children[i]; if (ob) dots.scrollTo({ left: ob.offsetLeft - (dots.clientWidth - ob.offsetWidth) / 2, behavior: 'smooth' }); }); }, { passive: true });
  /* Passage d'une page à l'autre : même effort partout (balayage horizontal d'au moins 28 px, ou 0,5 px/ms), et boucle : au bout de « Choix VP » on revient à « Données », et inversement */
  { let t0 = null, lx = 0, ly = 0, lt = 0;
    const W = () => Math.max(1, tr.clientWidth), N = () => Math.round(tr.scrollWidth / W());
    tr.addEventListener('touchstart', e => {
      const n = e.touches[0]; t0 = null; if (e.touches.length !== 1 || e.target.closest('input[type=range], .dragSel button, .whBack, .valSl')) return;
      t0 = { x: n.clientX, y: n.clientY, t: e.timeStamp, i: Math.round(tr.scrollLeft / W()) }; lx = n.clientX; ly = n.clientY; lt = e.timeStamp;
    }, { passive: true, capture: true });
    tr.addEventListener('touchmove', e => { if (t0) { lx = e.touches[0].clientX; ly = e.touches[0].clientY; lt = e.timeStamp; } }, { passive: true, capture: true });
    const end = () => {
      if (!t0) return; const dx = lx - t0.x, dy = ly - t0.y, s = t0; t0 = null;
      if (Math.abs(dx) < 28 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;      // pas un balayage horizontal
      const n = N(), i = Math.max(0, Math.min(n - 1, s.i)), to = dx < 0 ? (i + 1) % n : (i - 1 + n) % n;
      if (Math.abs(to - i) > 1) {      // boucle : saut instantané, avec un court effet de glissement
        tr.style.scrollSnapType = 'none'; tr.scrollLeft = W() * to; requestAnimationFrame(() => { tr.style.scrollSnapType = ''; });
        tr.animate([{ opacity: 0.2, transform: `translateX(${dx < 0 ? 40 : -40}px)` }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
      } else tr.scrollTo({ left: W() * to, behavior: 'smooth' });
    };
    tr.addEventListener('touchend', end, { passive: true, capture: true }); tr.addEventListener('touchcancel', end, { passive: true, capture: true }); }
  requestAnimationFrame(() => { tr.scrollLeft = tr.clientWidth * 3; });      // la fenêtre verte s'ouvre par défaut sur « Optique + »

  /* fenêtre Données et calculs : données / calculs / les deux */
  $('dlSeg').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; setLeft(b.dataset.s); };
  setLeft(store.dl === 'warn' || !store.dl ? 'both' : store.dl);
  $('dlWarnBtn').onclick = () => { store.dw = store.dw === false; save(); setWarn(); };      // Alertes : bouton indépendant, il s'ajoute aux trois autres
  setWarn();
  { const hw = $('dlHideWarn'); hw.checked = !!store.hw; hw.onchange = () => { store.hw = hw.checked; save(); mirrorWarns(); }; }      // par défaut décochée
  /* fenêtre Réglages : tous les réglages ou un seul bloc */
  $('drSeg').onclick = e => {      // sélection multiple : chaque bloc se coche / décoche ; « Tous » les sélectionne tous
    const b = e.target.closest('[data-s]'); if (!b) return;
    if (regLong) { regLong = false; return; }      // l'appui long vient de remettre l'affichage par défaut
    const k = b.dataset.s, cur = new Set(selRight());
    if (k === 'all') { if (cur.size === RBLOCKS.length) cur.clear(); else RBLOCKS.forEach(x => cur.add(x)); }      // bouton vide : tous ↔ aucun
    else if (cur.has(k)) cur.delete(k); else cur.add(k);
    setRight([...cur]);
  };
  /* bouton vide : appui d'1 s = affichage par défaut (VP, Position, Zoom) */
  { const all = $('drSeg').querySelector('[data-s=all]'); let t = 0;
    const stop = () => { clearTimeout(t); all.classList.remove('holding'); };
    all.addEventListener('pointerdown', () => { stop(); all.classList.add('holding'); t = setTimeout(() => { stop(); regLong = true; setTimeout(() => { regLong = false; }, 700); resetRight(true); }, 1000); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => all.addEventListener(n, stop));
    all.addEventListener('contextmenu', e => e.preventDefault()); }
  if (store.drv !== 2) { store.drv = 2; store.dr = RDEFAULT.slice(); save(); }      // nouveau réglage par défaut : VP, Position, Zoom
  setRight(selRight());

  /* pages hors graphique (Vidéo-projecteurs, Écrans, Préférences) : une barre de titre avec la croix de retour */
  const bar = mk('pgBar'); bar.id = 'pgBar'; bar.innerHTML = '<b id="pgTitle"></b><button type="button" id="pgBack" aria-label="Retour au graphique"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
  bar.querySelector('#pgBack').onclick = () => app().navTo(lastGfx); main.prepend(bar);
  { const lk = document.createElement('span'); lk.id = 'pgWithGfx'; lk.setAttribute('role', 'link'); lk.tabIndex = 0; lk.textContent = 'afficher avec la vue graphique'; lk.hidden = true;      // page Réglages complets : passe en 3D avec les réglages dans la fenêtre inférieure
    bar.insertBefore(lk, bar.querySelector('#pgBack'));
    const go = () => {
      if (store.band === false) { store.band = true; save(); applyBand(); }
      app().navTo('3d');
      setTimeout(() => { const t = $('bandTrack'); if (t) t.scrollTo({ left: t.clientWidth * 2, behavior: 'auto' }); }, 120);      // page « Réglages » de la fenêtre inférieure
    };
    lk.onclick = go; lk.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); }
  { const lk = document.createElement('span'); lk.id = 'pgSlc'; lk.setAttribute('role', 'link'); lk.tabIndex = 0; lk.textContent = 'curseurs'; lk.title = 'Modifier les valeurs des curseurs'; lk.hidden = true;      // page Réglages complets : limites des curseurs
    bar.insertBefore(lk, bar.querySelector('#pgWithGfx'));
    lk.onclick = openSlc; lk.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSlc(); } }); }
  { let t = 0; const stop = () => clearTimeout(t);      // appui d'1 s sur la barre « Réglages » : affichage par défaut
    bar.addEventListener('pointerdown', e => { if (e.target.closest('#pgBack') || page !== 'reg') return; stop(); t = setTimeout(() => resetRight(true), 1000); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => bar.addEventListener(n, stop)); }

  /* appui sur la zone 2D : les vues */
  buildPager();
}

function applyBand() {
  const on = store.band !== false;
  document.body.classList.toggle('noBand', !on);
  const b = $('mBandBtn'); b.classList.toggle('act', on); b.setAttribute('aria-pressed', String(on)); b.classList.toggle('up', !on);      // flèche vers le bas : la fenêtre est ouverte ; vers le haut : elle va se déployer
  b.setAttribute('aria-label', on ? 'Replier la fenêtre inférieure' : 'Déployer la fenêtre inférieure');
  relayout();
  if (on && piPend) { piPend = false; setTimeout(() => { const tr = $('bandTrack'); tr.scrollTo({ left: tr.clientWidth * 1, behavior: 'smooth' }); }, 60); }      // π activé fenêtre repliée : à son déploiement elle s'ouvre sur Calculs
}
let piPend = false;      // renvoi vers Calculs en attente (π pressé alors que la fenêtre verte était repliée)
function setWarn() { const on = store.dw !== false; $('p-data').dataset.warn = on ? '1' : '0'; const b = $('dlWarnBtn'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
function setLeft(s) { store.dl = s; save(); $('p-data').dataset.show = s; qa('#dlSeg button').forEach(b => b.classList.toggle('on', b.dataset.s === s)); }
const RBLOCKS = ['vp', 'ecran', 'pos', 'zoom', 'adv'];      // VP, Écran, Position, Zoom, Optique +
const RDEFAULT = ['vp', 'pos', 'zoom'];      // affichage par défaut de la fenêtre Réglages : VP, Position, Zoom
let regLong = false;
function selRight() {      // blocs affichés dans la fenêtre Réglages (mémorisés)
  const d = store.dr; return Array.isArray(d) ? d.filter(x => RBLOCKS.includes(x)) : RDEFAULT.slice();
}
function resetRight(msg) { setRight(RDEFAULT); if (msg) { toast('Réglages : affichage par défaut'); try { navigator.vibrate && navigator.vibrate(30); } catch (_) { /* pas de vibration */ } } }
function setRight(list) {
  const sel = RBLOCKS.filter(k => list.includes(k)); store.dr = sel; save();
  $('params').dataset.sel = sel.join(' ');
  qa('#drSeg button').forEach(b => {
    const all = b.dataset.s === 'all', on = all ? sel.length === RBLOCKS.length : sel.includes(b.dataset.s);
    b.classList.toggle('on', on);
    if (all) b.style.setProperty('--fill', (sel.length / RBLOCKS.length * 100) + '%');      // bouton rond : une tranche de plus à chaque bloc actif (5 tranches = plein)
    b.setAttribute('aria-pressed', String(all && sel.length > 0 && !on ? 'mixed' : on));
  });
  $('drBody').scrollTop = 0;
}

/* ---------- navigation (événement vp:nav d'app.js) ---------- */
document.addEventListener('vp:nav', e => {
  dom();
  const { key } = e.detail, gfx = key === '3d' || key === 'calc';
  if (key === 'calc' && app() && app().setFollow) app().setFollow(true);      // « suivi » : actif à chaque chargement du menu 2D
  page = gfx ? 'calc' : key; if (gfx) lastGfx = key;
  document.body.dataset.page = page;
  document.body.classList.toggle('pgOther', !gfx);
  { const t = $('pgTitle'); if (t) t.textContent = { vp: 'Vidéo-projecteurs', ecran: 'Écrans', set: 'Préférences', reg: 'Réglages', data: 'Données et calculs' }[key] || ''; }
  { const w = $('pgWithGfx'); if (w) w.hidden = key !== 'reg'; const s = $('pgSlc'); if (s) s.hidden = key !== 'reg'; }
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
  const bar = $('v2bar'); let down = false, cur = null, lastPtr = 0;      // comme la barre du bas : un appui choisit la vue ; glisser le doigt sur un autre bouton la change à son tour
  const at = (x, y) => { const e = document.elementFromPoint(x, y), b = e && e.closest('#v2bar button[data-v]'); return b || null; };
  bar.addEventListener('pointerdown', e => { if (!e.isPrimary) return; const b = at(e.clientX, e.clientY); if (!b) return; down = true; lastPtr = Date.now(); cur = b; setV2(b.dataset.v); });
  bar.addEventListener('pointermove', e => { if (!down) return; lastPtr = Date.now(); const b = at(e.clientX, e.clientY); if (b && b !== cur) { cur = b; setV2(b.dataset.v); } });
  ['pointerup', 'pointercancel'].forEach(t => bar.addEventListener(t, () => { down = false; cur = null; lastPtr = Date.now(); }));
  bar.addEventListener('click', e => { if (e.isTrusted && Date.now() - lastPtr < 800) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);      // le clic « réel » est déjà pris en compte à l'appui
  bar.onclick = e => { const b = e.target.closest('[data-v]'); if (b) setV2(b.dataset.v); };      // clavier, ou clic sans appui préalable
  /* balayage horizontal d'un doigt sur le fond d'une vue 2D : vue suivante / précédente, en boucle (Face → Côté → Dessus → Face). Un appui qui a saisi le VP, le faisceau, un cercle ou une valeur n'est pas concerné. */
  { let sw = null, multi = 0;
    const viz = $('viz');
    viz.addEventListener('pointerdown', e => {
      multi++; if (multi > 1) { sw = null; return; }
      if (on3d || e.pointerType === 'mouse' || e.defaultPrevented || e.target.closest('[data-lk],button,.advGfx,.valSl')) { sw = null; return; }
      sw = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId };
    });
    const fin = e => {
      multi = Math.max(0, multi - 1); const s = sw; sw = null;
      if (!s || e.type === 'pointercancel' || e.pointerId !== s.id) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (Math.abs(dx) < 70 || Math.abs(dx) < 1.8 * Math.abs(dy) || Date.now() - s.t > 800) return;
      const i = V2.indexOf(v2), n = dx < 0 ? 1 : -1;
      setV2(V2[(i + n + V2.length) % V2.length], n);
    };
    viz.addEventListener('pointerup', fin); viz.addEventListener('pointercancel', fin);
  }
  setV2(v2, 0, true);
}
function setV2(v, dir = 0, init) {      // les boutons Face / Côté / Dessus, ou un balayage sur le fond d'une vue, changent de vue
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
  $('oBeam').onclick = () => { const sh = showV(); setAll('beam', !sh.get('3d', 'beam')); syncOptions(); };      // faisceau : vue 3D, vue de côté et vue de dessus (la vue de face montre aussi les arêtes du faisceau vers l'image, et toujours pixels utiles / perdus)
  { const sh = showV(); if (sh) for (const w of ['3d', 'face']) if (!sh.get(w, 'adv')) sh.set(w, 'adv', true); }      // les boutons d'optique avancée vivent désormais dans leur page : la poignée du faisceau reste disponible dans la vue
  $('oView').onclick = () => { if (on3d) { store.ev3 = !viewOn(); save(); } else ev2 = !ev2; syncOptions(); relayout(); };      // affiche / masque les options d'affichage du mode courant
  $('v3bar').onclick = e => {      // 3D : vues préconfigurées et Fit
    const b = e.target.closest('button'), v = root.View3D; if (!b || !v) return;
    if (b.dataset.pre) v.preset(b.dataset.pre); else if (b.dataset.fit) v.fitAll();
  };
  /* appui long (1 s) sur le bouton d'affichage des valeurs : fenêtre pour choisir les valeurs montrées */
  { const eye = $('oEye'); let et = 0, eheld = false;
    const KEYS = ['x', 'y', 'z', 'd', 'c', 'ecran'];
    const vst = { vm: 'all', vs: 'd', vh: [], ...(store.vmem || {}) };      // le choix du moment ; il n'est conservé pour les prochaines fois que par le bouton « mémoriser »
    const hiddenNow = () => vst.vm === 'solo' ? KEYS.filter(k => k !== (vst.vs || 'd')) : (vst.vh || []);
    const apply = () => { if (root.VPVals) root.VPVals.set(hiddenNow()); };
    setTimeout(apply, 0);
    const open = () => {
      const L = [['x', 'Centrage (x)'], ['y', 'Recul (y)'], ['z', 'Hauteur (z)'], ['d', 'Distance au sol (d)'], ['c', 'Distance VP–écran (c)'], ['ecran', 'Dimensions de l’écran']];
      const d = document.createElement('div'); d.className = 'valDlg';
      const draw = () => {
        const solo = vst.vm === 'solo', on = k => solo ? k === (vst.vs || 'd') : !(vst.vh || []).includes(k);
        d.innerHTML = `<div class="valCard${solo ? ' solo' : ''}" role="dialog" aria-label="Valeurs affichées"><b>Valeurs affichées</b>
          <div class="valMode"><button type="button" data-m="all" class="${solo ? '' : 'on'}">Tous (réglage par défaut)</button><button type="button" data-m="solo" class="${solo ? 'on' : ''}">Solo</button></div>
          ${solo ? '' : '<span class="valNone" role="link" tabindex="0">tout décocher</span>'}
          ${L.map(([k, n]) => `<label><input type="checkbox" data-k="${k}"${on(k) ? ' checked' : ''}> ${n}</label>`).join('')}<div class="valWarn" hidden>Sélectionne au moins un paramètre avant de fermer.</div><button type="button" class="valMem">${store.vmem && JSON.stringify(store.vmem) === JSON.stringify(vst) ? 'Choix mémorisé ✓' : 'Mémoriser mon choix pour les prochaines fois'}</button><button type="button" class="valOk">Fermer</button></div>`;
      };
      const count = () => vst.vm === 'solo' ? 1 : KEYS.length - (vst.vh || []).length;
      const warn = () => { const w = d.querySelector('.valWarn'); if (w) { w.hidden = false; try { navigator.vibrate && navigator.vibrate(60); } catch (_) { /* pas de vibration */ } } };
      draw();
      d.addEventListener('click', e => {
        if (e.target.closest('.valMem')) { if (!count()) { warn(); return; } store.vmem = JSON.parse(JSON.stringify(vst)); save(); draw(); return; }
        const mb = e.target.closest('[data-m]');
        if (mb) { if (mb.dataset.m === 'solo') vst.vm = 'solo'; else { vst.vm = 'all'; vst.vh = []; } apply(); draw(); return; }      // « Tous » : tout se coche, même s'il était déjà actif
        if (e.target.closest('.valNone')) { vst.vm = 'all'; vst.vh = KEYS.slice(); apply(); draw(); return; }
        if (e.target === d || e.target.closest('.valOk')) { if (!count()) { warn(); return; } d.remove(); }
      });
      d.addEventListener('change', e => {
        const c = e.target.closest('input[data-k]'); if (!c) return; const k = c.dataset.k;
        if (vst.vm === 'solo') vst.vs = k;      // solo : le nouveau paramètre remplace le précédent (au moins un reste toujours choisi)
        else {
          const h = new Set(vst.vh || []);
          if (c.checked) h.delete(k); else h.add(k);
          vst.vh = [...h];
        }
        apply(); draw();
      });
      document.body.append(d);
    };
    eye.addEventListener('pointerdown', () => { eheld = false; clearTimeout(et); et = setTimeout(() => { eheld = true; open(); try { navigator.vibrate && navigator.vibrate(30); } catch (_) { /* pas de vibration */ } const eat = ev => { ev.stopPropagation(); ev.preventDefault(); }; document.addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => document.removeEventListener('click', eat, true), 1500); }, 1000); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => eye.addEventListener(n, () => clearTimeout(et)));
    eye.addEventListener('contextmenu', e => e.preventDefault());
  }
  $('oEye').onclick = () => { const sh = showV(); setAll('pos', !sh.get('face', 'pos')); syncOptions(); };
  /* π : calculs en surbrillance. Activé = « Calcul config » coché sur toutes les vues (la valeur choisie s'écrit dans le graphique) ; on déploie la fenêtre inférieure sur la page Calculs. Réappui : désactivé. */
  const piAuto = { v: store.pimem ? store.pimem.auto !== false : true }; let piHeld = false;
  $('oPi').onclick = () => {
    if (piHeld) return;
    const sh = showV(), a = app(), on = sh.get('3d', 'calc') && a.simHl() != null;
    setAll('calc', !on);
    piPend = false;
    if (!on && piAuto.v) { if (store.band !== false) { const tr = $('bandTrack'); tr.scrollTo({ left: tr.clientWidth * 1, behavior: 'smooth' }); } else piPend = true; }      // renvoi automatique vers l'affichage des calculs (case de la fenêtre d'appui long)
    syncOptions();
  };
  /* appui long (1 s) sur π : fenêtre du renvoi automatique ; le choix du moment n'est conservé pour les prochaines fois que par le bouton « mémoriser » */
  { const pi = $('oPi'); let pt = 0;
    const open = () => {
      const d = document.createElement('div'); d.className = 'valDlg';
      const draw = () => { const same = store.pimem && store.pimem.auto === piAuto.v;
        d.innerHTML = `<div class="valCard" role="dialog" aria-label="Calculs en surbrillance"><b>Calculs en surbrillance (π)</b><label><input type="checkbox" data-pa${piAuto.v ? ' checked' : ''}> renvoi automatique vers l’affichage des calculs</label><button type="button" class="valMem">${same ? 'Choix mémorisé ✓' : 'Mémoriser ce choix pour les prochaines fois'}</button><button type="button" class="valOk">Fermer</button></div>`; };
      draw();
      d.addEventListener('change', e => { if (e.target.closest('[data-pa]')) { piAuto.v = e.target.checked; draw(); } });
      d.addEventListener('click', e => {
        if (e.target.closest('.valMem')) { store.pimem = { auto: piAuto.v }; save(); draw(); return; }
        if (e.target === d || e.target.closest('.valOk')) d.remove();
      });
      document.body.append(d);
    };
    pi.addEventListener('pointerdown', () => { clearTimeout(pt); pt = setTimeout(() => { piHeld = true; open(); try { navigator.vibrate && navigator.vibrate(30); } catch (_) { /* pas de vibration */ } const eat = ev => { ev.stopPropagation(); ev.preventDefault(); }; document.addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => { document.removeEventListener('click', eat, true); piHeld = false; }, 1500); }, 1000); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => pi.addEventListener(n, () => clearTimeout(pt)));
    pi.addEventListener('contextmenu', e => e.preventDefault()); }
  /* languette de gauche : rétracte (ou déploie) la ligne des cinq boutons d'affichage */
  const applyAff = () => { const off = !!store.aff; $('affBar').classList.toggle('off', off); document.body.classList.toggle('affOff', off); const t = $('affTab'); t.setAttribute('aria-expanded', String(!off)); t.setAttribute('aria-label', off ? 'Déployer les boutons d\u2019affichage' : 'Rétracter les boutons d\u2019affichage'); };
  $('affTab').onclick = () => { store.aff = !store.aff; save(); applyAff(); };
  applyAff();

  /* gestes : glisser vers le bas ferme la fenêtre inférieure (si son contenu est en haut) ; glisser de droite à gauche rétracte la ligne des boutons d'affichage */
  const swipe = (node, test, fn) => {
    let t0 = null;
    node.addEventListener('touchstart', e => { const t = e.touches[0]; t0 = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, n: e.target } : null; }, { passive: true });
    node.addEventListener('touchend', e => {
      if (!t0) return; const t = e.changedTouches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y, n = t0.n; t0 = null;
      if (test(dx, dy, n)) fn();
    }, { passive: true });
  };
  const scrolledDown = n => { for (let q = n; q && q !== $('mBand'); q = q.parentElement) if (q.scrollTop > 2) return true; return false; };
  swipe($('mBand'), (dx, dy, n) => dy > 70 && dy > 1.5 * Math.abs(dx) && !scrolledDown(n) && !n.closest('input[type=range]'), () => { store.band = false; save(); applyBand(); });
  swipe($('affBtns'), (dx, dy, n) => dx < -50 && -dx > 1.5 * Math.abs(dy) && !n.closest('input[type=range]'), () => { store.aff = true; save(); applyAff(); });
}
const viewOn = () => on3d ? !!store.ev3 : ev2;      // œil : en 2D actif par défaut, en 3D éteint par défaut
function syncOptions() {
  const a = app(), sh = showV(); if (!a || !sh) return;
  const set = (id, on) => { const b = $(id); if (!b) return; b.classList.toggle('act', !!on); b.setAttribute('aria-pressed', String(!!on)); };
  { const ev = viewOn(); set('oView', ev); document.body.classList.toggle('viewOpt', ev); const v3 = $('v3bar'); if (v3) v3.hidden = !(ev && page === 'calc' && on3d); }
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
const ICON_UNDO = '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/></svg>', ICON_REDO = '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/></svg>';
function paintLockList() {
  const el = $('lkList'); if (!el) return;
  if (!el._lk) { el._lk = true; el.addEventListener('click', e => {
    const a = app(); if (!a) return;
    const u = e.target.closest('[data-u]');      // annuler / rétablir le dernier réglage
    if (u) { if (!u.disabled) { u.dataset.u === 'undo' ? a.histUndo() : a.histRedo(); syncOptions(); } return; }
    const c = e.target.closest('.lkChip'); if (!c) return;      // toucher une puce violette libère le paramètre
    a.locks[c.dataset.k] = false; a.render(); syncOptions();
  }); }
  const a = app(), items = store.lk && a ? a.lockedItems() : [], hs = a && a.histState ? a.histState() : { u: 0, r: 0 };
  const chips = items.map(i => `<button type="button" class="lkChip" data-k="${i.k}" title="Toucher pour libérer" aria-label="Libérer : ${esc(i.label)}"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>${esc(i.label)} <b>${i.value}</b></button>`).join('');
  const ur = `<span class="lkUR"><button type="button" data-u="undo" aria-label="Annuler" title="Annuler le dernier réglage"${hs.u ? '' : ' disabled'}>${ICON_UNDO}</button><button type="button" data-u="redo" aria-label="Rétablir" title="Rétablir"${hs.r ? '' : ' disabled'}>${ICON_REDO}</button></span>`;
  const html = chips + ur;
  el.hidden = !(store.lk && a); if (el._h !== html) { el._h = html; el.innerHTML = html; }
}

/* ======================================================================
   Animation « valeur qui change » : l'icône Données et calculs et le contour de la fenêtre inférieure communiquent.
   · Icône : ses pixels s'animent (comme le switch vert de Calculs, simRound dans app.js) et un point lumineux avec sa traîne tourne autour du rond, un tour en 700 ms,
     en partant du haut.
   · Contour de la fenêtre (ouverte) : il devient un contour de pixels. À chaque fois que le point lumineux passe en haut de l'icône (dès le début, puis tous les 700 ms),
     un pixel blanc avec une traîne de 80 pixels part du contour, à l'aplomb de l'icône, et le parcourt dans le sens anti-horaire (un tour en 3 s). Un seul pixel à la fois :
     seul le premier passage du point lumineux le déclenche ; ensuite il tourne seul tant que les valeurs changent.
   · Arrêt : 450 ms après le dernier changement ; le contour pixellisé s'efface en 700 ms et la ligne pleine revient.
   ====================================================================== */
const FX_STEP = 3.6, FX_TRAIL = 80, FX_LAP = 3000, FX_ORB = 700, FX_IN = 200, FX_OUT = 700, FX_HOLD = 450;
function fxPath(d, w, h, r) {      // point à la distance d sur le contour (rectangle arrondi), sens horaire depuis le haut à gauche
  const sx = w - 2 * r, sy = h - 2 * r, q = Math.PI * r / 2, seg = [sx, q, sy, q, sx, q, sy, q];
  let i = 0; while (d >= seg[i] && i < 7) { d -= seg[i]; i++; }
  switch (i) {
    case 0: return [r + d, 0];
    case 1: { const a = -Math.PI / 2 + d / r; return [w - r + r * Math.cos(a), r + r * Math.sin(a)]; }
    case 2: return [w, r + d];
    case 3: { const a = d / r; return [w - r + r * Math.cos(a), h - r + r * Math.sin(a)]; }
    case 4: return [w - r - d, h];
    case 5: { const a = Math.PI / 2 + d / r; return [r + r * Math.cos(a), h - r + r * Math.sin(a)]; }
    case 6: return [0, h - r - d];
    default: { const a = Math.PI + d / r; return [r + r * Math.cos(a), r + r * Math.sin(a)]; }
  }
}
const FXC = { on: false, a: 0, last: 0, raf: 0, key: '', pts: [], br: [], N: 0, heads: [], tNext: 0, cv: null, ctx: null };
function fxGeom(W, H) {
  const k = W + 'x' + H; if (FXC.key === k) return; FXC.key = k;
  const inset = 2.2, w = W - 2 * inset, h = H - 2 * inset, r = 12, L = 2 * (w - 2 * r) + 2 * (h - 2 * r) + 2 * Math.PI * r, N = Math.max(8, Math.round(L / FX_STEP)), s = L / N;
  FXC.N = N; FXC.pts = []; FXC.br = [];
  for (let i = 0; i < N; i++) { const p = fxPath(i * s, w, h, r); FXC.pts.push([p[0] + inset, p[1] + inset]); FXC.br.push(((i * 7919) % 13) / 13); }      // luminosité propre à chaque pixel (dégradé vert)
}
function fxEmit(now) {      // un pixel part du contour, à l'aplomb de l'icône Données et calculs
  const band = $('mBand'), btn = $('bData'); if (!band.offsetHeight) return;
  const br = band.getBoundingClientRect(), bb = btn.getBoundingClientRect(), x = bb.left + bb.width / 2 - br.left, y = band.offsetHeight;
  fxGeom(band.offsetWidth, band.offsetHeight);
  let best = 0, bd = 1e9; FXC.pts.forEach((p, i) => { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; best = i; } });
  FXC.heads = [{ t: now, s0: best }];      // un seul pixel à la fois (il remplace celui d'une animation précédente encore en fondu)
}
function fxFrame(now) {
  FXC.raf = 0;
  const band = $('mBand'), cv = FXC.cv, dt = FXC.last ? Math.min(64, now - FXC.last) : 16; FXC.last = now;
  FXC.a = Math.max(0, Math.min(1, FXC.a + (FXC.on ? dt / FX_IN : -dt / FX_OUT)));
  if (FXC.on && FXC.tNext !== null && now >= FXC.tNext) { fxEmit(FXC.tNext); FXC.tNext = null; }      // seul le premier passage du point lumineux en haut de l'icône déclenche le pixel
  const W = band.offsetWidth, H = band.offsetHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
  if (W > 40 && H > 40) {
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); FXC.key = ''; }
    fxGeom(W, H);
    const c = FXC.ctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const N = FXC.N, A = FXC.a, pos = FXC.heads.map(h => ((h.s0 - (now - h.t) / FX_LAP * N) % N + N) % N);      // un seul pixel : il tourne tant que l'animation dure      // anti-horaire : l'indice décroît
    for (let i = 0; i < N; i++) {
      const [x, y] = FXC.pts[i];
      let g = 0.45 + 0.4 * FXC.br[i] + 0.15 * Math.sin(now / 420 + i * 1.7);      // vert qui scintille doucement
      g = Math.max(0.25, Math.min(1, g));
      let t = 0; for (const p of pos) { let d = i - p; if (d < 0) d += N; if (d < FX_TRAIL) t = Math.max(t, 1 - d / FX_TRAIL); }      // traîne derrière la tête (du côté d'où elle vient)
      const w = t * 0.7;      // part de blanc : jamais un blanc pur (brillance réduite)
      const R = Math.round(7 + (255 - 7) * w), G = Math.round((90 + 76 * g) + (255 - (90 + 76 * g)) * w), B = Math.round(28 + (255 - 28) * w), sz = 3.1 + 0.9 * t;
      c.globalAlpha = A * (0.5 + 0.4 * Math.max(g, w));
      c.fillStyle = `rgb(${R},${G},${B})`;
      if (t > 0.92) { c.shadowColor = 'rgba(255,255,255,.55)'; c.shadowBlur = 4; } else c.shadowBlur = 0;
      c.fillRect(x - sz / 2, y - sz / 2, sz, sz);
    }
    c.shadowBlur = 0; c.globalAlpha = 1;
  }
  if (FXC.on || FXC.a > 0) FXC.raf = requestAnimationFrame(fxFrame);
  else { FXC.last = 0; FXC.heads = []; if (FXC.ctx) FXC.ctx.clearRect(0, 0, FXC.cv.width, FXC.cv.height); }
}
function buildPxFx() {
  const btn = $('bData'), a = app(), band = $('mBand'); if (!btn || !a || !a.simRound || !band) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const fx = mk('pxFx', 'span'); fx.setAttribute('aria-hidden', 'true'); fx.innerHTML = a.simRound(true); btn.append(fx);
  const cv = mk('bandFx', 'canvas'); cv.setAttribute('aria-hidden', 'true'); band.append(cv); FXC.cv = cv; FXC.ctx = cv.getContext('2d');
  let live = false, t = 0;
  document.addEventListener('vp:change', () => {
    const now = performance.now();
    if (!live) {      // début : le point lumineux de l'icône repart du haut, et le premier pixel part tout de suite vers le contour
      live = true; fx.classList.remove('live'); void fx.offsetWidth; fx.classList.add('live'); btn.classList.add('pxLive');
      if (band.offsetHeight) { FXC.on = true; FXC.tNext = now; band.classList.add('live'); if (!FXC.raf) FXC.raf = requestAnimationFrame(fxFrame); }
    }
    clearTimeout(t);
    t = setTimeout(() => {      // plus de changement
      live = false; fx.classList.remove('live'); btn.classList.remove('pxLive'); FXC.on = false; band.classList.remove('live');
    }, FX_HOLD);
  });
}

/* ======================================================================
   Bandeau et volet de gauche : recopies (indicateurs, favoris) et réglages de position
   ====================================================================== */
let lastK = null, lastS = null, scrubbing = false;      // scrubbing : glissé d'un calcul à l'autre (page Calculs de la fenêtre inférieure)
function mirrorKpis() {
  const h = $('kpis').innerHTML; if (h === lastK) return; lastK = h;
  qa('.mKpis').forEach(e => { e.innerHTML = h || '<p class="mEmpty">Calcul impossible avec ces réglages</p>'; });
}
function mirrorWarns() {      // alertes : liste dans la fenêtre Données et calculs ; dans la fenêtre inférieure, une tuile à la suite des indicateurs (appui = ouvre le détail) ; plus au-dessus du graphique
  const a = app(); if (!a || !a.warnsHtml) return;
  const { n, html } = a.warnsHtml();
  qa('.mWarns').forEach(e => { if (e._h !== html) { e._h = html; e.innerHTML = html; } });
  const b = $('dlWarnBtn'); if (b) { b.textContent = n ? `Alertes (${n})` : 'Alertes'; b.classList.toggle('has', n > 0); }
  markWarns(store.hw ? 0 : n);      // « Masquer les avertissements » : plus de « ! » sur les graphiques, les alertes restent dans Données et calculs
  const grid = document.querySelector('#bpData .mKpis'); if (!grid) return;
  let t = grid.querySelector('.kAlert');
  if (!n) { if (t) t.remove(); return; }
  if (!t) { t = mk('kpi kAlert', 'button'); t.type = 'button'; grid.append(t); }
  const h = `<small>Alerte${n > 1 ? 's' : ''}</small><div class="kv"><div class="main"><b>⚠ ${n}</b></div></div>`;
  if (t._h !== h) { t._h = h; t.innerHTML = h; }
  t.setAttribute('aria-label', `${n} alerte${n > 1 ? 's' : ''} : voir le détail`);
}
function markWarns(n) {      // règle générale : dès qu'il y a une alerte, un « ! » en haut à droite de chaque graphique (vues de face, côté, dessus, et 3D) ; appui = Données et calculs sur les alertes
  const hosts = [...qa('#viz .card'), $('stage3d')].filter(Boolean);
  for (const h of hosts) {
    let b = h.querySelector(':scope > .warnMark');
    if (!n) { if (b) b.remove(); continue; }
    if (!b) { b = mk('warnMark', 'button'); b.type = 'button'; b.textContent = '!'; h.append(b); }
    const lab = `${n} alerte${n > 1 ? 's' : ''} : voir le détail`;
    if (b.title !== lab) { b.title = lab; b.setAttribute('aria-label', lab); }
  }
}
function openAlerts() {      // ouvre Données et calculs, avec les alertes affichées et amenées en vue
  store.dw = true; save(); setWarn();
  app().navTo('data');
  setTimeout(() => { const w = document.querySelector('#p-data .dlWarn'); if (w) w.scrollIntoView({ block: 'start' }); }, 60);
}
document.addEventListener('click', e => {      // message d'alerte : appui = il disparaît (et le « ! » aussi s'il n'en reste aucune) ; « rétablir » les ramène
  const w = e.target.closest('#p-data .mWarn'), b = e.target.closest('#p-data .wBack');
  if (w) app().dismissWarn(+w.dataset.i); else if (b) app().restoreWarns();
});
document.addEventListener('click', e => {      // tuile d'alerte (fenêtre inférieure) ou « ! » d'un graphique
  if (!e.target.closest('#bpData .kAlert, .warnMark')) return;
  e.stopPropagation(); openAlerts();
}, true);
function mirrorSim() {
  const g = $('simVals').querySelector(':scope > .simGrn'), h = g ? g.innerHTML : '';
  const out = h || '<p class="mEmpty">Aucun calcul sélectionné.<br>Menu › Calculs : cocher des lignes de calcul pour les retrouver ici.</p>';
  if (scrubbing) { const a0 = app(), hl0 = a0 && a0.simHl(); qa('.mSim .simItem').forEach(x => x.classList.toggle('simSel', x.dataset.k === hl0)); return; }      // glissé en cours : on ne reconstruit pas les lignes (le doigt les tient), on déplace seulement la surbrillance
  if (out === lastS) return; lastS = out;
  qa('.mSim').forEach(e => { e.innerHTML = out; e.classList.toggle('empty', !h); });
  const a = app(); if (a) { const hl = a.simHl(); qa('.mSim .simItem').forEach(x => x.classList.toggle('simSel', x.dataset.k === hl)); }
  syncOptions();
}
/* 2D, vue de face : le VP est manipulé → la fenêtre inférieure s'ouvre sur la page Réglages (position x, y, z) */
document.addEventListener('vp:toast', e => toast(e.detail.t));      // messages d'app.js (cercles de rotation de la vue de face)
function showBandPage(i) {
  if (page !== 'calc' || on3d || store.band === false || bandPin >= 0) return;      // repliée, ou page maintenue (appui d'1 s sur un onglet) : la fenêtre ne bouge pas      // fenêtre inférieure repliée : elle le reste
  const tr = $('bandTrack'); if (tr && Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)) !== i) tr.scrollTo({ left: tr.clientWidth * i, behavior: 'smooth' });
}
document.addEventListener('vp:vpdrag', () => showBandPage(2));      // VP déplacé : page Réglages (position x, y, z)
document.addEventListener('vp:rotdrag', () => showBandPage(3));      // cercle pan / tilt / roll manipulé : page Optique +
document.addEventListener('vp:sim', () => { if (root.VPApp) mirrorSim(); });

/* Page Calculs de la fenêtre inférieure : on pose le doigt sur un calcul puis on glisse vers un autre, chacun se charge dans les graphiques au passage
   (la surbrillance jaune suit le doigt). Au doigt : appui d'environ 0,25 s sans bouger (sinon c'est un défilement de la liste) ; à la souris : glisser tout de suite.
   Le relâchement qui suit un glissé n'est pas un appui (il ne retire pas la surbrillance). */
{ let sc = null, swallow = 0;
  const bp = $('bpCalc');
  const itemAt = (x, y) => { const n = document.elementFromPoint(x, y); return n && n.closest ? n.closest('#bpCalc .simItem[data-k]') : null; };
  const pick = it => { const a = app(); if (it && a && a.simSelect && a.simHl() !== it.dataset.k) { a.simSelect(it.dataset.k); try { navigator.vibrate && navigator.vibrate(8); } catch (_) { /* pas de vibration */ } } };
  const arm = () => { scrubbing = true; pick(sc.it); };      // la ligne pressée se charge aussitôt
  const end = () => { if (!sc) return; clearTimeout(sc.t); sc = null; if (scrubbing) { scrubbing = false; swallow = performance.now(); lastS = null; mirrorSim(); } };
  bp.addEventListener('pointerdown', e => {
    if (sc) { end(); return; }      // second doigt
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const it = e.target.closest && e.target.closest('.simItem[data-k]'); if (!it) return;
    sc = { it, x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse', t: 0 };
    if (!sc.mouse) sc.t = setTimeout(() => { if (sc) arm(); }, 250);
  });
  bp.addEventListener('pointermove', e => {
    if (!sc) return;
    const d = Math.hypot(e.clientX - sc.x, e.clientY - sc.y);
    if (!scrubbing) {
      if (sc.mouse) { if (d > 4) arm(); else return; }      // souris : le glissé commence tout de suite
      else { if (d > 8) end(); return; }      // doigt qui bouge avant 0,25 s : défilement
    }
    pick(itemAt(e.clientX, e.clientY));
  });
  bp.addEventListener('touchmove', e => { if (scrubbing) e.preventDefault(); }, { passive: false });      // pendant le glissé la liste ne défile pas
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, end, true));
  document.addEventListener('click', e => { if (performance.now() - swallow < 500 && e.target.closest && e.target.closest('#bpCalc')) { e.stopPropagation(); e.preventDefault(); } }, true);
}

/* réglages de position du VP (y, x, z) et choix du projecteur : curseurs propres au bandeau (le volet de droite garde les curseurs d'origine, tous deux restent à jour) */
const POS = [['y', 'Recul', 'y'], ['x', 'Centrage', 'x'], ['z', 'Hauteur', 'z']];
const ICON_L = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const ICON_U = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.6-1.7"/></svg>';
const magnet = (k, v) => k === 'z' ? (Math.abs(v) <= .08 ? 0 : v) : k === 'x' ? (Math.abs(v) <= .1 ? 0 : v) : v;
/* Réglages › « Modifier les valeurs des curseurs » : limites des curseurs de position et d'écran (réglage par défaut proportionné à l'écran) */
const SLC_ROWS = [['swMax', 'slcSw', 'Largeur d’écran · maxi (m)'], ['shMax', 'slcSh', 'Hauteur d’écran · maxi (m)'],
  ['yK', 'slcYk', 'Recul · maxi = × largeur d’écran'], ['yMin', 'slcYm', 'Recul · plancher (m)'],
  ['xK', 'slcXk', 'Centrage · ± × largeur d’écran'], ['xMin', 'slcXm', 'Centrage · plancher ± (m)'],
  ['zK', 'slcZk', 'Hauteur · ± × hauteur d’écran'], ['zMin', 'slcZm', 'Hauteur · plancher ± (m)'],
  ['step', 'slcSt', 'Pas des curseurs (m)'], ['big', 'slcBg', 'Pas large (m)'], ['from', 'slcFr', 'Pas large au-delà de (m)']];
function openSlc() {
  const a = app(), d = mk('valDlg');
  d.innerHTML = `<div class="valCard slcCard" role="dialog" aria-label="Valeurs des curseurs"><b>Valeurs des curseurs</b><div class="slcList">${SLC_ROWS.map(([k, id, t]) => `<label class="slcRow"><span>${t}</span><input class="pnum" data-k="${id}" data-s="${k}" data-t="${esc(t)}" type="text" inputmode="decimal" autocomplete="off"></label>`).join('')}</div>`
    + '<button type="button" class="valMem" data-def>Valeurs par défaut</button><button type="button" class="valOk">Fermer</button></div>';
  const fill = () => { const c = a.sliderCfg(); d.querySelectorAll('.slcRow input').forEach(i => { i.value = numTxt2(c[i.dataset.s], PSTEP[i.dataset.k][2]); }); };
  fill();
  d.addEventListener('input', e => { const i = e.target.closest('.slcRow input'); if (!i) return; const v = numOf(i.value); if (isFinite(v) && v > 0) a.sliderCfgSet({ [i.dataset.s]: v }); });
  d.addEventListener('focusout', e => { if (e.target.closest && e.target.closest('.slcRow input')) fill(); });      // valeur invalide : on remet la valeur en vigueur
  d.addEventListener('click', e => {
    if (e.target.closest('[data-def]')) { a.sliderCfgSet(a.sliderCfgDef()); fill(); return; }
    if (e.target === d || e.target.closest('.valOk')) d.remove();
  });
  document.body.append(d);
}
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
/* Choix VP : « Recherche VP » remplace le menu par ratio / résolution / lumens (valeurs par défaut), « Enregistrer nouveau VP » ouvre la fenêtre de la fiche (parc) puis ajoute le VP au parc.
   Les valeurs saisies sont actives dans les calculs tant qu'elles ne sont ni enregistrées ni annulées. Dans chaque champ : un clic = roue ; un double clic = clavier pour monter / descendre (0,1 ratio · 10 résolution · 50 lumens). */
const NV_DEF = { nvRatio: '1,5', nvRatio2: '1,95', nvResW: '1920', nvResH: '1080', nvLm: '5000' };
const NV_STEP = { nvRatio: [0.1, 0.1, 2, 'Ratio'], nvRatio2: [0.1, 0.1, 2, 'Ratio maxi'], nvResW: [10, 16, 0, 'Résolution · largeur'], nvResH: [10, 16, 0, 'Résolution · hauteur'], nvLm: [50, 50, 0, 'Lumens'] };      // pas, mini, décimales, titre
const numOf = s => parseFloat(String(s).replace(/\s/g, '').replace(',', '.'));
const numTxt2 = (v, d) => String(+v.toFixed(d)).replace('.', ',');
function nvMode(on) {
  $('mVpBox').hidden = on; $('nvForm').hidden = !on; $('nvSave').hidden = !on;
  $('nvNew').textContent = on ? 'Annuler' : 'Recherche VP'; $('nvNew').classList.toggle('ghost', on); $('bpVp').classList.toggle('nv', on);
  if (on) {      // valeurs de départ = celles du VP actuellement actif (défauts si elles manquent)
    const q = app().quickInfo() || {}, ok = v => isFinite(v) && v > 0, tx = (v, id, f) => { $(id).value = ok(v) ? f(v) : NV_DEF[id]; };
    tx(q.rmin, 'nvRatio', v => numTxt2(v, 2)); tx(ok(q.rmax) && q.rmax > q.rmin ? q.rmax : q.rmin * 1.3, 'nvRatio2', v => numTxt2(v, 2));
    tx(q.resW, 'nvResW', v => String(Math.round(v))); tx(q.resH, 'nvResH', v => String(Math.round(v))); tx(q.lm, 'nvLm', v => String(Math.round(v)));
    $('nvFixed').checked = !!q.fixed; nvFix(); nvApply();
  }      // focale fixe cochée selon le VP actuellement actif
  else app().quickClear();      // annulé : retour au VP choisi dans le parc
}
function nvApply() {      // les valeurs du formulaire deviennent actives dans les calculs
  const fixed = $('nvFixed').checked, r = numOf($('nvRatio').value), r2 = fixed ? r : numOf($('nvRatio2').value), w = numOf($('nvResW').value), h = numOf($('nvResH').value), lm = numOf($('nvLm').value);
  if (![r, r2, w, h, lm].every(v => isFinite(v) && v > 0) || r2 < r || w < 16 || h < 16) return;      // saisie en cours / incomplète : on garde les dernières valeurs valides
  app().quickSet({ rmin: r, rmax: r2, zoomable: !fixed, resW: Math.round(w), resH: Math.round(h), lm: Math.round(lm) });
}
function nvFix() {      // focale fixe : une seule valeur de ratio ; sinon deux (mini et maxi)
  const fx = $('nvFixed').checked; $('nvRatio2').hidden = fx; $('nvSep').hidden = fx;
  if (!fx) { const a = numOf($('nvRatio').value), b = numOf($('nvRatio2').value); if (!(b > a)) $('nvRatio2').value = numTxt2(Math.round(a * 1.3 * 100) / 100, 2); }
  nvApply();
}
/* Saisie des valeurs, partout dans l'appli : 1 clic = roue posée sur le champ · 2 clics = clavier · appui long = texte sélectionné + clavier.
   Champs concernés : réglages (curseurs), position, optique +, fiches du parc, recherche VP. La roue pilote le même curseur / la même fonction que le champ,
   donc verrous, limites et aimantation restent ceux de l'appli. */
const PSTEP = { slcSw: [5, 1, 0], slcSh: [1, 1, 0], slcYk: [0.5, 0.5, 1], slcYm: [5, 1, 0], slcXk: [0.5, 0.5, 1], slcXm: [5, 1, 0], slcZk: [0.5, 0.5, 1], slcZm: [5, 1, 0], slcSt: [0.01, 0.01, 2], slcBg: [0.05, 0.01, 2], slcFr: [5, 1, 0],
  resW: [10, 16, 0], resH: [10, 16, 0], fw: [1, 1, 0], fh: [1, 1, 0], lm: [50, 0, 0], contrast: [100, 0, 0], rmin: [0.1, 0.1, 2], rmax: [0.1, 0.1, 2],
  lensVmin: [5, -200, 0], lensVmax: [5, -200, 0], lensHmin: [5, -200, 0], lensHmax: [5, -200, 0], throwOffset: [5, -200, 0], weight: [1, 0, 1], power: [10, 0, 0], noise: [1, 0, 0], lifeH: [500, 0, 0] };
const decOf = s => { const t = String(s); return t.includes('.') ? t.split('.')[1].length : 0; };
const FIELD_SEL = 'input.val, input.mval, .nvRow .qin, input.pnum, .valSl input.vsv';
function fieldSpec(inp) {
  if (inp.id && NV_STEP[inp.id]) { const [step, min, dec, title] = NV_STEP[inp.id]; return { step, min, max: Infinity, dec, title, get: () => numOf(inp.value), apply: (v, t) => { inp.value = t; nvApply(); } }; }
  if (inp.classList.contains('vsv')) { const rg = inp.parentElement.querySelector('input[type=range]'), step = +rg.step || 0.1;      // valeur à droite du curseur d'un graphique : la roue pilote le curseur
    return { step, min: +rg.min, max: +rg.max, dec: decOf(step), title: (inp.parentElement.querySelector('b') || {}).textContent || '', get: () => +rg.value,
      apply: v => { rg.value = v; rg.dispatchEvent(new Event('input', { bubbles: true })); } }; }
  const row = inp.closest('.row, .mrow'), label = () => ((row && row.querySelector('label')) || {}).textContent;
  let rg = null;
  if (inp.classList.contains('val')) rg = inp.id.startsWith('a_o_') ? $('a_' + inp.id.slice(4)) : $(inp.dataset.k);
  else if (inp.classList.contains('mval')) rg = row && row.querySelector('input[type=range]');
  if (rg && rg.type === 'range') {
    const k = inp.dataset.k; if (k && app().locks[k]) return null;      // valeur verrouillée : ni roue ni clavier (comme avant)
    const step = +rg.step || 1; return { step, min: +rg.min, max: +rg.max, dec: decOf(step), title: (label() || '').replace(/\s+/g, ' ').trim(), get: () => +rg.value,
      apply: (v, t) => { rg.value = v; rg.dispatchEvent(new Event('input', { bubbles: true })); inp.value = t; } };
  }
  const ps = inp.dataset.k && PSTEP[inp.dataset.k.replace(/^nv_/, '')];
  if (ps && inp.classList.contains('pnum')) return { step: ps[0], min: ps[1], max: Infinity, dec: ps[2], title: inp.dataset.t || '', get: () => numOf(inp.value),
    apply: (v, t) => { inp.value = t; inp.dispatchEvent(new Event('input', { bubbles: true })); } };
  return null;
}
function openKeyboard(inp) {
  inp.setAttribute('inputmode', inp.dataset.kind || 'text'); inp.focus();
  setTimeout(() => { try { inp.select(); } catch (_) { /* non sélectionnable */ } }, 40);
}
function openWheel(inp, sp) {
  sp = sp || fieldSpec(inp); if (!sp) return;
  const { step, min, max, dec } = sp; let cur = sp.get(); if (!isFinite(cur)) cur = isFinite(min) ? min : 0;
  cur = Math.max(min, Math.min(max, cur));
  const vals = []; for (let k = -200; k <= 200; k++) { const v = Math.round((cur + k * step) * 1000) / 1000; if (v >= min - 1e-9 && v <= max + 1e-9) vals.push(v); }
  let idx = vals.findIndex(v => Math.abs(v - cur) < step / 2); if (idx < 0) idx = 0;
  inp.blur(); const t0 = Date.now();
  const back = mk('whBack pop'), H = 38, r = inp.getBoundingClientRect(), bw = Math.round(Math.max(...vals.map(v => numTxt2(v, dec).length)) * 12.5 + 44), bh = 5 * H;      // largeur ajustée aux valeurs affichées
  back.innerHTML = `<div class="whCard pop" role="listbox" aria-label="${esc(sp.title)}"><div class="whBox"><div class="whSel"></div><div class="whList">${vals.map(v => `<div class="whIt" style="height:${H}px">${numTxt2(v, dec)}</div>`).join('')}</div></div></div>`;
  document.body.append(back);      // pas de fenêtre ni de flou : la roue se pose sur le champ lui-même (valeur choisie alignée sur le champ), un appui à côté la ferme
  const card = back.firstChild;
  card.style.cssText = `left:${Math.max(4, Math.min(innerWidth - bw - 4, r.left + r.width / 2 - bw / 2))}px;top:${Math.max(4, Math.min(innerHeight - bh - 4, r.top + r.height / 2 - bh / 2))}px;width:${bw}px;height:${bh}px`;
  const list = back.querySelector('.whList'), its = [...list.children];
  const cenIdx = () => Math.max(0, Math.min(vals.length - 1, Math.round(list.scrollTop / H)));
  let last = idx;
  const mark = () => { const i = cenIdx(); its.forEach((e, j) => e.classList.toggle('c', j === i)); if (i !== last) { last = i; sp.apply(vals[i], numTxt2(vals[i], dec)); } };
  list.scrollTop = idx * H; its.forEach((e, j) => e.classList.toggle('c', j === idx));      // à l'ouverture : rien n'est modifié
  list.addEventListener('scroll', mark);
  const close = () => { mark(); back.remove(); };
  back.addEventListener('pointerdown', e => { if (e.target === back) close(); });
  list.addEventListener('click', () => {      // un appui sur la roue valide la valeur et la ferme ; mais un appui tout de suite après l'ouverture (< 0,45 s) = double appui sur le champ : clavier
    if (Date.now() - t0 > 450) { close(); return; }
    back.remove(); openKeyboard(inp);
  });
}
/* écouteurs communs : actifs pour tous les champs ci-dessus, y compris ceux créés plus tard */
/* Calculs : « n lignes de calcul » sous le graphique, centré (il est généré dans la barre de filtres ou dans la légende) */
(function () {
  let raf = 0;
  const fix = () => {      // ligne sous le graphique : [n lignes de calcul] à gauche · [☐ calculs plus exhaustifs] à droite
    raf = 0; const b = document.getElementById('dbody'); if (!b) return; const f = b.querySelector('.figs'); if (!f) return;
    const nv = b.querySelector('.tflt .vcount, .tleg .vcount'), nc = b.querySelector('.tflt .chk'); if (!nv && !nc) return;
    let row = f.nextElementSibling; if (!row || !row.classList.contains('cntRow')) { row = document.createElement('div'); row.className = 'cntRow'; f.after(row); }
    if (nv) { row.querySelectorAll('.vcount').forEach(e => e.remove()); row.prepend(nv); }
    if (nc) { row.querySelectorAll('.chk').forEach(e => e.remove()); row.append(nc); }
  };
  const start = () => { const b = document.getElementById('dbody'); if (!b) return; new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(fix); }).observe(b, { childList: true, subtree: true }); fix(); };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', start); else start();
})();
const vsLocked = i => i.classList.contains('vsv') && !!i.closest('.vsRow.lked');
function wireFields() {
  let lp = 0, lpInp = null, lpArm = null, x0 = 0, y0 = 0, skipClick = false;
  const cand = e => { const i = e.target.closest && e.target.closest(FIELD_SEL); return i && fieldSpec(i) ? i : null; };
  const kbOn = i => document.activeElement === i && i.getAttribute('inputmode') !== 'none';      // saisie au clavier en cours : comportement habituel du champ
  document.addEventListener('pointerdown', e => {
    const i = cand(e); if (!i || kbOn(i) || vsLocked(i)) return;
    if (!i.dataset.kind) i.dataset.kind = i.getAttribute('inputmode') || 'text';
    i.setAttribute('inputmode', 'none');      // le clavier n'apparaît pas à un simple clic
    x0 = e.clientX; y0 = e.clientY; lpInp = i; clearTimeout(lp);
    lp = setTimeout(() => { lp = 0; lpArm = i; skipClick = true; }, 650);      // appui long : texte sélectionné + clavier, à l'ouverture du geste (relâchement du doigt)
  }, true);
  document.addEventListener('pointermove', e => { if (lp && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) { clearTimeout(lp); lp = 0; } }, true);
  const up = () => { clearTimeout(lp); lp = 0; if (lpArm) { const i = lpArm; lpArm = null; openKeyboard(i); } };
  document.addEventListener('pointerup', up, true); document.addEventListener('pointercancel', () => { clearTimeout(lp); lp = 0; lpArm = null; skipClick = false; }, true);
  document.addEventListener('click', e => {
    const i = cand(e); if (!i) return;
    if (vsLocked(i)) { e.preventDefault(); e.stopPropagation(); skipClick = false; app().vsLockMsg(i.closest('.vsRow').dataset.k); return; }      // curseur verrouillé : ni roue ni clavier
    if (kbOn(i)) return;
    if (skipClick) { skipClick = false; e.preventDefault(); e.stopPropagation(); return; }
    if (e.target.closest('.whBack')) return;
    openWheel(i);
  }, true);
  document.addEventListener('contextmenu', e => { if (cand(e)) e.preventDefault(); }, true);
  document.addEventListener('focusout', e => { const i = e.target; if (i && i.matches && i.matches(FIELD_SEL) && i.dataset.kind) i.setAttribute('inputmode', 'none'); }, true);
}
const STD_RES = [[800, 600], [1024, 768], [1280, 720], [1280, 800], [1400, 1050], [1600, 1200], [1920, 1080], [1920, 1200], [3840, 2160], [4096, 2160]];      // résolutions standard des vidéo-projecteurs
function openStd() {
  const w = numOf($('nvResW').value), h = numOf($('nvResH').value), back = mk('whBack');
  back.innerHTML = `<div class="whCard"><b>Résolutions standards</b><div class="stdList">${STD_RES.map(([x, y]) => {
    const [a, c] = root.Parc.aspectOf({ resW: x, resH: y }), n = root.Parc.resLabel(x, y);
    return `<button type="button" class="stdIt${x === w && y === h ? ' c' : ''}" data-w="${x}" data-h="${y}"><span>${n.includes('×') ? '' : n}</span><b>${x} × ${y}</b><em>${a}:${c}</em></button>`;
  }).join('')}</div><button type="button" class="nvBtn ghost">Fermer</button></div>`;
  document.body.append(back);
  const close = () => back.remove();
  back.addEventListener('click', e => {
    const b = e.target.closest('.stdIt');
    if (b) { $('nvResW').value = b.dataset.w; $('nvResH').value = b.dataset.h; nvApply(); close(); }
    else if (e.target === back || e.target.closest('.nvBtn')) close();
  });
}
function wireNv() {
  $('nvStd').onclick = openStd;
  $('nvNew').onclick = () => nvMode($('nvForm').hidden);
  $('nvFixed').onchange = nvFix;
  $('nvSave').onclick = async () => {
    const fixed = $('nvFixed').checked, r = numOf($('nvRatio').value), r2 = fixed ? r : numOf($('nvRatio2').value), w = numOf($('nvResW').value), h = numOf($('nvResH').value), lm = numOf($('nvLm').value);
    if (![r, r2, w, h, lm].every(v => isFinite(v) && v > 0)) { toast('Ratio, résolution et lumens : valeurs positives attendues'); return; }
    if (r2 < r) { toast('Le ratio maxi doit dépasser le ratio mini'); return; }
    const name = await root.Parc.addDialog({ rmin: r, rmax: r2, zoomable: !fixed, resW: Math.round(w), resH: Math.round(h), lm: Math.round(lm) });
    if (name) { app().vpAdded(name); nvMode(false); toast(`« ${name} » ajouté au parc`); }
  };
  Object.keys(NV_STEP).forEach(id => {
    const e = $(id);
    e.addEventListener('input', nvApply);
    e.onkeydown = ev => { if (ev.key === 'Enter') e.blur(); };
    e.onblur = () => { const v = numOf(e.value), [, min, dec] = NV_STEP[id]; e.value = isFinite(v) && v >= min ? numTxt2(v, dec) : NV_DEF[id]; nvApply(); };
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
    const r = row.querySelector('input[type=range]'), pk = a.PARAMS[k]; if (+r.max !== pk.max) r.max = pk.max; if (+r.min !== pk.min) r.min = pk.min; if (+r.step !== pk.step) r.step = pk.step;      // limites proportionnées à l'écran
    if (+r.value !== S[k] && !row.classList.contains('drag')) r.value = S[k];
    const v = row.querySelector('.mval'); if (document.activeElement !== v) v.value = a.fm(S[k]) + ' m';
    row.classList.toggle('locked', !!L[k]); r.disabled = !!L[k];
    const b = row.querySelector('.mlk'); b.innerHTML = L[k] ? ICON_L : ICON_U; b.classList.toggle('on', !!L[k]);
  }
}
document.addEventListener('vp:render', () => { if (!root.VPApp) return; mirrorKpis(); mirrorWarns(); syncSet(); syncOptions(); });

/* ======================================================================
   Préférences › Mise à jour : forcer le rechargement de l'application
   Le navigateur (Safari surtout) garde les fichiers en cache : on les redemande un à un en ignorant le cache, on vide les caches d'application éventuels, puis on recharge.
   Les données (parc, écrans, configurations, préférences) ne sont pas touchées.
   ====================================================================== */
const verOf = t => { const m = /VP_APP_VERSION\s*=\s*'([^']*)'/.exec(t || ''); return m ? m[1] : null; };
async function latestVersion() {
  try { const r = await fetch('version.js?_=' + Date.now(), { cache: 'no-store' }); return r.ok ? verOf(await r.text()) : null; } catch (_) { return null; }
}
/* ---------- Mémoires : bouton d'enregistrement rouge (en haut à droite) ---------- */
const MEM_KEY = 'vp.memos', MEM_MAX = 20;
const memLoadAll = () => { try { const j = JSON.parse(localStorage.getItem(MEM_KEY) || '[]'); return Array.isArray(j) ? j.slice(0, MEM_MAX) : []; } catch (_) { return []; } };
let memos = memLoadAll(), memCur = -1;      // memCur : dernière mémoire enregistrée ou chargée
let memBase = null, memBaseT = 0;      // instantané de référence de la mémoire active : écart = modifications à enregistrer (disquette)
const memLoadX = d => { const r = app().memLoad(d); memRebase(); return r; };
function memRebase() { memBase = null; clearTimeout(memBaseT); memBaseT = setTimeout(() => { try { memBase = JSON.stringify(app().memSnap()); } catch (_) { memBase = null; } memDirtySync(); }, 450); }
function memDirtySync() {
  const b = $('memDisk'); if (!b) return; let dirty = false;
  if (recOn && memCur >= 0 && memCur < memos.length && memBase) { try { dirty = JSON.stringify(app().memSnap()) !== memBase; } catch (_) { dirty = false; } }
  b.hidden = !dirty;
}
setInterval(() => { if (recOn) memDirtySync(); }, 600);
function memUpdate() { const m = memos[memCur]; if (!m) return; m.d = app().memSnap(); m.t = Date.now(); if (!memSaveAll()) return; memRebase(); $('memDisk').hidden = true; memBadge(`${memCur + 1} / ${memos.length} · ${memName(m)} mise à jour`); }
let memBadgeT = 0, recOn = false;      // recOn : mode enregistrement (bouton rond du bandeau bleu)
let memTxt = '', memColl = false;      // texte « i / n · nom » ; memColl : seul le numéro est affiché (à gauche des icônes)
function memBadgeRender() {
  const b = $('memBadge'), nm = $('memNum'); if (!b || !nm) return;
  const k = memTxt.indexOf(' · '), num = (k < 0 ? memTxt : memTxt.slice(0, k)).replace(/ /g, '');
  nm.textContent = num; b.textContent = memTxt;
  b.hidden = !memTxt || memColl; nm.hidden = !memTxt || !memColl;
}
function memBadge(t) { memTxt = t; memBadgeRender(); }      // le nom reste affiché sous les icônes
function memBadgeHide() { memTxt = ''; memBadgeRender(); }
function syncMemNav() { const n = $('memNav'); if (!n) return; if (memCur < 0) memBadgeHide(); n.hidden = !recOn; const none = memos.length < 1; $('memPrev').hidden = none; $('memNext').hidden = none; const t = $('memTrash'); if (t) t.hidden = none; memDirtySync(); const r = $('recBtn'); if (r) { r.classList.toggle('on', recOn); r.setAttribute('aria-pressed', String(recOn)); } }
function memGo(d) {      // + / − : mémoire suivante / précédente (en boucle)
  const n = memos.length; if (!n) return; const i = memCur < 0 || memCur >= n ? (d > 0 ? 0 : n - 1) : (memCur + d + n) % n, r = memLoadX(memos[i].d); memCur = i;
  if (r.ok) memBadge(`${i + 1} / ${n} · ${memName(memos[i])}`); else toast('Mémoire illisible');
}
const memSaveAll = () => { try { localStorage.setItem(MEM_KEY, JSON.stringify(memos)); return true; } catch (_) { toast('Stockage de l’appareil plein : enregistrement impossible'); return false; } };
const memLetters = () => Array.from({ length: MEM_MAX }, (_, i) => String.fromCharCode(65 + i));      // mémo A, B, C… T
const memName = m => m.n || 'mémo ' + m.l;
function memAdd() {
  if (memos.length >= MEM_MAX) { toast('20 mémoires enregistrées : supprimez-en une (appui 1 s sur le bouton rouge)'); return; }
  const used = new Set(memos.filter(x => !x.n).map(x => x.l)), l = memLetters().find(c => !used.has(c)) || 'A';
  memos.push({ l, n: '', t: Date.now(), d: app().memSnap() });
  if (!memSaveAll()) { memos.pop(); return; }
  memCur = memos.length - 1; memRebase(); syncMemNav();
  const b = $('recBtn'); b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse');
  memBadge(`${memos.length} / ${memos.length} · ${memName(memos[memos.length - 1])} enregistrée`); try { navigator.vibrate && navigator.vibrate(30); } catch (_) { /* pas de vibration */ }
}
const TRASH_SVG = '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5"/></svg>';
function memTrash() {      // corbeille : supprime la mémoire active, puis charge la suivante (qui devient l'active) pour pouvoir enchaîner
  const n = memos.length; if (!n) return;
  if (memCur < 0 || memCur >= n) { toast('Choisissez d’abord la mémoire à supprimer avec + ou −'); return; }
  const nm = memName(memos[memCur]); memos.splice(memCur, 1); memSaveAll(); syncMemNav();
  const n2 = memos.length; if (!n2) { memCur = -1; memBadgeHide(); toast(`${nm} supprimée · plus aucune mémoire`); return; }
  if (memCur >= n2) memCur = 0;
  memLoadX(memos[memCur].d); memBadge(`${memCur + 1} / ${n2} · ${memName(memos[memCur])}`); toast(`${nm} supprimée`);
}
/* ---------- Notes des mémos : fenêtre de note (mise en forme), flèches, export jpeg / pdf ---------- */
const NOTE_HL = ['#fff176', '#a5d6a7', '#f8bbd0', '#90caf9', '#ffcc80'], NOTE_FC = ['#e53935', '#fb8c00', '#43a047', '#1e88e5', '#8e24aa'];
const noteDefRgb = () => { const e = document.createElement('span'); e.style.color = 'var(--txt)'; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; };      // couleur de texte par défaut de l'éditeur
const NOTE_KEEP = { cur: 0 };
const safeName = s => (s || 'memo').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 40) || 'memo';
function openNote(i0, onClose) {
  let i = Math.max(0, Math.min(i0, memos.length - 1)), sv = 0;
  const d = mk('valDlg noteDlg');
  d.innerHTML = '<div class="noteCard valCard" role="dialog" aria-label="Note du mémo">'
    + '<div class="noteTop"><input type="text" class="noteNm" maxlength="30" aria-label="Nom du mémo" enterkeyhint="done"><button type="button" class="noteTg" aria-label="Afficher ou masquer la mise en forme" aria-expanded="true">Aa</button><button type="button" class="noteX" aria-label="Fermer">×</button></div>'
    + '<div class="noteTb"><button type="button" data-c="sz-" aria-label="Réduire la police">A<small>−</small></button><button type="button" data-c="sz+" aria-label="Agrandir la police">A<small>+</small></button>'
    + '<button type="button" data-c="bold" aria-label="Gras"><b>G</b></button><button type="button" data-c="underline" aria-label="Souligné"><u>S</u></button><button type="button" data-c="italic" aria-label="Italique"><i>I</i></button>'
    + '<button type="button" data-c="ul" aria-label="Puces">•≡</button><button type="button" data-sw="fc" class="noteBtnFc" aria-label="Couleur de police">A</button><button type="button" data-sw="hl" class="noteBtnHl" aria-label="Surligné">▰</button>'
    + `<div class="noteSw" data-w="fc" hidden>${NOTE_FC.map(c => `<button type="button" data-fc="${c}" style="background:${c}" aria-label="Couleur de police"></button>`).join('')}<button type="button" data-fc="def" aria-label="Couleur par défaut">✕</button></div>`
    + `<div class="noteSw" data-w="hl" hidden>${NOTE_HL.map(c => `<button type="button" data-hl="${c}" style="background:${c}" aria-label="Surligner"></button>`).join('')}<button type="button" data-hl="transparent" aria-label="Retirer le surlignage">✕</button></div>`
    + '</div><div class="noteEd" contenteditable="true" role="textbox" aria-multiline="true" data-ph="Écrire une note…"></div>'
    + '<div class="noteBot"><button type="button" class="noteNav" data-d="-1" aria-label="Mémo précédent">‹</button><span class="noteCnt"></span><button type="button" class="noteNav" data-d="1" aria-label="Mémo suivant">›</button></div></div>';
  const nm = d.querySelector('.noteNm'), ed = d.querySelector('.noteEd'), cnt = d.querySelector('.noteCnt');
  const flush = () => { clearTimeout(sv); const m = memos[i]; if (!m) return; m.note = ed.innerHTML.replace(/^(<br>|\s)+$/, ''); m.n = nm.value.trim(); memSaveAll(); };
  const show = () => { const m = memos[i]; nm.value = m.n || ''; nm.placeholder = 'mémo ' + m.l; ed.innerHTML = m.note || ''; cnt.textContent = `${i + 1} / ${memos.length}`; ed.scrollTop = 0; };
  show();
  const later = () => { clearTimeout(sv); sv = setTimeout(flush, 400); };
  ed.addEventListener('input', later); nm.addEventListener('input', later);
  nm.addEventListener('keydown', e => { if (e.key === 'Enter') nm.blur(); });
  const tb = d.querySelector('.noteTb'); tb.hidden = true; d.querySelector('.noteTg').setAttribute('aria-expanded', 'false'); d.querySelector('.noteTg').classList.add('off');      // mise en forme rétractée par défaut
  tb.addEventListener('pointerdown', e => { if (e.target.closest('button')) e.preventDefault(); });      // garde la sélection du texte
  tb.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; ed.focus();
    const ex = (c, v) => document.execCommand(c, false, v);
    if (b.dataset.sw) { const w = tb.querySelector(`.noteSw[data-w="${b.dataset.sw}"]`), open = w.hidden; tb.querySelectorAll('.noteSw').forEach(x => { x.hidden = true; }); w.hidden = !open; return; }
    if (b.dataset.fc) { ex('foreColor', b.dataset.fc === 'def' ? noteDefRgb() : b.dataset.fc); tb.querySelectorAll('.noteSw').forEach(x => { x.hidden = true; }); }
    else if (b.dataset.hl) { tb.querySelectorAll('.noteSw').forEach(x => { x.hidden = true; }); ex('styleWithCSS', true); if (!ex('hiliteColor', b.dataset.hl)) ex('backColor', b.dataset.hl); ex('styleWithCSS', false); }
    else if (b.dataset.c === 'sz+' || b.dataset.c === 'sz-') { const cur = parseInt(document.queryCommandValue('fontSize'), 10) || 3; ex('fontSize', String(Math.max(1, Math.min(7, cur + (b.dataset.c === 'sz+' ? 1 : -1))))); }
    else if (b.dataset.c === 'ul') ex('insertUnorderedList');
    else if (b.dataset.c) ex(b.dataset.c);
    later();
  });
  const close = () => { flush(); d.remove(); if (onClose) onClose(); };
  d.addEventListener('click', e => {
    if (e.target === d || e.target.closest('.noteX')) { close(); return; }
    const tg = e.target.closest('.noteTg'); if (tg) { const h = tb.hidden = !tb.hidden; tg.setAttribute('aria-expanded', String(!h)); tg.classList.toggle('off', h); return; }
    const nv = e.target.closest('.noteNav'); if (nv) { flush(); i = (i + +nv.dataset.d + memos.length) % memos.length; show(); return; }
  });
  document.body.append(d);
}

const loadH2C = () => window.html2canvas ? Promise.resolve() : new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'vendor/html2canvas.min.js'; s.onload = ok; s.onerror = () => ko(new Error('Bibliothèque d’export introuvable')); document.head.append(s); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const canvasBlob = (cv, q = 0.92) => new Promise(r => cv.toBlob(r, 'image/jpeg', q));
function makePdf(pages) {      // pages : [{w, h, jpg: Uint8Array}] ; une page par image (largeur A4, hauteur proportionnelle)
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const put = x => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); len += u.length; };
  const obj = (id, fn) => { offs[id] = len; put(id + ' 0 obj\n'); fn(); put('\nendobj\n'); };
  const n = pages.length;
  put('%PDF-1.4\n');
  obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => put(`<< /Type /Pages /Count ${n} /Kids [${pages.map((_, k) => `${3 + 3 * k} 0 R`).join(' ')}] >>`));
  pages.forEach((p, k) => {
    const W = 595, H = Math.round(595 * p.h / p.w), pid = 3 + 3 * k, cs = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    obj(pid, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${pid + 2} 0 R >> >> /Contents ${pid + 1} 0 R >>`));
    obj(pid + 1, () => put(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
    obj(pid + 2, () => { put(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpg.length} >>\nstream\n`); put(p.jpg); put('\nendstream'); });
  });
  const total = 3 + 3 * n, xr = len;
  put(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let id = 1; id < total; id++) put(String(offs[id]).padStart(10, '0') + ' 00000 n \n');
  put(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

function openExport(idxs) {
  idxs = idxs.filter(k => memos[k]); if (!idxs.length) return;
  const many = idxs.length > 1;
  const d = mk('valDlg expDlg'), OPTS = [['notes', 'notes', 1], ['v3d', 'vue 3D (actuelle)', 1], ['v2d', 'vues 2D', 0], ['data', 'données', 0], ['calc', 'calculs', 0]];
  d.innerHTML = `<div class="valCard expCard" role="dialog" aria-label="Exporter"><b>Exporter · ${many ? idxs.length + ' mémos' : esc(memName(memos[idxs[0]]))}</b>`
    + OPTS.map(([k, t, on]) => `<label class="expOpt"><input type="checkbox" data-k="${k}"${on ? ' checked' : ''}> ${t}</label>`).join('')
    + '<div class="expFmt"><label><input type="radio" name="expf" value="jpeg" checked> jpeg</label><label><input type="radio" name="expf" value="pdf"> pdf</label></div>'
    + '<input type="text" class="expNm" maxlength="40" placeholder="Nom du fichier (facultatif)" aria-label="Nom du fichier" enterkeyhint="done">'
    + '<label class="expOpt expSep" hidden><input type="checkbox" id="expSep"> séparer les mémos</label>'
    + '<p class="expMsg" aria-live="polite"></p><div class="expBtns"><button type="button" class="expNo">Annuler</button><button type="button" class="expGo">Exporter</button></div></div>';
  const msg = d.querySelector('.expMsg'), go = d.querySelector('.expGo'); let busy = false, files = null;
  const sync = () => { d.querySelector('.expSep').hidden = !(many && d.querySelector('input[name=expf]:checked').value === 'pdf'); };
  d.addEventListener('change', e => { if (e.target.name === 'expf') sync(); });
  d.addEventListener('click', async e => {
    if (busy) return;
    if (e.target === d || e.target.closest('.expNo')) { d.remove(); return; }
    if (e.target.closest('.expShare')) { try { await navigator.share({ files }); } catch (_) { /* annulé */ } return; }      // partage : fichiers seuls, sans titre (iOS en ferait un élément de texte en plus)
    if (e.target.closest('.expSave')) { files.forEach((f, k) => setTimeout(() => { const u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }, k * 400)); return; }
    if (!e.target.closest('.expGo')) return;
    const want = {}; d.querySelectorAll('[data-k]').forEach(c => { want[c.dataset.k] = c.checked; });
    if (!Object.values(want).some(Boolean)) { msg.textContent = 'Cochez au moins un élément.'; return; }
    const fmt = d.querySelector('input[name=expf]:checked').value;
    busy = true; go.disabled = true; msg.textContent = 'Préparation…';
    try { files = await buildExport(idxs, want, fmt, many && $('expSep').checked, (d.querySelector('.expNm').value.trim() ? safeName(d.querySelector('.expNm').value) : ''), t => { msg.textContent = t; }); }
    catch (err) { busy = false; go.disabled = false; msg.textContent = 'Échec de l’export : ' + (err && err.message || err); return; }
    busy = false;
    const b = d.querySelector('.expBtns'); const can = navigator.canShare && navigator.canShare({ files });
    b.innerHTML = '<button type="button" class="expNo">Fermer</button>' + (can ? '<button type="button" class="expGo expShare">Partager</button>' : '<button type="button" class="expGo expSave">Enregistrer</button>');      // Enregistrer : seulement si le partage n'existe pas sur l'appareil
    msg.textContent = `${files.length} fichier${files.length > 1 ? 's' : ''} prêt${files.length > 1 ? 's' : ''}${can ? ' : Partager ouvre le choix habituel (mail, WhatsApp, fichiers, photos…).' : '.'}`;
  });
  document.body.append(d);
}

async function captureMemo(i, want, say) {
  const m = memos[i], label = memName(m);
  await loadH2C();
  const bg = getComputedStyle(document.body).backgroundColor || '#10151b', sc = Math.min(window.devicePixelRatio || 1, 2);
  const skip = el => !!(el.id && ['affBar', 'v2bar', 'v3bar', 'memNav'].includes(el.id)) || (el.classList && el.classList.contains('dispSel'));      // commandes : pas dans l'image
  const cap = (el, o) => window.html2canvas(el, Object.assign({ backgroundColor: bg, scale: sc, logging: false, useCORS: true, ignoreElements: skip }, o || {}));
  const shots = [];      // {name, canvas}
  const r = memLoadX(m.d); memCur = memos.indexOf(m); if (!r.ok) throw new Error('mémoire illisible');
  const navB = k => document.querySelector(`#nav [data-p="${k}"]`);
  const prevBtn = document.querySelector('#nav [data-p].on') || navB('3d'), band0 = document.body.classList.contains('noBand') ? false : true;
  const pg0 = Math.round($('bandTrack').scrollLeft / Math.max(1, $('bandTrack').clientWidth));
  const v2b = document.querySelector('#v2bar [data-v].on'), v2k = v2b ? v2b.dataset.v : 'face';
  if (want.notes) {
    say('Notes…');
    const box = mk('noteOut'); box.style.cssText = 'position:fixed;left:-10000px;top:0;width:720px;padding:36px;background:#fff;color:#111;font:20px/1.4 -apple-system,Helvetica,Arial,sans-serif;box-sizing:border-box';
    box.innerHTML = `<h1 style="margin:0 0 18px;font-size:32px">${esc(label)}</h1><div class="noteBody">${m.note || '<i style="color:#888">(note vide)</i>'}</div>`;
    const dr = noteDefRgb().replace(/\s/g, ''); box.querySelectorAll('[color],[style]').forEach(el => { const c = (el.style.color || el.getAttribute('color') || '').replace(/\s/g, ''); if (c && (c === dr || c === '#ececec')) { el.style.color = '#111'; el.removeAttribute('color'); } });
    document.body.append(box); try { shots.push({ name: 'notes', canvas: await cap(box, { backgroundColor: '#ffffff' }) }); } finally { box.remove(); }
  }
  const view = async (key, k, nmk) => { navB(key).click(); await sleep(700); if (k) { document.querySelector(`#v2bar [data-v="${k}"]`).click(); await sleep(500); } shots.push({ name: nmk, canvas: await cap($('p-calc')) }); };
  try {
    if (want.v3d) { say('Vue 3D…'); await view('3d', null, 'vue 3D'); }
    if (want.v2d) { for (const [k, t] of [['face', 'face'], ['side', 'côté'], ['top', 'dessus']]) { say('Vue 2D ' + t + '…'); await view('calc', k, 'vue 2D ' + t); } }
    if (want.data || want.calc) {
      if (!document.body.classList.contains('is2d') && !document.body.classList.contains('is3d')) { navB('calc').click(); await sleep(600); }
      if (document.body.classList.contains('noBand')) { $('mBandBtn').click(); await sleep(500); }
      for (const [k, idx, id, t] of [['data', 0, 'bpData', 'données'], ['calc', 1, 'bpCalc', 'calculs']]) {
        if (!want[k]) continue; say(t[0].toUpperCase() + t.slice(1) + '…');
        const tr = $('bandTrack'); tr.scrollTo({ left: tr.clientWidth * idx }); await sleep(450);
        shots.push({ name: t, canvas: await cap($(id), { width: Math.max($(id).scrollWidth, $(id).clientWidth), height: Math.max($(id).scrollHeight, $(id).clientHeight) }) });
      }
    }
  } finally {
    if (want.v2d) { const b = document.querySelector(`#v2bar [data-v="${v2k}"]`); if (b) b.click(); }
    prevBtn.click(); await sleep(300);
    if (!band0 && !document.body.classList.contains('noBand')) $('mBandBtn').click();
    $('bandTrack').scrollTo({ left: $('bandTrack').clientWidth * pg0 });
  }
  return shots;
}
async function buildExport(idxs, want, fmt, separate, custom, say) {
  const multi = idxs.length > 1, groups = [];
  for (const k of idxs) groups.push({ i: k, shots: await captureMemo(k, want, multi ? t => say(`${memName(memos[k])} : ${t}`) : say) });
  say('Création des fichiers…');
  const bs = g => (multi ? `${g.i + 1} ` : '') + safeName(memName(memos[g.i])), pre = custom ? custom + ' - ' : '';
  const toPdf = async (shots, name) => { const pages = []; for (const s of shots) { const b = await canvasBlob(s.canvas); pages.push({ w: s.canvas.width, h: s.canvas.height, jpg: new Uint8Array(await b.arrayBuffer()) }); } return new File([makePdf(pages)], name, { type: 'application/pdf' }); };
  if (fmt === 'pdf') {
    if (!multi) return [await toPdf(groups[0].shots, `${custom || bs(groups[0])}.pdf`)];
    if (separate) { const out = []; for (const g of groups) out.push(await toPdf(g.shots, `${pre}${bs(g)}.pdf`)); return out; }
    return [await toPdf(groups.flatMap(g => g.shots), `${custom || 'Mémos ' + groups.length}.pdf`)];
  }
  const out = []; for (const g of groups) for (const s of g.shots) out.push(new File([await canvasBlob(s.canvas)], `${multi ? pre + bs(g) : custom || bs(g)} - ${s.name}.jpg`, { type: 'image/jpeg' }));
  return out;
}

function openMemos() {
  const d = mk('valDlg memDlg'); let arm = -1, armT = 0, armAll = '', armAllT = 0; const sel = new Set();
  const draw = () => {
    const ns = sel.size;
    d.innerHTML = `<div class="memCard valCard" role="dialog" aria-label="Mémoires"><b>${memos.length ? (memCur >= 0 && memCur < memos.length ? `Mémo ${memCur + 1}/${memos.length}` : `Mémos (${memos.length})`) : 'Mémos'}</b>`
      + (memos.length ? `<div class="memList">${memos.map((m, i) => `<div class="memRow${i === memCur ? ' act' : ''}" data-i="${i}"><input type="checkbox" class="memCk" aria-label="Sélectionner ce mémo"${sel.has(i) ? ' checked' : ''}><span class="memNo">${i + 1}</span><button type="button" class="memNm" data-a="load">${esc(memName(m))}</button>`
        + '<button type="button" class="memIc" data-a="edit" aria-label="Renommer"><svg viewBox="0 0 24 24"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 7l3 3"/></svg></button>'
        + `<button type="button" class="memNote${m.note ? ' has' : ''}" data-a="note" aria-label="Note">note</button>`
        + `<button type="button" class="memIc${arm === i ? ' arm' : ''}" data-a="del" aria-label="Supprimer">${TRASH_SVG}</button></div>`).join('')}</div>`
        + `<div class="memAct"><button type="button" class="memLk" data-a="selall">${ns === memos.length ? 'Tout désélectionner' : 'Tout sélectionner'}</button>`
        + `<button type="button" class="memDel${armAll === 'sel' ? ' arm' : ''}" data-a="delsel"${ns ? '' : ' disabled'}>${armAll === 'sel' ? 'Confirmer ?' : `Supprimer la sélection${ns ? ' (' + ns + ')' : ''}`}</button></div>`
        : '<p class="memEmpty">Aucune mémoire. Un clic sur le bouton rouge enregistre la configuration en cours.</p>')
      + `<small class="memHint">Toucher un nom recharge la configuration · stylo : donner un nom · « mémo A, B, C… » par défaut</small><div class="memFoot"><button type="button" class="memExp" data-a="export"${ns ? '' : ' disabled'}>${ns ? `Exporter (${ns})` : 'Exporter'}</button><button type="button" class="valOk">Fermer</button></div></div>`;
  };
  draw();
  const drop = idx => {      // supprime les mémoires d'indices idx ; la mémoire active est oubliée si elle en fait partie
    const act = memCur >= 0 ? memos[memCur] : null; memos = memos.filter((_, k) => !idx.includes(k)); memCur = act ? memos.indexOf(act) : -1; memSaveAll(); syncMemNav(); sel.clear(); arm = -1; armAll = '';
  };
  d.addEventListener('change', e => {
    const ck = e.target.closest('.memCk'); if (ck) { const i = +ck.closest('.memRow').dataset.i; if (ck.checked) sel.add(i); else sel.delete(i); draw(); }
  });
  d.addEventListener('click', e => {
    if (e.target === d || e.target.closest('.valOk')) { d.remove(); return; }
    const btn = e.target.closest('button[data-a]'); if (!btn) return; const a = btn.dataset.a, row = btn.closest('.memRow');
    if (a === 'export') { if (!sel.size) return; openExport([...sel].sort((p, q) => p - q)); return; }
    if (a === 'selall') { if (sel.size === memos.length) sel.clear(); else memos.forEach((_, k) => sel.add(k)); draw(); return; }
    if (a === 'delsel' || a === 'delall') {
      const k = a === 'delsel' ? 'sel' : 'all';
      if (armAll === k) { clearTimeout(armAllT); drop(a === 'delall' ? memos.map((_, q) => q) : [...sel]); draw(); }
      else { armAll = k; clearTimeout(armAllT); armAllT = setTimeout(() => { armAll = ''; draw(); }, 3000); draw(); }
      return;
    }
    if (!row) return; const i = +row.dataset.i, m = memos[i]; if (!m) return;
    if (a === 'load') { const r = memLoadX(m.d); memCur = i; if (r.ok) memBadge(`${i + 1} / ${memos.length} · ${memName(m)}`); d.remove(); toast(r.ok ? `Mémoire ${i + 1} chargée : ${memName(m)}${r.missingVp ? ' (VP absent du parc : VP actuel conservé)' : ''}` : 'Mémoire illisible'); }
    else if (a === 'note') openNote(i, draw);
    else if (a === 'del') { if (arm === i) { clearTimeout(armT); drop([i]); } else { arm = i; clearTimeout(armT); armT = setTimeout(() => { arm = -1; draw(); }, 3000); } draw(); }
    else if (a === 'edit') {
      const nm = row.querySelector('.memNm'), inp = document.createElement('input'); inp.className = 'memIn'; inp.type = 'text'; inp.maxLength = 30; inp.value = m.n || ''; inp.placeholder = 'mémo ' + m.l; inp.setAttribute('enterkeyhint', 'done');
      nm.replaceWith(inp); inp.focus(); inp.select();
      const fin = () => { m.n = inp.value.trim(); memSaveAll(); draw(); };
      inp.addEventListener('blur', fin); inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') inp.blur(); else if (ev.key === 'Escape') { inp.value = m.n || ''; inp.blur(); } });
    }
  });
  document.body.append(d);
}
function buildRec() {
  const b = $('recBtn'); if (!b) return;
  b.onclick = () => { recOn = !recOn; syncMemNav(); };      // active / désactive le mode enregistrement (ligne d'icônes en haut)
  $('memNext').onclick = () => memGo(1); $('memPrev').onclick = () => memGo(-1); $('memTrash').onclick = memTrash; $('memSave').onclick = memAdd; $('memDisk').onclick = memUpdate; $('memCog').onclick = openMemos; $('memBadge').onclick = () => { memColl = true; memBadgeRender(); }; $('memNum').onclick = () => { memColl = false; memBadgeRender(); }; syncMemNav();
}
function buildSliderBox() {
  const box = $('sliderBox'); if (!box) return;
  box.innerHTML = '<h3>Limites des curseurs</h3><p class="sub subS">Les curseurs de position (recul, centrage, hauteur) et d’écran s’adaptent à la taille de l’écran : plus il est grand, plus leur course s’allonge, avec un minimum garanti. '
    + 'Au-delà de 30 m, le pas passe de 5 à 10 cm pour que le glissement reste confortable. Ces valeurs peuvent être ajustées à votre convenance ; elles sont mémorisées sur cet appareil.</p>'
    + '<button type="button" class="hbtn" id="slcBtn">Modifier les valeurs des curseurs</button>';
  $('slcBtn').onclick = openSlc;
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
  buildShell(); buildOptions(); buildSet(); buildUpdate(); buildSliderBox(); buildRec(); wireNv(); wireFields();
  /* Réglages : les blocs restent toujours déployés (plus de repli par appui sur le titre) */
  const par = $('params');
  par.addEventListener('click', e => { if (e.target.closest('.card > h2') && !e.target.closest('button')) { e.stopPropagation(); } }, true);
  const unfold = () => qa('#params .card.collapsed').forEach(c => c.classList.remove('collapsed'));
  new MutationObserver(unfold).observe(par, { subtree: true, attributes: true, attributeFilter: ['class'] }); unfold();
  new MutationObserver(() => document.body.classList.toggle('detOpen', $('details').classList.contains('open'))).observe($('details'), { attributes: true, attributeFilter: ['class'] });
  /* les calculs sont toujours actifs (plus d'interrupteur vert) */
  a.setSim(true);
  a.navTo('3d');
  mirrorKpis(); mirrorWarns(); mirrorSim(); syncSet(); syncOptions();
  addEventListener('orientationchange', relayout);
  if (/[?&]maj=/.test(location.search)) history.replaceState(null, '', location.pathname);      // retour d'une mise à jour forcée : on retire le paramètre de l'adresse
}
document.addEventListener('DOMContentLoaded', start);
})(window);


/* ---- Données et calculs : menu des configs · « + » (choisir des lignes dans Calculs) · disquette (enregistrer les nouvelles lignes) ---- */
(function () {
  const mk = (cls, tag = 'div') => { const e = document.createElement(tag); if (cls) e.className = cls; return e; }, app = () => window.VPApp;
  const h = document.querySelector('#p-data .dlCalc h3'); if (!h) return;
  h.classList.add('dlCalcH');
  const wrap = mk('dlCfg'), sel = mk('', 'select'), add = mk('dlCfgB', 'button'), disk = mk('dlCfgB dlDisk', 'button');
  sel.id = 'dlCfgSel'; sel.setAttribute('aria-label', 'Configuration');
  add.type = 'button'; add.id = 'dlAdd'; add.textContent = '+'; add.setAttribute('aria-label', 'Ajouter des lignes de calcul'); add.title = 'Ajouter des lignes de calcul';
  disk.type = 'button'; disk.id = 'dlDisk'; disk.setAttribute('aria-label', 'Enregistrer les nouvelles lignes dans une configuration'); disk.title = 'Enregistrer les nouvelles lignes';
  disk.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M8 3v5h7V3M7 21v-7h10v7"/></svg>';
  wrap.append(sel, add, disk); h.append(wrap);
  const refresh = () => {
    const a = app(); if (!a || !a.cfgInfo) return; const i = a.cfgInfo();
    const html = i.list.map(c => `<option value="${c.id}"${c.id === i.cur ? ' selected' : ''}>${c.name.replace(/</g, '&lt;')}</option>`).join('');
    if (sel.dataset.h !== html) { sel.dataset.h = html; sel.innerHTML = html; }
    sel.value = i.cur; disk.disabled = !i.fresh; disk.classList.toggle('on', !!i.fresh);
  };
  document.addEventListener('vp:cfg', refresh); refresh();
  sel.onchange = () => app().cfgPick(sel.value);
  add.onclick = () => { app().pickStart(); window.vpGoCalculs(); };
  document.addEventListener('vp:pickdone', () => app().navTo('data'));
  disk.onclick = () => {
    if (disk.disabled) return; const a = app(), i = a.cfgInfo();
    const ov = mk('dlOv'), box = mk('dlBox');
    box.innerHTML = `<h4>Enregistrer ${i.fresh} nouvelle${i.fresh > 1 ? 's' : ''} ligne${i.fresh > 1 ? 's' : ''}</h4><p>Dans une configuration existante :</p>`
      + `<div class="dlList">${i.list.map(c => `<button type="button" data-id="${c.id}">${c.name.replace(/</g, '&lt;')}</button>`).join('')}</div>`
      + `<p>ou dans une nouvelle :</p><div class="dlNew"><input type="text" maxlength="30" placeholder="nom de la configuration"><button type="button" data-new="1">créer</button></div>`
      + `<button type="button" class="dlX" data-x="1">annuler</button>`;
    ov.append(box); document.body.append(ov);
    const close = () => ov.remove();
    ov.onclick = e => {
      if (e.target === ov || e.target.closest('[data-x]')) return close();
      const b = e.target.closest('button[data-id]'); if (b) { close(); a.tmpSave(b.dataset.id); return; }
      if (e.target.closest('[data-new]')) { const nm = box.querySelector('input').value; close(); a.tmpSave(null, nm); }
    };
  };
})();
