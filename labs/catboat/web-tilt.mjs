const key = 'catboat-tilt-v1';
const rad = Math.PI / 180;

// Project downward gravity onto the right edge of the displayed screen.
// W3C Device Orientation uses the Z-X-Y rotation order. The projection
// stays continuous even when the Euler angles wrap near an upright phone.
function gravityX(beta, gamma, angle) {
  switch (angle) {
    case -270: case 90: return Math.sin(beta * rad);
    case -90: case 270: return -Math.sin(beta * rad);
    case -180: case 180: return -Math.cos(beta * rad) * Math.sin(gamma * rad);
    default: return Math.cos(beta * rad) * Math.sin(gamma * rad);
  }
}

export function createWebTilt(win) {
  const orientation = win.DeviceOrientationEvent;
  if (!win.isSecureContext || !orientation || !win.navigator?.maxTouchPoints ||
      win.matchMedia?.('(pointer: fine)').matches) return;
  let granted = typeof orientation.requestPermission !== 'function';
  let pending;
  return {
    get permissionPending() { return !!pending; },
    // Browsers may suppress unchanged orientation events while held still.
    staleMs: 3500,
    read() {
      try { return win.localStorage.getItem(key) === '1'; } catch { return false; }
    },
    write(enabled) {
      try { win.localStorage.setItem(key, enabled ? '1' : '0'); } catch {}
    },
    start(onSample, onFail) {
      let active = true;
      function sample({ beta, gamma }) {
        if (!active) return;
        if (beta === null && gamma === null) return fail();
        if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return;
        onSample(gravityX(beta, gamma, win.screen?.orientation?.angle ?? win.orientation ?? 0));
      }
      function detachGesture() {
        win.removeEventListener('pointerup', listen);
        win.removeEventListener('pointercancel', cancel);
      }
      function stop() {
        active = false;
        if (pending === stop) pending = null;
        detachGesture();
        win.removeEventListener('deviceorientation', sample);
      }
      function fail() {
        if (!active) return;
        stop();
        onFail();
      }
      function cancel(event) {
        if (event.isPrimary) fail();
      }
      async function listen(event) {
        if (!active || (event && !event.isPrimary)) return;
        detachGesture();
        try {
          if (!granted) {
            pending = stop;
            const state = await orientation.requestPermission();
            if (!active) return;
            pending = null;
            if (state !== 'granted') return fail();
            granted = true;
          }
          win.addEventListener('deviceorientation', sample);
        } catch { fail(); }
      }
      // The game handles pointerdown. Touch grants transient activation on
      // pointerup, so iOS must ask during the release of that same tap.
      if (granted) listen();
      else {
        win.addEventListener('pointerup', listen);
        win.addEventListener('pointercancel', cancel);
      }
      return stop;
    },
  };
}
