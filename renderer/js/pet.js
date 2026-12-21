'use strict';
// The pet: a small state machine. It always has one current `action`
// (walk, jump, sit, sleep, eat, chase...) and a `plan` queue of upcoming actions.

const PET_BASE = 0.9;
const WALK_SPEED = 85;
const RUN_SPEED = 230;

const PHRASES = {
  pet: ['Purr~', 'Prrrr…', 'Mrrp ♥', '♥', 'More pets!'],
  poke: ['Meow!', 'Mew?', 'Mrrp!', 'Hi!', 'Meow ♥'],
  hungry: ['I\'m hungry… 🐟', 'Food please?', '*tummy rumbles*'],
  lonely: ['Pet me?', 'Play with me!', 'Hey… notice me'],
  fall: ['Mew!!', 'Whoa!', 'Hmph.'],
  eat: ['Yum!', 'Nom nom', 'Delicious!', 'Thank you ♥'],
  wake: ['…huh?', 'Mrrw?', '!'],
  food: ['Food!', 'Ooh!', '!!'],
  pickup: ['Mrrow?', 'Hey!', 'Wheee'],
};

class Pet {
  constructor(app, saved = {}) {
    this.app = app;
    this.name = saved.name || 'Mochi';
    this.color = CAT_COLORS[saved.color] ? saved.color : 'ginger';
    this.size = saved.size || 1;
    this.stats = { hunger: 80, happiness: 80, energy: 90, ...(saved.stats || {}) };
    const { W, H } = app.world;
    this.x = W * (0.3 + Math.random() * 0.4);
    this.y = H;
    this.surfaceId = 'floor';
    this.dir = Math.random() < 0.5 ? 1 : -1;
    this.action = { type: 'sit', dur: 1.5 };
    this.plan = [];
    this.pose = 'sit';
    this.expr = null;
    this.t = 0;
    this.phase = 0;
    this.tilt = 0;
    this.hop = 0;
    this.chew = 0;
    this.vx = 0;
    this.vy = 0;
    this.blink = 0;
    this.nextBlink = 2 + Math.random() * 3;
    this.bubble = null;
    this.lastHungryTalk = -40;
    this.lastLonelyTalk = -40;
    this.dragged = false;
    this.falling = false;
    this.swing = 0;
    this.dragVX = 0;
    this.worldVersion = app.world.version;
  }

  get s() { return this.size * PET_BASE; }
  get world() { return this.app.world; }
  get fx() { return this.app.fx; }

  say(text, dur = 2.4) { this.bubble = { text, t: dur }; }

  bounds() {
    const s = this.s;
    if (this.pose === 'dangle') return { x: this.x - 34 * s, y: this.y - 16 * s, w: 68 * s, h: 128 * s };
    if (this.pose === 'sleep') return { x: this.x - 48 * s, y: this.y - 46 * s, w: 96 * s, h: 46 * s };
    return { x: this.x - 56 * s, y: this.y + this.hop - 92 * s, w: 112 * s, h: 92 * s };
  }
  hit(px, py) {
    const b = this.bounds();
    return px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
  }
  headPos() {
    const b = this.bounds();
    return { x: this.x + (this.pose === 'dangle' ? 0 : this.dir * 12 * this.s), y: b.y };
  }

  // ------------------------------------------------------------------ update

  update(dt) {
    this.t += dt;
    const st = this.stats;
    const sleeping = this.action && this.action.type === 'sleep';
    st.hunger = clamp(st.hunger - dt * 0.011, 0, 100);
    st.happiness = clamp(st.happiness - dt * (st.hunger < 20 ? 0.028 : 0.014), 0, 100);
    st.energy = clamp(st.energy + (sleeping ? dt * 0.55 : -dt * 0.035), 0, 100);

    this.nextBlink -= dt;
    if (this.nextBlink < 0) { this.blink = 0.14; this.nextBlink = 2.5 + Math.random() * 4; }
    this.blink = Math.max(0, this.blink - dt);
    if (this.bubble && (this.bubble.t -= dt) <= 0) this.bubble = null;
    this.hop = 0;

    if (this.dragged) {
      this.swing += (clamp(-this.dragVX * 0.0007, -0.6, 0.6) - this.swing) * Math.min(1, dt * 8);
      this.dragVX *= Math.pow(0.02, dt);
      return;
    }
    if (this.falling) { this.updateFall(dt); return; }

    if (this.world.version !== this.worldVersion) {
      this.worldVersion = this.world.version;
      this.plan = [];
      if (this.action && (this.action.type === 'walk' || this.action.type === 'chase')) this.action = null;
    }

    if (!this.action || this.action.type !== 'jump') {
      const surf = this.world.surface(this.surfaceId);
      if (!surf || this.x < surf.x1 - 12 || this.x > surf.x2 + 12) { this.startFall(); return; }
      this.y = surf.y;
      this.x = clamp(this.x, surf.x1, surf.x2);
    }

    if (!this.action) this.action = this.plan.shift() || null;
    if (!this.action) this.decide();
    if (this.action) this.runAction(dt);
    this.chatter();
  }

  done() { this.action = null; }

  runAction(dt) {
    const a = this.action;
    const st = this.stats;
    a.t = (a.t || 0) + dt;
    this.tilt = 0;
    switch (a.type) {
      case 'walk': {
        const speed = (a.run ? RUN_SPEED : WALK_SPEED) * this.s;
        const dx = a.x - this.x;
        this.expr = null;
        if (Math.abs(dx) <= speed * dt + 0.5 || a.t > 30) { this.x = a.x; this.done(); this.pose = 'stand'; break; }
        this.dir = Math.sign(dx);
        this.x += this.dir * speed * dt;
        this.phase += dt * (a.run ? 16 : 9);
        this.pose = a.run ? 'run' : 'walk';
        break;
      }
      case 'jump': {
        if (!a.j) {
          const up = this.y - a.y;
          const dist = Math.hypot(a.x - this.x, up);
          a.j = {
            x0: this.x, y0: this.y,
            dur: clamp(0.32 + dist / 1000, 0.36, 0.8),
            h: up > 0 ? up + 38 * this.s : 24 * this.s,
          };
          if (Math.abs(a.x - this.x) > 2) this.dir = Math.sign(a.x - this.x);
          this.surfaceId = null;
        }
        const k = Math.min(1, a.t / a.j.dur);
        this.x = lerp(a.j.x0, a.x, k);
        this.y = lerp(a.j.y0, a.y, k) - 4 * a.j.h * k * (1 - k);
        const vy = (a.y - a.j.y0) - 4 * a.j.h * (1 - 2 * k);
        this.tilt = clamp((vy / (a.j.h + 60)) * 0.45, -0.5, 0.5);
        this.pose = 'jump';
        this.expr = null;
        if (k >= 1) {
          this.tilt = 0;
          const s = this.world.surface(a.surfaceId);
          if (s && this.x >= s.x1 - 6 && this.x <= s.x2 + 6) {
            this.surfaceId = s.id;
            this.y = s.y;
            this.done();
          } else {
            this.startFall();
          }
        }
        break;
      }
      case 'sit': {
        this.pose = 'sit';
        this.expr = a.expr || null;
        const m = this.app.mouse;
        if (!a.expr && m.inside && Math.abs(m.x - this.x) < 320 && Math.abs(m.y - this.y) < 320 && Math.abs(m.x - this.x) > 30) {
          this.dir = Math.sign(m.x - this.x);
        }
        if (a.t >= a.dur) this.done();
        break;
      }
      case 'happy': {
        this.pose = 'sit';
        this.expr = 'happy';
        a.h = (a.h || 0) + dt;
        if (a.h > 0.5) { a.h = 0; const hp = this.headPos(); this.fx.heart(hp.x, hp.y); }
        if (a.t >= a.dur) this.done();
        break;
      }
      case 'sleep': {
        this.pose = 'sleep';
        this.expr = 'sleep';
        a.z = (a.z || 0) + dt;
        if (a.z > 1.3) { a.z = 0; this.fx.z(this.x + this.dir * 22 * this.s, this.y - 38 * this.s); }
        if ((a.dur && a.t >= a.dur) || (st.energy >= 99 && a.t > 20)) {
          this.done();
          this.plan.unshift({ type: 'sit', dur: 1.5, expr: 'blink' });
        }
        break;
      }
      case 'eat': {
        const f = a.food;
        if (!this.world.foods.includes(f) || f.held || f.surfaceId !== this.surfaceId || Math.abs(f.x - this.x) > 75 * this.s) {
          this.done();
          break;
        }
        if (Math.abs(f.x - this.x) > 4) this.dir = Math.sign(f.x - this.x);
        this.pose = 'eat';
        this.expr = 'eat';
        this.chew = Math.sin(this.t * 14) > 0 ? 1 : 0;
        a.c = (a.c || 0) + dt;
        if (a.c > 0.3) { a.c = 0; this.fx.crumb(f.x, f.y); }
        if (a.t >= 2.4) {
          this.world.removeFood(f);
          st.hunger = clamp(st.hunger + f.value, 0, 100);
          st.happiness = clamp(st.happiness + f.joy, 0, 100);
          this.say(pick(PHRASES.eat));
          const hp = this.headPos();
          this.fx.heart(hp.x, hp.y);
          this.fx.heart(hp.x, hp.y);
          this.done();
          this.plan.unshift({ type: 'sit', dur: 2, expr: 'happy' });
        }
        break;
      }
      case 'chase': {
        const toy = a.toy;
        if (!this.world.toys.includes(toy) || toy.held || a.t > 10) { this.done(); break; }
        if (toy.surfaceId !== this.surfaceId) {
          if (!toy.surfaceId) {
            // toy is in the air: watch it
            this.pose = 'sit';
            this.expr = 'surprised';
            if (Math.abs(toy.x - this.x) > 4) this.dir = Math.sign(toy.x - this.x);
            break;
          }
          const tries = a.tries || 0;
          this.done();
          if (tries < 3) {
            const r = this.route(toy.surfaceId);
            if (r) this.plan = [...r.acts, { type: 'chase', toy, tries: tries + 1 }];
          }
          break;
        }
        const dx = toy.x - this.x;
        if (Math.abs(dx) < 30 * this.s + toy.r) {
          if (Math.abs(dx) > 1) this.dir = Math.sign(dx);
          toy.vx = this.dir * rand(250, 650);
          toy.vy = -rand(200, 650);
          toy.surfaceId = null;
          st.happiness = clamp(st.happiness + 3, 0, 100);
          st.energy = clamp(st.energy - 1.2, 0, 100);
          if (Math.random() < 0.35) { const hp = this.headPos(); this.fx.heart(hp.x, hp.y); }
          this.action = { type: 'pounce', dur: 0.45, t: 0 };
          if (Math.random() < 0.65 && st.energy > 20) this.plan.unshift({ type: 'chase', toy, tries: a.tries || 0 });
        } else {
          this.dir = Math.sign(dx);
          this.x += this.dir * RUN_SPEED * this.s * dt;
          this.phase += dt * 16;
          this.pose = 'run';
          this.expr = null;
        }
        break;
      }
      case 'pounce': {
        const k = Math.min(1, a.t / a.dur);
        this.hop = -Math.sin(Math.PI * k) * 20 * this.s;
        this.tilt = lerp(-0.35, 0.3, k);
        this.pose = 'pounce';
        this.expr = 'happy';
        if (k >= 1) { this.tilt = 0; this.done(); }
        break;
      }
      default:
        this.done();
    }
  }

  // ------------------------------------------------------------------ brain

  decide() {
    const st = this.stats;
    const w = this.world;

    const food = this.pickFood();
    if (food && st.hunger < 97 && this.goEat(food)) return;

    if (st.energy < 18) { this.goSleep(); return; }

    const moving = w.toys.find((t) => !t.held && (Math.abs(t.vx) > 60 || !t.surfaceId));
    if (moving && st.energy > 12 && Math.random() < 0.85 && this.goPlay(moving)) return;
    if (w.toys.length && st.energy > 35 && Math.random() < 0.15 && this.goPlay(pick(w.toys))) return;

    const r = Math.random();
    if (r < 0.3) { this.action = { type: 'sit', dur: rand(2, 6) }; return; }
    if (r < 0.37 && st.energy < 70) { this.goSleep(rand(15, 35)); return; }
    if (r < 0.62 && w.surfaces.length > 1 && this.goExplore()) return;

    const s = w.surface(this.surfaceId);
    const m = 18 * this.s;
    const nx = clamp(this.x + (Math.random() < 0.5 ? -1 : 1) * rand(80, 420), s.x1 + m, s.x2 - m);
    this.action = { type: 'walk', x: nx };
    this.plan.push({ type: 'sit', dur: rand(1, 3.5) });
  }

  /** Actions to get from the current surface to `targetId`; ends at landing x. */
  route(targetId) {
    const path = this.world.findPath(this.surfaceId, targetId);
    if (!path) return null;
    const acts = [];
    let cx = this.x;
    for (let i = 0; i < path.length - 1; i++) {
      const A = path[i];
      const B = path[i + 1];
      const mA = Math.min(18 * this.s, (A.x2 - A.x1) / 2);
      const mB = Math.min(18 * this.s, (B.x2 - B.x1) / 2);
      const lx = clamp(cx, B.x1 + mB, B.x2 - mB);
      const tx = clamp(lx, A.x1 + mA, A.x2 - mA);
      if (Math.abs(tx - cx) > 2) acts.push({ type: 'walk', x: tx });
      acts.push({ type: 'jump', x: lx, y: B.y, surfaceId: B.id });
      cx = lx;
    }
    return { acts, endX: cx, surface: path[path.length - 1] };
  }

  pickFood() {
    let best = null;
    let bestD = Infinity;
    for (const f of this.world.foods) {
      if (!f.surfaceId || f.held) continue;
      if (!this.world.findPath(this.surfaceId, f.surfaceId)) continue;
      const d = Math.hypot(f.x - this.x, f.y - this.y);
      if (d < bestD) { bestD = d; best = f; }
    }
    return best;
  }

  goEat(food) {
    const r = this.route(food.surfaceId);
    if (!r) return false;
    const S = r.surface;
    const m = Math.min(16 * this.s, (S.x2 - S.x1) / 2);
    const side = food.x >= r.endX ? 1 : -1;
    const standX = clamp(food.x - side * 36 * this.s, S.x1 + m, S.x2 - m);
    for (const a of r.acts) if (a.type === 'walk') a.run = true;
    this.plan = [...r.acts, { type: 'walk', x: standX, run: true }, { type: 'eat', food }];
    if (Math.random() < 0.5) this.say(pick(PHRASES.food), 1.4);
    return true;
  }

  goSleep(dur) {
    let best = null;
    for (const s of this.world.surfaces) {
      if (!s.bed) continue;
      const r = this.route(s.id);
      if (r && (!best || r.acts.length < best.r.acts.length)) best = { s, r };
    }
    if (best) {
      this.plan = [...best.r.acts, { type: 'walk', x: (best.s.x1 + best.s.x2) / 2 }, { type: 'sleep', dur }];
    } else {
      this.action = { type: 'sleep', dur };
    }
  }

  goPlay(toy) {
    if (toy.surfaceId && toy.surfaceId !== this.surfaceId) {
      const r = this.route(toy.surfaceId);
      if (!r) return false;
      this.plan = [...r.acts, { type: 'chase', toy }];
    } else {
      this.action = { type: 'chase', toy };
    }
    return true;
  }

  goExplore() {
    const options = this.world.surfaces.filter((s) => s.id !== this.surfaceId);
    for (let tries = 0; tries < 4 && options.length; tries++) {
      const target = pick(options);
      const r = this.route(target.id);
      if (!r) continue;
      const m = Math.min(18 * this.s, (target.x2 - target.x1) / 2);
      const x = rand(target.x1 + m, target.x2 - m);
      this.plan = [...r.acts, { type: 'walk', x }];
      if (target.bed && this.stats.energy < 80) this.plan.push({ type: 'sleep', dur: rand(20, 40) });
      else this.plan.push({ type: 'sit', dur: rand(3, 8) });
      return true;
    }
    return false;
  }

  chatter() {
    const st = this.stats;
    if (this.bubble || (this.action && this.action.type === 'sleep')) return;
    if (st.hunger < 30 && this.t - this.lastHungryTalk > 70) {
      this.lastHungryTalk = this.t;
      this.say(pick(PHRASES.hungry), 3);
    } else if (st.happiness < 30 && this.t - this.lastLonelyTalk > 90) {
      this.lastLonelyTalk = this.t;
      this.say(pick(PHRASES.lonely), 3);
    }
  }

  // ------------------------------------------------------------------ interaction

  /** Mouse is stroking the pet. */
  stroke() {
    const st = this.stats;
    st.happiness = clamp(st.happiness + 1.5, 0, 100);
    const hp = this.headPos();
    this.fx.heart(hp.x, hp.y);
    if (this.dragged || this.falling) return;
    const a = this.action;
    if (a && a.type === 'sleep') { if (Math.random() < 0.25) this.say('purr… zzz', 1.5); return; }
    if (a && (a.type === 'jump' || a.type === 'eat' || a.type === 'pounce')) return;
    if (a && a.type === 'happy') { a.dur = Math.max(a.dur, a.t + 2.5); return; }
    this.plan = [];
    this.action = { type: 'happy', dur: 2.8 };
    if (Math.random() < 0.4) this.say(pick(PHRASES.pet), 1.8);
  }

  /** Single click on the pet. */
  poke() {
    if (this.falling || this.dragged) return;
    const a = this.action;
    if (a && a.type === 'jump') return;
    this.plan = [];
    if (a && a.type === 'sleep') {
      this.action = { type: 'sit', dur: 1.4, expr: 'surprised' };
      this.say(pick(PHRASES.wake), 1.6);
      return;
    }
    this.action = { type: 'sit', dur: 1.6, expr: 'meow' };
    this.say(pick(PHRASES.poke), 1.6);
    this.stats.happiness = clamp(this.stats.happiness + 2, 0, 100);
    const hp = this.headPos();
    this.fx.heart(hp.x, hp.y);
  }

  pickUp() {
    this.dragged = true;
    this.falling = false;
    this.plan = [];
    this.action = null;
    this.surfaceId = null;
    this.pose = 'dangle';
    this.expr = null;
    this.swing = 0;
    this.tilt = 0;
    if (Math.random() < 0.5) this.say(pick(PHRASES.pickup), 1.4);
  }

  dragTo(x, y, vx) {
    this.x = x;
    this.y = y;
    this.dragVX = vx;
  }

  drop(vx, vy) {
    this.dragged = false;
    this.y += 96 * this.s; // from scruff to feet
    this.startFall(clamp(vx * 0.6, -900, 900), clamp(vy * 0.6, -900, 600));
  }

  startFall(vx = 0, vy = 0) {
    this.falling = true;
    this.vx = vx;
    this.vy = vy;
    this.surfaceId = null;
    this.action = null;
    this.plan = [];
    this.pose = 'fall';
    this.expr = 'surprised';
    this.fallStartY = this.y;
  }

  updateFall(dt) {
    const w = this.world;
    const prev = this.y;
    this.vy += GRAVITY * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const m = 30 * this.s;
    if (this.x < m) { this.x = m; this.vx = Math.abs(this.vx) * 0.5; }
    if (this.x > w.W - m) { this.x = w.W - m; this.vx = -Math.abs(this.vx) * 0.5; }
    if (this.y < 95 * this.s) { this.y = 95 * this.s; this.vy = Math.max(0, this.vy); }
    this.pose = 'fall';
    this.expr = 'surprised';
    this.tilt = clamp(this.vy / 2500, -0.35, 0.35);
    if (this.vy <= 0) return;
    let land = null;
    for (const s of w.surfaces) {
      if (this.x >= s.x1 && this.x <= s.x2 && prev <= s.y + 0.5 && this.y >= s.y && (!land || s.y < land.y)) land = s;
    }
    if (!land && this.y >= w.H) land = w.surfaces[0];
    if (!land) return;
    this.y = land.y;
    this.surfaceId = land.id;
    this.falling = false;
    this.vx = 0;
    this.tilt = 0;
    const big = this.y - this.fallStartY > 250;
    this.action = { type: 'sit', dur: big ? 1.4 : 0.7, expr: big ? 'surprised' : null };
    if (big && Math.random() < 0.5) this.say(pick(PHRASES.fall), 1.5);
  }

  // ------------------------------------------------------------------ draw

  draw(ctx) {
    const s = this.s;
    const grounded = !this.dragged && !this.falling && !(this.action && this.action.type === 'jump');
    if (grounded) {
      ell(ctx, this.x, this.y - 1, (this.pose === 'sleep' ? 40 : 34) * s, 5 * s);
      ctx.fillStyle = 'rgba(0,0,0,0.13)';
      ctx.fill();
    }
    ctx.save();
    ctx.translate(this.x, this.y + this.hop);
    ctx.scale(this.dir * s, s);
    let expr = this.expr;
    if (!expr && this.blink > 0) expr = 'blink';
    drawCat(ctx, this.pose, {
      t: this.t,
      pal: CAT_COLORS[this.color],
      expr,
      phase: this.phase,
      tilt: this.tilt,
      chew: this.chew,
      swing: this.swing * this.dir,
    });
    ctx.restore();
  }

  serialize() {
    const r = (v) => Math.round(v * 10) / 10;
    return {
      name: this.name,
      color: this.color,
      size: this.size,
      stats: { hunger: r(this.stats.hunger), happiness: r(this.stats.happiness), energy: r(this.stats.energy) },
    };
  }
}
