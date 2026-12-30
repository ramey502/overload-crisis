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
    handledPress = false,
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
    panel.draw(ctx, w, h, {
      assets,
      top: parseFloat(style.paddingTop) || 0,
      bottom: parseFloat(style.paddingBottom) || 0,
    });
    if (panel.chapter != null && screen.dataset.chapter !== String(panel.chapter))
      screen.dataset.chapter = panel.chapter;
    const signature = JSON.stringify(
      panel.controls.map(({ x, y, w, h, label, angle }) => [x, y, w, h, label, angle]),
    );
    if (lastLayout === signature) return;
    lastLayout = signature;
    const focused = buttons.contains(document.activeElement)
      ? document.activeElement.getAttribute('aria-label')
      : null;
    buttons.replaceChildren(
      ...panel.controls.map(({ x, y, w, h, label, angle }, i) => {
        const b = document.createElement('button');
        b.setAttribute('aria-label', label);
        Object.assign(b.style, {
          left: x + 'px',
          top: y + 'px',
          width: w + 'px',
          height: h + 'px',
          transform: angle ? 'rotate(' + angle + 'rad)' : '',
        });
        b.onclick = (e) => {
          if (e.detail && handledPress) return; // Handled on pointerup.
          panel.controls[i]?.action();
          draw();
        };
        return b;
      }),
    );
    if (!focused && panel.chapter != null && !screen.contains(document.activeElement)) {
      screen.tabIndex = -1;
      screen.focus({preventScroll:true});
    }
    if (focused) {
      const next = Array.from(buttons.children).find(
        (b) => b.getAttribute('aria-label') === focused,
      );
      (next ?? buttons.firstElementChild)?.focus({ preventScroll: true });
    }
  }
  const aim = (label, x, phase, y) => {
    const bounds = screen.getBoundingClientRect();
    return panel.aim?.(label, x - bounds.left, phase, y == null ? undefined : y - bounds.top);
  };
  screen.onpointerdown = (e) => {
    if (pointer || !e.isPrimary || e.button !== 0) return;
    const rescue = panel.chapter != null;
    // Some touch browsers synthesize click on the new screen under the finger.
    handledPress = rescue;
    const label = e.target.closest('button')?.getAttribute('aria-label');
    pointer = {
      id: e.pointerId,
      x: e.clientX,
      start: e.clientY,
      y: e.clientY,
      moved: false,
      label,
      rescue,
    };
    if (rescue) {
      e.preventDefault();
      screen.setPointerCapture(e.pointerId);
      panel.press(label);
      pointer.aiming=aim(label,e.clientX,'start',e.clientY);
      draw();
    }
  };
  screen.onpointermove = (e) => {
    if(!pointer && e.pointerType==='mouse' && panel.aim){
      const label=e.target.closest('button')?.getAttribute('aria-label');
      if(label==='投放货箱')aim(label,e.clientX,'hover');
    }
    if (pointer?.id !== e.pointerId) return;
    if(pointer.aiming){aim(pointer.label,e.clientX,'move');return;}
    if (pointer.rescue) {
      if (!pointer.moved && Math.hypot(e.clientX - pointer.x, e.clientY - pointer.start) > 14) {
        pointer.moved = true;
        panel.press();
        draw();
      }
      return;
    }
    if (Math.abs(e.clientY - pointer.start) > 6) pointer.moved = true;
    if (pointer.moved) {
      screen.setPointerCapture(e.pointerId);
      panel.scroll(pointer.y - e.clientY);
      draw();
    }
    pointer.y = e.clientY;
  };
  function cancelPointer() {
    if(pointer?.aiming)aim(pointer.label,pointer.x,'cancel');
    if (pointer?.rescue) panel.press();
    pointer = null;
  }
  screen.onpointerup = (e) => {
    if (pointer?.id !== e.pointerId) return;
    const f = pointer;
    if(f.aiming){
      pointer=null;
      aim(f.label,e.clientX,'end');
      draw();
      return;
    }
    cancelPointer();
    if (!f.rescue) return;
    if (f.moved) panel.swipe?.(e.clientX - f.x, e.clientY - f.start);
    if (!f.moved && Math.hypot(e.clientX - f.x, e.clientY - f.start) <= 14)
      panel.controls.find((c) => c.label === f.label)?.action();
    draw();
  };
  screen.onpointercancel = screen.onlostpointercapture = (e) => {
    if (e.pointerId === pointer?.id) cancelPointer();
  };
  screen.oncontextmenu = (e) => {
    if (panel.chapter != null) e.preventDefault();
  };
  window.addEventListener('blur', cancelPointer);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelPointer();
  });
  screen.onwheel = (e) => {
    e.preventDefault();
    panel.scroll(e.deltaY);
    draw();
  };
  screen.onkeydown = (e) => {
    if (pointer?.aiming) {
      if (e.key === 'Escape') cancelPointer();
      else {
        if ([' ', 'Enter', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
        return;
      }
    }
    if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&panel.key?.(e.key)){
      e.preventDefault();draw();return;
    }
    if ((e.key==='ArrowLeft'||e.key==='ArrowRight') && panel.swipe?.(e.key==='ArrowLeft'?60:-60,0)){
      e.preventDefault();
      draw();
      return;
    }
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
  window.addEventListener('resize', () => {
    if (pointer?.aiming) cancelPointer();
    draw();
  });
  return {
    open(kind, button) {
      opener = button;
      panel.open?.(kind);
      screen.hidden = !panel.active;
      draw();
      if (button || !panel.skipInitialFocus)
        buttons.firstElementChild?.focus({ preventScroll: true });
    },
    close() {
      cancelPointer();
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
