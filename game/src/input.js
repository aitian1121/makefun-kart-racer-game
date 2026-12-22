// Keyboard, mouse and touch input merged into one small state object the
// race loop polls each frame. One-shot actions (item, pause, restart) are
// queued as edge events so a tap is never lost between frames.

export function createInput(canvas, view) {
  const held = new Set();
  const pressedQueue = [];
  const pointer = { down: false, x: 0, y: 0, steer: 0, gas: false, type: 'mouse' };

  const KEY_ALIASES = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'drift',
    KeyE: 'item', ShiftLeft: 'item', ShiftRight: 'item',
    KeyP: 'pause', Escape: 'pause',
    KeyR: 'restart', Enter: 'confirm',
    KeyM: 'mute', KeyH: 'help',
  };

  window.addEventListener('keydown', (event) => {
    const action = KEY_ALIASES[event.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right', 'drift'].includes(action)) event.preventDefault();
    if (!held.has(action)) pressedQueue.push(action);
    held.add(action);
  });
  window.addEventListener('keyup', (event) => {
    const action = KEY_ALIASES[event.code];
    if (action) held.delete(action);
  });
  window.addEventListener('blur', () => held.clear());

  function toViewCoords(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * view.w,
      y: ((event.clientY - rect.top) / rect.height) * view.h,
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    const p = toViewCoords(event);
    pointer.down = true;
    pointer.type = event.pointerType || 'mouse';
    pointer.x = p.x;
    pointer.y = p.y;
    pressedQueue.push('pointer');
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!pointer.down) return;
    const p = toViewCoords(event);
    pointer.x = p.x;
    pointer.y = p.y;
  });
  const releasePointer = () => { pointer.down = false; pointer.steer = 0; pointer.gas = false; };
  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', releasePointer);

  return {
    // Continuous driving axes: steer -1..1, throttle -1..1.
    axes() {
      let steer = 0;
      let throttle = 0;
      if (held.has('left')) steer -= 1;
      if (held.has('right')) steer += 1;
      if (held.has('up')) throttle += 1;
      if (held.has('down')) throttle -= 1;
      if (pointer.down && pointer.type !== 'mouse') {
        // Touch driving: hold the left or right third to steer,
        // the middle to simply floor it. A mouse click uses the item.
        if (pointer.x < view.w * 0.36) steer = -1;
        else if (pointer.x > view.w * 0.64) steer = 1;
        throttle = Math.max(throttle, 1);
      }
      return { steer, throttle, drift: held.has('drift') };
    },
    pointerState() {
      return { down: pointer.down, x: pointer.x, y: pointer.y, type: pointer.type };
    },
    // Drain one-shot actions pressed since the last frame.
    takePressed() {
      const actions = pressedQueue.slice();
      pressedQueue.length = 0;
      return actions;
    },
    isHeld(action) {
      return held.has(action);
    },
  };
}
