// Petites animations (couverture, fiches) et son du site. Fonctionne aussi sans la 3D.
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cover = document.getElementById('accueil'), body = document.body;

  // ---------- couverture : les écrans suivent doucement la souris ----------
  let tx = 0, ty = 0, x = 0, y = 0, on = false;
  const seen = () => scrollY < cover.offsetHeight;
  const tick = () => {
    x += (tx - x) * .07; y += (ty - y) * .07;
    cover.style.setProperty('--mx', x.toFixed(3)); cover.style.setProperty('--my', y.toFixed(3));
    on = seen() && Math.abs(tx - x) + Math.abs(ty - y) > .003; if (on) requestAnimationFrame(tick);
  };
  if (!calm) addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1;
    if (!on && seen()) { on = true; requestAnimationFrame(tick); }
  }, { passive: true });
  const place = () => body.classList.toggle('at-cover', scrollY < cover.offsetHeight * .4);
  addEventListener('scroll', place, { passive: true }); place();

  // ---------- fiches : parallaxe légère ----------
  document.querySelectorAll('.case').forEach(c => {
    const sl = [...c.querySelectorAll('.slide')]; let wait = false;
    const run = () => { wait = false; sl.forEach(s => { const r = s.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) s.style.setProperty('--q', Math.max(-1, Math.min(1, (r.top + r.height / 2 - innerHeight / 2) / innerHeight)).toFixed(3)); }); };
    if (!calm) c.addEventListener('scroll', () => { if (!wait) { wait = true; requestAnimationFrame(run); } }, { passive: true });
  });

  // ---------- son ----------
  // Pour changer un son : remplace le fichier du même nom dans galerie/son/
  const DIR = new URL('son/', document.currentScript.src).href;
  const VOL = { ambiance: .32, souffle: .3, clic: .22 }, FADE = 4;
  let ctx, master, filter, buf = {}, timer = 0, active = false, lastPass = 0;
  const btn = document.createElement('button');
  btn.className = 'son'; btn.type = 'button'; btn.innerHTML = '<b></b><b></b><b></b><b></b>'; body.appendChild(btn);
  const label = () => { btn.setAttribute('aria-pressed', active); btn.dataset.txt = active ? 'Couper le son' : 'Activer le son'; btn.setAttribute('aria-label', btn.dataset.txt); };
  const play = (n, vol = 1, rate = 1) => {
    if (!active || !buf[n] || ctx.state !== 'running') return;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[n]; s.playbackRate.value = rate; g.gain.value = VOL[n] * vol; s.connect(g).connect(master); s.start();
  };
  // boucle sans coupure : chaque passage se fond dans le suivant
  const loop = at => {
    const b = buf.ambiance; if (!b) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(), f = Math.min(FADE, b.duration / 4), end = at + b.duration;
    s.buffer = b; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(VOL.ambiance, at + f);
    g.gain.setValueAtTime(VOL.ambiance, end - f); g.gain.linearRampToValueAtTime(0, end);
    s.connect(g).connect(filter); s.start(at); next = end - f;
  };
  let next = 0;
  const fade = (v, d = .8) => { const t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(v, t, d / 3); };
  const start = async () => {
    active = true; label();
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
        filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 9000; filter.connect(master);
        ctx.resume();
        await Promise.all(Object.keys(VOL).map(async n => { const r = await fetch(DIR + n + '.mp3'); if (r.ok) buf[n] = await ctx.decodeAudioData(await r.arrayBuffer()); }));
        loop(ctx.currentTime + .05);
        timer = setInterval(() => { if (ctx.state === 'running' && ctx.currentTime > next - 2) loop(next); }, 500);
      }
      if (!active) return;
      await ctx.resume(); fade(1, 2.5);
    } catch (e) { console.warn('Son indisponible', e); active = false; label(); }
  };
  const stop = () => { active = false; label(); if (ctx) { fade(0, .5); setTimeout(() => { if (!active) ctx.suspend(); }, 700); } };
  const keep = v => { try { localStorage.setItem('son', v); } catch (e) { /* navigation privée */ } };
  btn.addEventListener('click', () => { btn.classList.remove('hey'); if (active) { stop(); keep('0'); } else { start(); keep('1'); } });
  label();

  document.addEventListener('visibilitychange', () => { if (!ctx || !active) return; if (document.hidden) { fade(0, .3); setTimeout(() => document.hidden && ctx.suspend(), 400); } else ctx.resume().then(() => fade(1, 1)); });
  document.addEventListener('click', e => { if (e.target.closest('a, button, .card') && !e.target.closest('.son')) play('clic'); }, true);
  addEventListener('g3', ({ detail }) => {
    if (!ctx) return;
    const now = performance.now();
    if (detail === 'passe') { if (now - lastPass > 1400) { lastPass = now; play('souffle', .4, 1.12); } }
    else { lastPass = now; play('souffle', detail === 'plonge' ? 1 : .6, detail === 'plonge' ? .92 : 1.1); filter.frequency.setTargetAtTime(detail === 'plonge' ? 1100 : 9000, ctx.currentTime, .5); }   // dans une fiche, l'ambiance passe en retrait
  });

  // visiteur qui avait déjà activé le son : il repart à son premier geste (les navigateurs l'exigent)
  let saved = null; try { saved = localStorage.getItem('son'); } catch (e) { /* idem */ }
  if (saved === '1') addEventListener('pointerdown', e => { if (!active && !e.target.closest('.son')) start(); }, { once: true });
  else if (saved === null) setTimeout(() => { btn.classList.add('hey'); setTimeout(() => btn.classList.remove('hey'), 5000); }, 4200);
})();
