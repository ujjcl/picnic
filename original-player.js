function createOriginalPlayer() {
  'use strict';
  const EXPECTED_SHA256 = 'ef618803efd94307703a687251da089fc8d1ebd32db2ea5f813f55e52930d24d';
  // Exact 35-byte Flash Lite `iHour = FSCommand2("GetTimeHours")` sequence in Picnic.swf.
  const GET_TIME_HOURS_SIG = new Uint8Array([
    0x96, 0x07, 0x00, 0x00, 0x69, 0x48, 0x6f, 0x75, 0x72, 0x00,
    0x96, 0x0e, 0x00, 0x00, 0x47, 0x65, 0x74, 0x54, 0x69, 0x6d, 0x65, 0x48, 0x6f, 0x75, 0x72, 0x73, 0x00,
    0x96, 0x03, 0x00, 0x00, 0x31, 0x00,
    0x2d, 0x1d,
  ]);
  const SCENE_HOURS = [3, 8, 12, 16, 19, 22];

  const host = document.getElementById('flash-host');
  const status = document.getElementById('flash-status');
  let api = null;
  let loading = null;
  let switching = false;
  let switchTimer = null;
  let active = false;
  let paused = false;
  let desiredScene = 0;
  let loadedScene = -1;
  let runtimeBytes = null;

  function sha256Fallback(bytes) {
    const K = new Uint32Array([
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ]);
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;

    const len = bytes.length;
    const bitLenHi = Math.floor(len / 0x20000000);
    const bitLenLo = (len << 3) >>> 0;
    const paddedLen = ((len + 9 + 63) & ~63);
    const buf = new Uint8Array(paddedLen);
    buf.set(bytes);
    buf[len] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(paddedLen - 8, bitLenHi, false);
    view.setUint32(paddedLen - 4, bitLenLo, false);

    const w = new Uint32Array(64);
    for (let offset = 0; offset < paddedLen; offset += 64) {
      for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
        const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map(n => n.toString(16).padStart(8, '0')).join('');
  }

  async function sha256Hex(bytes) {
    if (globalThis.crypto?.subtle?.digest) {
      try {
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        return Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
      } catch {}
    }
    return sha256Fallback(bytes);
  }

  function findSignature(bytes, sig) {
    outer: for (let i = 0; i <= bytes.length - sig.length; i++) {
      for (let j = 0; j < sig.length; j++) {
        if (bytes[i + j] !== sig[j]) continue outer;
      }
      return i;
    }
    return -1;
  }

  function buildClockEmulatedBytes(originalBytes) {
    const copy = new Uint8Array(originalBytes);
    const offset = findSignature(copy, GET_TIME_HOURS_SIG);
    if (offset !== -1) {
      // Jump +30 bytes past the legacy Flash Lite GetTimeHours call so the SWF's own
      // original scene logic reads the hour supplied via `parameters: { iHour }`.
      copy[offset + 0] = 0x99;
      copy[offset + 1] = 0x02;
      copy[offset + 2] = 0x00;
      copy[offset + 3] = 0x1e;
      copy[offset + 4] = 0x00;
    }
    return copy;
  }

  async function loadRuffleScript() {
    if (window.RufflePlayer?.newest) return;
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = './ruffle/ruffle.js';
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error('Failed to load Ruffle runtime'));
      };
      document.head.append(script);
    });
    if (!window.RufflePlayer?.newest) throw new Error('Ruffle runtime unavailable');
  }

  function syncPlayback() {
    if (!api) return;
    const shouldPlay = active && !paused && !document.hidden;
    if (shouldPlay) {
      if (typeof api.resume === 'function') api.resume();
      else if (typeof api.play === 'function') api.play();
    } else {
      if (typeof api.suspend === 'function') api.suspend();
      else if (typeof api.pause === 'function') api.pause();
    }
  }

  async function loadSceneInto(targetApi, sceneIndex) {
    const hour = SCENE_HOURS[sceneIndex] ?? SCENE_HOURS[0];
    await targetApi.load({
      data: runtimeBytes,
      parameters: { iHour: String(hour) },
      autoplay: 'on',
      unmuteOverlay: 'hidden',
      allowScriptAccess: false,
      allowNetworking: 'none',
      contextMenu: 'off',
      letterbox: 'on',
      scale: 'showAll',
      backgroundColor: '#101a23',
      logLevel: 'error',
    });
    loadedScene = sceneIndex;
    host.dataset.scene = String(sceneIndex);
  }

  function scheduleSceneSync() {
    clearTimeout(switchTimer);
    switchTimer = setTimeout(() => {
      switchTimer = null;
      syncScene();
    }, 50);
  }

  async function syncScene() {
    if (!api || switching || !active) return;
    if (desiredScene === loadedScene) {
      syncPlayback();
      return;
    }
    switching = true;
    try {
      while (active && api && desiredScene !== loadedScene) {
        const target = desiredScene;
        await loadSceneInto(api, target);
        if (paused || !active || document.hidden) {
          // Allow the newly selected scene to paint its first frame before suspending.
          await new Promise(resolve => setTimeout(resolve, 160));
        }
        syncPlayback();
      }
    } catch (error) {
      console.error('Original player scene switch', error);
    } finally {
      switching = false;
    }
  }

  async function start() {
    if (api) return;
    if (loading) return loading;
    loading = (async () => {
      let player = null;
      status.dataset.state = 'loading';
      status.hidden = !active;
      window.picnicTranslate?.();
      try {
        if (!runtimeBytes) {
          const raw = document.getElementById('original-swf').textContent.trim();
          const bytes = Uint8Array.from(atob(raw), c => c.charCodeAt(0));
          const hash = await sha256Hex(bytes);
          if (hash !== EXPECTED_SHA256) throw new Error('Original file verification failed');
          host.dataset.sha256 = hash;
          runtimeBytes = buildClockEmulatedBytes(bytes);
        }
        await loadRuffleScript();
        // Avoid initializing WebGL canvas while hidden (0x0 container).
        if (!active) {
          loading = null;
          return;
        }
        player = window.RufflePlayer.newest().createPlayer();
        host.append(player);
        const next = player.ruffle();
        const initialScene = desiredScene;
        await loadSceneInto(next, initialScene);
        // Give the SWF its first frame before honoring a saved paused state.
        await new Promise(resolve => setTimeout(resolve, 180));
        api = next;
        host.dataset.ready = 'true';
        status.hidden = true;
        if (desiredScene !== loadedScene && active) {
          syncScene();
        } else {
          syncPlayback();
        }
      } catch (error) {
        if (player) player.remove();
        loading = null;
        status.dataset.state = 'error';
        status.hidden = !active;
        window.picnicTranslate?.();
        console.error('Original player', error);
      }
    })();
    return loading;
  }

  return {
    activate(value, isPaused, sceneIndex) {
      active = value;
      paused = isPaused;
      if (Number.isInteger(sceneIndex) && sceneIndex >= 0 && sceneIndex < SCENE_HOURS.length) {
        desiredScene = sceneIndex;
      }
      host.hidden = !value;
      if (!value) {
        clearTimeout(switchTimer);
        switchTimer = null;
        status.hidden = true;
        syncPlayback();
        return;
      }
      if (!api) {
        status.hidden = false;
        start();
      } else if (desiredScene !== loadedScene) {
        scheduleSceneSync();
      } else {
        clearTimeout(switchTimer);
        switchTimer = null;
        syncPlayback();
      }
    },
  };
}
