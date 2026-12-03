// Keyboard, mouse and touch input. Keys drive directly; holding the
// mouse (or a touch) steers the car toward the pointer and keeps the
// throttle on, so the game is playable with either device alone.

export function makeInput(canvas, getCarScreenAngle) {
  const keys = new Set();
  const state = {
    throttle: 0,
    steer: 0,
    nitro: false,
    startPressed: false,
    restartPressed: false,
    pausePressed: false,
    mutePressed: false,
    pointerDown: false,
    pointerX: 0,
    pointerY: 0,
    clicked: null, // {x, y} in canvas pixels, consumed by the game
  };

  function onKey(down) {
    return (event) => {
      const k = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) event.preventDefault();
      if (down) {
        keys.add(k);
        if (k === 'enter') state.startPressed = true;
        if (k === 'r') state.restartPressed = true;
        if (k === 'p' || k === 'escape') state.pausePressed = true;
        if (k === 'm') state.mutePressed = true;
      } else {
        keys.delete(k);
      }
    };
  }
  window.addEventListener('keydown', onKey(true));
  window.addEventListener('keyup', onKey(false));

  function pointerPos(event) {
    const rect = canvas.getBoundingClientRect();
    const clientX = event.touches ? event.touches[0].clientX : event.clientX;
    const clientY = event.touches ? event.touches[0].clientY : event.clientY;
    state.pointerX = (clientX - rect.left) * (canvas.width / rect.width);
    state.pointerY = (clientY - rect.top) * (canvas.height / rect.height);
  }
  canvas.addEventListener('mousedown', (e) => { pointerPos(e); state.pointerDown = true; state.clicked = { x: state.pointerX, y: state.pointerY }; });
  window.addEventListener('mouseup', () => { state.pointerDown = false; });
  canvas.addEventListener('mousemove', pointerPos);
  canvas.addEventListener('touchstart', (e) => { e.preventDefault(); pointerPos(e); state.pointerDown = true; state.clicked = { x: state.pointerX, y: state.pointerY }; }, { passive: false });
  canvas.addEventListener('touchmove', (e) => { e.preventDefault(); pointerPos(e); }, { passive: false });
  canvas.addEventListener('touchend', (e) => { e.preventDefault(); state.pointerDown = false; }, { passive: false });

  /** Fold the current devices into one driving input for this frame. */
  function read() {
    let throttle = 0;
    let steer = 0;
    if (keys.has('w') || keys.has('arrowup')) throttle += 1;
    if (keys.has('s') || keys.has('arrowdown')) throttle -= 1;
    if (keys.has('a') || keys.has('arrowleft')) steer -= 1;
    if (keys.has('d') || keys.has('arrowright')) steer += 1;
    let nitro = keys.has(' ') || keys.has('shift');

    if (state.pointerDown) {
      // Steer toward the pointer relative to the car's screen heading.
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const dx = state.pointerX - cx;
      const dy = state.pointerY - cy;
      if (Math.hypot(dx, dy) > 24) {
        const wanted = Math.atan2(dy, dx);
        let diff = wanted - getCarScreenAngle();
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        steer = Math.max(-1, Math.min(1, diff * 2.2));
        throttle = Math.abs(diff) > 2.4 ? -0.7 : 1;
      } else {
        throttle = 1;
      }
      if (keys.has(' ')) nitro = true;
    }
    return { throttle, steer, nitro };
  }

  function consume(name) {
    const value = state[name];
    state[name] = name === 'clicked' ? null : false;
    return value;
  }

  return { state, read, consume };
}
