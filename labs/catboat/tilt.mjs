// The platform reports lateral gravity in g. Both inputs ultimately control
// the same [-1, 1] red dot. Only the selected device can supply that value.
const deadZone = .026, fullTilt = .32;

export function createTilt(device, unavailable) {
  if (!device) return null;
  let saved = false;
  try { saved = device.read() === true; } catch {}
  let enabled = saved, session = null, aim = 0;

  function remember(value) {
    if (saved === value) return;
    try { device.write(value); saved = value; } catch {}
  }
  function stop() {
    const old = session;
    session = null;
    aim = 0;
    try { old?.stop?.(); } catch {}
  }
  function select(value) {
    enabled = value;
    if (!enabled) {
      stop();
      remember(false);
    }
  }
  function fail(current) {
    if (session !== current) return;
    select(false);
    unavailable();
  }
  function start() {
    if (!enabled || session) return;
    const current = session = { center: null, target: 0, silence: 0 };
    function sample(x) {
      if (session !== current || !Number.isFinite(x)) return;
      current.fresh = true;
      if (current.center === null) {
        // Calibrate at rest once. Re-centering a sustained tilt would
        // make it impossible to balance a sleeping cat on the other rail.
        current.center = Math.max(-.55, Math.min(.55, x));
        remember(true);
      }
      const offset = x - current.center;
      const span = Math.max(0, Math.abs(offset) - deadZone) / (fullTilt - deadZone);
      current.target = Math.sign(offset) * Math.min(1, span);
    }
    try {
      const dispose = device.start(sample, () => fail(current));
      if (session === current) current.stop = dispose;
      else dispose?.(); // A host may reject the request synchronously.
    } catch { fail(current); }
  }
  function step(ms) {
    if (!session || device.permissionPending) return;
    session.silence = session.fresh ? 0 : session.silence + ms;
    session.fresh = false;
    const limit = session.center === null ? 3000 : device.staleMs ?? 750;
    if (session.silence >= limit) return fail(session);
    // Follow a reversal promptly, smooth small hand tremors at rest, and
    // keep the response independent of sensor and display refresh rates.
    const delta = session.target - aim;
    const tau = Math.abs(delta) > .25 ? 24 : 42;
    aim += delta * (1 - Math.exp(-ms / tau));
    if (Math.abs(aim - session.target) < .001) aim = session.target;
  }
  return {
    get enabled() { return enabled; },
    get ready() { return session?.center != null; },
    get aim() { return aim; },
    select, start, step, stop,
  };
}
