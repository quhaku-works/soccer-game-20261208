import { clamp } from './config.js';
import { controlAt, movePointer, sliderValue } from './hud.js';

export function bindInput(canvas, act) {
  let drag = null;

  function position(event) {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * canvas.width / bounds.width,
      y: (event.clientY - bounds.top) * canvas.height / bounds.height,
    };
  }

  function applyDrag(point) {
    if (drag.id === 'angle') act('angle', Math.round(14 + 20 * sliderValue(drag, point.x)));
    else if (drag.id === 'spin') act('spin', sliderValue(drag, point.x));
    else {
      const aim = clamp((point.x - 1062) / 12, -8, 8);
      const angle = clamp(Math.round(24 + (345 - point.y) / 11), 14, 34);
      act('aim', { aim, angle });
    }
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    const { x, y } = position(event);
    movePointer(x, y);
    const control = controlAt(x, y);
    if (control?.id === 'angle' || control?.id === 'spin') drag = control;
    else if (control) { act(control.id); return; }
    else if (x > 875 && y > 190 && y < 550) drag = { id: 'aim' };
    if (drag) {
      canvas.setPointerCapture(event.pointerId);
      applyDrag({ x, y });
    }
  });

  canvas.addEventListener('pointermove', event => {
    const point = position(event);
    movePointer(point.x, point.y);
    const control = controlAt(point.x, point.y);
    canvas.style.cursor = drag || control?.track ? 'ew-resize' : control ? 'pointer' : '';
    if (drag) applyDrag(point);
  });

  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, () => { drag = null; });
  }

  const keys = {
    ArrowUp: ['raise', 1], ArrowDown: ['raise', -1],
    ArrowLeft: ['turn', -1], ArrowRight: ['turn', 1],
    KeyA: ['bearing', -.5], KeyD: ['bearing', .5],
    Space: ['space'], Enter: ['enter'], KeyP: ['pause'], KeyM: ['mute'], KeyR: ['retry'],
  };

  window.addEventListener('keydown', event => {
    const command = keys[event.code];
    if (!command || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    if (event.repeat && command.length === 1) return;
    act(...command);
  });
}
