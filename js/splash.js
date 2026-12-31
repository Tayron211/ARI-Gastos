/**
 * ARI-CONTROL — EXACT ORIGINAL 5-ACT CINEMATIC SPLASH (Perla / Zafiro)
 * Restored faithfully from propuestas_splash_obra_maestra.html:
 *  - Living Perla (light) / Zafiro (dark) aurora orbs
 *  - Floating currency glyphs (S/ · € · $ · %) + crosshair & rotating dashed dial
 *  - ~150 spiral shards (triangles, slash lines, diamonds) sampled directly from the A silhouette
 *  - Dynamic constellation energy web linking flying fragments
 *  - Twin elliptical shockwaves on lock
 *  - Crisp pure SVG vector A mark (./icons/logo-a-mark.svg) held clearly on screen
 *  - Space Grotesk "Ari-Control" letter-by-letter reveal + expanding rule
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
  // Immediately paint opaque backdrop so main app NEVER flashes before canvas starts
  splash.style.background = `linear-gradient(145deg, ${pal.bg1} 0%, ${pal.bg2} 52%, ${pal.bg3} 100%)`;

  // Clean any old CSS layers
  splash.querySelectorAll('.sp-bg, .sp-layer, #splash-vector-mark, #splash-canvas').forEach(el => el.remove());

  const canvas = document.createElement('canvas');
  canvas.id = 'splash-canvas';
  splash.insertBefore(canvas, splash.firstChild);

  // Inline exact vector A SVG data URI (0ms local decode — zero network delay before splash starts)
  const INLINE_A_SVG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="112 140 288 232" width="288" height="232" fill="none">' +
    '<defs><linearGradient id="ariExactGrad" x1="116" y1="368" x2="395" y2="145" gradientUnits="userSpaceOnUse">' +
    '<stop offset="0%" stop-color="#06b6d4"/><stop offset="52%" stop-color="#0d9488"/><stop offset="100%" stop-color="#10b981"/>' +
    '</linearGradient></defs>' +
    '<path d="M116 368 L222 144 L273 144 L299 200 L269 240 L248 195 L209 282 L259 282 L338 180 L321 165 L395 145 L387 222 L368 204 L276 319 L192 319 L170 368 Z" fill="url(#ariExactGrad)"/>' +
    '<path d="M335 277 L378 368 L324 368 L304 319 Z" fill="url(#ariExactGrad)"/></svg>'
  );

  // Crisp pure SVG vector A layered directly in DOM (infinite sharpness, instant 0ms render)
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
  function cleanup() {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(rafId);
    document.body.classList.remove('splash-active');
    if (typeof App !== 'undefined' && App.updateSlidingIndicators) {
      App.updateSlidingIndicators();
    }
    if (splash && splash.parentNode) splash.parentNode.removeChild(splash);
  }

  if (prefersReduced) {
    vectorMark.style.opacity = '1';
    if (titleBlock) titleBlock.classList.add('show');
    setTimeout(() => {
      splash.style.opacity = '0';
      setTimeout(cleanup, 260);
    }, 350);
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
  let cachedBgGrad = null;
  let orb1Canvas = null;
  let orb2Canvas = null;
  let orb1Size = 400;
  let orb2Size = 380;

  function makeOrbSprite(colorStr) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const octx = c.getContext('2d');
    const g = octx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, colorStr);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = g;
    octx.fillRect(0, 0, 128, 128);
    return c;
  }

  function easeOutExpo(t) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); }
  function easeInCubic(t) { return t * t * t; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function prepareScene(maskImg) {
    W = window.innerWidth;
    H = window.innerHeight;
    // Cap canvas DPR on mobile (SVG A & title are native vector DOM elements at full 3x-4x sharpness)
    DPR = Math.min(window.devicePixelRatio || 1, W <= 860 ? 1.25 : 1.5);
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    // Pre-cache static background gradient & soft aurora orb sprites once (zero per-frame gradient allocations)
    cachedBgGrad = ctx.createLinearGradient(0, 0, W, H);
    cachedBgGrad.addColorStop(0, pal.bg1);
    cachedBgGrad.addColorStop(0.52, pal.bg2);
    cachedBgGrad.addColorStop(1, pal.bg3);
    orb1Canvas = makeOrbSprite(pal.orb1);
    orb2Canvas = makeOrbSprite(pal.orb2);
    orb1Size = Math.max(W, H) * 1.1;
    orb2Size = Math.max(W, H) * 1.04;

    logoSize = Math.max(170, Math.min(290, Math.floor(Math.min(W, H) * 0.42)));
    const cx = W / 2;
    const cy = H / 2 - H * 0.06;

    vectorMark.style.width = `${logoSize}px`;
    vectorMark.style.height = `${Math.round(logoSize * (232 / 288))}px`;
    vectorMark.style.left = `${cx}px`;
    vectorMark.style.top = `${cy}px`;

    // Sample exact A+arrow silhouette into ~150 geometric shards
    const off = document.createElement('canvas');
    const S = 112;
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
          const dist = Math.max(W, H) * (0.38 + Math.random() * 0.7);
          shards.push({
            sx: cx + Math.cos(a) * dist,
            sy: cy + Math.sin(a) * dist,
            tx, ty, x: 0, y: 0,
            size: step * scale * (0.75 + Math.random() * 0.5),
            rot: (Math.random() - 0.5) * Math.PI * 3.4,
            swirl: (Math.random() > 0.5 ? 1 : -1) * (0.6 + Math.random() * 0.9),
            delay: (Math.hypot(tx - cx, ty - cy) / (Math.min(W, H) * 0.35)) * 0.3 + Math.random() * 0.24,
            color: pal.parts[shards.length % pal.parts.length],
            shape: shards.length % 3
          });
        }
      }
    }

    ambientDust = Array.from({ length: 32 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 1 + Math.random() * 2,
      vx: (Math.random() - 0.5) * 0.26,
      vy: -0.15 - Math.random() * 0.28,
      a: 0.14 + Math.random() * 0.32
    }));

    const syms = ['S/', '€', '$', '%'];
    floatSyms = Array.from({ length: 8 }, (_, i) => ({
      txt: syms[i % syms.length],
      x: (i / 8) * W + (Math.random() - 0.5) * 40,
      y: Math.random() * H,
      size: 16 + Math.random() * 24,
      sp: 0.18 + Math.random() * 0.22
    }));
  }

  // Exact unhurried 5-act timeline (5.15s total)
  const T_HOLD_START = 1.65;
  const T_EXIT_START = 3.95;
  const T_END = 5.15;
  let holdDispatched = false;

  function drawFrame(now) {
    if (finished) return;
    if (!lastNow) {
      lastNow = now;
    } else {
      // Clamp dt to 33ms so even a rare GC tick never causes a visible jump
      elapsed += Math.min((now - lastNow) / 1000, 0.033);
      lastNow = now;
    }
    const t = elapsed;
    if (!holdDispatched && t >= 1.85) {
      holdDispatched = true;
      window.dispatchEvent(new Event('ari:splash-hold'));
    }
    const exitP = clamp((t - T_EXIT_START) / (T_END - T_EXIT_START), 0, 1);
    const fadeAll = 1 - easeInCubic(exitP);

    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = fadeAll;

    // 1. Living gradient background (cached) + pre-baked aurora orb sprites
    ctx.fillStyle = cachedBgGrad;
    ctx.fillRect(0, 0, W, H);

    const ox1 = W * (0.25 + 0.12 * Math.sin(t * 0.7));
    const oy1 = H * (0.28 + 0.10 * Math.cos(t * 0.6));
    ctx.drawImage(orb1Canvas, ox1 - orb1Size * 0.5, oy1 - orb1Size * 0.5, orb1Size, orb1Size);

    const ox2 = W * (0.76 - 0.10 * Math.sin(t * 0.55));
    const oy2 = H * (0.74 + 0.08 * Math.sin(t * 0.8));
    ctx.drawImage(orb2Canvas, ox2 - orb2Size * 0.5, oy2 - orb2Size * 0.5, orb2Size, orb2Size);

    // Floating currency depth markers (single font set per frame — avoids Android Skia font thrashing)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const symA = clamp(t * 0.6, 0, 1) * (pal.light ? 0.055 : 0.065) * fadeAll;
    ctx.fillStyle = pal.light ? `rgba(15,23,42,${symA})` : `rgba(255,255,255,${symA})`;
    ctx.font = '700 24px sans-serif';
    for (let i = 0; i < floatSyms.length; i++) {
      const s = floatSyms[i];
      s.y -= s.sp;
      if (s.y < -40) s.y = H + 40;
      ctx.fillText(s.txt, s.x, s.y);
    }

    // Calibrated crosshair & rotating dashed dial
    const cx = W / 2;
    const cy = H / 2 - H * 0.06;
    const gridA = clamp(t * 0.9, 0, 1) * (pal.light ? 0.08 : 0.075);
    ctx.strokeStyle = `${pal.line}${gridA})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, cy); ctx.lineTo(W, cy);
    ctx.moveTo(cx, 0); ctx.lineTo(cx, H);
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.14);
    ctx.setLineDash([4, 14]);
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(W, H) * 0.28 * easeOutExpo(clamp(t / 1.15, 0, 1)), 0, Math.PI * 2);
    ctx.strokeStyle = `${pal.line}${gridA * 2.1})`;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Ambient dust
    for (let i = 0; i < ambientDust.length; i++) {
      const p = ambientDust[i];
      p.x += p.vx; p.y += p.vy;
      if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
      ctx.fillStyle = `${pal.wave}${p.a * 0.6})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Spiral fragmentation (ENTRANCE then SYMMETRIC REVERSE EXIT)
    const isExiting = t >= T_EXIT_START;
    if (isExiting && splash.style.background !== 'transparent') {
      splash.style.background = 'transparent';
      document.body.classList.remove('splash-active');
    }
    const shardVis = isExiting
      ? (1 - exitP)
      : (1 - clamp((t - 1.72) / 0.48, 0, 1));

    if (shardVis > 0.01) {
      for (let i = 0; i < shards.length; i++) {
        const s = shards[i];
        const e = isExiting
          ? (1 - easeInCubic(exitP))
          : easeOutExpo(clamp((t - s.delay) / 1.25, 0, 1));
        const swirlA = (1 - e) * s.swirl * (isExiting ? -1.4 : 1.4);
        const dx = s.sx - s.tx, dy = s.sy - s.ty;
        const rx = dx * Math.cos(swirlA) - dy * Math.sin(swirlA);
        const ry = dx * Math.sin(swirlA) + dy * Math.cos(swirlA);
        s.x = s.tx + rx * (1 - e);
        s.y = s.ty + ry * (1 - e);
      }

      // Dynamic constellation lines linking flying fragments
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

      const shardAlpha = clamp(t * 1.6, 0.08, 1) * shardVis * fadeAll;
      ctx.globalAlpha = shardAlpha;
      for (let i = 0; i < shards.length; i++) {
        const s = shards[i];
        const e = isExiting
          ? (1 - easeInCubic(exitP))
          : easeOutExpo(clamp((t - s.delay) / 1.25, 0, 1));
        const ang = s.rot * (1 - e);
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        ctx.setTransform(DPR * cosA, DPR * sinA, -DPR * sinA, DPR * cosA, DPR * s.x, DPR * s.y);
        ctx.fillStyle = s.color;
        if (s.shape === 0) {
          const r = s.size * (0.85 + (1 - e) * 0.9);
          ctx.beginPath();
          ctx.moveTo(0, -r * 0.72);
          ctx.lineTo(r * 0.78, r * 0.65);
          ctx.lineTo(-r * 0.78, r * 0.65);
          ctx.closePath();
          ctx.fill();
        } else if (s.shape === 1) {
          const len = s.size * (1.2 + (1 - e) * 14);
          ctx.fillRect(-len / 2, -1.2, len, 2.4);
        } else {
          const r = s.size * 0.65;
          ctx.beginPath();
          ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.globalAlpha = fadeAll;
    }

    // 3. Twin elliptical shockwaves on lock
    [1.48, 1.66].forEach((wt, idx) => {
      if (t > wt && t < wt + 1.35) {
        const p = (t - wt) / 1.35;
        const r = easeOutExpo(p) * Math.max(W, H) * (idx === 0 ? 0.75 : 0.58);
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * (idx === 0 ? 0.88 : 1.0), 0, 0, Math.PI * 2);
        ctx.strokeStyle = `${pal.wave}${(1 - p) * (idx === 0 ? 0.45 : 0.28)})`;
        ctx.lineWidth = Math.max(1, (1 - p) * 3.5);
        ctx.stroke();
      }
    });

    // 4. Crisp pure SVG vector A mark hold (2.4s clear showcase!)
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

  setTimeout(() => {
    if (!holdDispatched) {
      holdDispatched = true;
      window.dispatchEvent(new Event('ari:splash-hold'));
    }
  }, 2400);
  setTimeout(cleanup, 6400);
})();
