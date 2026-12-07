function createPicnicPlayer() {
  'use strict';
  const timeline = JSON.parse(document.getElementById('timeline').textContent);
  const svgNS = 'http://www.w3.org/2000/svg';
  const stage = document.getElementById('stage');
  const effects = document.getElementById('effects');
  const offsets = [2397, 2396, 2398, 2396, 2400, 2396];
  const frameDuration = 1000 / timeline.fps;
  const colorFilters = new Map();
  const layers = [...document.querySelectorAll('.scene-layer')].map(group => ({
    group,
    masks: group.firstElementChild,
    artwork: group.lastElementChild,
    maskNodes: new Map(),
    nodes: new Map(),
  }));

  let currentScene = -1;
  let activeLayer = 1;
  let lastEnhanced = false;
  let fadeTimer = null;

  function create(name, attributes = {}) {
    const element = document.createElementNS(svgNS, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
  }

  function colorFilter(cx) {
    if (!cx) return '';
    const [multiply, add] = cx;
    if ([0, 1, 2].every(i => multiply[i] === 1 && add[i] === 0)) return '';
    const key = JSON.stringify([multiply.slice(0, 3), add.slice(0, 3)]);
    if (colorFilters.has(key)) return colorFilters.get(key);

    const id = 'color-' + colorFilters.size;
    const matrix = [
      multiply[0], 0, 0, 0, add[0],
      0, multiply[1], 0, 0, add[1],
      0, 0, multiply[2], 0, add[2],
      0, 0, 0, 1, 0,
    ].join(' ');
    const filter = create('filter', {
      id, x: '-2%', y: '-2%', width: '104%', height: '104%',
      'color-interpolation-filters': 'sRGB',
    });
    filter.append(create('feColorMatrix', { type: 'matrix', values: matrix }));
    effects.append(filter);
    colorFilters.set(key, id);
    return id;
  }

  function compileFrame(placements) {
    const records = [];
    let masks = [];
    for (const [depth, object] of placements) {
      masks = masks.filter(mask => depth <= mask.clip);
      const record = {
        depth,
        id: object.id,
        matrix: object.m,
        clip: object.clip,
        masks: masks.map(mask => mask.depth),
        filter: colorFilter(object.cx),
        opacity: object.cx ? Math.min(1, Math.max(0, object.cx[0][3] + object.cx[1][3])) : 1,
      };
      records.push(record);
      if (record.clip) masks.push(record);
    }
    return { records, byDepth: new Map(records.map(record => [record.depth, record])) };
  }

  const scenes = timeline.scenes.map(scene => scene.map(compileFrame));

  function setAttr(element, key, value) {
    value = String(value);
    if (element.getAttribute(key) !== value) element.setAttribute(key, value);
  }

  function ensureMask(layer, prefix, depth) {
    if (layer.maskNodes.has(depth)) return layer.maskNodes.get(depth);
    const id = prefix + depth;
    const mask = create('mask', {
      id, maskUnits: 'userSpaceOnUse', maskContentUnits: 'userSpaceOnUse',
      x: -2430, y: -3240, width: 4860, height: 6480, 'mask-type': 'alpha',
      style: 'mask-type:alpha',
    });
    const use = create('use');
    mask.append(use);
    layer.masks.append(mask);
    layer.maskNodes.set(depth, use);
    return use;
  }

  function ensureObject(layer, prefix, record) {
    const clipKey = record.masks.join(',');
    const previous = layer.nodes.get(record.depth);
    if (previous && previous.clipKey === clipKey) return previous;

    const use = create('use');
    const paint = create('g');
    paint.append(use);
    let node = paint;
    for (const depth of record.masks) {
      const clipped = create('g', { mask: 'url(#' + prefix + depth + ')' });
      clipped.append(node);
      node = clipped;
    }
    if (previous) previous.node.replaceWith(node);
    const object = { clipKey, use, paint, node };
    layer.nodes.set(record.depth, object);
    return object;
  }

  function paintFrame(sceneIndex, progress, enhanced) {
    const scene = scenes[sceneIndex];
    if (!scene) return;
    const layer = layers[activeLayer];
    const total = scene.length;
    const wrapped = ((progress % total) + total) % total;
    const frame = Math.floor(wrapped);
    const here = scene[frame];
    if (!enhanced && !lastEnhanced && stage.dataset.scene === String(sceneIndex) && stage.dataset.frame === String(frame)) return;
    lastEnhanced = enhanced;
    const next = scene[(frame + 1) % total];
    const fraction = enhanced ? wrapped - frame : 0;
    const prefix = 'layer-' + activeLayer + '-mask-';
    for (const [depth, object] of layer.nodes) {
      // A depth reused as a mask must no longer paint its previous artwork.
      const placement = here.byDepth.get(depth);
      if (!placement || placement.clip) object.node.remove();
    }
    let previousNode = null;

    for (const item of here.records) {
      // Interpolate only the same symbol at the same depth. Hand-drawn poses keep their timing.
      const following = next.byDepth.get(item.depth);
      const blend = fraction && following?.id === item.id && following.clip === item.clip;
      const matrix = blend
        ? item.matrix.map((v, i) => v + fraction * (following.matrix[i] - v))
        : item.matrix;
      const transform = 'matrix(' + matrix.join(' ') + ')';
      if (item.clip) {
        const mask = ensureMask(layer, prefix, item.depth);
        setAttr(mask, 'href', '#s' + item.id);
        setAttr(mask, 'transform', transform);
        continue;
      }
      const { use, node, paint } = ensureObject(layer, prefix, item);
      setAttr(use, 'href', '#s' + item.id);
      setAttr(use, 'transform', transform);
      setAttr(paint, 'filter', item.filter ? 'url(#' + item.filter + ')' : 'none');
      const opacity = blend ? item.opacity + fraction * (following.opacity - item.opacity) : item.opacity;
      setAttr(paint, 'opacity', opacity);
      const cursor = previousNode ? previousNode.nextSibling : layer.artwork.firstChild;
      if (node !== cursor) layer.artwork.insertBefore(node, cursor);
      previousNode = node;
    }

    stage.dataset.scene = sceneIndex;
    stage.dataset.frame = frame;
  }

  function show(sceneIndex) {
    if (sceneIndex === currentScene || !scenes[sceneIndex]) return;
    const hadScene = currentScene !== -1;
    const outgoing = layers[activeLayer].group;
    activeLayer = 1 - activeLayer;
    const incoming = layers[activeLayer];
    incoming.artwork.setAttribute('transform', 'translate(' + offsets[sceneIndex] + ' 3216)');
    currentScene = sceneIndex;
    clearTimeout(fadeTimer);
    stage.append(outgoing, incoming.group);
    incoming.group.classList.remove('outgoing');
    if (hadScene) {
      outgoing.classList.add('outgoing');
      outgoing.classList.remove('current');
      incoming.group.classList.remove('current');
      // Force initial opacity:0 state before transitioning in over the outgoing scene.
      void incoming.group.getBoundingClientRect();
      incoming.group.classList.add('current');
      fadeTimer = setTimeout(() => outgoing.classList.remove('outgoing'), 380);
    } else {
      outgoing.classList.remove('current', 'outgoing');
      incoming.group.classList.add('current');
    }
    document.documentElement.dataset.scene = sceneIndex;
  }

  return {
    render(sceneIndex, elapsed, enhanced) {
      if (!scenes[sceneIndex]) return;
      show(sceneIndex);
      paintFrame(sceneIndex, elapsed / frameDuration, enhanced);
    },
  };
}

(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const i18n = window.picnicI18n;
  const html = document.documentElement;
  const body = document.body;
  const artwork = document.querySelector('.artwork');
  const stage = $('stage');
  const scrub = document.querySelector('.scrub');
  const track = document.querySelector('.track');
  const scrubTip = $('scrub-tip');
  const range = $('range');
  const dock = document.querySelector('.dock');
  const transport = document.querySelector('.transport');
  const mobile = matchMedia('(max-width: 680px) and (orientation: portrait), (max-width: 520px) and (min-height: 450px)');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const query = new URLSearchParams(location.search);
  const scenePicker = $('scene-picker');
  const preferences = $('preferences');
  const player = createPicnicPlayer();
  const originalPlayer = createOriginalPlayer();
  const sceneTimes = [180, 480, 720, 960, 1140, 1320];
  const sceneNames = ['Midnight', 'Morning', 'Midday', 'Afternoon', 'Sunset', 'Night'];
  const washes = [
    ['#233b48', '#333636'], ['#423f64', '#654e4b'], ['#164561', '#3e5350'],
    ['#1c4a61', '#524a3e'], ['#6d4138', '#594b38'], ['#193848', '#453733'],
  ].map(([upper, lower]) => {
    const el = document.createElement('div');
    el.className = 'wash';
    el.style.setProperty('--upper', upper);
    el.style.setProperty('--lower', lower);
    document.querySelector('.ambience').append(el);
    return el;
  });

  const preferenceKey = 'picnic.mk.view.v2';
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(preferenceKey)) || {};
  } catch {}
  let mode = saved.mode === 'enhanced' ? 'enhanced' : 'original';
  let size = saved.size === 'native' ? 'native' : 'fit';
  let manual = Number.isInteger(saved.manual) && saved.manual >= 0 && saved.manual < 1440 ? saved.manual : null;
  let paused = query.get('motion') === 'off' || reduceMotion.matches || saved.paused === true;
  let wallpaper = false;
  let scene = -1;
  let elapsed = 0;
  let previousTime = null;
  let animation = null;
  let hideTimer;
  let holdTimer;
  let gesture;
  let scrubPointer = null;
  let lastMinute = -1;

  const queryMode = query.get('mode');
  if (queryMode === 'enhanced' || queryMode === 'original') mode = queryMode;
  if (/^[0-5]$/.test(query.get('scene') || '')) manual = sceneTimes[Number(query.get('scene'))];
  if (query.get('live') === '1') manual = null;

  function save() {
    try {
      localStorage.setItem(preferenceKey, JSON.stringify({ mode, size, manual, paused: paused && !reduceMotion.matches }));
    } catch {}
  }

  function setIcon(button, symbol, labelKey, tipKey) {
    button.querySelector('use').setAttribute('href', '#i-' + symbol);
    if (i18n) {
      i18n.setDynamicAttr(button, 'aria-label', labelKey);
      i18n.setDynamicAttr(button, 'data-tip', tipKey);
    } else {
      button.setAttribute('aria-label', labelKey);
      button.dataset.tip = tipKey;
    }
  }

  function fitControls() {
    const parent = mobile.matches ? dock : transport;
    parent.append($('prev'), $('next'));
  }
  fitControls();
  mobile.addEventListener('change', fitControls);

  function paint(time) {
    animation = null;
    if (previousTime !== null && !paused) elapsed += Math.min(100, Math.max(0, time - previousTime));
    previousTime = time;
    if (scene < 0) return;
    if (mode === 'original') {
      originalPlayer.activate(true, paused, scene);
      return;
    }
    player.render(scene, elapsed, true);
    if (!paused && !document.hidden) animation = requestAnimationFrame(paint);
  }

  function refresh() {
    if (animation !== null) cancelAnimationFrame(animation);
    previousTime = null;
    paint(performance.now());
  }

  function sceneForMinute(minute) {
    const hour = Math.floor(minute / 60);
    if (hour < 6) return 0;
    if (hour < 10) return 1;
    if (hour < 14) return 2;
    if (hour < 18) return 3;
    return hour < 20 ? 4 : 5;
  }

  function syncClock(force = false) {
    const date = new Date();
    const minute = manual ?? date.getHours() * 60 + date.getMinutes();
    if (!force && minute === lastMinute) return;
    lastMinute = minute;
    const next = sceneForMinute(minute);
    const hh = String(Math.floor(minute / 60)).padStart(2, '0');
    const mm = String(minute % 60).padStart(2, '0');
    const label = hh + ':' + mm;
    const localizedScene = i18n ? i18n.sceneName(next) : sceneNames[next];
    const separator = html.lang === 'ar' ? '، ' : ', ';
    const pct = minute / 1439 * 100;

    $('clock').textContent = label;
    $('clock').dateTime = label;
    $('live').setAttribute('aria-pressed', String(manual === null));
    range.value = minute;
    range.setAttribute('aria-valuetext', label + separator + localizedScene);
    scrub.style.setProperty('--progress', pct + '%');
    scrub.style.setProperty('--tip-progress', Math.min(82, Math.max(18, pct)) + '%');
    if (scrubTip) scrubTip.textContent = label + ' · ' + localizedScene;
    document.querySelector('.thumb use').setAttribute('href', next === 0 || next === 5 ? '#i-moon' : '#i-sun');
    stage.setAttribute('aria-label', i18n ? i18n.sceneAria(next) : (sceneNames[next] + ' at the beach'));
    washes.forEach((wash, i) => wash.classList.toggle('current', i === next));
    document.querySelectorAll('[data-index]').forEach(button => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.index) === next));
    });
    if (next === scene) return;
    scene = next;
    html.dataset.scene = String(scene);
    elapsed = 0;
    refresh();
  }

  function choose(minute) {
    manual = minute;
    syncClock(true);
    save();
  }
  function step(direction) {
    choose(sceneTimes[(scene + direction + sceneTimes.length) % sceneTimes.length]);
  }

  function syncOptions() {
    const original = mode === 'original';
    html.dataset.size = size;
    html.dataset.mode = mode;
    html.dataset.paused = String(paused);
    $('stage').hidden = original;
    syncClock(true);
    originalPlayer.activate(original, paused, scene);

    setIcon($('play'), paused ? 'play' : 'pause', paused ? 'Play' : 'Pause', (paused ? 'Play' : 'Pause') + ' · Space');
    document.querySelectorAll('button[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    document.querySelectorAll('button[data-size]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.size === size)));
    window.picnicTranslate?.();
  }
  function togglePlay() {
    paused = !paused;
    syncOptions();
    refresh();
    save();
  }
  $('play').onclick = togglePlay;
  $('prev').onclick = () => step(-1);
  $('next').onclick = () => step(1);
  $('live').onclick = () => choose(null);

  // Smooth continuous pointer scrubbing for mobile touch (iOS/Android) and desktop mouse.
  function scrubFromClientX(clientX) {
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    manual = Math.round(ratio * 1439);
    syncClock(true);
  }
  function endScrub(commit) {
    if (scrubPointer === null) return;
    scrubPointer = null;
    scrub.classList.remove('scrubbing');
    if (commit) save();
    reveal();
  }
  scrub.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button > 0) return;
    event.preventDefault();
    scrubPointer = event.pointerId;
    try { scrub.setPointerCapture(event.pointerId); } catch {}
    scrub.classList.add('scrubbing');
    clearTimeout(hideTimer);
    body.classList.remove('idle');
    scrubFromClientX(event.clientX);
  });
  scrub.addEventListener('pointermove', event => {
    if (scrubPointer === null || event.pointerId !== scrubPointer) return;
    event.preventDefault();
    scrubFromClientX(event.clientX);
  });
  scrub.addEventListener('pointerup', event => {
    if (scrubPointer === null || event.pointerId !== scrubPointer) return;
    endScrub(true);
  });
  scrub.addEventListener('pointercancel', event => {
    if (scrubPointer === null || event.pointerId !== scrubPointer) return;
    endScrub(true);
  });
  scrub.addEventListener('lostpointercapture', () => endScrub(true));

  // Keep native range input wired for keyboard navigation and screen readers.
  range.addEventListener('input', () => {
    manual = Number(range.value);
    syncClock(true);
  });
  range.addEventListener('change', save);

  document.querySelectorAll('button[data-index]').forEach(button => {
    button.onclick = () => {
      choose(sceneTimes[Number(button.dataset.index)]);
      scenePicker.close();
    };
  });
  document.querySelectorAll('button[data-mode]').forEach(button => {
    button.onclick = () => {
      if (mode === button.dataset.mode) return;
      mode = button.dataset.mode;
      syncOptions();
      refresh();
      save();
    };
  });
  document.querySelectorAll('button[data-size]').forEach(button => {
    button.onclick = () => {
      if (size === button.dataset.size) return;
      size = button.dataset.size;
      syncOptions();
      save();
    };
  });

  function modalOpen() {
    return preferences.open || scenePicker.open;
  }
  function reveal() {
    clearTimeout(hideTimer);
    body.classList.remove('idle');
    if (!wallpaper || modalOpen()) return;
    hideTimer = setTimeout(() => {
      if (!modalOpen() && !gesture && scrubPointer === null && !range.matches(':active')) body.classList.add('idle');
    }, 3000);
  }
  function openPanel(dialog) {
    clearTimeout(hideTimer);
    body.classList.remove('idle');
    dialog.showModal();
    if (dialog === scenePicker) dialog.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }
  $('settings').onclick = () => openPanel(preferences);
  $('grid').onclick = () => openPanel(scenePicker);
  for (const dialog of [preferences, scenePicker]) {
    dialog.querySelector('.close').onclick = () => dialog.close();
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    dialog.addEventListener('close', reveal);
  }

  function syncView() {
    body.classList.toggle('wallpaper', wallpaper);
    body.classList.toggle('immersive', wallpaper);
    reveal();
  }
  function toggleWallpaper() {
    wallpaper = !wallpaper;
    syncView();
    if (wallpaper) $('leave').focus({ preventScroll: true });
    else $('wall').focus({ preventScroll: true });
  }
  $('wall').onclick = toggleWallpaper;
  $('leave').onclick = toggleWallpaper;

  document.addEventListener('pointermove', reveal, { passive: true });
  document.addEventListener('pointerdown', reveal, { passive: true });
  document.addEventListener('pointerup', reveal, { passive: true });
  document.addEventListener('focusin', reveal);

  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || modalOpen()) return;
    reveal();
    const key = event.key.toLowerCase();
    if (event.target === range && ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'home', 'end', 'pageup', 'pagedown'].includes(key)) return;
    if (key === ' ' && event.target.tagName === 'BUTTON' && event.target.matches(':focus-visible')) return;
    if (event.repeat) return;
    if (key === 'arrowright' || key === 'arrowleft') step(key === 'arrowright' ? 1 : -1);
    else if (/^[1-6]$/.test(key)) choose(sceneTimes[Number(key) - 1]);
    else if (key === 'l' || key === '0') choose(null);
    else if (key === ' ') togglePlay();
    else if (key === 'w') toggleWallpaper();
    else if (key === 'g') openPanel(scenePicker);
    else if (key === 'escape' && wallpaper) toggleWallpaper();
    else return;
    event.preventDefault();
  });

  function clearGesture() {
    clearTimeout(holdTimer);
    gesture = null;
  }
  artwork.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button > 0) return;
    try { artwork.setPointerCapture(event.pointerId); } catch {}
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, held: false };
    holdTimer = setTimeout(() => {
      if (!gesture) return;
      gesture.held = true;
      choose(null);
      try { navigator.vibrate?.(12); } catch {}
    }, 650);
  });
  artwork.addEventListener('pointermove', event => {
    if (!gesture || event.pointerId !== gesture.id) return;
    if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 9) clearTimeout(holdTimer);
  });
  artwork.addEventListener('pointerup', event => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.held) {
      if (Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
      else if (!wallpaper && Math.hypot(dx, dy) < 9) step(1);
    }
    clearGesture();
  });
  artwork.addEventListener('pointercancel', clearGesture);
  artwork.addEventListener('lostpointercapture', clearGesture);
  artwork.addEventListener('contextmenu', event => event.preventDefault());

  document.addEventListener('visibilitychange', () => {
    clearGesture();
    endScrub(false);
    syncClock(true);
    refresh();
  });
  reduceMotion.addEventListener('change', event => {
    if (event.matches) {
      paused = true;
      syncOptions();
      refresh();
    }
  });
  i18n?.onChange(() => {
    syncClock(true);
  });
  setInterval(() => {
    if (manual === null && !document.hidden) syncClock();
  }, 1000);

  syncOptions();
  refresh();
  if (query.get('wallpaper') === '1') toggleWallpaper();
})();
