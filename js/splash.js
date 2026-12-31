/**
 * ARI-CONTROL — EXACT ORIGINAL 5-ACT CINEMATIC SPLASH (Perla / Zafiro)
 * Ultra-fluid 60fps GPU-optimized engine (zero visual compromise):
 *  - Pre-baked sprites for aurora orbs, floating currency glyphs, dashed dial, and triangle/diamond shards
 *  - Zero per-frame fillText(), zero per-frame setLineDash() tessellation, zero per-frame gradient allocations
 *  - Native crisp SVG vector A mark + Space Grotesk wordmark in DOM (full native DPI sharpness)
 *  - Symmetric reverse spiral disintegration back into the app
 */

(function () {
  const splash = document.getElementById('app-splash-screen');
  if (!splash) return;

  const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';

  const PALETTES = {
    pearl: {
      light: true,
      bg1: '#f8fafc', bg2: '#e4edf3', bg3: '#d0e0ea',
      orb1: 'rgba(8, 145, 178, 0.16)', orb2: 'rgba(16, 185, 129, 0.14)',
      parts: ['#0f172a', '#0891b2', '#0d9488', '#059669'],
      line: 'rgba(13, 148, 136,',
      wave: 'rgba(8, 145, 178,'
    },
    sapphire: {
      light: false,
      bg1: '#152038', bg2: '#1f3354', bg3: '#194552',
      orb1: 'rgba(112, 128, 181, 0.34)', orb2: 'rgba(45, 212, 191, 0.20)',
      parts: ['#f1f5f9', '#93c5fd', '#5eead4', '#a5b4fc'],
      line: 'rgba(165, 180, 252,',
      wave: 'rgba(147, 197, 253,'
    }
  };

  const pal = isLight ? PALETTES.pearl : PALETTES.sapphire;
  splash.classList.toggle('is-light', isLight);
  splash.style.background = `linear-gradient(145deg, ${pal.bg1} 0%, ${pal.bg2} 52%, ${pal.bg3} 100%)`;

  splash.querySelectorAll('.sp-bg, .sp-layer, #splash-vector-mark, #splash-canvas').forEach(el => el.remove());

  const canvas = document.createElement('canvas');
  canvas.id = 'splash-canvas';
  splash.insertBefore(canvas, splash.firstChild);

  const INLINE_A_SVG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="112 140 288 232" width="288" height="232" fill="none">' +
    '<defs><linearGradient id="ariExactGrad" x1="116" y1="368" x2="395" y2="145" gradientUnits="userSpaceOnUse">' +
    '<stop offset="0%" stop-color="#06b6d4"/><stop offset="52%" stop-color="#0d9488"/><stop offset="100%" stop-color="#10b981"/>' +
    '</linearGradient></defs>' +
    '<path d="M116 368 L222 144 L273 144 L299 200 L269 240 L248 195 L209 282 L259 282 L338 180 L321 165 L395 145 L387 222 L368 204 L276 319 L192 319 L170 368 Z" fill="url(#ariExactGrad)"/>' +
    '<path d="M335 277 L378 368 L324 368 L304 319 Z" fill="url(#ariExactGrad)"/></svg>'
  );

  const vectorMark = document.createElement('img');
  vectorMark.id = 'splash-vector-mark';
  vectorMark.src = INLINE_A_SVG;
  vectorMark.alt = 'Ari-Control';
  vectorMark.className = 'splash-vector-mark';
  splash.appendChild(vectorMark);

  const titleBlock = splash.querySelector('#splash-title-block');
  const wordmark = splash.querySelector('#splash-wordmark');
  if (titleBlock) splash.appendChild(titleBlock);
  if (wordmark && !wordmark.childElementCount) {
    'Ari-Control'.split('').forEach((ch, idx) => {
      const sp = document.createElement('span');
      sp.textContent = ch;
      sp.style.transitionDelay = (idx * 0.038) + 's';
      wordmark.appendChild(sp);
    });
  }

  let finished = false;
  let rafId = 0;
  let holdDispatched = false;
  let appPrewarmed = false;
  function dispatchHoldOnce() {
    if (holdDispatched) return;
    holdDispatched = true;
    window.dispatchEvent(new Event('ari:splash-hold'));
  }

  function cleanup() {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(rafId);
    dispatchHoldOnce();
    document.body.classList.remove('splash-active');
    if (typeof App !== 'undefined' && App.updateSlidingIndicators) {
      App.updateSlidingIndicators();
    }
    if (splash && splash.parentNode) splash.parentNode.removeChild(splash);
  }

  if (prefersReduced) {
    vectorMark.style.opacity = '1';
    if (titleBlock) titleBlock.classList.add('show');
    dispatchHoldOnce();
    setTimeout(() => {
      splash.style.opacity = '0';
      setTimeout(cleanup, 240);
    }, 320);
    return;
  }

  const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  let W = 0, H = 0, DPR = 1;
  let shards = [];
  let ambientDust = [];
  let floatSyms = [];
  let elapsed = 0;
  let lastNow = 0;
  let logoSize = 240;

  // Pre-baked GPU sprites (zero per-frame allocations, zero per-frame fillText or setLineDash)
  let cachedBgGrad = null;
  let orb1Canvas = null;
  let orb2Canvas = null;
  let orb1Size = 400;
  let orb2Size = 380;
  let dialCanvas = null;
  let dialRadius = 140;
  let symSprites = [];
  let triSprites = [];
  let diaSprites = [];

  function makeOrbSprite(colorStr) {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const octx = c.getContext('2d');
    const g = octx.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, colorStr);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = g;
    octx.fillRect(0, 0, 96, 96);
    return c;
  }

  function makeDialSprite(radius) {
    const pad = 6;
    const dim = Math.ceil((radius + pad) * 2);
    const c = document.createElement('canvas');
    c.width = dim;
    c.height = dim;
    const octx = c.getContext('2d');
    octx.strokeStyle = `${pal.line}${pal.light ? 0.17 : 0.16})`;
    octx.lineWidth = 1.1;
    octx.setLineDash([4, 14]);
    octx.beginPath();
    octx.arc(dim / 2, dim / 2, radius, 0, Math.PI * 2);
    octx.stroke();
    return c;
  }

  function makeSymSprite(text) {
    const c = document.createElement('canvas');
    c.width = 56;
    c.height = 56;
    const octx = c.getContext('2d');
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.font = '700 26px sans-serif';
    octx.fillStyle = pal.light ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.075)';
    octx.fillText(text, 28, 28);
    return c;
  }

  function makeShapeSprite(color, isTri) {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const octx = c.getContext('2d');
    octx.fillStyle = color;
    octx.translate(16, 16);
    octx.beginPath();
    if (isTri) {
      octx.moveTo(0, -10.5);
      octx.lineTo(11, 9.5);
      octx.lineTo(-11, 9.5);
    } else {
      octx.moveTo(0, -10);
      octx.lineTo(10, 0);
      octx.lineTo(0, 10);
      octx.lineTo(-10, 0);
    }
    octx.closePath();
    octx.fill();
    return c;
  }

  function easeOutExpo(t) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); }
  function easeInCubic(t) { return t * t * t; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function prepareScene(maskImg) {
    W = window.innerWidth;
    H = window.innerHeight;
    // Canvas DPR = 1 on mobile (cuts GPU pixel fill by 75%; SVG A & title stay native vector DPI!)
    DPR = W <= 860 ? 1 : Math.min(window.devicePixelRatio || 1, 1.25);
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    cachedBgGrad = ctx.createLinearGradient(0, 0, W, H);
    cachedBgGrad.addColorStop(0, pal.bg1);
    cachedBgGrad.addColorStop(0.52, pal.bg2);
    cachedBgGrad.addColorStop(1, pal.bg3);

    orb1Canvas = makeOrbSprite(pal.orb1);
    orb2Canvas = makeOrbSprite(pal.orb2);
    orb1Size = Math.max(W, H) * 0.92;
    orb2Size = Math.max(W, H) * 0.86;

    dialRadius = Math.min(W, H) * 0.28;
    dialCanvas = makeDialSprite(dialRadius);

    const syms = ['S/', '€', '$', '%'];
    symSprites = syms.map(makeSymSprite);
    triSprites = pal.parts.map(col => makeShapeSprite(col, true));
    diaSprites = pal.parts.map(col => makeShapeSprite(col, false));

    logoSize = Math.max(170, Math.min(290, Math.floor(Math.min(W, H) * 0.42)));
    const cx = W / 2;
    const cy = H / 2 - H * 0.06;

    vectorMark.style.width = `${logoSize}px`;
    vectorMark.style.height = `${Math.round(logoSize * (232 / 288))}px`;
    vectorMark.style.left = `${cx}px`;
    vectorMark.style.top = `${cy}px`;

    // Sample exact A+arrow silhouette into ~125 geometric shards (crisp & fast)
    const off = document.createElement('canvas');
    const S = 104;
    off.width = S;
    off.height = S;
    const octx = off.getContext('2d');
    octx.drawImage(maskImg, 0, 0, S, S);
    const d = octx.getImageData(0, 0, S, S).data;

    const step = 6;
    const scale = logoSize / S;
    const ox = cx - logoSize / 2;
    const oy = cy - (logoSize * (232 / 288)) / 2;

    shards = [];
    for (let y = 0; y < S; y += step) {
      for (let x = 0; x < S; x += step) {
        if (d[(y * S + x) * 4 + 3] > 110) {
          const tx = ox + x * scale;
          const ty = oy + y * scale * (232 / 288);
          const a = Math.atan2(ty - cy, tx - cx) + (Math.random() - 0.5) * 1.4;
          const dist = Math.max(W, H) * (0.38 + Math.random() * 0.68);
          const idx = shards.length;
          shards.push({
            sx: cx + Math.cos(a) * dist,
            sy: cy + Math.sin(a) * dist,
            tx, ty, x: 0, y: 0,
            size: step * scale * (0.78 + Math.random() * 0.45),
            rot: (Math.random() - 0.5) * Math.PI * 3.4,
            swirl: (Math.random() > 0.5 ? 1 : -1) * (0.6 + Math.random() * 0.9),
            delay: (Math.hypot(tx - cx, ty - cy) / (Math.min(W, H) * 0.35)) * 0.28 + Math.random() * 0.22,
            colorIdx: idx % pal.parts.length,
            color: pal.parts[idx % pal.parts.length],
            shape: idx % 3
          });
        }
      }
    }

    ambientDust = Array.from({ length: 24 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 1 + Math.random() * 2,
      vx: (Math.random() - 0.5) * 0.26,
      vy: -0.15 - Math.random() * 0.28,
      a: 0.14 + Math.random() * 0.3
    }));

    floatSyms = Array.from({ length: 8 }, (_, i) => ({
      sprite: symSprites[i % symSprites.length],
      x: (i / 8) * W + (Math.random() - 0.5) * 40,
      y: Math.random() * H,
      sp: 0.18 + Math.random() * 0.22
    }));
  }

  // Exact unhurried 5-act timeline (5.15s total)
  const T_HOLD_START = 1.65;
  const T_EXIT_START = 3.95;
  const T_END = 5.15;

  function drawFrame(now) {
    if (finished) return;
    if (!lastNow) {
      lastNow = now;
    } else {
      elapsed += Math.min((now - lastNow) / 1000, 0.032);
      lastNow = now;
    }
    const t = elapsed;

    // Trigger App.init() during the calm Hold phase (when shardVis === 0 so main thread is nearly idle!)
    if (!holdDispatched && t >= 2.25) {
      dispatchHoldOnce();
    }

    // Pre-warm/rasterize app layers under the opaque splash at t=2.95s so exit at 3.95s has ZERO GPU spike
    if (!appPrewarmed && t >= 2.95) {
      appPrewarmed = true;
      document.body.classList.remove('splash-active');
    }

    const isExiting = t >= T_EXIT_START;
    const exitP = clamp((t - T_EXIT_START) / (T_END - T_EXIT_START), 0, 1);
    const fadeAll = 1 - easeInCubic(exitP);

    if (isExiting) {
      // Pure GPU compositor opacity fade on splash container (zero per-frame clearRect/alpha-blend overdraw!)
      splash.style.opacity = fadeAll.toFixed(3);
    }

    ctx.globalAlpha = 1;

    // 1. Cached gradient background + pre-baked aurora orb sprites
    ctx.fillStyle = cachedBgGrad;
    ctx.fillRect(0, 0, W, H);

    const ox1 = W * (0.25 + 0.12 * Math.sin(t * 0.7));
    const oy1 = H * (0.28 + 0.10 * Math.cos(t * 0.6));
    ctx.drawImage(orb1Canvas, ox1 - orb1Size * 0.5, oy1 - orb1Size * 0.5, orb1Size, orb1Size);

    const ox2 = W * (0.76 - 0.10 * Math.sin(t * 0.55));
    const oy2 = H * (0.74 + 0.08 * Math.sin(t * 0.8));
    ctx.drawImage(orb2Canvas, ox2 - orb2Size * 0.5, oy2 - orb2Size * 0.5, orb2Size, orb2Size);

    // Pre-baked floating currency sprites (zero CPU fillText!)
    const symFade = clamp(t * 0.6, 0, 1);
    if (symFade > 0.02) {
      ctx.globalAlpha = symFade;
      for (let i = 0; i < floatSyms.length; i++) {
        const s = floatSyms[i];
        s.y -= s.sp;
        if (s.y < -40) s.y = H + 40;
        ctx.drawImage(s.sprite, s.x - 28, s.y - 28);
      }
      ctx.globalAlpha = 1;
    }

    // Calibrated crosshair + pre-baked rotating dashed dial sprite (zero setLineDash tessellation!)
    const cx = W / 2;
    const cy = H / 2 - H * 0.06;
    const gridA = clamp(t * 0.9, 0, 1) * (pal.light ? 0.08 : 0.075);
    ctx.strokeStyle = `${pal.line}${gridA})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, cy); ctx.lineTo(W, cy);
    ctx.moveTo(cx, 0); ctx.lineTo(cx, H);
    ctx.stroke();

    const dialScale = easeOutExpo(clamp(t / 1.15, 0, 1));
    if (dialScale > 0.02 && dialCanvas) {
      const ang = t * 0.14;
      const cosD = Math.cos(ang) * dialScale;
      const sinD = Math.sin(ang) * dialScale;
      ctx.setTransform(DPR * cosD, DPR * sinD, -DPR * sinD, DPR * cosD, DPR * cx, DPR * cy);
      ctx.drawImage(dialCanvas, -dialCanvas.width * 0.5, -dialCanvas.height * 0.5);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }

    // Ambient dust (batched into single path!)
    ctx.fillStyle = `${pal.wave}${pal.light ? 0.16 : 0.22})`;
    ctx.beginPath();
    for (let i = 0; i < ambientDust.length; i++) {
      const p = ambientDust[i];
      p.x += p.vx; p.y += p.vy;
      if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
      ctx.moveTo(p.x + p.r, p.y);
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    }
    ctx.fill();

    // 2. Spiral fragmentation (ENTRANCE then SYMMETRIC REVERSE EXIT)
    const shardVis = isExiting
      ? (1 - exitP)
      : (1 - clamp((t - 1.72) / 0.48, 0, 1));

    if (shardVis > 0.01) {
      const exitE = isExiting ? (1 - easeInCubic(exitP)) : 0;
      for (let i = 0; i < shards.length; i++) {
        const s = shards[i];
        const e = isExiting
          ? exitE
          : easeOutExpo(clamp((t - s.delay) / 1.25, 0, 1));
        s._e = e;
        const swirlA = (1 - e) * s.swirl * (isExiting ? -1.4 : 1.4);
        const dx = s.sx - s.tx, dy = s.sy - s.ty;
        const cS = Math.cos(swirlA), sS = Math.sin(swirlA);
        s.x = s.tx + (dx * cS - dy * sS) * (1 - e);
        s.y = s.ty + (dx * sS + dy * cS) * (1 - e);
      }

      // Dynamic constellation web linking flying fragments
      const webA = isExiting
        ? clamp(exitP * 3, 0, 1) * (1 - exitP)
        : clamp(1 - (t - 1.2) / 0.7, 0, 1) * clamp(t * 1.4, 0, 1);
      if (webA > 0.02) {
        ctx.strokeStyle = `${pal.line}${webA * 0.28})`;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        for (let i = 0; i < shards.length; i += 3) {
          const a = shards[i];
          for (let j = i + 3; j < Math.min(i + 24, shards.length); j += 6) {
            const b = shards[j];
            const ddx = a.x - b.x;
            const ddy = a.y - b.y;
            if (ddx * ddx + ddy * ddy < 6724) {
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
            }
          }
        }
        ctx.stroke();
      }

      // Draw shards using pre-baked sprites + direct GPU fillRect (zero path tessellation!)
      ctx.globalAlpha = clamp(t * 1.6, 0.08, 1) * shardVis;
      for (let i = 0; i < shards.length; i++) {
        const s = shards[i];
        const e = s._e;
        const ang = s.rot * (1 - e);
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        ctx.setTransform(DPR * cosA, DPR * sinA, -DPR * sinA, DPR * cosA, DPR * s.x, DPR * s.y);
        if (s.shape === 1) {
          ctx.fillStyle = s.color;
          const len = s.size * (1.2 + (1 - e) * 14);
          ctx.fillRect(-len * 0.5, -1.2, len, 2.4);
        } else {
          const sp = s.shape === 0 ? triSprites[s.colorIdx] : diaSprites[s.colorIdx];
          const sz = s.shape === 0 ? s.size * (1.35 + (1 - e) * 1.2) : s.size * 1.25;
          ctx.drawImage(sp, -sz * 0.5, -sz * 0.5, sz, sz);
        }
      }
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.globalAlpha = 1;
    }

    // 3. Twin elliptical shockwaves on lock
    for (let idx = 0; idx < 2; idx++) {
      const wt = idx === 0 ? 1.48 : 1.66;
      if (t > wt && t < wt + 1.35) {
        const p = (t - wt) / 1.35;
        const r = easeOutExpo(p) * Math.max(W, H) * (idx === 0 ? 0.75 : 0.58);
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * (idx === 0 ? 0.88 : 1.0), 0, 0, Math.PI * 2);
        ctx.strokeStyle = `${pal.wave}${(1 - p) * (idx === 0 ? 0.45 : 0.28)})`;
        ctx.lineWidth = Math.max(1, (1 - p) * 3.5);
        ctx.stroke();
      }
    }

    // 4. Crisp pure SVG vector A mark hold
    const markIn = clamp((t - 1.42) / 0.42, 0, 1);
    const markOut = 1 - clamp((t - T_EXIT_START) / 0.32, 0, 1);
    const markA = Math.min(markIn, markOut);
    vectorMark.style.opacity = markA.toFixed(3);
    vectorMark.style.transform = `translate3d(-50%, -50%, 0) scale(${(0.94 + 0.06 * markA).toFixed(4)})`;

    if (titleBlock) {
      if (t >= T_HOLD_START && t < T_EXIT_START) titleBlock.classList.add('show');
      else if (t >= T_EXIT_START) titleBlock.classList.remove('show');
    }

    if (t >= T_END) {
      cleanup();
      return;
    }

    rafId = requestAnimationFrame(drawFrame);
  }

  const maskImg = new Image();
  maskImg.onload = () => {
    prepareScene(maskImg);
    elapsed = 0;
    lastNow = 0;
    rafId = requestAnimationFrame(drawFrame);
  };
  maskImg.onerror = cleanup;
  maskImg.src = INLINE_A_SVG;

  setTimeout(dispatchHoldOnce, 2500);
  setTimeout(cleanup, 6400);
})();
