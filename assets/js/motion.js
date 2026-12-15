/* BALLOON — motion layer. Sky traffic by altitude, pixel effects, text and UI animation.
   Decorative only: nothing here shows a number that is not real. Honors prefers-reduced-motion. */
(() => {
  'use strict';
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const altNow = () => window.__balloonAlt || 0;
  const root = document.documentElement;

  /* ---------- nav: transparent, slides away on the way down, back on the way up ---------- */
  const nav = $('#nav'), links = $('.links');
  let navHidden = false, navAcc = 0;
  function navStep(y, dy) {
    if (!nav) return;
    if (dy) navAcc = Math.sign(dy) === Math.sign(navAcc) ? navAcc + dy : dy;
    nav.classList.toggle('nav-solid', y > 160);
    if (y > 160 && navAcc > 36 && !navHidden) { navHidden = true; nav.classList.add('nav-hide'); }
    else if ((y <= 160 || navAcc < -24) && navHidden) { navHidden = false; nav.classList.remove('nav-hide'); }
  }
  if (nav) nav.addEventListener('focusin', () => { navHidden = false; navAcc = 0; nav.classList.remove('nav-hide'); });
  let ind = null, indKey = '';
  if (links) { ind = document.createElement('i'); ind.className = 'nav-ind'; ind.setAttribute('aria-hidden', 'true'); links.prepend(ind); }
  function placeInd() {
    if (!ind || !links.offsetWidth) return;
    const a = $('a.on', links);
    const key = a ? a.getAttribute('href') + ':' + a.offsetLeft + ':' + a.offsetWidth : '-';
    if (key === indKey) return;
    indKey = key;
    if (!a) { ind.style.opacity = '0'; return; }
    ind.style.opacity = '1';
    ind.style.width = a.offsetWidth + 'px';
    ind.style.transform = `translateX(${a.offsetLeft}px)`;
  }

  /* ---------- altitude pop: a badge each time the balloon climbs into a new layer ---------- */
  const bands = $$('.band[data-alt]');
  const pop = $('#altPop');
  let tops = [], band = -1, shownBand = 0, popWait = 0, popT = 0;
  const measure = () => { tops = bands.map((b) => b.offsetTop); };
  function bandStep() {
    if (!pop || !bands.length) return;
    const line = scrollY + innerHeight * 0.45;
    let b = 0;
    for (let k = 0; k < tops.length; k++) if (tops[k] <= line) b = k;
    if (b === band) return;
    const prev = band;
    band = b;
    if (prev === -1) { shownBand = b; return; }
    clearTimeout(popWait);
    if (b > shownBand) popWait = setTimeout(() => showPop(b), 240);
    else shownBand = b;
  }
  function showPop(b) {
    if (b !== band || RM) return;
    shownBand = b;
    const el = bands[b];
    pop.textContent = '';
    const k = document.createElement('b'); k.textContent = 'ALT ' + fmt(+el.dataset.alt) + ' m';
    const n = document.createElement('span'); n.textContent = el.dataset.name || '';
    pop.append(k, n);
    pop.classList.remove('on'); void pop.offsetWidth; pop.classList.add('on');
    clearTimeout(popT); popT = setTimeout(() => pop.classList.remove('on'), 2000);
  }

  /* ---------- marquees ---------- */
  const marqs = $$('.marq-in').map((el) => {
    const one = el.innerHTML;
    el.innerHTML = one + one + one + one + one + one; // a loop is two halves of three copies
    return { el, x: 0, w: 0, on: false, dir: el.closest('.rev') ? 1 : -1 };
  });
  if (marqs.length) {
    const mio = new IntersectionObserver((es) => es.forEach((e) => { const m = marqs.find((q) => q.el.closest('.marq') === e.target); if (m) m.on = e.isIntersecting; }), { rootMargin: '80px 0px' });
    marqs.forEach((m) => mio.observe(m.el.closest('.marq')));
  }
  function stepMarqs(dt, vel) {
    for (const m of marqs) {
      if (!m.on) continue;
      if (!m.w) { m.w = m.el.scrollWidth / 2; m.x = m.dir > 0 ? -m.w : 0; }
      if (!m.w) continue;
      m.x += m.dir * (60 + Math.min(900, Math.abs(vel) * 0.4)) * dt;
      if (m.x <= -m.w) m.x += m.w;
      if (m.x > 0) m.x -= m.w;
      m.el.style.transform = `translate3d(${m.x.toFixed(1)}px,0,0)`;
    }
  }

  /* ---------- sky traffic: birds low, airliners and wind at cruise height, shooting stars and a satellite near space ---------- */
  const PAL = { n: '#16213a', r: '#ec3438', l: '#ff706c', d: '#c41e2e', k: '#8c1226', w: '#ffffff', c: '#9cc8ff', b: '#2c6ee8', y: '#ffd23f' };
  const VAR = {
    red: null,
    pink: { r: '#ff9fb0', l: '#ffd0d8', d: '#e87a8e', k: '#b4506a' },
    white: { r: '#e9f2ff', l: '#ffffff', d: '#c3d6f2', k: '#8fa6cc' },
    gold: { r: '#ffd23f', l: '#ffe98a', d: '#e2a61b', k: '#a3700c' }
  };
  const SPR = {
    bal: ['..nnnnn..', '.nllrrrn.', 'nlwlrrrrn', 'nlwrrrrrn', 'nlrrrrrdn', 'nrrrrrrdn', 'nrrrrrddn', '.nrrrddn.', '..nrddn..', '...nkn...', '....n....', '....n....', '....n....', '....n....', '....n....', '....n....'],
    birdA: ['n.....n', '.n...n.', '..n.n..', '...n...'],
    birdB: ['.......', '...n...', '.nn.nn.', 'n.....n'],
    plane: ['nn.......................', 'nwn......................', 'nwwn.....................', 'nwwwnnnnnnnnnnnnnnnnnnn..', 'nwwwwwwwwwwwwwwwwwwwwwwnn', '.nrrrrrrrrrrrrrrrrrrrrrrn', '..nwwwwwwwwwwwwwwwwwwwwn.', '...nnnnnnnnwwwnnnnnnnnn..', '..........nwwwn..........', '...........nnn...........'],
    sat: ['......nnn......', 'nnnnn.nwn.nnnnn', 'nbcbnnnwnnnbcbn', 'ncbcn.nwn.ncbcn', 'nnnnn.nnn.nnnnn'],
    flash: ['..w..', 'w.w.w', '.www.', 'w.w.w', '..w..']
  };
  SPR.plane[4] = SPR.plane[4].split('').map((ch, i) => ((i >= 7 && i <= 19 && i % 2) || i === 21 ? 'c' : ch)).join('');
  const memo = {};
  function sprite(key, rows, s, map, flip) {
    if (memo[key]) return memo[key];
    const h = rows.length, w = rows[0].length;
    const c = document.createElement('canvas');
    c.width = w * s; c.height = h * s;
    const g = c.getContext('2d');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ch = rows[y][flip ? w - 1 - x : x];
      if (ch === '.') continue;
      g.fillStyle = (map && map[ch]) || PAL[ch];
      g.fillRect(x * s, y * s, s, s);
    }
    return (memo[key] = c);
  }

  const sky = (() => {
    const cv = $('#fxSky');
    if (!cv || RM) return null;
    const g = cv.getContext('2d');
    let W = 1, H = 1;
    const S = () => (innerWidth < 700 ? 2 : 3);
    function size() { W = cv.width = innerWidth; H = cv.height = innerHeight; g.imageSmoothingEnabled = false; }
    size();
    addEventListener('resize', size);

    const act = [], bits = [];
    const timers = { bird: 1.4, plane: 1.5, star: 0.8, sat: 2 };
    const twinkles = Array.from({ length: innerWidth < 700 ? 7 : 14 }, () => ({ x: Math.random(), y: Math.random() * 0.75, ph: rand(0, 6.3), sp: rand(1.2, 3.2) }));
    let tAcc = 0, dyAcc = 0, tm = 0;

    function balloon(a, fromTop) {
      const depth = rand(0.3, 1);
      const s = depth > 0.72 ? S() : Math.max(1, S() - 1);
      const v = Math.random() < 0.58 ? 'red' : pick(['pink', 'pink', 'white', 'white', 'gold']);
      const im = sprite('bal' + v + s, SPR.bal, s, VAR[v]);
      return Object.assign(a || {}, {
        kind: 'bal', im, depth, h: im.height, x: rand(-10, W - 10), y: fromTop ? rand(-im.height, H) : H + rand(4, 90),
        vy: rand(14, 30) * (0.6 + depth * 0.7), sw: rand(0.4, 1.1), ph: rand(0, 6.3), amp: rand(5, 16), t: 0, a: 0.55 + depth * 0.45, pop: 0, dead: false
      });
    }
    for (let i = 0; i < (innerWidth < 700 ? 5 : 9); i++) act.push(balloon(null, true));

    function flock() {
      const dir = Math.random() < 0.5 ? 1 : -1, n = 3 + ((Math.random() * 3) | 0), s = Math.max(1, S() - (Math.random() < 0.5 ? 1 : 0));
      const fr = [sprite('ba' + s, SPR.birdA, s), sprite('bb' + s, SPR.birdB, s)];
      const y0 = rand(H * 0.1, H * 0.42), x0 = dir > 0 ? -40 : W + 40, sp = rand(42, 72);
      for (let i = 0; i < n; i++) {
        const rank = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
        act.push({ kind: 'bird', fr, x: x0 - dir * rank * 9 * s, y: y0 + side * rank * 5 * s, vx: dir * sp, ph: rand(0, 2), t: 0 });
      }
    }
    function plane() {
      const dir = Math.random() < 0.5 ? 1 : -1, s = Math.max(1, S() - 1);
      const im = sprite('pl' + s + dir, SPR.plane, s, null, dir < 0);
      act.push({ kind: 'plane', im, s, x: dir > 0 ? -im.width : W, y: rand(H * 0.1, H * 0.36), vx: dir * rand(80, 130), pt: 0 });
    }
    function satellite() {
      const dir = Math.random() < 0.5 ? 1 : -1, s = Math.max(1, S() - 1);
      const im = sprite('sat' + s, SPR.sat, s);
      act.push({ kind: 'sat', im, s, x: dir > 0 ? -im.width : W, y: rand(H * 0.06, H * 0.26), vx: dir * rand(26, 40), t: 0 });
    }
    const shoot = () => act.push({ kind: 'shoot', x: rand(W * 0.3, W * 1.1), y: rand(-20, H * 0.32), vx: -rand(520, 820), vy: rand(160, 300), life: rand(0.55, 0.9) });
    const streak = () => act.push({ kind: 'streak', x: -rand(40, 160), y: rand(0, H), len: rand(30, 120), vx: rand(520, 950), a: rand(0.25, 0.6) });
    const speedLine = (sign) => act.push({ kind: 'speed', x: Math.random() < 0.5 ? rand(4, W * 0.1) : rand(W * 0.9, W - 4), y: sign > 0 ? -rand(30, 140) : H + rand(10, 60), len: rand(40, 130), vy: sign * rand(1500, 2400), a: rand(0.2, 0.45) });
    function popIt(a) {
      a.pop = 0.22;
      const cx = a.x + a.im.width / 2, cy = a.y + a.im.width / 2;
      for (let k = 0; k < 12; k++) {
        const ang = rand(0, 6.28), sp = rand(60, 190);
        bits.push({ x: cx, y: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 40, life: rand(0.5, 0.9), c: pick(['#ec3438', '#ff706c', '#ffffff', '#c41e2e']), s: S() });
      }
    }

    function update(d, sdy) {
      const alt = altNow();
      const low = 1 - smooth(4500, 8000, alt);
      const cruise = smooth(6000, 9500, alt) * (1 - smooth(15000, 18500, alt));
      const wind = smooth(8500, 11500, alt) * (1 - smooth(14000, 17500, alt));
      const night = smooth(22000, 42000, alt);
      const orbit = smooth(50000, 72000, alt);
      if (low > 0.1 && (timers.bird -= d) <= 0) { flock(); timers.bird = rand(5, 10); }
      if (cruise > 0.1 && (timers.plane -= d) <= 0) { plane(); timers.plane = rand(5, 9); }
      if (wind > 0.02 && Math.random() < wind * 18 * d) streak();
      if (night > 0.08 && (timers.star -= d) <= 0) { shoot(); timers.star = rand(0.9, 2.6) / (0.4 + night); }
      if (orbit > 0.08 && (timers.sat -= d) <= 0 && !act.some((a) => a.kind === 'sat')) { satellite(); timers.sat = rand(5, 10); }
      if (Math.abs(vel) > 1200 && Math.random() < 0.7) speedLine(Math.sign(vel));
      for (let i = act.length - 1; i >= 0; i--) {
        const a = act[i];
        switch (a.kind) {
          case 'bal':
            a.t += d;
            if (a.pop > 0) { a.pop -= d; if (a.pop <= 0) balloon(a, false); break; }
            a.y += sdy * (0.12 + a.depth * 0.5) - a.vy * d;
            if (a.y < -a.h - 30) balloon(a, false);
            else if (a.y > H + 140) { balloon(a, false); a.y = -a.h - rand(0, 40); }
            else if (alt > 30000 && a.y < H * 0.3 && a.y > 10 && Math.random() < d * 0.5) popIt(a);
            break;
          case 'bird': a.t += d; a.x += a.vx * d; a.y += sdy * 0.55; if (a.x < -120 || a.x > W + 120 || a.y < -160 || a.y > H + 160) a.dead = true; break;
          case 'plane':
            a.x += a.vx * d; a.y += sdy * 0.35; a.pt -= d;
            if (a.pt <= 0) { a.pt = 0.045; bits.push({ puff: 1, x: a.vx > 0 ? a.x + a.s : a.x + a.im.width - 3 * a.s, y: a.y + 4 * a.s, life: 2.4, max: 2.4, s: a.s }); }
            if (a.x < -a.im.width - 40 || a.x > W + 40) a.dead = true;
            break;
          case 'sat': a.t += d; a.x += a.vx * d; a.y += sdy * 0.05; if (a.x < -a.im.width - 20 || a.x > W + 20) a.dead = true; break;
          case 'shoot': a.x += a.vx * d; a.y += a.vy * d; a.life -= d; if (a.life <= 0) a.dead = true; break;
          case 'streak': a.x += a.vx * d; a.y += sdy * 0.3; if (a.x > W + 20) a.dead = true; break;
          case 'speed': a.y += a.vy * d; if (a.y > H + 200 || a.y < -260) a.dead = true; break;
        }
        if (a.dead) act.splice(i, 1);
      }
      for (let i = bits.length - 1; i >= 0; i--) {
        const p = bits[i];
        p.life -= d;
        if (p.life <= 0) { bits.splice(i, 1); continue; }
        if (p.puff) { p.y += sdy * 0.35; continue; }
        p.vy += 380 * d; p.x += p.vx * d; p.y += p.vy * d;
      }
      return { low, cruise, wind, night, orbit, alt };
    }

    const ecv = document.createElement('canvas'), eg = ecv.getContext('2d');
    function earth(k) {
      const q = 4, w = Math.ceil(W / q), h = Math.ceil(H / q);
      if (ecv.width !== w || ecv.height !== h) { ecv.width = w; ecv.height = h; }
      eg.clearRect(0, 0, w, h);
      const R = w * 1.7, cx = w * 0.64, cy = h + R - h * 0.22 * k;
      const ring = (r, c) => { eg.fillStyle = c; eg.beginPath(); eg.arc(cx, cy, r, 0, Math.PI * 2); eg.fill(); };
      ring(R + 7, 'rgba(76,146,250,.28)'); ring(R + 4, 'rgba(112,172,252,.6)'); ring(R + 1.5, '#c8e0ff'); ring(R, '#1d4fb8');
      eg.fillStyle = '#2f6fd6';
      for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.1; eg.fillRect(Math.round(cx + Math.cos(a) * (R - 3)) - 3, Math.round(cy + Math.sin(a) * (R - 3)), 6 + (i % 3) * 3, 2); }
      g.drawImage(ecv, 0, 0, w * q, h * q);
    }

    function draw(f) {
      g.clearRect(0, 0, W, H);
      const s = S();
      const k = smooth(70000, 100000, f.alt);
      if (k > 0.01) earth(k);
      const starOp = clamp((f.alt - 16000) / 34000, 0, 1);
      if (starOp > 0.05) {
        g.fillStyle = `rgba(255,255,255,${starOp.toFixed(2)})`;
        for (const t of twinkles) {
          const v = Math.sin(tm * t.sp + t.ph), x = Math.round(t.x * W), y = Math.round(t.y * H);
          if (v > 0.55) { g.fillRect(x - s, y, s * 3, s); g.fillRect(x, y - s, s, s * 3); }
          else if (v > -0.2) g.fillRect(x, y, s, s);
        }
      }
      for (const p of bits) if (p.puff) {
        g.fillStyle = `rgba(255,255,255,${(Math.ceil((p.life / p.max) * 4) / 4 * 0.75 * Math.max(f.cruise, 0.3)).toFixed(2)})`;
        g.fillRect(Math.round(p.x), Math.round(p.y), p.s * 2, p.s);
      }
      act.sort((a, b) => (a.depth || 0) - (b.depth || 0));
      for (const a of act) {
        switch (a.kind) {
          case 'bal': {
            if (a.pop > 0) { g.globalAlpha = 1; const fl = sprite('fl' + s, SPR.flash, s); g.drawImage(fl, Math.round(a.x + a.im.width / 2 - fl.width / 2), Math.round(a.y)); break; }
            g.globalAlpha = a.a;
            g.drawImage(a.im, Math.round(a.x + Math.sin(a.t * a.sw + a.ph) * a.amp), Math.round(a.y));
            break;
          }
          case 'bird': g.globalAlpha = 0.85 * Math.max(f.low, 0.25); g.drawImage(a.fr[((a.t * 6 + a.ph) | 0) % 2], Math.round(a.x), Math.round(a.y + Math.sin(a.t * 2 + a.ph) * 3)); break;
          case 'plane': g.globalAlpha = Math.max(f.cruise, 0.3); g.drawImage(a.im, Math.round(a.x), Math.round(a.y)); break;
          case 'sat': {
            g.globalAlpha = Math.max(f.orbit, 0.3); g.drawImage(a.im, Math.round(a.x), Math.round(a.y));
            if (((a.t * 2) | 0) % 2 === 0) { g.fillStyle = '#ff4d4d'; g.fillRect(Math.round(a.x + 7 * a.s), Math.round(a.y + 5 * a.s), a.s, a.s); }
            break;
          }
          case 'shoot': {
            g.globalAlpha = 1;
            const L = Math.hypot(a.vx, a.vy), ux = a.vx / L, uy = a.vy / L;
            for (let i = 0; i < 12; i++) {
              g.fillStyle = `rgba(255,255,255,${((1 - i / 12) * Math.min(1, a.life * 3) * f.night).toFixed(2)})`;
              const z = i === 0 ? s * 2 : s;
              g.fillRect(Math.round(a.x - ux * i * s * 1.6), Math.round(a.y - uy * i * s * 1.6), z, z);
            }
            break;
          }
          case 'streak': g.globalAlpha = 1; g.fillStyle = `rgba(255,255,255,${(a.a * f.wind).toFixed(2)})`; g.fillRect(Math.round(a.x), Math.round(a.y), Math.round(a.len), Math.max(1, s - 1)); break;
          case 'speed': g.globalAlpha = 1; g.fillStyle = `rgba(255,255,255,${a.a})`; g.fillRect(Math.round(a.x), Math.round(a.y), Math.max(1, s - 1), Math.round(a.len)); break;
        }
      }
      g.globalAlpha = 1;
      for (const p of bits) if (!p.puff) {
        g.fillStyle = '#16213a'; g.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, p.s + 2, p.s + 2);
        g.fillStyle = p.c; g.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
      }
    }

    return {
      step(dt, dy) {
        tAcc += dt; dyAcc += dy;
        if (tAcc < 1 / 30) return;
        const d = Math.min(0.1, tAcc), sdy = dyAcc;
        tAcc = 0; dyAcc = 0; tm += d;
        draw(update(d, sdy));
      }
    };
  })();

  /* ---------- pixel bursts on every tap, a short trail behind the pointer ---------- */
  (() => {
    const cv = $('#fxTop');
    if (!cv || RM) return;
    const g = cv.getContext('2d');
    let W = 1, H = 1, run = false, last = 0;
    const parts = [];
    function size() { const r = Math.min(devicePixelRatio || 1, 2); cv.width = innerWidth * r; cv.height = innerHeight * r; g.setTransform(r, 0, 0, r, 0, 0); W = innerWidth; H = innerHeight; }
    size();
    addEventListener('resize', size);
    const COLS = ['#ec3438', '#ff706c', '#ffffff', '#ffc4c4', '#ffd23f', '#70acfc'];
    function kick() { if (!run) { run = true; last = performance.now(); requestAnimationFrame(tick); } }
    function burst(x, y, n, big) {
      for (let i = 0; i < n && parts.length < 420; i++) {
        const a = rand(0, Math.PI * 2), sp = rand(big ? 160 : 100, big ? 440 : 280);
        parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (big ? 150 : 90), life: 1, decay: rand(1.1, 1.7), s: rand(3, big ? 8 : 6) | 0, c: pick(COLS), gr: 900 });
      }
      kick();
    }
    function trail(x, y) {
      if (parts.length > 420) return;
      parts.push({ x: x + rand(-3, 3), y: y + rand(-3, 3), vx: rand(-24, 24), vy: rand(10, 60), life: 1, decay: 2.3, s: rand(3, 6) | 0, c: pick(['#ffffff', '#ffc4c4', '#ff706c']), gr: 60 });
      kick();
    }
    function tick(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      g.clearRect(0, 0, W, H);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life -= p.decay * dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.vy += p.gr * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        const z = Math.max(1, Math.round(p.s * (p.life > 0.5 ? 1 : p.life * 2)));
        const x = Math.round(p.x), y = Math.round(p.y);
        g.fillStyle = '#16213a'; g.fillRect(x - 1, y - 1, z + 2, z + 2);
        g.fillStyle = p.c; g.fillRect(x, y, z, z);
      }
      if (parts.length) requestAnimationFrame(tick);
      else { run = false; g.clearRect(0, 0, W, H); }
    }
    addEventListener('pointerdown', (e) => {
      const big = !!(e.target.closest && e.target.closest('.btn, .tab, button, .pill'));
      burst(e.clientX, e.clientY, big ? 20 : 10, big);
    }, { passive: true });
    if (FINE) {
      let lx = -99, ly = -99;
      addEventListener('pointermove', (e) => {
        if (Math.hypot(e.clientX - lx, e.clientY - ly) < 16) return;
        lx = e.clientX; ly = e.clientY;
        trail(lx, ly);
        if (window.__balloonHit) document.body.classList.toggle('on-balloon', !!window.__balloonHit(lx, ly) && !e.target.closest('a,button,input,select,label,summary'));
      }, { passive: true });
    }
  })();

  /* ---------- text and blocks ---------- */
  function splitWords(el) {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          if (!n.textContent.trim()) return;
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((p) => {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            const s = document.createElement('span');
            s.className = 'w';
            s.style.setProperty('--wi', i++);
            s.textContent = p;
            frag.appendChild(s);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== 'BR' && !n.classList.contains('w')) walk(n);
      });
    };
    walk(el);
    el.classList.add('split');
  }

  if (!RM) {
    $$('h2').forEach(splitWords);
    $$('.hero .lead').forEach(splitWords);
    ['.cards3', '.cards2', '.stats', '.calc-out', '.cta', '.tabs', '.kv', '.fees', '.ix', '#tierBars'].forEach((s) =>
      $$(s).forEach((p) => [...p.children].forEach((c, i) => c.style.setProperty('--i', i))));

    // the wordmark builds itself pixel row by pixel row, then a wave runs through it
    const wm = $('.wm');
    if (wm) {
      $$('rect', wm).forEach((r) => {
        r.style.setProperty('--i', (+r.getAttribute('x') + (+r.getAttribute('width') || 1) / 2).toFixed(1));
        r.style.setProperty('--j', +r.getAttribute('y') || 0);
      });
      wm.classList.add('wm-on');
    }

    // kicker altitudes count up from the ground when they come into view
    $$('.kick').forEach((k) => {
      const tw = document.createTreeWalker(k, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = tw.nextNode())) {
        const m = n.textContent.match(/ALT ([\d,]+) m/);
        if (!m) continue;
        const span = document.createElement('span');
        span.className = 'kalt';
        span.dataset.to = m[1].replace(/,/g, '');
        span.textContent = '0';
        const at = m.index + 4;
        n.replaceWith(document.createTextNode(n.textContent.slice(0, at)), span, document.createTextNode(n.textContent.slice(at + m[1].length)));
        break;
      }
    });
    const kio = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      kio.unobserve(e.target);
      const el = e.target, to = +el.dataset.to, t1 = performance.now() + 180;
      const run = (now) => {
        const p = clamp((now - t1) / 950, 0, 1);
        el.textContent = fmt(to * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(run);
      };
      requestAnimationFrame(run);
    }), { threshold: 0.5 });
    $$('.kalt').forEach((k) => kio.observe(k));

    // the dev-buy chart draws its line, a live tip blinks at the end (illustration)
    const line = $('#dbChart .db-line');
    if (line) {
      line.setAttribute('pathLength', '1');
      const m = (line.getAttribute('d') || '').match(/L\s*([\d.]+)\s+([\d.]+)\s*$/);
      if (m) {
        const tip = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        tip.setAttribute('class', 'db-tip');
        tip.setAttribute('x', (+m[1] - 5).toFixed(1));
        tip.setAttribute('y', (+m[2] - 5).toFixed(1));
        tip.setAttribute('width', '10');
        tip.setAttribute('height', '10');
        line.parentNode.appendChild(tip);
      }
    }

    // the engine loop code types itself out the first time it opens
    $$('details.code').forEach((d) => d.addEventListener('toggle', () => {
      if (!d.open || d.dataset.typed) return;
      d.dataset.typed = '1';
      const code = $('code', d);
      if (!code) return;
      const lines = code.textContent.split('\n');
      code.textContent = '';
      lines.forEach((l, i) => {
        const s = document.createElement('span');
        s.className = 'ln';
        s.style.setProperty('--i', i);
        s.textContent = l || ' ';
        code.appendChild(s);
        if (i < lines.length - 1) code.appendChild(document.createTextNode('\n'));
      });
    }));

    // tab panels slide their rows in on every switch
    $$('.tab').forEach((b) => b.addEventListener('click', () => {
      const tx = $('#tx-' + b.dataset.tab);
      if (!tx || !tx.classList.contains('vis')) return;
      tx.classList.remove('swap'); void tx.offsetWidth; tx.classList.add('swap');
    }));

    // calculator and gauge outputs bounce when they change
    const bump = (el) => { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); };
    const mo = new MutationObserver((ms) => { const seen = new Set(); ms.forEach((m) => { const el = m.target.nodeType === 3 ? m.target.parentElement : m.target; if (el && !seen.has(el)) { seen.add(el); bump(el); } }); });
    $$('.calc-out b, .calc output, #gRpm, #gNOut').forEach((el) => mo.observe(el, { childList: true, characterData: true, subtree: true }));

    // tilt cards toward the pointer, pull buttons toward it
    if (FINE) {
      $$('.card, .stat').forEach((el) => {
        el.addEventListener('pointermove', (e) => {
          const r = el.getBoundingClientRect();
          const rx = -((e.clientY - r.top) / r.height - 0.5) * 12, ry = ((e.clientX - r.left) / r.width - 0.5) * 14, ang = Math.hypot(rx, ry);
          el.style.rotate = ang > 0.05 ? `${(rx / ang).toFixed(3)} ${(ry / ang).toFixed(3)} 0 ${ang.toFixed(2)}deg` : '';
        });
        el.addEventListener('pointerleave', () => { el.style.rotate = ''; });
      });
      $$('.btn').forEach((b) => {
        b.addEventListener('pointermove', (e) => {
          const r = b.getBoundingClientRect();
          b.style.translate = `${((e.clientX - r.left - r.width / 2) * 0.16).toFixed(1)}px ${((e.clientY - r.top - r.height / 2) * 0.22).toFixed(1)}px`;
        });
        b.addEventListener('pointerleave', () => { b.style.translate = ''; });
      });
    }
    root.classList.add('mo');
  }

  // honest idle states: a dash that waits, a tape that waits
  const markIdle = () => $$('.stat b').forEach((b) => b.parentElement.classList.toggle('idle', b.textContent.trim() === '—'));
  markIdle();
  if ($('#stats')) new MutationObserver(markIdle).observe($('#stats'), { subtree: true, childList: true, characterData: true });
  const tapeState = $('#tapeState');
  if (tapeState) {
    const upd = () => tapeState.classList.toggle('wait', /^waiting/.test(tapeState.textContent));
    upd();
    new MutationObserver(upd).observe(tapeState, { childList: true, characterData: true, subtree: true });
  }

  /* ---------- one loop for everything that follows the scroll ---------- */
  let py = scrollY, pt = performance.now(), vel = 0, lastMeasure = 0;
  measure();
  addEventListener('resize', () => { measure(); indKey = ''; marqs.forEach((m) => { m.w = 0; }); });
  addEventListener('load', () => { measure(); indKey = ''; });
  function loop(now) {
    const dt = Math.min(0.1, Math.max(0.001, (now - pt) / 1000));
    pt = now;
    const y = scrollY, dy = y - py;
    py = y;
    vel += (dy / dt - vel) * Math.min(1, dt * 8);
    if (now - lastMeasure > 2000) { measure(); lastMeasure = now; indKey = ''; }
    navStep(y, dy);
    placeInd();
    if (dy || band === -1) bandStep();
    if (!RM) {
      stepMarqs(dt, vel);
      if (sky) sky.step(dt, dy);
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
