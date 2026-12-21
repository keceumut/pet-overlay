'use strict';
// The "room": decorations/furniture (items), the surfaces the pet can stand on,
// and simple physics for toys and food.

const GRAVITY = 2200;
const MAX_UP = 260;   // how high the pet can jump in one go (px)
const MAX_GAP = 260;  // how far sideways it can jump between surfaces (px)

// surfaces: where the pet (and toys/food) can stand, relative to the item's top-left.
const ITEM_TYPES = {
  shelf:     { label: 'Wall shelf', icon: '🪵', w: 200, h: 34, surfaces: [{ x1: 4, x2: 196, y: 0 }], draw: drawShelf },
  catTree:   { label: 'Cat tree', icon: '🌳', w: 200, h: 420, floor: true,
               surfaces: [{ x1: 0, x2: 200, y: 394 }, { x1: 10, x2: 160, y: 230 }, { x1: 70, x2: 190, y: 60 }], draw: drawCatTree },
  bed:       { label: 'Cushion bed', icon: '🛏️', w: 130, h: 50, floor: true, bed: true,
               surfaces: [{ x1: 24, x2: 106, y: 36 }], draw: drawBedBack, drawFront: drawBedFront },
  box:       { label: 'Cardboard box', icon: '📦', w: 130, h: 90, floor: true,
               surfaces: [{ x1: 16, x2: 114, y: 58 }], draw: drawBoxBack, drawFront: drawBoxFront },
  bookshelf: { label: 'Bookshelf', icon: '📚', w: 170, h: 300, floor: true,
               surfaces: [{ x1: 0, x2: 170, y: 0 }, { x1: 88, x2: 160, y: 96 }, { x1: 88, x2: 160, y: 196 }], draw: drawBookshelf },
  window:    { label: 'Window', icon: '🪟', w: 210, h: 186, surfaces: [{ x1: -8, x2: 218, y: 168 }], draw: drawWindow },
  plant:     { label: 'Plant', icon: '🪴', w: 90, h: 150, floor: true, surfaces: [], draw: drawPlant },
  rug:       { label: 'Rug', icon: '🟦', w: 280, h: 22, floor: true, under: true, surfaces: [], draw: drawRug },
  frame:     { label: 'Picture', icon: '🖼️', w: 120, h: 100, surfaces: [], draw: drawFrame },
  image:     { label: 'Your image', icon: '🖼️', surfaces: [] },
};

const FOODS = {
  fish:    { label: 'Fish', emoji: '🐟', value: 30, joy: 6 },
  chicken: { label: 'Chicken', emoji: '🍗', value: 35, joy: 6 },
  shrimp:  { label: 'Shrimp', emoji: '🍤', value: 22, joy: 8 },
  milk:    { label: 'Milk', emoji: '🥛', value: 15, joy: 6 },
  cheese:  { label: 'Cheese', emoji: '🧀', value: 15, joy: 5 },
  cookie:  { label: 'Treat', emoji: '🍪', value: 8, joy: 15 },
};

const TOYS = {
  ball:  { label: 'Ball', emoji: '🔴', r: 13, friction: 1.4 },
  yarn:  { label: 'Yarn', emoji: '🧶', r: 15, friction: 2.2 },
  mouse: { label: 'Toy mouse', emoji: '🐭', r: 9, friction: 0.9 },
};

let _uid = Date.now() % 100000;
const uid = () => 'i' + (_uid++).toString(36);

function makeItem(type, x, y, extra = {}) {
  return { id: uid(), type, x: Math.round(x), y: Math.round(y), s: 1, ...extra };
}
function itemSize(it) {
  const T = ITEM_TYPES[it.type];
  const s = it.s || 1;
  return { w: (it.w || T.w) * s, h: (it.h || T.h) * s };
}

// ---- Scenes: preset layouts, built for the current screen size ----
const SCENES = {
  desktop: {
    label: 'Just desktop', icon: '🖥️',
    make: () => [],
  },
  cozy: {
    label: 'Cozy corner', icon: '🛋️',
    make: (W, H) => {
      const x0 = Math.max(20, Math.min(W * 0.5, W - 640));
      return [
        makeItem('rug', x0 - 30, H - 22),
        makeItem('bed', x0, H - 50),
        makeItem('box', x0 + 180, H - 90),
        makeItem('plant', x0 + 340, H - 150),
        makeItem('frame', x0 + 10, H - 330),
        makeItem('shelf', x0 + 150, H - 240),
      ];
    },
  },
  climb: {
    label: 'Climbing tower', icon: '🌳',
    make: (W, H) => {
      const items = [];
      const tx = W - 300;
      items.push(makeItem('rug', tx - 60, H - 22));
      items.push(makeItem('catTree', tx, H - 420));
      let y = H - 360 - 150;
      let k = 0;
      let last = null;
      while (y > 150) {
        const x = k % 2 === 0 ? tx - 240 : tx - 500;
        last = makeItem('shelf', x, y);
        items.push(last);
        y -= 150;
        k++;
      }
      if (last) {
        items.push(makeItem('bed', last.x + 36, last.y - 50));
        const wy = last.y - 120 - 168;
        const wx = last.x - 270;
        if (wy > 10 && wx > 10) items.push(makeItem('window', wx, wy));
      }
      items.push(makeItem('plant', tx - 150, H - 150));
      return items;
    },
  },
  nook: {
    label: 'Reading nook', icon: '📚',
    make: (W, H) => {
      const x0 = Math.max(30, W * 0.12);
      return [
        makeItem('rug', x0 + 80, H - 22),
        makeItem('bookshelf', x0, H - 300),
        makeItem('window', x0 + 280, H - 250 - 168),
        makeItem('shelf', x0 + 30, H - 450),
        makeItem('bed', x0 + 66, H - 500),
        makeItem('plant', x0 + 190, H - 150),
        makeItem('box', x0 + 520, H - 90),
      ];
    },
  },
};

class World {
  constructor() {
    this.items = [];
    this.toys = [];
    this.foods = [];
    this.W = 800;
    this.H = 600;
    this._surf = null;
    this.version = 0;
    this.images = new Map();
  }

  resize(W, H) {
    this.W = W;
    this.H = H;
    this.clampItems();
    this.dirty();
  }

  dirty() {
    this._surf = null;
    this.version++;
  }

  setItems(items) {
    this.items = items;
    this.clampItems();
    this.dirty();
  }

  clampItems() {
    for (const it of this.items) {
      const { w, h } = itemSize(it);
      it.x = clamp(it.x, -w * 0.5, this.W - w * 0.5);
      it.y = clamp(it.y, 0, this.H - h);
    }
  }

  image(it) {
    let img = this.images.get(it.id);
    if (!img) {
      img = new Image();
      img.src = it.src;
      this.images.set(it.id, img);
    }
    return img;
  }

  get surfaces() {
    if (!this._surf) this._surf = this.computeSurfaces();
    return this._surf;
  }

  computeSurfaces() {
    const list = [{ id: 'floor', x1: 0, x2: this.W, y: this.H, bed: false, item: null }];
    for (const it of this.items) {
      const T = ITEM_TYPES[it.type];
      if (!T) continue;
      const s = it.s || 1;
      const surfs = it.type === 'image'
        ? (it.walkable ? [{ x1: it.w * 0.06, x2: it.w * 0.94, y: 3 }] : [])
        : T.surfaces;
      surfs.forEach((sf, i) => {
        const y = it.y + sf.y * s;
        if (y < 90 || y > this.H - 4) return;
        const x1 = Math.max(0, it.x + sf.x1 * s);
        const x2 = Math.min(this.W, it.x + sf.x2 * s);
        if (x2 - x1 < 30) return;
        list.push({ id: `${it.id}:${i}`, x1, x2, y, bed: !!T.bed, item: it });
      });
    }
    return list;
  }

  surface(id) {
    if (!id) return null;
    return this.surfaces.find((s) => s.id === id) || null;
  }

  canReach(A, B) {
    if (A === B) return false;
    const gap = Math.max(0, Math.max(A.x1, B.x1) - Math.min(A.x2, B.x2));
    if (gap > MAX_GAP) return false;
    return A.y - B.y <= MAX_UP;
  }

  /** Breadth-first search over surfaces; returns [from, ..., to] or null. */
  findPath(fromId, toId) {
    const S = this.surfaces;
    const from = this.surface(fromId);
    const to = this.surface(toId);
    if (!from || !to) return null;
    if (from === to) return [from];
    const prev = new Map([[from, null]]);
    const queue = [from];
    while (queue.length) {
      const cur = queue.shift();
      if (cur === to) break;
      for (const n of S) {
        if (!prev.has(n) && this.canReach(cur, n)) {
          prev.set(n, cur);
          queue.push(n);
        }
      }
    }
    if (!prev.has(to)) return null;
    const path = [];
    for (let n = to; n; n = prev.get(n)) path.unshift(n);
    return path;
  }

  // ---- toys & food ----
  addToy(type, x, y) {
    const T = TOYS[type];
    const o = { kind: 'toy', type, x, y, vx: 0, vy: 0, r: T.r, friction: T.friction, angle: 0, surfaceId: null, face: 1 };
    this.toys.push(o);
    return o;
  }
  addFood(type, x, y) {
    const F = FOODS[type];
    const o = { kind: 'food', type, x, y, vx: 0, vy: 0, r: 15, friction: 12, angle: 0, surfaceId: null, value: F.value, joy: F.joy };
    this.foods.push(o);
    return o;
  }
  removeFood(f) {
    this.foods = this.foods.filter((x) => x !== f);
  }

  update(dt) {
    for (const o of this.toys) this.step(o, dt);
    for (const o of this.foods) this.step(o, dt);
  }

  step(o, dt) {
    if (o.held) return;
    const r = o.r;
    if (o.surfaceId) {
      const s = this.surface(o.surfaceId);
      if (s && o.x >= s.x1 && o.x <= s.x2) {
        o.y = s.y - r;
        o.vx *= Math.max(0, 1 - o.friction * dt);
        if (Math.abs(o.vx) < 4) o.vx = 0;
        o.x += o.vx * dt;
        o.angle += (o.vx * dt) / r;
        this.walls(o);
        return;
      }
      o.surfaceId = null;
    }
    const prevBottom = o.y + r;
    o.vy += GRAVITY * dt;
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    o.angle += (o.vx * dt) / r;
    this.walls(o);
    if (o.y < r) { o.y = r; o.vy = Math.abs(o.vy) * 0.4; }
    if (o.vy <= 0) return;
    const bottom = o.y + r;
    let land = null;
    for (const s of this.surfaces) {
      if (o.x >= s.x1 && o.x <= s.x2 && prevBottom <= s.y + 0.5 && bottom >= s.y && (!land || s.y < land.y)) land = s;
    }
    if (!land && bottom >= this.H) land = this.surfaces[0];
    if (land) {
      o.y = land.y - r;
      if (o.kind === 'toy' && o.vy > 280) {
        o.vy = -o.vy * 0.5;
        o.vx *= 0.85;
      } else {
        o.vy = 0;
        o.surfaceId = land.id;
      }
    }
  }

  walls(o) {
    if (o.x < o.r) { o.x = o.r; o.vx = Math.abs(o.vx) * 0.7; }
    if (o.x > this.W - o.r) { o.x = this.W - o.r; o.vx = -Math.abs(o.vx) * 0.7; }
  }

  // ---- hit tests ----
  itemRect(it) {
    const { w, h } = itemSize(it);
    return { x: it.x, y: it.y, w, h };
  }
  hitItem(x, y) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const r = this.itemRect(this.items[i]);
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return this.items[i];
    }
    return null;
  }
  hitDelete(x, y) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const r = this.itemRect(this.items[i]);
      if (Math.hypot(x - (r.x + r.w), y - r.y) <= 12) return this.items[i];
    }
    return null;
  }
  hitObj(x, y) {
    const all = [...this.foods, ...this.toys];
    for (let i = all.length - 1; i >= 0; i--) {
      const o = all[i];
      if (Math.hypot(x - o.x, y - o.y) <= o.r + 8) return o;
    }
    return null;
  }

  // ---- drawing ----
  drawItems(ctx, front) {
    const ordered = [...this.items].sort((a, b) => (ITEM_TYPES[a.type].under ? 0 : 1) - (ITEM_TYPES[b.type].under ? 0 : 1));
    for (const it of ordered) {
      const T = ITEM_TYPES[it.type];
      const fn = front ? T.drawFront : T.draw;
      if (!fn && !(it.type === 'image' && !front)) continue;
      const s = it.s || 1;
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.scale(s, s);
      if (it.type === 'image') {
        const img = this.image(it);
        if (img.complete && img.naturalWidth) ctx.drawImage(img, 0, 0, it.w, it.h);
      } else {
        fn(ctx, T.w, T.h);
      }
      ctx.restore();
    }
  }

  drawObjects(ctx) {
    for (const f of this.foods) drawFood(ctx, f, FOODS[f.type].emoji);
    for (const t of this.toys) drawToy(ctx, t);
  }

  drawEditOverlay(ctx, hovered) {
    ctx.save();
    for (const it of this.items) {
      const r = this.itemRect(it);
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = it === hovered ? 'rgba(255,111,145,0.95)' : 'rgba(90,120,200,0.7)';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.setLineDash([]);
      ell(ctx, r.x + r.w, r.y, 11, 11);
      ctx.fillStyle = '#FF5C7A'; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r.x + r.w - 4, r.y - 4); ctx.lineTo(r.x + r.w + 4, r.y + 4);
      ctx.moveTo(r.x + r.w + 4, r.y - 4); ctx.lineTo(r.x + r.w - 4, r.y + 4);
      ctx.stroke();
    }
    // show where the pet can stand
    ctx.strokeStyle = 'rgba(80,200,120,0.9)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const s of this.surfaces) {
      if (s.id === 'floor') continue;
      ctx.beginPath(); ctx.moveTo(s.x1, s.y); ctx.lineTo(s.x2, s.y); ctx.stroke();
    }
    ctx.restore();
  }
}
