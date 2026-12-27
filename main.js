(() => {
  const root = document.documentElement;
  const slides = [...document.querySelectorAll('.slide')];
  // En 3D, les pages d'un projet vivent dans sa fiche : elles sortent du défilement principal
  const tops = slides.filter(s => !root.classList.contains('g3d') || !s.closest('.case'));

  // Échelle de l'artboard 1920×1080 sur la largeur de la fenêtre
  const fit = () => root.style.setProperty('--s', document.documentElement.clientWidth / 1920);
  fit();
  addEventListener('resize', fit);

  // Titre de couverture découpé en lettres
  document.querySelectorAll('#accueil .sy').forEach(el => {
    el.classList.add('split');
    el.innerHTML = [...el.textContent].map((c, i) => `<span class="ch" style="transition-delay:${150 + i * 55}ms">${c}</span>`).join('');
  });

  // Prépare les animations d'apparition (décalage progressif)
  slides.forEach(slide => {
    let i = 0;
    [...slide.querySelector('.stage').children].forEach(el => {
      if (el.matches('.fr, .fb, .ft, .halo, .split, .mk') || el.classList.contains('a') && !el.classList.contains('card')) return;
      el.classList.add('rv');
      if (el.classList.contains('sy')) el.classList.add('ttl');
      if (el.classList.contains('mk')) { el.classList.add('bg'); return; }
      el.style.transitionDelay = `${Math.min(i++ * 45, 700)}ms`;
    });
  });

  // Navigation par points
  const nav = document.getElementById('nav');
  slides.forEach((s, n) => { if (!s.id) s.id = `slide-${n + 1}`; });
  const dots = tops.map((s, n) => {
    const a = document.createElement('a');
    a.href = `#${s.id}`;
    a.title = `${String(n + 1).padStart(2, '0')} · ${s.dataset.title}`;
    nav.appendChild(a);
    return a;
  });

  // Compteurs (slide contact)
  const runCount = el => {
    const to = +el.dataset.to, pre = el.dataset.prefix || '', t0 = performance.now(), d = 1400;
    const step = now => {
      const p = Math.min((now - t0) / d, 1), e = 1 - Math.pow(1 - p, 4);
      el.textContent = pre + Math.round(to * e);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  // Apparition à l'entrée, réinitialisation à la sortie (les animations rejouent)
  let ready = false;
  const show = s => {
    if (s.classList.contains('in')) return;
    s.classList.add('in');
    s.querySelectorAll('.count').forEach(runCount);
  };
  // Téléphone : chaque élément apparaît quand il entre à l'écran
  const mob = matchMedia('(max-width: 760px)').matches;
  let startMob = () => {};
  if (mob) {
    document.querySelectorAll('.stage .t br, .stage .ul br').forEach(b => b.replaceWith(' '));
    document.querySelectorAll('.stage > p.t:not(.sy-m)').forEach(el => { if (/^0\d$/.test(el.textContent.trim())) el.classList.add('m-num'); });
    document.querySelectorAll('.hd.r1').forEach(el => { el.textContent = el.textContent.replace(/\s+(\d+) \/ (\d+)/, ' — $1/$2'); });
    document.querySelectorAll('.stage').forEach(stage => {
      const kids = () => [...stage.children];
      // Visuels regroupés dans un carrousel à glisser
      const cards = kids().filter(el => el.classList.contains('card'));
      if (cards.length) {
        const rail = document.createElement('div');
        rail.className = 'm-rail' + (cards.length === 1 ? ' one' : '');
        cards[0].before(rail);
        cards.forEach(c => {
          const it = document.createElement('figure');
          it.className = 'm-item';
          const cap = c.nextElementSibling;
          rail.appendChild(it); it.appendChild(c);
          if (cap && cap.matches('.lh14')) it.appendChild(cap);
        });
        if (cards.length > 1) {
          const hint = document.createElement('p');
          hint.className = 'm-hint';
          hint.textContent = `${cards.length} visuels · glisse →`;
          rail.after(hint);
        }
      }
      // Paires libellé / valeur (même ligne dans la maquette)
      if (stage.closest('#accueil')) return;
      kids().forEach(el => {
        const nx = el.nextElementSibling;
        if (!nx || !el.matches('.t:not(.sy):not(.sy-m):not(.hd)') || !nx.matches('.t:not(.hd)') || !el.style.top || el.style.top !== nx.style.top) return;
        const row = document.createElement('div');
        row.className = 'm-row';
        el.before(row); row.append(el, nx);
      });
      // Étapes et chiffres numérotés en cartes
      kids().forEach(el => {
        if (!el.matches('.sy-m') || !/^\+?\d+$/.test(el.textContent.trim())) return;
        const box = document.createElement('div');
        box.className = 'm-step' + (el.querySelector('.count') ? ' stat' : '');
        el.before(box);
        let n = el.nextElementSibling;
        box.appendChild(el);
        while (n && n.matches('.t:not(.sy):not(.sy-m):not(.hd)') && !n.matches('.lh15.w[style*="width:627px"]')) { const nn = n.nextElementSibling; box.appendChild(n); n = nn; }
      });
    });
    document.querySelectorAll('.rv').forEach(el => { el.style.transitionDelay = '0ms'; });
    startMob = () => {
      const io2 = new IntersectionObserver(entries => entries.forEach(en => {
        if (!en.isIntersecting || en.target.classList.contains('in')) return;
        en.target.classList.add('in');
        en.target.querySelectorAll('.count').forEach(runCount);
      }), { rootMargin: '0px 0px -8% 0px' });
      document.querySelectorAll('.rv, #accueil').forEach(el => io2.observe(el));
    };
  }
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting && en.intersectionRatio >= 0.18) { if (ready) show(en.target); }
      else if (!en.isIntersecting) en.target.classList.remove('in');
    });
  }, { threshold: [0, 0.18] });
  if (!mob) slides.forEach(s => io.observe(s));

  // Slide courante + barre de progression
  const bar = document.getElementById('bar');
  const onScroll = () => {
    const mid = scrollY + innerHeight / 2;
    let cur = 0;
    tops.forEach((s, n) => { if (s.offsetTop <= mid) cur = n; });
    dots.forEach((d, n) => d.classList.toggle('cur', n === cur));
    slides.forEach(s => {
      const r = s.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight) s.style.setProperty('--p', ((r.top + r.height / 2 - innerHeight / 2) / innerHeight).toFixed(3));
    });
    const max = document.body.scrollHeight - innerHeight;
    bar.style.width = `${max > 0 ? (scrollY / max) * 100 : 0}%`;
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ---------- Intro d'ouverture ----------
  const intro = document.createElement('div');
  intro.className = 'intro';
  const name = 'AURÉLIEN TOTOBE';
  intro.innerHTML = `<div class="nm">${[...name].map((c, i) => `<span class="${i > 8 ? 'o' : ''}" style="animation-delay:${i * 45}ms">${c}</span>`).join('')}</div>
    <div class="sub">Graphic designer · Portfolio 2026</div><div class="ct">0</div><div class="ln"></div>`;
  document.body.prepend(intro);
  document.body.classList.add('loading');
  const ct = intro.querySelector('.ct'), ln = intro.querySelector('.ln'), t0 = performance.now(), dur = 1700;
  const tick = now => {
    const p = Math.min((now - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
    ct.textContent = Math.round(e * 100);
    ln.style.width = `${e * 100}%`;
    if (p < 1) return requestAnimationFrame(tick);
    intro.classList.add('out');
    document.body.classList.remove('loading');
    setTimeout(() => {
      ready = true;
      if (mob) return startMob();
      slides.forEach(s => { const r = s.getBoundingClientRect(); if (r.top < innerHeight * .82 && r.bottom > innerHeight * .18) show(s); });
    }, 350);
    setTimeout(() => intro.remove(), 1200);
  };
  requestAnimationFrame(tick);

  // ---------- Visionneuse plein écran des visuels ----------
  const lb = document.createElement('div');
  lb.className = 'lb';
  lb.innerHTML = '<button class="lb-x" aria-label="Fermer">×</button><button class="lb-n lb-p" aria-label="Précédent">‹</button><figure><img alt=""><aside class="lb-info"></aside></figure><button class="lb-n lb-f" aria-label="Suivant">›</button>';
  document.body.appendChild(lb);
  const lbImg = lb.querySelector('img'), lbInfo = lb.querySelector('.lb-info');
  let group = [], gi = 0;
  const srcOf = c => { const im = c.querySelector('img'); return im ? im.src : getComputedStyle(c).backgroundImage.slice(5, -2); };
  const capOf = c => { const im = c.querySelector('img'); return im ? im.alt : c.getAttribute('aria-label'); };

  // Fiches détails par création (clé = nom du fichier image)
  const TDL = 'Alternance chez The Digital Lovers (agence)';
  const STORY = 'Story Instagram 1080 × 1920';
  const PS = ['Photoshop', 'Camera Raw'];
  const INFO = {
    'food-bingsu-the.png':    { cat: 'Stories food', client: 'Bigbang', cadre: TDL, format: STORY, tools: PS, note: 'Décliné sur le même principe graphique que la version sésame noir.' },
    'food-bingsu-sesame.png': { cat: 'Stories food', client: 'Bigbang', cadre: TDL, format: STORY, tools: PS, note: 'Décliné sur le même principe graphique que la version thé vert.' },
    'food-wamys.png':         { cat: 'Stories food', client: 'Wamy’s', cadre: TDL, format: STORY, tools: PS },
    'food-cardi.png':         { cat: 'Stories food', client: 'Cardi Street', cadre: TDL, format: STORY, tools: PS },
    'food-gangs.jpg':         { cat: 'Stories food', client: 'Wamy’s', cadre: TDL, format: STORY, tools: PS },
    'koboon-1.jpg': { cat: 'Koboon', client: 'Koboon, street food thaï (Montpellier, Toulouse)', cadre: TDL, format: STORY, tools: PS, note: 'Photos des plats fournies par l’agence. Story publiée sur le compte Instagram de Koboon.' },
    'koboon-2.jpg': { cat: 'Koboon', client: 'Koboon, street food thaï (Montpellier, Toulouse)', cadre: TDL, format: STORY, tools: PS, note: 'Styles de calque (biseautage, contour, ombre portée) pour donner du relief.' },
    'koboon-3.jpg': { cat: 'Koboon', client: 'Koboon, street food thaï (Montpellier, Toulouse)', cadre: TDL, format: STORY, tools: PS, note: 'Feuille de bananier, tissu thaï et jaune de la marque.' },
    'foot-1.jpg': { cat: 'Affiches football', client: 'What You Want (conciergerie)', cadre: TDL, format: STORY, tools: PS, note: 'Mise en scène dramatique et nocturne inspirée des affiches de Ligue des Champions.' },
    'foot-2.jpg': { cat: 'Affiches football', client: 'What You Want (conciergerie)', cadre: TDL, format: STORY, tools: PS, note: 'Silhouettes en débordement du cadre et typographie incurvée en 3D.' },
    'foot-3.jpg': { cat: 'Affiches football', client: 'Cardi Street', format: STORY, tools: PS },
    'foot-4.jpg': { cat: 'Affiches football', client: 'What You Want (conciergerie)', cadre: TDL, format: STORY, tools: PS, note: 'Détourage et étalonnage pour renforcer les lumières de stade.' },
    'foot-5.jpg': { cat: 'Affiches football', client: 'What You Want (conciergerie)', cadre: TDL, format: STORY, tools: PS },
    'graph-1.png': { cat: 'Stories graphiques', client: 'Les Têtes Brûlées (restaurant)', format: STORY, note: 'Titre, horaires puis adresse : une lecture en moins de trois secondes.' },
    'graph-2.png': { cat: 'Stories graphiques', client: 'Hanaa (restaurant)', format: STORY, note: 'Typographie reprenant l’identité du lieu.' },
    'infographie.png': { cat: 'Datavisualisation', client: 'Silence des sources', cadre: 'Projet de 3e année, création digitale', format: 'Infographie verticale', tools: ['Photoshop', 'Adobe Stock'], note: 'Rouge dominant, texture de sol asséché, typographie au rendu manuscrit.' },
    'ciao.jpg': { cat: 'Post Instagram', client: 'CIAO (boisson de Squeezie, Léna Situations et Inoxtag)', cadre: 'Projet personnel, non commandité', format: 'Post Instagram carré 1:1', tools: ['Photoshop'] },
  };
  const LOGOS = ['MAD', 'Vaninaslight', 'Din’s Factory', 'Cocona'];
  const infoOf = c => {
    const file = srcOf(c).split('/').pop().split('?')[0];
    if (file.startsWith('logo-')) {
      const n = LOGOS[[...c.closest('.stage').querySelectorAll('.card')].indexOf(c)];
      return { cat: 'Logotype', client: n, cadre: 'Commande client réelle', format: 'Logo + charte et fichiers sources', tools: ['Croquis à la main', 'Illustrator', 'Mockups'] };
    }
    return INFO[file] || {};
  };
  const showLb = () => {
    const c = group[gi], d = infoOf(c);
    lbImg.src = srcOf(c);
    const row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : '';
    lbInfo.innerHTML = `<p class="lb-cat">${d.cat || ''} · ${String(gi + 1).padStart(2, '0')}/${String(group.length).padStart(2, '0')}</p>
      <h3>${capOf(c)}</h3>
      <dl>${row('Client', d.client)}${row('Cadre', d.cadre)}${row('Format', d.format)}</dl>
      ${d.tools ? `<p class="lb-k">Logiciels</p><div class="lb-tools">${d.tools.map(t => `<span>${t}</span>`).join('')}</div>` : ''}
      ${d.note ? `<p class="lb-note">${d.note}</p>` : ''}`;
    lb.classList.toggle('solo', group.length < 2);
  };
  document.querySelectorAll('.card').forEach(c => {
    c.classList.add('zoom');
    c.addEventListener('click', () => {
      group = [...c.closest('.stage').querySelectorAll('.card')];
      gi = group.indexOf(c); showLb(); lb.classList.add('open');
    });
  });
  const step = d => { gi = (gi + d + group.length) % group.length; showLb(); };
  lb.querySelector('.lb-p').onclick = e => { e.stopPropagation(); step(-1); };
  lb.querySelector('.lb-f').onclick = e => { e.stopPropagation(); step(1); };
  lb.addEventListener('click', e => { if (e.target === lb || e.target.matches('.lb-x')) lb.classList.remove('open'); });

  // Clavier : flèches / PageUp / PageDown pour passer d'une slide à l'autre
  addEventListener('keydown', e => {
    if (lb.classList.contains('open')) {
      if (e.key === 'Escape') lb.classList.remove('open');
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
      e.preventDefault();
      return;
    }
    if (document.querySelector('.case.open')) return;
    const next = ['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key);
    const prev = ['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key);
    if (!next && !prev) return;
    e.preventDefault();
    const mid = scrollY + innerHeight / 2;
    let cur = 0;
    tops.forEach((s, n) => { if (s.offsetTop <= mid) cur = n; });
    const target = tops[Math.max(0, Math.min(tops.length - 1, cur + (next ? 1 : -1)))];
    target.scrollIntoView({ behavior: 'smooth' });
  });
})();

// ---------- Prototype Figma Madagascar Airlines ----------
(() => {
  // Colle ici le lien du prototype (Figma › Présenter › Partager › « Copier le lien »)
  const PROTO_URL = 'https://www.figma.com/proto/H54fTZ43dLEypqlE2TEPRN/appli-Madagascar-airlines?node-id=1-3&page-id=0%3A1&starting-point-node-id=4%3A1794';
  const toEmbed = u => {
    const x = new URL(u);
    x.hostname = 'embed.figma.com';
    x.searchParams.set('embed-host', 'portfolio');
    x.searchParams.set('hide-ui', '1');
    x.searchParams.set('scaling', 'scale-down');
    x.searchParams.set('content-scaling', 'fixed');
    return x.href;
  };
  const pm = document.createElement('div');
  pm.className = 'pm';
  pm.innerHTML = '<button class="lb-x" aria-label="Fermer">×</button><div class="pm-phone"></div><p class="pm-cap">Madagascar Airlines · prototype interactif Figma · clique dans l’app pour naviguer</p>';
  document.body.appendChild(pm);
  const phone = pm.querySelector('.pm-phone');
  const open = () => {
    phone.innerHTML = PROTO_URL
      ? `<iframe src="${toEmbed(PROTO_URL)}" allowfullscreen title="Prototype Madagascar Airlines"></iframe>`
      : '<div class="pm-empty">Le lien du prototype Figma n’est pas encore renseigné.</div>';
    pm.classList.add('open');
  };
  const close = () => { pm.classList.remove('open'); setTimeout(() => { phone.innerHTML = ''; }, 400); };
  document.querySelectorAll('[data-proto]').forEach(el => el.addEventListener('click', open));
  pm.addEventListener('click', e => { if (e.target === pm || e.target.matches('.lb-x')) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && pm.classList.contains('open')) close(); });
})();
