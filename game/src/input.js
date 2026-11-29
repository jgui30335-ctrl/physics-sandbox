// Pointer and keyboard input. Clicking places the selected part (snapped to the
// grid); dragging a rope draws it from press to release; the eraser deletes the
// part under the pointer. Number keys 1-6 pick a part, E the eraser. The canvas
// position is translated into playfield coordinates here, so the world never
// learns about pixels or the DOM.
import { PARTS } from './config.js';

export function createInput(canvas, world, toField) {
  let tool = 'woodBlock';
  let ropeStart = null;
  let pointerDown = false;
  let lastPlace = null;

  const listeners = {
    tool(toolId) {},
    placed() {},
    ropeDrag(from, to) {},
    primary() {},
  };

  function on(event, fn) {
    listeners[event] = fn;
  }

  function setTool(next) {
    tool = next;
    ropeStart = null;
    listeners.tool(next);
  }

  function fieldPos(event) {
    const rect = canvas.getBoundingClientRect();
    return toField(event.clientX - rect.left, event.clientY - rect.top);
  }

  function placeAt(x, y) {
    if (tool === 'eraser') {
      world.eraseAt(x, y);
      return;
    }
    if (tool === 'bomb') {
      world.placeBomb(x, y);
      return;
    }
    if (tool === 'rope') return;
    // Dragging a part lays a row of them, one per grid cell entered.
    const gx = Math.round(x / 20) * 20;
    const gy = Math.round(y / 20) * 20;
    const key = gx + ',' + gy;
    if (lastPlace === key) return;
    lastPlace = key;
    world.placePart(tool, x, y);
    listeners.placed();
  }

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    pointerDown = true;
    lastPlace = null;
    const { x, y } = fieldPos(event);
    if (tool === 'rope') {
      ropeStart = { x, y };
      return;
    }
    placeAt(x, y);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!pointerDown) return;
    const { x, y } = fieldPos(event);
    if (tool === 'rope') {
      listeners.ropeDrag(ropeStart, { x, y });
      return;
    }
    placeAt(x, y);
  });

  canvas.addEventListener('pointerup', (event) => {
    pointerDown = false;
    const { x, y } = fieldPos(event);
    if (tool === 'rope' && ropeStart) {
      const dx = x - ropeStart.x;
      const dy = y - ropeStart.y;
      if (Math.hypot(dx, dy) > 30) world.placeRope(ropeStart.x, ropeStart.y, x, y);
      listeners.ropeDrag(null, null);
      ropeStart = null;
    }
    lastPlace = null;
  });

  canvas.addEventListener('pointercancel', () => {
    pointerDown = false;
    ropeStart = null;
    listeners.ropeDrag(null, null);
    lastPlace = null;
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const byKey = Object.values(PARTS).find((p) => p.key === event.key);
    if (byKey) {
      setTool(byKey.id);
      return;
    }
    if (event.key === 'e' || event.key === 'E' || event.key === '7') setTool('eraser');
    if (event.key === ' ') {
      event.preventDefault();
      listeners.primary();
    }
  });

  return {
    on,
    setTool,
    get tool() { return tool; },
  };
}
