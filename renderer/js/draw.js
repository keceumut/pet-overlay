'use strict';
// All drawing is procedural (canvas paths), so the app needs no image assets.

const CAT_COLORS = {
  ginger: { label: 'Ginger', body: '#F4A259', dark: '#D9823B', light: '#FFE6C7', stripe: '#DD8438', ear: '#F6B3A4' },
  gray:   { label: 'Gray', body: '#A3ACB6', dark: '#7D8792', light: '#ECEFF2', stripe: '#87919B', ear: '#F2B8C0', eye: '#7FB86A' },
  black:  { label: 'Black', body: '#34343D', dark: '#22222A', light: '#4E4E5A', ear: '#B9828F', eye: '#F2CC3D', whisker: 'rgba(255,255,255,0.55)', line: '#0B0B0E' },
  white:  { label: 'White', body: '#FAF7F2', dark: '#E2DCD2', light: '#FFFFFF', ear: '#F7B8C4', eye: '#5AA9E6' },
  cream:  { label: 'Cream', body: '#EBD8B8', dark: '#CDB38E', light: '#FFF7E8', ear: '#F1B6A6' },
  tabby:  { label: 'Brown tabby', body: '#9A7656', dark: '#6B4E36', light: '#E3CDB0', stripe: '#5E432E', ear: '#E6A797', eye: '#8DBF4E' },
};

const OUTLINE = 'rgba(62,40,30,0.8)';
const EYE_DARK = '#2B1D17';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function ell(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
}
function fillStroke(ctx, fill, lw = 2.2) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
}
function limb(ctx, x1, y1, x2, y2, w, color) {
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = w + 4;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}
function drawTail(ctx, p, c, w = 8) {
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p[0][0], p[0][1]);
  ctx.bezierCurveTo(p[1][0], p[1][1], p[2][0], p[2][1], p[3][0], p[3][1]);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = w + 4;
  ctx.stroke();
  ctx.strokeStyle = c.body;
  ctx.lineWidth = w;
  ctx.stroke();
  if (c.stripe) {
    ctx.setLineDash([4, 7]);
    ctx.strokeStyle = c.stripe;
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

// ---------- Cat ----------

function drawEyes(ctx, fx, expr, c) {
  const ey = -1;
  const line = c.line || EYE_DARK;
  ctx.lineCap = 'round';
  for (const x of [fx - 7.5, fx + 7.5]) {
    ctx.beginPath();
    if (expr === 'happy' || expr === 'eat' || expr === 'meow') {
      ctx.moveTo(x - 3.6, ey + 1.6);
      ctx.quadraticCurveTo(x, ey - 4.2, x + 3.6, ey + 1.6);
      ctx.strokeStyle = line; ctx.lineWidth = 2.1; ctx.stroke();
    } else if (expr === 'sleep') {
      ctx.moveTo(x - 3.6, ey);
      ctx.quadraticCurveTo(x, ey + 3.6, x + 3.6, ey);
      ctx.strokeStyle = line; ctx.lineWidth = 2.1; ctx.stroke();
    } else if (expr === 'blink') {
      ctx.moveTo(x - 3.4, ey + 0.5);
      ctx.lineTo(x + 3.4, ey + 0.5);
      ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.stroke();
    } else {
      const big = expr === 'surprised';
      if (c.eye) {
        ell(ctx, x, ey, big ? 4.6 : 3.7, big ? 5.1 : 4.5); ctx.fillStyle = c.eye; ctx.fill();
        ell(ctx, x, ey, big ? 2.2 : 1.4, big ? 3.6 : 3.4); ctx.fillStyle = EYE_DARK; ctx.fill();
      } else {
        ell(ctx, x, ey, big ? 4.3 : 3.3, big ? 4.9 : 4.3); ctx.fillStyle = EYE_DARK; ctx.fill();
      }
      ell(ctx, x + 1.2, ey - 1.7, 1.3, 1.3); ctx.fillStyle = '#fff'; ctx.fill();
    }
  }
}

function drawHead(ctx, hx, hy, c, expr, o = {}) {
  const fx = o.front ? 0 : 3;
  ctx.save();
  ctx.translate(hx, hy);
  if (o.headTilt) ctx.rotate(o.headTilt);
  ctx.lineJoin = 'round';
  const flat = o.earsFlat ? 1 : 0;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 18, -4);
    ctx.lineTo(side * (15 + flat * 8), -27 + flat * 9);
    ctx.lineTo(side * 3, -15);
    ctx.closePath();
    fillStroke(ctx, c.body);
    ctx.beginPath();
    ctx.moveTo(side * 14.5, -8);
    ctx.lineTo(side * (14 + flat * 7), -22 + flat * 8);
    ctx.lineTo(side * 7, -14);
    ctx.closePath();
    ctx.fillStyle = c.ear;
    ctx.fill();
  }
  ell(ctx, 0, 0, 21, 18);
  fillStroke(ctx, c.body);
  if (c.stripe) {
    ctx.strokeStyle = c.stripe; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    for (const dx of [-5, 0, 5]) {
      ctx.beginPath(); ctx.moveTo(dx + fx * 0.4, -17); ctx.lineTo(dx * 0.7 + fx * 0.4, -10); ctx.stroke();
    }
  }
  ell(ctx, fx, 6, 9.5, 6.2);
  ctx.fillStyle = c.light;
  ctx.fill();

  drawEyes(ctx, fx, expr, c);

  if (expr === 'happy' || expr === 'eat' || expr === 'meow') {
    ctx.fillStyle = 'rgba(255,110,135,0.45)';
    ell(ctx, fx - 12.5, 5, 4.5, 2.8); ctx.fill();
    ell(ctx, fx + 12.5, 5, 4.5, 2.8); ctx.fill();
  }
  // nose
  ctx.beginPath();
  ctx.moveTo(fx - 2.7, 2.8); ctx.lineTo(fx + 2.7, 2.8); ctx.lineTo(fx, 5.8); ctx.closePath();
  ctx.fillStyle = '#E87C8E';
  ctx.fill();
  // mouth
  ctx.strokeStyle = c.line ? 'rgba(255,255,255,0.35)' : OUTLINE;
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  const open = expr === 'surprised' || expr === 'meow' || (expr === 'eat' && o.chew);
  if (open) {
    ell(ctx, fx, 9.6, 2.7, expr === 'eat' ? 1.8 : 2.6);
    ctx.fillStyle = '#8E3B4A';
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(fx, 5.8); ctx.quadraticCurveTo(fx - 0.8, 9, fx - 3.9, 8.5);
    ctx.moveTo(fx, 5.8); ctx.quadraticCurveTo(fx + 0.8, 9, fx + 3.9, 8.5);
    ctx.stroke();
  }
  // whiskers
  ctx.strokeStyle = c.whisker || 'rgba(70,50,40,0.45)';
  ctx.lineWidth = 1;
  for (const side of [-1, 1]) {
    for (const dy of [-1.5, 2]) {
      ctx.beginPath();
      ctx.moveTo(fx + side * 9.5, 5 + dy * 0.5);
      ctx.lineTo(fx + side * 25, 3 + dy * 2.2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawStanding(ctx, c, o, pose) {
  const moving = pose === 'walk' || pose === 'run';
  const p = o.phase;
  const sw = moving ? (pose === 'run' ? 12 : 8) : 0;
  const lift = (ph) => (moving ? Math.max(0, Math.sin(ph)) * 5 : 0);
  const bob = moving ? Math.abs(Math.sin(p)) * 1.6 : Math.sin(o.t * 2) * 0.6;
  const wag = Math.sin(o.t * 3) * 6;

  drawTail(ctx, [[-32, -40], [-56, -50], [-60, -76 + wag * 0.3], [-50, -90 + wag]], c);

  limb(ctx, -20, -30, -20 + Math.sin(p + Math.PI) * sw, -4 - lift(p + Math.PI), 9, c.dark);
  limb(ctx, 22, -30, 22 + Math.sin(p) * sw, -4 - lift(p), 9, c.dark);
  limb(ctx, -28, -30, -28 + Math.sin(p) * sw, -4 - lift(p), 9, c.body);
  limb(ctx, 30, -30, 30 + Math.sin(p + Math.PI) * sw, -4 - lift(p + Math.PI), 9, c.body);

  ell(ctx, 0, -36 - bob, 36, 17);
  fillStroke(ctx, c.body);
  ell(ctx, 4, -28 - bob, 22, 6);
  ctx.fillStyle = c.light;
  ctx.fill();
  if (c.stripe) {
    ctx.strokeStyle = c.stripe; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const k of [-16, -4, 8]) {
      ctx.beginPath(); ctx.moveTo(k, -51 - bob); ctx.quadraticCurveTo(k + 4, -45 - bob, k + 2, -39 - bob); ctx.stroke();
    }
  }
  if (pose === 'eat') drawHead(ctx, 40, -26 + (o.chew ? 1.5 : 0), c, o.expr, o);
  else drawHead(ctx, 34, -56 - bob, c, o.expr, o);
}

function drawSitting(ctx, c, o) {
  const wag = Math.sin(o.t * 2.2) * 5;
  const br = Math.sin(o.t * 2) * 0.7;
  drawTail(ctx, [[-14, -8], [-40, -1], [-54, -10], [-50, -28 + wag]], c);
  ell(ctx, -12, -16, 18, 15);
  fillStroke(ctx, c.body);
  ell(ctx, -2, -32 - br, 20, 26, -0.12);
  fillStroke(ctx, c.body);
  ell(ctx, 6, -30 - br, 10.5, 17, -0.12);
  ctx.fillStyle = c.light;
  ctx.fill();
  limb(ctx, 4, -24, 4, -4, 8, c.body);
  limb(ctx, 15, -24, 15, -4, 8, c.body);
  ell(ctx, 5, -3.5, 5.5, 3.5); ctx.fillStyle = c.light; ctx.fill();
  ell(ctx, 16, -3.5, 5.5, 3.5); ctx.fill();
  const tilt = o.expr === 'happy' ? Math.sin(o.t * 3) * 0.12 : 0;
  drawHead(ctx, 8, -62 - br, c, o.expr, { ...o, headTilt: tilt });
}

function drawSleeping(ctx, c, o) {
  const br = Math.sin(o.t * 1.8) * 1.3;
  ell(ctx, 0, -17 - br * 0.5, 38, 17 + br * 0.5);
  fillStroke(ctx, c.body);
  if (c.stripe) {
    ctx.strokeStyle = c.stripe; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const k of [-18, -6, 6]) {
      ctx.beginPath(); ctx.moveTo(k, -32 - br); ctx.quadraticCurveTo(k + 4, -26, k + 2, -20); ctx.stroke();
    }
  }
  drawHead(ctx, 24, -18, c, 'sleep', { earsFlat: true });
  drawTail(ctx, [[-34, -8], [-40, 4], [4, 6], [36, -2]], c);
}

function drawJumping(ctx, c, o) {
  ctx.save();
  ctx.translate(0, -32);
  ctx.rotate(o.tilt || 0);
  ctx.translate(0, 32);
  drawTail(ctx, [[-34, -38], [-52, -42], [-64, -46], [-76, -56]], c);
  limb(ctx, -22, -30, -44, -14, 9, c.dark);
  limb(ctx, 22, -32, 44, -20, 9, c.dark);
  limb(ctx, -28, -30, -50, -18, 9, c.body);
  limb(ctx, 28, -32, 50, -24, 9, c.body);
  ell(ctx, 0, -34, 40, 15);
  fillStroke(ctx, c.body);
  ell(ctx, 4, -27, 25, 5);
  ctx.fillStyle = c.light;
  ctx.fill();
  drawHead(ctx, 38, -50, c, o.expr, o);
  ctx.restore();
}

function drawDangling(ctx, c, o) {
  ctx.save();
  ctx.rotate(o.swing || 0);
  const kick = Math.sin(o.t * 6) * 3;
  drawTail(ctx, [[0, 70], [-8, 88], [12, 100], [4 + Math.sin(o.t * 4) * 8, 118]], c);
  limb(ctx, -9, 66, -11, 92 + kick, 9, c.body);
  limb(ctx, 9, 66, 11, 92 - kick, 9, c.body);
  ell(ctx, 0, 50, 17, 26);
  fillStroke(ctx, c.body);
  ell(ctx, 0, 54, 9, 16);
  ctx.fillStyle = c.light;
  ctx.fill();
  limb(ctx, -11, 36, -15, 60 - kick, 8, c.body);
  limb(ctx, 11, 36, 15, 60 + kick, 8, c.body);
  drawHead(ctx, 0, 14, c, o.expr || 'surprised', { ...o, front: true });
  ctx.restore();
}

/** Draws the cat facing right with its feet at (0,0). */
function drawCat(ctx, pose, o) {
  const c = o.pal;
  switch (pose) {
    case 'walk': case 'run': case 'stand': case 'eat': drawStanding(ctx, c, o, pose); break;
    case 'sleep': drawSleeping(ctx, c, o); break;
    case 'jump': case 'fall': case 'pounce': drawJumping(ctx, c, o); break;
    case 'dangle': drawDangling(ctx, c, o); break;
    default: drawSitting(ctx, c, o);
  }
}

// ---------- Room items ----------

function drawShelf(ctx, w) {
  ctx.fillStyle = '#7A5235';
  for (const bx of [26, w - 26]) {
    ctx.beginPath();
    ctx.moveTo(bx - 4, 14); ctx.lineTo(bx + 4, 14); ctx.lineTo(bx + 4, 34); ctx.lineTo(bx - 4, 30);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(bx - 4, 14); ctx.lineTo(bx - 16, 14); ctx.lineTo(bx - 4, 26);
    ctx.closePath(); ctx.fill();
  }
  ctx.beginPath(); ctx.roundRect(0, 0, w, 16, 4);
  ctx.fillStyle = '#B9814F'; ctx.fill();
  ctx.strokeStyle = '#7A5235'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#D49C68'; ctx.fillRect(3, 2.5, w - 6, 3);
}

function sisalPost(ctx, x, y, w, h) {
  ctx.fillStyle = '#E3CFA4';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#C4AA7B'; ctx.lineWidth = 1.5;
  for (let yy = y + 4; yy < y + h; yy += 6) {
    ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy + 2); ctx.stroke();
  }
  ctx.strokeStyle = '#A68B5C'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
}
function carpetPad(ctx, x, y, w, h) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8);
  ctx.fillStyle = '#B48BC4'; ctx.fill();
  ctx.strokeStyle = '#7E5A8F'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x + 6, y + 3, w - 12, 4);
}
function drawCatTree(ctx, w, h) {
  sisalPost(ctx, 40, 248, 28, h - 26 - 248);
  sisalPost(ctx, 120, 78, 28, 230 - 78);
  carpetPad(ctx, 0, h - 26, w, 26);
  carpetPad(ctx, 10, 230, 150, 20);
  carpetPad(ctx, 70, 60, 120, 20);
  // dangling pom-pom
  ctx.strokeStyle = '#8a6d4d'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(180, 80); ctx.lineTo(182, 140); ctx.stroke();
  ell(ctx, 182, 148, 9, 9); ctx.fillStyle = '#FF8FB1'; ctx.fill(); ctx.strokeStyle = '#C45C80'; ctx.stroke();
}

function drawBedBack(ctx, w) {
  ell(ctx, w / 2, 28, w / 2 - 2, 22);
  ctx.fillStyle = '#E98AA2'; ctx.fill(); ctx.strokeStyle = '#B85C74'; ctx.lineWidth = 2; ctx.stroke();
  ell(ctx, w / 2, 26, w / 2 - 16, 12);
  ctx.fillStyle = '#F9D0DA'; ctx.fill();
}
function drawBedFront(ctx, w) {
  ctx.beginPath(); ctx.roundRect(3, 27, w - 6, 23, 12);
  ctx.fillStyle = '#E98AA2'; ctx.fill(); ctx.strokeStyle = '#B85C74'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(16, 31, w - 32, 3);
}

function drawBoxBack(ctx, w) {
  ctx.beginPath();
  ctx.moveTo(8, 30); ctx.lineTo(16, 4); ctx.lineTo(w - 16, 4); ctx.lineTo(w - 8, 30); ctx.closePath();
  ctx.fillStyle = '#C9A06B'; ctx.fill(); ctx.strokeStyle = '#9C7647'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#7E5E3A'; ctx.fillRect(10, 22, w - 20, 10);
}
function drawBoxFront(ctx, w, h) {
  ctx.beginPath(); ctx.rect(0, 30, w, h - 30);
  ctx.fillStyle = '#D8AE77'; ctx.fill(); ctx.strokeStyle = '#9C7647'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(-14, 16); ctx.lineTo(-4, 12); ctx.lineTo(10, 30); ctx.closePath();
  ctx.fillStyle = '#CFA46D'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w, 30); ctx.lineTo(w + 14, 16); ctx.lineTo(w + 4, 12); ctx.lineTo(w - 10, 30); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#9C7647'; ctx.font = 'bold 15px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('MEOW', w / 2, 68);
  ctx.font = '12px "Segoe UI", sans-serif'; ctx.fillText('this side up ↑', w / 2, 82);
}

const BOOK_COLORS = ['#E07A5F', '#3D5A80', '#81B29A', '#F2CC8F', '#9C6ADE', '#E5989B', '#6D9DC5'];
function drawBookshelf(ctx, w, h) {
  ctx.fillStyle = '#8A5A3B'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#5E3B26';
  for (const [y0, y1] of [[10, 96], [106, 196], [206, h - 8]]) ctx.fillRect(10, y0, w - 20, y1 - y0);
  let ci = 0;
  for (const base of [96, 196, h - 8]) {
    let x = 14;
    while (x < w * 0.5) {
      const bw = 9 + (ci * 7) % 8, bh = 48 + (ci * 13) % 26;
      ctx.fillStyle = BOOK_COLORS[ci % BOOK_COLORS.length];
      ctx.fillRect(x, base - bh, bw, bh);
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(x + 2, base - bh + 6, bw - 4, 2);
      x += bw + 2; ci++;
    }
  }
  ctx.strokeStyle = '#5E3B26'; ctx.lineWidth = 2; ctx.strokeRect(0, 0, w, h);
  ctx.fillStyle = '#A36F4C'; ctx.fillRect(0, 0, w, 6);
}

function drawWindow(ctx, w) {
  ctx.beginPath(); ctx.roundRect(0, 0, w, 172, 6);
  ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.strokeStyle = '#B8A99A'; ctx.lineWidth = 2; ctx.stroke();
  const g = ctx.createLinearGradient(0, 10, 0, 162);
  g.addColorStop(0, '#8FD0F2'); g.addColorStop(1, '#E3F5FF');
  ctx.fillStyle = g; ctx.fillRect(10, 10, w - 20, 152);
  ell(ctx, w - 50, 42, 16, 16); ctx.fillStyle = '#FFE27A'; ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  for (const [cx, cy, s] of [[60, 60, 1], [120, 110, 0.8]]) {
    ell(ctx, cx, cy, 22 * s, 10 * s); ctx.fill();
    ell(ctx, cx + 16 * s, cy - 6 * s, 14 * s, 11 * s); ctx.fill();
    ell(ctx, cx - 14 * s, cy - 3 * s, 11 * s, 8 * s); ctx.fill();
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(w / 2 - 3, 10, 6, 152);
  ctx.fillRect(10, 83, w - 20, 6);
  ctx.beginPath(); ctx.roundRect(-12, 168, w + 24, 16, 4);
  ctx.fillStyle = '#F3EDE4'; ctx.fill(); ctx.strokeStyle = '#B8A99A'; ctx.stroke();
}

function drawPlant(ctx, w) {
  const leaves = [[-0.2, 46, 0], [-0.9, 42, -6], [0.6, 42, -4], [-1.5, 36, 6], [1.3, 38, 4], [-0.5, 30, 18], [0.3, 32, 16]];
  for (const [a, len, dy] of leaves) {
    ctx.save();
    ctx.translate(w / 2, 96 + dy);
    ctx.rotate(a);
    ell(ctx, 0, -len, 13, len);
    ctx.fillStyle = '#5DAA68'; ctx.fill(); ctx.strokeStyle = '#3E7D4A'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -len * 1.7); ctx.strokeStyle = 'rgba(40,90,50,0.5)'; ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.moveTo(18, 100); ctx.lineTo(w - 18, 100); ctx.lineTo(w - 26, 150); ctx.lineTo(26, 150); ctx.closePath();
  ctx.fillStyle = '#D9734E'; ctx.fill(); ctx.strokeStyle = '#A4502F'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(13, 94, w - 26, 13, 3);
  ctx.fillStyle = '#E68A64'; ctx.fill(); ctx.stroke();
}

function drawRug(ctx, w, h) {
  ell(ctx, w / 2, h / 2, w / 2, h / 2);
  ctx.fillStyle = '#9CC3E4'; ctx.fill(); ctx.strokeStyle = '#6E98BD'; ctx.lineWidth = 2; ctx.stroke();
  ell(ctx, w / 2, h / 2, w / 2 - 22, h / 2 - 4);
  ctx.strokeStyle = '#D9E8F5'; ctx.lineWidth = 3; ctx.stroke();
  ell(ctx, w / 2, h / 2, w / 2 - 48, h / 2 - 7);
  ctx.fillStyle = '#C3DBEF'; ctx.fill();
}

function drawFrame(ctx, w, h) {
  ctx.strokeStyle = 'rgba(120,90,60,0.6)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(w / 2 - 25, 0); ctx.lineTo(w / 2, -16); ctx.lineTo(w / 2 + 25, 0); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(0, 0, w, h, 4);
  ctx.fillStyle = '#C89B6D'; ctx.fill(); ctx.strokeStyle = '#8C6540'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#FFF8EE'; ctx.fillRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = '#FFE1E8'; ctx.fillRect(18, 18, w - 36, h - 36);
  heartPath(ctx, w / 2, h / 2 - 16, 32);
  ctx.fillStyle = '#F06B8A'; ctx.fill();
}

// ---------- Toys & food ----------

function drawToy(ctx, o) {
  ctx.save();
  ctx.translate(o.x, o.y);
  if (o.type === 'ball') {
    ell(ctx, 0, 0, o.r, o.r); fillStroke(ctx, '#E94B4B', 2);
    ctx.save(); ctx.clip();
    ctx.rotate(o.angle);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-o.r, -3.5, o.r * 2, 7);
    ctx.restore();
    ell(ctx, -4, -5, 3.5, 2.5); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
  } else if (o.type === 'yarn') {
    ctx.rotate(o.angle);
    ell(ctx, 0, 0, o.r, o.r); fillStroke(ctx, '#EE8BC2', 2);
    ctx.strokeStyle = '#C45C97'; ctx.lineWidth = 1.6;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.ellipse(0, 0, o.r * 0.95, Math.abs(i) * 3.5 + 2, i * 0.5, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(o.r * 0.7, o.r * 0.6);
    ctx.bezierCurveTo(o.r * 1.4, o.r * 1.2, o.r * 1.8, o.r * 0.2, o.r * 2.3, o.r * 0.9);
    ctx.strokeStyle = '#EE8BC2'; ctx.lineWidth = 2; ctx.stroke();
  } else if (o.type === 'mouse') {
    if (o.vx < -1 || o.face < 0) { ctx.scale(-1, 1); o.face = o.vx < -1 ? -1 : o.vx > 1 ? 1 : o.face; } else if (o.vx > 1) o.face = 1;
    ctx.beginPath(); ctx.moveTo(-13, 3); ctx.bezierCurveTo(-24, 6, -26, -8, -34, -4);
    ctx.strokeStyle = '#E89AA8'; ctx.lineWidth = 2; ctx.stroke();
    ell(ctx, 0, 1, 15, 8.5); fillStroke(ctx, '#A9A9B3', 2);
    ell(ctx, 5, -6, 5, 5); fillStroke(ctx, '#A9A9B3', 1.5);
    ell(ctx, 5, -6, 2.6, 2.6); ctx.fillStyle = '#F2B8C0'; ctx.fill();
    ell(ctx, 10, -1, 1.3, 1.3); ctx.fillStyle = '#222'; ctx.fill();
    ell(ctx, 15, 2, 1.8, 1.8); ctx.fillStyle = '#E87C8E'; ctx.fill();
  }
  ctx.restore();
}

const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
function drawFood(ctx, o, emoji) {
  ctx.save();
  ctx.font = `${Math.round(o.r * 2)}px ${EMOJI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, o.x, o.y + 1);
  ctx.restore();
}

// ---------- Effects ----------

function heartPath(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.3);
  ctx.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
  ctx.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
  ctx.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3);
}

class Effects {
  constructor() { this.list = []; }
  heart(x, y) {
    this.list.push({ k: 'heart', x: x + rand(-14, 14), y, vx: rand(-18, 18), vy: rand(-70, -45), life: 1.5, max: 1.5, s: rand(10, 16) });
  }
  z(x, y) {
    this.list.push({ k: 'z', x, y, vx: rand(8, 18), vy: -22, life: 2.4, max: 2.4, s: rand(13, 18) });
  }
  crumb(x, y) {
    this.list.push({ k: 'crumb', x: x + rand(-6, 6), y, vx: rand(-40, 40), vy: rand(-120, -60), life: 0.6, max: 0.6, s: rand(1.5, 3), g: 500 });
  }
  sparkle(x, y) {
    for (let i = 0; i < 6; i++) {
      const a = rand(0, Math.PI * 2), sp = rand(40, 110);
      this.list.push({ k: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.6, max: 0.6, s: rand(2, 4) });
    }
  }
  update(dt) {
    for (const p of this.list) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.g) p.vy += p.g * dt;
      if (p.k === 'z') p.x += Math.sin(p.life * 3) * 0.3;
    }
    this.list = this.list.filter((p) => p.life > 0);
  }
  draw(ctx) {
    for (const p of this.list) {
      const a = clamp(p.life / p.max * 1.6, 0, 1);
      ctx.globalAlpha = a;
      if (p.k === 'heart') {
        heartPath(ctx, p.x, p.y, p.s);
        ctx.fillStyle = '#FF6F91'; ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
      } else if (p.k === 'z') {
        ctx.font = `bold ${p.s}px "Segoe UI", sans-serif`;
        ctx.fillStyle = '#7B8CDE'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
        ctx.strokeText('z', p.x, p.y); ctx.fillText('z', p.x, p.y);
      } else if (p.k === 'crumb') {
        ell(ctx, p.x, p.y, p.s, p.s); ctx.fillStyle = '#C98B4E'; ctx.fill();
      } else if (p.k === 'spark') {
        ell(ctx, p.x, p.y, p.s, p.s); ctx.fillStyle = '#FFD45C'; ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

function drawBubble(ctx, x, y, text) {
  ctx.save();
  ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
  const tw = ctx.measureText(text).width;
  const w = tw + 22, h = 30;
  let bx = clamp(x - w / 2, 4, ctx.canvas.clientWidth - w - 4);
  const by = Math.max(4, y - h - 10);
  ctx.beginPath();
  ctx.roundRect(bx, by, w, h, 14);
  ctx.moveTo(x - 7, by + h - 1); ctx.lineTo(x, by + h + 9); ctx.lineTo(x + 7, by + h - 1);
  ctx.fillStyle = 'rgba(255,255,255,0.97)';
  ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(62,40,30,0.25)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#4A3428';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + 11, by + h / 2 + 1);
  ctx.restore();
}

function drawTag(ctx, x, y, text) {
  ctx.save();
  ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
  const w = ctx.measureText(text).width + 16;
  const bx = clamp(x - w / 2, 4, ctx.canvas.clientWidth - w - 4);
  const by = Math.min(y + 6, ctx.canvas.clientHeight - 24);
  ctx.beginPath(); ctx.roundRect(bx, by, w, 20, 10);
  ctx.fillStyle = 'rgba(74,52,40,0.85)'; ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + 8, by + 10.5);
  ctx.restore();
}
