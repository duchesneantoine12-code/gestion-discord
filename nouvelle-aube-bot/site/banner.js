/* =====================================================================
   Bannières futuristes Nouvelle-Aube
   Le même dessin sert au site (aperçu dans le navigateur) et au bot
   (image PNG générée avec @napi-rs/canvas puis envoyée sur Discord).
   ===================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NABanner = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const W = 1200;
  const H = 400;

  function hexToRgb(hex) {
    const m = String(hex || '').replace('#', '').match(/^([0-9a-f]{6})$/i);
    const n = m ? parseInt(m[1], 16) : 0xe3b866;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgba = (hex, a) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; };

  function bracket(ctx, x, y, dx, dy, len) {
    ctx.beginPath();
    ctx.moveTo(x + dx * len, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + dy * len);
    ctx.stroke();
  }

  function fitText(ctx, text, maxW, size, weight, family) {
    let s = size;
    do {
      ctx.font = `${weight} ${s}px ${family}`;
      if (ctx.measureText(text).width <= maxW) break;
      s -= 2;
    } while (s > 16);
    return s;
  }

  /**
   * o : { style: 'grille'|'aurore'|'holo'|'nuit', accent, accent2, bg,
   *       title, subtitle, tag, avatar (image ou null), initials, font }
   */
  function draw(ctx, o = {}) {
    const accent = o.accent || '#e3b866';
    const accent2 = o.accent2 || '#8fd3c8';
    const bg = o.bg || '#0b1410';
    const font = o.font || 'Orbitron, "Segoe UI", Arial, sans-serif';
    const style = o.style || 'grille';

    ctx.save();
    // Fond
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, bg);
    g.addColorStop(1, '#05070a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const cx = 200, cy = H / 2, r = 104;
    const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 420);
    glow.addColorStop(0, rgba(accent, 0.35));
    glow.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Décor selon le style
    if (style === 'grille') {
      const hy = H * 0.6;
      const vx = W * 0.62;
      ctx.lineWidth = 1.5;
      for (let i = -14; i <= 14; i++) {
        ctx.strokeStyle = rgba(accent2, 0.22);
        ctx.beginPath();
        ctx.moveTo(vx, hy);
        ctx.lineTo(vx + i * 120, H + 10);
        ctx.stroke();
      }
      for (let k = 1; k <= 9; k++) {
        const y = hy + (H - hy) * Math.pow(k / 9, 1.9);
        ctx.strokeStyle = rgba(accent2, 0.08 + k * 0.025);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      const fade = ctx.createLinearGradient(0, hy - 30, 0, hy + 40);
      fade.addColorStop(0, rgba(bg, 0));
      fade.addColorStop(0.5, rgba(accent2, 0.18));
      fade.addColorStop(1, rgba(bg, 0));
      ctx.fillStyle = fade;
      ctx.fillRect(0, hy - 30, W, 70);
    } else if (style === 'aurore') {
      for (let b = 0; b < 4; b++) {
        const a = ctx.createLinearGradient(0, 0, W, 0);
        a.addColorStop(0, rgba(accent, 0));
        a.addColorStop(0.45, rgba(b % 2 ? accent2 : accent, 0.22));
        a.addColorStop(1, rgba(accent2, 0));
        ctx.fillStyle = a;
        ctx.beginPath();
        const y0 = 60 + b * 70;
        ctx.moveTo(0, y0 + 40);
        ctx.bezierCurveTo(W * 0.3, y0 - 60, W * 0.6, y0 + 110, W, y0 - 10);
        ctx.lineTo(W, y0 + 30);
        ctx.bezierCurveTo(W * 0.6, y0 + 150, W * 0.3, y0 - 10, 0, y0 + 80);
        ctx.closePath();
        ctx.fill();
      }
    } else if (style === 'holo') {
      ctx.fillStyle = rgba(accent2, 0.16);
      for (let y = 18; y < H; y += 26) for (let x = 18 + ((y / 26) % 2) * 13; x < W; x += 26) ctx.fillRect(x, y, 2, 2);
      for (let s = 0; s < 3; s++) {
        const st = ctx.createLinearGradient(0, 0, W, H);
        st.addColorStop(0, rgba(accent2, 0));
        st.addColorStop(0.5, rgba(accent2, 0.12));
        st.addColorStop(1, rgba(accent2, 0));
        ctx.fillStyle = st;
        ctx.beginPath();
        const x0 = 520 + s * 200;
        ctx.moveTo(x0, 0); ctx.lineTo(x0 + 70, 0); ctx.lineTo(x0 - 80, H); ctx.lineTo(x0 - 150, H);
        ctx.closePath(); ctx.fill();
      }
    } else if (style === 'nuit') {
      let seed = 7;
      const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = rgba('#ffffff', 0.15 + rnd() * 0.6);
        const s = rnd() < 0.85 ? 1.5 : 2.5;
        ctx.fillRect(rnd() * W, rnd() * H * 0.8, s, s);
      }
      ctx.fillStyle = rgba(accent2, 0.12);
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 60) ctx.lineTo(x, H - 40 - Math.abs(Math.sin(x / 140)) * 60);
      ctx.lineTo(W, H);
      ctx.fill();
    }

    // Lignes de balayage
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);

    // Coins façon HUD
    ctx.strokeStyle = rgba(accent, 0.85);
    ctx.lineWidth = 3;
    bracket(ctx, 22, 22, 1, 1, 34);
    bracket(ctx, W - 22, 22, -1, 1, 34);
    bracket(ctx, 22, H - 22, 1, -1, 34);
    bracket(ctx, W - 22, H - 22, -1, -1, 34);

    // Avatar dans un anneau
    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 30;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy, r + 12, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = rgba(accent2, 0.9);
    ctx.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.arc(cx, cy, r + 26, k * Math.PI / 2 + 0.25, k * Math.PI / 2 + 1.05);
      ctx.stroke();
    }
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
    if (o.avatar) {
      try { ctx.drawImage(o.avatar, cx - r, cy - r, r * 2, r * 2); } catch (e) { o.avatar = null; }
    }
    if (!o.avatar) {
      const ag = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      ag.addColorStop(0, accent); ag.addColorStop(1, accent2);
      ctx.fillStyle = ag;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.fillStyle = '#0b0d10';
      ctx.font = `700 72px ${font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(o.initials || 'NA').slice(0, 2).toUpperCase(), cx, cy + 4);
    }
    ctx.restore();

    // Textes
    const tx = 380;
    const maxW = W - tx - 70;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if (o.tag) {
      ctx.font = `600 22px ${font}`;
      ctx.fillStyle = accent2;
      ctx.fillText(String(o.tag).toUpperCase().split('').join(' '), tx, 150);
      ctx.fillStyle = accent;
      ctx.fillRect(tx, 164, 64, 4);
    }
    const title = String(o.title || '');
    const ts = fitText(ctx, title, maxW, 64, 800, font);
    ctx.save();
    ctx.shadowColor = rgba(accent, 0.7);
    ctx.shadowBlur = 24;
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${ts}px ${font}`;
    ctx.fillText(title, tx, 236);
    ctx.restore();
    if (o.subtitle) {
      const sub = String(o.subtitle);
      const ss = fitText(ctx, sub, maxW, 30, 500, font);
      ctx.font = `500 ${ss}px ${font}`;
      ctx.fillStyle = 'rgba(235,240,245,0.82)';
      ctx.fillText(sub, tx, 286);
    }

    // Barres « signal » en bas à droite
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i < 4 ? accent : rgba(accent, 0.25);
      const bh = 10 + i * 7;
      ctx.fillRect(W - 120 + i * 13, H - 46 - bh, 8, bh);
    }
    ctx.restore();
  }

  return { W, H, draw };
});
