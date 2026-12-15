/* BALLOON — scroll world, altimeter, live engine data, calculators. No fake numbers: before launch every live field reads "—". */
(() => {
  'use strict';
  const C = window.BALLOON || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  const hasCA = B58.test(C.ca || '');
  const hasCreator = B58.test(C.creator || '');
  const fmt = (n, d = 0) => (n == null || !isFinite(n)) ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
  const short = (a) => a ? a.slice(0, 4) + '…' + a.slice(-4) : '';
  const compact = (n) => {
    if (n == null || !isFinite(n)) return '—';
    const a = Math.abs(n);
    if (a >= 1e9) return (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M';
    if (a >= 1e3) return (n / 1e3).toFixed(1) + 'K';
    return fmt(n, a < 10 ? 2 : 0);
  };
  const SUB = '₀₁₂₃₄₅₆₇₈₉';
  const usd = (n) => {
    if (n == null || !isFinite(n)) return '—';
    if (n >= 1) return '$' + compact(n);
    if (n >= 0.001) return '$' + Number(n).toPrecision(3);
    const z = Math.floor(-Math.log10(n));               // zeros after the decimal point
    const digits = Math.round(n * Math.pow(10, z + 3)); // three significant digits
    return '$0.0' + String(z).split('').map((d) => SUB[+d]).join('') + digits;
  };

  /* ---------- toast ---------- */
  const toastEl = $('#toast');
  let toastT;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove('on'), 2600);
  }

  /* ---------- links & actions ---------- */
  const links = {
    buy: hasCA ? 'https://pump.fun/coin/' + C.ca : '',
    chart: C.dex || (hasCA ? 'https://dexscreener.com/solana/' + C.ca : ''),
    x: C.x || '',
    tg: C.telegram || '',
    creator: hasCreator ? 'https://solscan.io/account/' + C.creator : '',
    mint: hasCA ? 'https://solscan.io/token/' + C.ca : ''
  };
  const missing = {
    buy: 'No CA yet. It goes live here and in the pinned post at the same moment.',
    chart: 'The chart opens once the CA is live.',
    x: 'The X link goes live at launch.',
    tg: 'The Telegram link goes live at launch.',
    creator: 'The engine wallet is published at launch.',
    mint: 'The mint is published at launch.'
  };
  $$('[data-act]').forEach((el) => {
    const act = el.dataset.act;
    if (act === 'share') return;
    if (links[act]) {
      el.href = links[act];
      el.target = '_blank';
      el.rel = 'noopener';
    } else {
      el.dataset.soon = '1';
      el.addEventListener('click', (e) => { e.preventDefault(); toast(missing[act] || 'Live at launch.'); });
    }
  });
  if (hasCreator) {
    ['#creatorLink', '#creatorLink2'].forEach((s) => { const a = $(s); if (a) a.textContent = C.creator; });
  }
  if (hasCA) {
    $('#mintLink').textContent = C.ca;
    const cs = $('#caShort'); if (cs) cs.textContent = short(C.ca);
  }
  const caPill = $('#caPill');
  if (caPill) caPill.addEventListener('click', async () => {
    if (!hasCA) return toast(missing.buy);
    try { await navigator.clipboard.writeText(C.ca); toast('CA copied'); }
    catch (e) { toast(C.ca); }
  });

  /* ---------- standard atmosphere (US 1976), real numbers for the altimeter ---------- */
  const LAYERS = [ // base height m, base temp K, lapse K/m, base pressure Pa
    [0, 288.15, -0.0065, 101325], [11000, 216.65, 0, 22632.06], [20000, 216.65, 0.001, 5474.889],
    [32000, 228.65, 0.0028, 868.0187], [47000, 270.65, 0, 110.9063], [51000, 270.65, -0.0028, 66.93887],
    [71000, 214.65, -0.002, 3.956420], [84852, 186.946, 0, 0.3734]
  ];
  const G0M_R = 9.80665 * 0.0289644 / 8.3144598;
  function atmos(h) {
    let L = LAYERS[0];
    for (const l of LAYERS) if (h >= l[0]) L = l;
    const [hb, Tb, lap, Pb] = L;
    let T = Tb + lap * (h - hb), P;
    if (hb === 84852) { // above the table: thermosphere starts warming; pressure keeps falling
      T = h > 91000 ? 186.87 + (h - 91000) * (195.08 - 186.87) / 9000 : 186.87;
      P = Pb * Math.exp(-(h - hb) / 5870);
    } else if (lap === 0) P = Pb * Math.exp(-G0M_R * (h - hb) / Tb);
    else P = Pb * Math.pow(Tb / (Tb + lap * (h - hb)), G0M_R / lap);
    return { T: T - 273.15, P };
  }
  const layerName = (h) => h >= 100000 ? 'Kármán line · space' : h >= 85000 ? 'Thermosphere' : h >= 50000 ? 'Mesosphere' : h >= 11000 ? 'Stratosphere' : 'Troposphere';
  const pressTxt = (P) => P >= 10000 ? fmt(P / 1000) + ' kPa' : P >= 1000 ? fmt(P / 1000, 1) + ' kPa' : P >= 100 ? fmt(P / 1000, 2) + ' kPa' : P >= 1 ? fmt(P, 1) + ' Pa' : P.toPrecision(2) + ' Pa';

  /* ---------- sky colours by altitude ---------- */
  const SKY = [
    [0, [58, 134, 255], [156, 201, 255]], [3000, [47, 116, 243], [127, 181, 255]], [9000, [37, 99, 228], [93, 156, 248]],
    [18000, [29, 71, 184], [59, 116, 224]], [33000, [20, 44, 122], [36, 72, 159]], [53000, [13, 26, 74], [23, 46, 110]],
    [100000, [5, 10, 31], [11, 21, 56]]
  ];
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  function skyAt(h) {
    for (let i = 0; i < SKY.length - 1; i++) {
      const [h0, t0, b0] = SKY[i], [h1, t1, b1] = SKY[i + 1];
      if (h <= h1) { const t = Math.max(0, (h - h0) / (h1 - h0)); return [mix(t0, t1, t), mix(b0, b1, t)]; }
    }
    return [SKY[SKY.length - 1][1], SKY[SKY.length - 1][2]];
  }

  /* ---------- scroll → altitude ---------- */
  const bands = $$('.band[data-alt]');
  const root = document.documentElement;
  const hudAlt = $('#hudAlt'), hudAir = $('#hudAir'), hudTemp = $('#hudTemp'), hudLayer = $('#hudLayer');
  const hudFill = $('#hudFill'), hudDot = $('#hudDot'), starsEl = $('#stars');
  const navLinks = $$('.links a');
  let alt = 0, lastAltShown = -1;
  function altitudeNow() {
    // each band "arrives" when its top reaches 45% of the screen; the page starts at exactly 0 m
    const y = scrollY;
    const maxY = document.documentElement.scrollHeight - innerHeight;
    if (y >= maxY - 2) return +bands[bands.length - 1].dataset.alt;
    const anc = (k) => (k === 0 ? 0 : Math.min(maxY, Math.max(1, bands[k].offsetTop - innerHeight * 0.45)));
    let i = 0;
    for (let k = 0; k < bands.length; k++) if (anc(k) <= y) i = k;
    const a0 = +bands[i].dataset.alt, b = bands[i + 1];
    if (!b) return a0;
    const span = Math.max(1, anc(i + 1) - anc(i));
    const t = Math.min(1, Math.max(0, (y - anc(i)) / span));
    return a0 + (+b.dataset.alt - a0) * t;
  }
  function onScroll() {
    alt = altitudeNow();
    window.__balloonAlt = alt;
    const [top, bot] = skyAt(alt);
    root.style.setProperty('--skyTop', `rgb(${top})`);
    root.style.setProperty('--skyBot', `rgb(${bot})`);
    starsEl.style.opacity = Math.min(1, Math.max(0, (alt - 16000) / 34000)).toFixed(3);
    const shown = Math.round(alt / 10) * 10;
    if (shown !== lastAltShown) {
      lastAltShown = shown;
      hudAlt.textContent = fmt(shown) + ' m';
      const { T, P } = atmos(alt);
      hudAir.textContent = pressTxt(P);
      hudTemp.textContent = fmt(T) + ' °C';
      hudLayer.textContent = layerName(alt);
    }
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = max > 0 ? Math.min(1, scrollY / max) : 0;
    hudFill.style.height = (p * 100).toFixed(2) + '%';
    hudDot.style.bottom = (p * 100).toFixed(2) + '%';
    const id = bands.find((s, k) => s.offsetTop <= scrollY + innerHeight * 0.45 && (!bands[k + 1] || bands[k + 1].offsetTop > scrollY + innerHeight * 0.45))?.id;
    navLinks.forEach((l) => l.classList.toggle('on', l.getAttribute('href') === '#' + id));
  }

  /* ---------- stars ---------- */
  function drawStars() {
    const c = starsEl, dpr = Math.min(devicePixelRatio || 1, 2);
    c.width = innerWidth * dpr; c.height = innerHeight * dpr;
    const x = c.getContext('2d');
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 240; i++) {
      const r = rnd() < 0.85 ? 1 : 2;
      x.fillStyle = `rgba(255,255,255,${0.35 + rnd() * 0.65})`;
      x.fillRect(Math.floor(rnd() * c.width), Math.floor(rnd() * c.height), r * dpr, r * dpr);
    }
  }

  /* ---------- clouds: they fall past as you climb ---------- */
  const cloudLayer = $('#clouds');
  const CLOUDS = [];
  function buildClouds() {
    cloudLayer.innerHTML = '';
    CLOUDS.length = 0;
    const kinds = [
      { src: 'cloud-a-far', speed: 0.18, scale: [0.35, 0.5], op: 0.42, n: 5 },
      { src: 'cloud-b-far', speed: 0.22, scale: [0.35, 0.5], op: 0.42, n: 4 },
      { src: 'cloud-a-soft', speed: 0.45, scale: [0.55, 0.75], op: 0.8, n: 3 },
      { src: 'cloud-b-soft', speed: 0.5, scale: [0.55, 0.7], op: 0.85, n: 3 },
      { src: 'cloud-a', speed: 0.85, scale: [0.6, 0.85], op: 1, n: 2 },
      { src: 'cloud-b', speed: 0.95, scale: [0.6, 0.8], op: 1, n: 2 }
    ];
    let s = 11;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const narrow = innerWidth < 700;
    kinds.forEach((k) => {
      for (let i = 0; i < (narrow ? Math.ceil(k.n / 2) : k.n); i++) {
        const img = new Image();
        img.src = '/assets/img/' + k.src + '.webp';
        img.className = 'cl';
        img.alt = '';
        img.decoding = 'async';
        const sc = k.scale[0] + rnd() * (k.scale[1] - k.scale[0]);
        img.style.width = Math.round((narrow ? 360 : 620) * sc) + 'px';
        img.style.opacity = k.op;
        cloudLayer.appendChild(img);
        const near = k.speed > 0.3;
        // near and mid clouds stay on the balloon's side of the screen so text never sits on a white cloud
        const x = (near && !narrow) ? 0.78 + rnd() * 0.36 : rnd() * 1.1 - 0.1;
        CLOUDS.push({ el: img, x, y: rnd(), speed: k.speed, drift: near ? 0 : 3 + rnd() * 6, w: (narrow ? 360 : 620) * sc });
      }
    });
  }
  let t0 = performance.now();
  function placeClouds(now) {
    const H = innerHeight + 500, W = innerWidth + 400;
    const fade = Math.min(1, Math.max(0, 1 - (alt - 14000) / 22000));
    cloudLayer.style.opacity = fade.toFixed(3);
    if (fade <= 0.001) return;
    const t = (now - t0) / 1000;
    for (const c of CLOUDS) {
      const y = (((c.y * H + scrollY * c.speed) % H) + H) % H - 300;
      const x = c.drift ? (((c.x * W + t * c.drift) % W) + W) % W - 300 : c.x * innerWidth - c.w / 2 + Math.sin(t * 0.25 + c.y * 9) * 14;
      c.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    }
  }

  /* ---------- frame loop ---------- */
  let ticking = false;
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { onScroll(); ticking = false; }); } }, { passive: true });
  addEventListener('resize', () => { drawStars(); buildClouds(); onScroll(); });
  function frame(now) {
    if (!document.hidden) placeClouds(now);
    if (!RM) requestAnimationFrame(frame);
  }

  /* ---------- reveals & count-ups ---------- */
  const io = new IntersectionObserver((ents) => {
    ents.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('vis');
      $$('.count', e.target).forEach(countUp);
      if (e.target.classList.contains('count')) countUp(e.target);
      io.unobserve(e.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  $$('.rv').forEach((el) => io.observe(el));
  function countUp(el) {
    if (el.dataset.done) return;
    el.dataset.done = 1;
    const to = +el.dataset.to;
    if (RM) { el.textContent = fmt(to); return; }
    const t1 = performance.now();
    const step = (n) => {
      const p = Math.min(1, (n - t1) / 1400), e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(to * e);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ---------- engine loop: one tick a second ---------- */
  const core = $('.loop-core');
  setInterval(() => { if (!core || RM) return; core.classList.remove('tick'); void core.offsetWidth; core.classList.add('tick'); }, 1000);

  /* ---------- dev-buy chart (illustration) ---------- */
  (function devChart() {
    const svg = $('#dbChart');
    if (!svg) return;
    const W = 560, H = 220, n = 26;
    let s = 3;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const pts = [];
    let y = 178;
    for (let i = 0; i < n; i++) {
      y -= 3 + rnd() * 7;
      if (i % 5 === 3) y += 5;
      pts.push([22 + i * ((W - 44) / (n - 1)), Math.max(26, y)]);
    }
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    let g = '<defs><linearGradient id="dbFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ec3438" stop-opacity=".22"/><stop offset="1" stop-color="#ec3438" stop-opacity="0"/></linearGradient></defs>';
    for (let k = 1; k < 5; k++) g += `<line class="db-grid" x1="10" x2="${W - 10}" y1="${k * 44}" y2="${k * 44}"/>`;
    g += `<path class="db-area" d="${d} L ${pts[n - 1][0]} ${H - 10} L ${pts[0][0]} ${H - 10} Z"/><path class="db-line" d="${d}"/>`;
    pts.forEach((p, i) => {
      g += `<g class="db-m" style="animation-delay:${(i * 0.25).toFixed(2)}s"><circle cx="${p[0]}" cy="${p[1] - 14}" r="9"/><text x="${p[0]}" y="${p[1] - 11}" text-anchor="middle">DB</text></g>`;
    });
    svg.innerHTML = g;
  })();

  /* ---------- PumpSwap creator-fee tiers (pump.fun fee page, 7 Dec 2026) ---------- */
  const TIERS = [[0, 420, .300], [420, 1470, .950], [1470, 2460, .900], [2460, 3440, .850], [3440, 4420, .800], [4420, 9820, .750],
    [9820, 14740, .700], [14740, 19650, .650], [19650, 24560, .600], [24560, 29470, .550], [29470, 34380, .500], [34380, 39300, .450],
    [39300, 44210, .400], [44210, 49120, .350], [49120, 54030, .300], [54030, 58940, .275], [58940, 63860, .250], [63860, 68770, .225],
    [68770, 73681, .200], [73681, 78590, .175], [78590, 83500, .150], [83500, 88400, .125], [88400, 93330, .100], [93330, 98240, .075], [98240, Infinity, .050]];
  const tierBox = $('#tierBars');
  if (tierBox) tierBox.innerHTML = TIERS.map(([a, b, p]) => `<i style="height:${(p / .95 * 100).toFixed(1)}%" data-t="${fmt(a)}–${b === Infinity ? '∞' : fmt(b)} SOL · ${p.toFixed(3)}%"></i>`).join('');

  /* ---------- fuel calculator ---------- */
  const BASE_FEE = 0.000005, PRIO = 0.00001;
  function calc() {
    const vol = +$('#cVol').value, rate = +$('#cPhase').value, buy = +$('#cBuy').value;
    $('#cVolOut').textContent = fmt(vol) + ' SOL';
    $('#cBuyOut').textContent = buy.toFixed(4).replace(/0+$/, '') + ' SOL';
    const fees = vol * rate;                         // SOL per hour to the creator
    const perPump = buy + BASE_FEE + PRIO;           // each pump: the buy plus its network cost
    const rpm = Math.min(240, (fees / 60) / perPump);
    const pumpsHr = rpm * 60;
    $('#oFees').textContent = fmt(fees, fees < 10 ? 3 : 1) + ' SOL';
    $('#oRpm').textContent = rpm >= 240 ? '240 (max)' : fmt(rpm, rpm < 10 ? 1 : 0);
    $('#oBuys').textContent = fmt(pumpsHr * buy, 3) + ' SOL';
    $('#oNet').textContent = fmt(pumpsHr * (BASE_FEE + PRIO), 4) + ' SOL';
  }
  ['#cVol', '#cPhase', '#cBuy'].forEach((s) => $(s).addEventListener('input', calc));
  calc();

  /* ---------- heat gauge ---------- */
  function gauge() {
    const n = +$('#gN').value;
    const rpm = Math.min(240, 60 + 15 * n);
    $('#gNOut').textContent = n;
    $('#gRpm').textContent = rpm;
    const f = rpm / 240;
    $('#gFill').style.strokeDashoffset = (377 * (1 - f)).toFixed(1);
    $('#gNeedle').style.transform = `rotate(${(-90 + 180 * f).toFixed(1)}deg)`;
  }
  $('#gN').addEventListener('input', gauge);
  gauge();

  /* ---------- anatomy tabs ---------- */
  $$('.tab').forEach((b) => b.addEventListener('click', () => {
    $$('.tab').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
    ['buy', 'burn', 'claim'].forEach((k) => { $('#tx-' + k).hidden = k !== b.dataset.tab; });
  }));

  /* ---------- share ---------- */
  let last = {};
  $$('[data-act="share"]').forEach((b) => b.addEventListener('click', () => {
    const bits = ['The perfect tech for UP. A dev buy every second, every pump burned.'];
    if (last.burned != null) bits.push(compact(last.burned) + ' $BALLOON burned so far.');
    bits.push('🎈');
    const url = 'https://x.com/intent/post?text=' + encodeURIComponent(bits.join(' ')) + '&url=' + encodeURIComponent(location.origin);
    window.open(url, '_blank', 'noopener');
  }));

  /* ---------- live data ---------- */
  const blank = () => document.createElement('span');
  const chip = $('#engineChip') || blank(), chipState = $('#engineState') || blank(), chipDetail = $('#engineDetail') || blank();
  async function getJSON(url, ms = 6000) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), ms);
    try { const r = await fetch(url, { signal: ac.signal, cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return await r.json(); }
    finally { clearTimeout(t); }
  }
  const setStat = (id, txt) => {
    const el = $('#' + id);
    if (!el || el.textContent === txt) return;
    el.textContent = txt;
    const s = el.parentElement; s.classList.remove('flash'); void s.offsetWidth; s.classList.add('flash');
  };
  let lastPumps = null, lastBurns = null;
  async function pollEngine() {
    if (!C.engineUrl) return;
    try {
      const e = await getJSON(C.engineUrl.replace(/\/$/, '') + '/status', 4000);
      last.engine = e;
      const on = !!e.live && !e.paused;
      chip.classList.toggle('live', on);
      chipState.textContent = on ? 'Engine live' : (e.paused ? 'Engine paused' : 'Engine idle');
      chipDetail.textContent = on ? `${e.rpm} pumps / min` : (e.pauseReason || 'waiting');
      setStat('sRpm', on ? String(e.rpm) : '0');
      setStat('sToday', fmt(e.pumps && e.pumps.today));
      setStat('sClaimed', e.claims ? fmt(e.claims.sol, e.claims.sol >= 10 ? 2 : 3) + ' SOL' : '—');
      setStat('sReal', fmt(e.realBuys1m));
      setStat('sRunway', e.runwayMin != null ? (e.runwayMin > 999 ? '999+ min' : fmt(e.runwayMin) + ' min') : '—');
      if (e.wallet && e.wallet.sol != null) setStat('sFuel', fmt(e.wallet.sol, e.wallet.sol >= 10 ? 2 : 3) + ' SOL');
      if (lastPumps != null && e.pumps && e.pumps.total > lastPumps) dispatchEvent(new CustomEvent('balloon:tick', { detail: e.pumps.total - lastPumps }));
      if (lastBurns != null && e.burns && e.burns.count > lastBurns) dispatchEvent(new CustomEvent('balloon:burn'));
      lastPumps = e.pumps ? e.pumps.total : lastPumps;
      lastBurns = e.burns ? e.burns.count : lastBurns;
      window.__engineLive = on;
    } catch (err) {
      chip.classList.remove('live');
      chipState.textContent = 'Engine status';
      chipDetail.textContent = 'unreachable right now';
      window.__engineLive = false;
    }
  }
  async function pollChain() {
    if (!hasCA) return;
    try {
      const q = '/api/balloon?a=stats&mint=' + C.ca + (hasCreator ? '&creator=' + C.creator : '');
      const s = await getJSON(q, 9000);
      last.burned = s.burned;
      if (s.supply != null) {
        $('#supplyLeft').textContent = fmt(s.supply);
        $('#burnedAmt').textContent = fmt(s.burned);
        $('#supplyBar').style.width = Math.max(0.5, (s.supply / 1e9) * 100).toFixed(3) + '%';
        $('#supplyNote').textContent = 'Live from the chain (getTokenSupply). Refreshes every 10 seconds.';
      }
      setStat('sBurned', compact(s.burned));
      setStat('sSupply', compact(s.supply));
      if (!C.engineUrl && s.creatorSol != null) setStat('sFuel', fmt(s.creatorSol, 3) + ' SOL');
      if (!C.engineUrl && s.engineTx) {
        setStat('sRpm', fmt(s.engineTx.min));
        chipState.textContent = s.engineTx.min > 0 ? 'Engine active' : 'Engine quiet';
        chipDetail.textContent = `${fmt(s.engineTx.min)} wallet txs last minute`;
        chip.classList.toggle('live', s.engineTx.min > 0);
      }
      setStat('sPrice', usd(s.price));
      setStat('sMcap', usd(s.mcap));
      $('#sUpdated').textContent = new Date().toLocaleTimeString();
    } catch (e) { /* keep last good values */ }
  }
  async function pollTape() {
    if (!hasCreator) return;
    try {
      const t = await getJSON('/api/balloon?a=tape&creator=' + C.creator, 12000);
      const items = t.items || [];
      if (!items.length) return;
      $('#tapeState').textContent = 'live · last ' + items.length;
      $('#tape').innerHTML = items.map((i) => {
        const what = i.kind === 'buy' ? (i.sol ? `pump · ${fmt(i.sol, 4)} SOL` : 'pump')
          : i.kind === 'burn' ? (i.amount ? `burn · ${compact(i.amount)} BALLOON` : 'burn')
          : i.kind === 'claim' ? (i.sol ? `claim · +${fmt(i.sol, 4)} SOL` : 'fee claim') : 'tx';
        const ago = i.time ? Math.max(0, Math.round(Date.now() / 1000 - i.time)) + 's ago' : '';
        return `<li><span class="k ${i.kind}">${i.kind}</span><a href="https://solscan.io/tx/${i.sig}" target="_blank" rel="noopener">${what}</a><span>${ago}</span></li>`;
      }).join('');
    } catch (e) { /* tape stays as it was */ }
  }
  if (hasCA || C.engineUrl) {
    $('#liveIntro').textContent = 'Every number here comes from the chain or from the engine itself, refreshed every few seconds.';
    chipState.textContent = 'Engine';
    chipDetail.textContent = 'checking…';
  }
  pollEngine(); pollChain(); pollTape();
  setInterval(pollEngine, 4000);
  setInterval(pollChain, 10000);
  setInterval(pollTape, 15000);

  /* ---------- go ---------- */
  drawStars();
  buildClouds();
  onScroll();
  placeClouds(performance.now());
  if (!RM) requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !RM) { t0 = performance.now() - 1; } });
})();
