// Canvas uses the same coordinates and controls as the native panel. Transparent
// buttons mirror its visible controls for keyboard, mouse and assistive input.
export function mountP3Panel(panel, assets, onReturn, id = 'p3-screen') {
  const screen = document.getElementById(id);
  const canvas = screen.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const buttons = document.createElement('div');
  screen.append(buttons);
  canvas.removeAttribute('tabindex');
  canvas.setAttribute('aria-hidden', 'true');
  let lastLayout = '',
    opener,
    lastSecond,
    pointer = null;
  function draw() {
    if (!panel.active || screen.hidden) return;
    const w = screen.clientWidth,
      h = screen.clientHeight;
    const scale = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const style = getComputedStyle(screen);
    panel.draw(ctx, w, h, { assets, top: parseFloat(style.paddingTop) || 0, bottom: parseFloat(style.paddingBottom) || 0 });
    const signature = JSON.stringify(
      panel.controls.map(({ x, y, w, h, label }) => [x, y, w, h, label]),
    );
    if (lastLayout === signature) return;
    lastLayout = signature;
    const focused = buttons.contains(document.activeElement)
      ? document.activeElement.getAttribute('aria-label') : null;
    buttons.replaceChildren(
      ...panel.controls.map(({ x, y, w, h, label }, i) => {
        const b = document.createElement('button');
        b.setAttribute('aria-label', label);
        Object.assign(b.style, {
          left: x + 'px',
          top: y + 'px',
          width: w + 'px',
          height: h + 'px',
        });
        b.onclick = () => {
          panel.controls[i]?.action();
          draw();
        };
        return b;
      }),
    );
    if (focused) {
      const next = Array.from(buttons.children).find((b) => b.getAttribute('aria-label') === focused);
      (next ?? buttons.firstElementChild)?.focus({ preventScroll: true });
    }
  }
  screen.onpointerdown = (e) => {
    if (pointer || !e.isPrimary) return;
    pointer = { id: e.pointerId, start: e.clientY, y: e.clientY, moved: false };
  };
  screen.onpointermove = (e) => {
    if (pointer?.id !== e.pointerId) return;
    if (Math.abs(e.clientY - pointer.start) > 6) pointer.moved = true;
    if (pointer.moved) {
      screen.setPointerCapture(e.pointerId);
      panel.scroll(pointer.y - e.clientY);
      draw();
    }
    pointer.y = e.clientY;
  };
  screen.onpointerup = screen.onpointercancel = () => {
    pointer = null;
  };
  screen.onwheel = (e) => {
    e.preventDefault();
    panel.scroll(e.deltaY);
    draw();
  };
  screen.onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      panel.close();
      return;
    }
    const distances = {
      PageDown: screen.clientHeight * 0.7,
      PageUp: -screen.clientHeight * 0.7,
      ArrowDown: 40,
      ArrowUp: -40,
    };
    if (e.key in distances) {
      e.preventDefault();
      panel.scroll(distances[e.key]);
      draw();
    }
    if (e.key === 'Tab') {
      const ends = [buttons.firstElementChild, buttons.lastElementChild];
      if (document.activeElement === ends[e.shiftKey ? 0 : 1]) {
        e.preventDefault();
        ends[e.shiftKey ? 1 : 0]?.focus();
      }
    }
  };
  window.addEventListener('resize', draw);
  return {
    open(kind, button) {
      opener = button;
      panel.open?.(kind);
      screen.hidden = !panel.active;
      draw();
      buttons.firstElementChild?.focus({ preventScroll: true });
    },
    close() {
      pointer = null;
      screen.hidden = true;
      lastLayout = '';
      buttons.replaceChildren();
      opener?.focus({ preventScroll: true });
      onReturn?.();
    },
    refresh() {
      const second = Math.floor(Date.now() / 1000);
      if (panel.active && second !== lastSecond) {
        lastSecond = second;
        draw();
      }
    },
    draw,
  };
}
