'use strict';

(async () => {
  // In Electron, preload provides petAPI. In a plain browser (for quick testing) fall back to localStorage.
  const api = window.petAPI || {
    setIgnoreMouse() {},
    loadState: async () => JSON.parse(localStorage.getItem('petState') || 'null'),
    saveState: (s) => localStorage.setItem('petState', JSON.stringify(s)),
    pickImage: null,
    hide() {},
    quit() {},
    onCommand() {},
  };

  const $ = (id) => document.getElementById(id);
  const canvas = $('stage');
  const ctx = canvas.getContext('2d');

  const app = {
    world: new World(),
    fx: new Effects(),
    mouse: { x: -9999, y: -9999, inside: false },
    editMode: false,
    placing: null,   // { kind: 'food'|'toy', type }
    drag: null,
    capturing: null,
    strokeDist: 0,
    hoverPetT: 0,
    scene: 'cozy',
    layouts: {},
  };
  window.app = app; // handy in DevTools

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    app.world.resize(W, H);
  }
  resize();
  window.addEventListener('resize', resize);

  // ------------------------------------------------------------ state

  const saved = (await api.loadState()) || {};
  app.layouts = saved.layouts || {};
  app.scene = SCENES[saved.scene] ? saved.scene : 'cozy';
  loadScene(app.scene);
  for (const t of saved.toys || []) {
    if (TOYS[t.type]) app.world.addToy(t.type, clamp(t.x, 20, app.world.W - 20), Math.min(t.y, app.world.H - 20));
  }
  app.pet = new Pet(app, saved.pet || {});

  function snapshot() {
    return {
      v: 1,
      pet: app.pet.serialize(),
      scene: app.scene,
      layouts: app.layouts,
      toys: app.world.toys.map((t) => ({ type: t.type, x: Math.round(t.x), y: Math.round(t.y) })),
    };
  }
  let saveTimer = null;
  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => api.saveState(snapshot()), 700);
  }
  setInterval(() => api.saveState(snapshot()), 20000);
  window.addEventListener('beforeunload', () => api.saveState(snapshot()));

  function loadScene(key) {
    if (!app.layouts[key]) app.layouts[key] = SCENES[key].make(app.world.W, app.world.H);
    app.scene = key;
    app.world.setItems(app.layouts[key]);
  }
  function commitItems() {
    app.layouts[app.scene] = app.world.items;
    app.world.dirty();
    saveSoon();
  }

  // ------------------------------------------------------------ mouse capture
  // The window ignores the mouse (clicks go to the desktop) except over the pet,
  // toys, food, the menu, or room items while decorating.

  function overUI(x, y) {
    const el = document.elementFromPoint(x, y);
    return !!(el && el.closest('.ui-hit'));
  }

  function updateCapture() {
    const m = app.mouse;
    let want = false;
    let hand = false;
    if (app.drag || app.placing) want = true;
    else if (m.inside) {
      if (overUI(m.x, m.y)) want = true;
      else if (app.pet.hit(m.x, m.y) || app.world.hitObj(m.x, m.y)) want = hand = true;
      else if (app.editMode && (app.world.hitItem(m.x, m.y) || app.world.hitDelete(m.x, m.y))) want = hand = true;
    }
    if (want !== app.capturing) {
      app.capturing = want;
      api.setIgnoreMouse(!want);
    }
    document.body.style.cursor = app.placing ? 'copy' : app.drag && app.drag.moved ? 'grabbing' : hand ? 'grab' : '';
  }

  function velocity(hist) {
    if (hist.length < 2) return { x: 0, y: 0 };
    const a = hist[0];
    const b = hist[hist.length - 1];
    const dt = Math.max(0.016, (b[2] - a[2]) / 1000);
    return { x: clamp((b[0] - a[0]) / dt, -2200, 2200), y: clamp((b[1] - a[1]) / dt, -2200, 2200) };
  }

  window.addEventListener('mousemove', (e) => {
    const m = app.mouse;
    const px = m.x;
    const py = m.y;
    m.x = e.clientX;
    m.y = e.clientY;
    m.inside = true;
    const d = app.drag;
    if (d) {
      const now = performance.now();
      d.hist.push([m.x, m.y, now]);
      while (d.hist.length > 2 && now - d.hist[0][2] > 100) d.hist.shift();
      if (!d.moved && Math.hypot(m.x - d.sx, m.y - d.sy) > 6) {
        d.moved = true;
        if (d.kind === 'pet') app.pet.pickUp();
      }
      if (d.moved) {
        if (d.kind === 'pet') {
          app.pet.dragTo(m.x, m.y, velocity(d.hist).x);
        } else if (d.kind === 'obj') {
          d.target.x = clamp(m.x + d.ox, d.target.r, app.world.W - d.target.r);
          d.target.y = m.y + d.oy;
        } else if (d.kind === 'item') {
          moveItem(d.target, m.x + d.ox, m.y + d.oy);
        }
      }
    } else if (!app.placing && app.pet.hit(m.x, m.y)) {
      app.strokeDist += Math.hypot(m.x - px, m.y - py);
      if (app.strokeDist > 140) {
        app.strokeDist = 0;
        app.pet.stroke();
      }
    } else {
      app.strokeDist = 0;
    }
    updateCapture();
  });

  document.addEventListener('mouseleave', () => { app.mouse.inside = false; });

  /** Moving an item also carries the pet / toys / food standing on it. */
  function moveItem(it, nx, ny) {
    const { w, h } = itemSize(it);
    nx = clamp(nx, -w * 0.5, app.world.W - w * 0.5);
    ny = clamp(ny, 0, app.world.H - h);
    const dx = nx - it.x;
    const dy = ny - it.y;
    it.x = nx;
    it.y = ny;
    const onIt = (sid) => typeof sid === 'string' && sid.startsWith(it.id + ':');
    const pet = app.pet;
    if (onIt(pet.surfaceId) && !pet.falling && !pet.dragged) { pet.x += dx; pet.y += dy; }
    for (const o of [...app.world.toys, ...app.world.foods]) if (onIt(o.surfaceId)) { o.x += dx; o.y += dy; }
    app.world.dirty();
  }

  window.addEventListener('mousedown', (e) => {
    if (e.target.closest && e.target.closest('.ui-hit')) return;
    if (e.button !== 0) return;
    const x = e.clientX;
    const y = e.clientY;
    const base = { sx: x, sy: y, moved: false, hist: [[x, y, performance.now()]] };

    if (app.placing) { dropPlacing(x, y); return; }

    if (app.pet.hit(x, y)) { app.drag = { kind: 'pet', ...base }; return; }

    const o = app.world.hitObj(x, y);
    if (o) {
      o.held = true;
      o.surfaceId = null;
      o.vx = o.vy = 0;
      app.drag = { kind: 'obj', target: o, ox: o.x - x, oy: o.y - y, ...base };
      return;
    }

    if (app.editMode) {
      const del = app.world.hitDelete(x, y);
      if (del) { removeItem(del); return; }
      const it = app.world.hitItem(x, y);
      if (it) app.drag = { kind: 'item', target: it, ox: it.x - x, oy: it.y - y, ...base };
    }
  });

  window.addEventListener('mouseup', () => {
    const d = app.drag;
    if (!d) return;
    app.drag = null;
    const v = velocity(d.hist);
    if (d.kind === 'pet') {
      if (d.moved) app.pet.drop(v.x, v.y); else app.pet.poke();
    } else if (d.kind === 'obj') {
      const o = d.target;
      o.held = false;
      if (d.moved) {
        o.vx = v.x;
        o.vy = v.y;
      } else if (o.kind === 'toy') {
        o.vx = rand(-250, 250);
        o.vy = -350;
      }
      saveSoon();
    } else if (d.kind === 'item') {
      commitItems();
    }
    updateCapture();
  });

  window.addEventListener('wheel', (e) => {
    if (!app.editMode) return;
    const it = app.world.hitItem(e.clientX, e.clientY);
    if (!it) return;
    const before = itemSize(it);
    it.s = clamp((it.s || 1) * (e.deltaY < 0 ? 1.06 : 1 / 1.06), 0.4, 2.5);
    const after = itemSize(it);
    // keep the bottom-center where it was (feels natural for floor items)
    moveItem(it, it.x - (after.w - before.w) / 2, it.y - (after.h - before.h));
    commitItems();
  }, { passive: true });

  window.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (app.placing) { stopPlacing(); return; }
    if (app.editMode) {
      const it = app.world.hitItem(e.clientX, e.clientY);
      if (it) removeItem(it);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (app.placing) stopPlacing();
    else if (app.editMode) setEditMode(false);
    else togglePanel(false);
  });

  // ------------------------------------------------------------ placing food / toys

  function startPlacing(kind, type) {
    app.placing = { kind, type };
    $('placeBanner').classList.remove('hidden');
    updateCapture();
  }
  function stopPlacing() {
    app.placing = null;
    $('placeBanner').classList.add('hidden');
    updateCapture();
  }
  function dropPlacing(x, y) {
    const p = app.placing;
    if (p.kind === 'food') app.world.addFood(p.type, x, y);
    else app.world.addToy(p.type, x, y);
    app.fx.sparkle(x, y);
    stopPlacing();
    saveSoon();
  }

  function quickFeed() {
    const pet = app.pet;
    const x = clamp(pet.x + pet.dir * 90, 30, app.world.W - 30);
    app.world.addFood('fish', x, Math.max(20, pet.y - 220));
    app.fx.sparkle(x, Math.max(20, pet.y - 220));
  }

  // ------------------------------------------------------------ room editing

  function setEditMode(on) {
    app.editMode = on;
    $('editBanner').classList.toggle('hidden', !on);
    $('editToggle').classList.toggle('active', on);
    $('editToggle').textContent = on ? '✓ Done decorating' : '✏️ Move / resize / remove items';
    updateCapture();
  }

  function addItem(type, extra = {}) {
    const T = ITEM_TYPES[type];
    const w = extra.w || T.w;
    const h = extra.h || T.h;
    const W = app.world.W;
    const H = app.world.H;
    const x = W / 2 - w / 2 + rand(-80, 80);
    const y = T.floor ? H - h : H / 2 - h / 2 + rand(-60, 60);
    const it = makeItem(type, x, y, extra);
    app.world.items.push(it);
    commitItems();
    setEditMode(true);
  }

  function removeItem(it) {
    app.world.items = app.world.items.filter((x) => x !== it);
    app.world.images.delete(it.id);
    commitItems();
  }

  async function addImageFromDataURL(dataURL) {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = dataURL; });
    const max = 360;
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    addItem('image', { src: c.toDataURL('image/png'), w: c.width, h: c.height, walkable: $('imgWalkable').checked });
  }

  // ------------------------------------------------------------ UI panel

  function togglePanel(force) {
    const panel = $('panel');
    const show = typeof force === 'boolean' ? force : panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !show);
    if (show) refreshUI();
    updateCapture();
  }

  function gridButton(emoji, label, onClick) {
    const b = document.createElement('button');
    b.innerHTML = `<span class="emo">${emoji}</span><span>${label}</span>`;
    b.addEventListener('click', onClick);
    return b;
  }

  for (const [key, F] of Object.entries(FOODS)) $('foodGrid').append(gridButton(F.emoji, F.label, () => startPlacing('food', key)));
  for (const [key, T] of Object.entries(TOYS)) $('toyGrid').append(gridButton(T.emoji, T.label, () => startPlacing('toy', key)));
  for (const [key, S] of Object.entries(SCENES)) {
    const b = gridButton(S.icon, S.label, () => { loadScene(key); saveSoon(); refreshUI(); });
    b.dataset.scene = key;
    $('sceneGrid').append(b);
  }
  for (const [key, T] of Object.entries(ITEM_TYPES)) {
    if (key === 'image') continue;
    $('itemGrid').append(gridButton(T.icon, T.label, () => addItem(key)));
  }
  for (const [key, C] of Object.entries(CAT_COLORS)) {
    const b = document.createElement('button');
    b.title = C.label;
    b.dataset.color = key;
    b.style.background = `linear-gradient(135deg, ${C.body} 55%, ${C.light} 55%)`;
    b.addEventListener('click', () => { app.pet.color = key; saveSoon(); refreshUI(); });
    $('colorGrid').append(b);
  }

  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('active', x === b));
    document.querySelectorAll('#panel section').forEach((s) => s.classList.toggle('hidden', s.dataset.tab !== b.dataset.tab));
  }));

  $('pawBtn').addEventListener('click', () => togglePanel());
  $('closePanel').addEventListener('click', () => togglePanel(false));
  $('editDone').addEventListener('click', () => setEditMode(false));
  $('editToggle').addEventListener('click', () => setEditMode(!app.editMode));
  $('clearToys').addEventListener('click', () => { app.world.toys = []; saveSoon(); });
  $('resetScene').addEventListener('click', () => {
    delete app.layouts[app.scene];
    loadScene(app.scene);
    saveSoon();
  });
  $('addImage').addEventListener('click', async () => {
    if (api.pickImage) {
      const dataURL = await api.pickImage();
      if (dataURL) addImageFromDataURL(dataURL).catch((err) => console.error(err));
    } else {
      $('fileInput').click();
    }
  });
  $('fileInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const fr = new FileReader();
    fr.onload = () => addImageFromDataURL(fr.result).catch((err) => console.error(err));
    fr.readAsDataURL(file);
    e.target.value = '';
  });
  $('nameInput').addEventListener('input', (e) => {
    app.pet.name = e.target.value.trim() || 'Mochi';
    $('petTitle').textContent = app.pet.name;
    saveSoon();
  });
  $('sizeInput').addEventListener('input', (e) => { app.pet.size = parseFloat(e.target.value); saveSoon(); });
  $('hideBtn').addEventListener('click', () => { togglePanel(false); api.hide(); });
  $('quitBtn').addEventListener('click', () => { api.saveState(snapshot()); api.quit(); });

  function refreshUI() {
    $('petTitle').textContent = app.pet.name;
    if (document.activeElement !== $('nameInput')) $('nameInput').value = app.pet.name;
    $('sizeInput').value = app.pet.size;
    document.querySelectorAll('#sceneGrid button').forEach((b) => b.classList.toggle('active', b.dataset.scene === app.scene));
    document.querySelectorAll('#colorGrid button').forEach((b) => b.classList.toggle('active', b.dataset.color === app.pet.color));
    updateBars();
  }
  function updateBars() {
    const st = app.pet.stats;
    $('barHunger').style.width = st.hunger + '%';
    $('barHappy').style.width = st.happiness + '%';
    $('barEnergy').style.width = st.energy + '%';
  }
  refreshUI();
  setInterval(updateBars, 1000);

  api.onCommand((cmd) => {
    if (cmd.type === 'panel') togglePanel(cmd.payload);
    else if (cmd.type === 'feed') quickFeed();
    else if (cmd.type === 'save-now') api.saveState(snapshot());
    else if (cmd.type === 'update-ready') app.pet.say('New version ready! ✨ brb soon', 5);
  });

  // ------------------------------------------------------------ main loop

  function render() {
    const { W, H } = app.world;
    ctx.clearRect(0, 0, W, H);
    app.world.drawItems(ctx, false);
    app.world.drawObjects(ctx);
    app.pet.draw(ctx);
    app.world.drawItems(ctx, true);
    app.fx.draw(ctx);

    const pet = app.pet;
    const hp = pet.headPos();
    if (pet.bubble) drawBubble(ctx, hp.x, hp.y - 4, pet.bubble.text);
    else if (app.hoverPetT > 0.6 && !app.drag) {
      drawTag(ctx, pet.x, pet.y, `${pet.name}  ♥ ${Math.round(pet.stats.happiness)}%`);
    }

    if (app.editMode) {
      const m = app.mouse;
      app.world.drawEditOverlay(ctx, m.inside ? app.world.hitItem(m.x, m.y) : null);
    }

    if (app.placing && app.mouse.inside) {
      const m = app.mouse;
      ctx.globalAlpha = 0.75;
      if (app.placing.kind === 'food') drawFood(ctx, { x: m.x, y: m.y, r: 15 }, FOODS[app.placing.type].emoji);
      else drawToy(ctx, { type: app.placing.type, x: m.x, y: m.y, r: TOYS[app.placing.type].r, angle: 0, vx: 0, face: 1 });
      ctx.globalAlpha = 1;
    }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    app.world.update(dt);
    app.pet.update(dt);
    app.fx.update(dt);
    const m = app.mouse;
    app.hoverPetT = m.inside && !app.drag && app.pet.hit(m.x, m.y) ? app.hoverPetT + dt : 0;
    updateCapture(); // the pet moves under a still cursor, so re-check every frame
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
