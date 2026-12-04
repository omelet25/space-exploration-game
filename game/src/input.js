// input.js — the pilot's hands. Keyboard state is kept as a set of codes
// currently held down; the mouse is tracked over the canvas and its
// clicks are reported as chart coordinates. Nothing here decides what
// input *means* — the game loop reads the state and acts on it.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouseX: 0,
    mouseY: 0,
    clickedAt: null,      // chart point of the latest click, consumed by the loop
    pressed: new Set(),   // key codes that went down since the last frame
  };

  window.addEventListener('keydown', (event) => {
    if (!event.repeat) input.pressed.add(event.code);
    input.keys.add(event.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });

  // Convert a mouse event into chart coordinates, undoing the canvas's
  // CSS scaling so a click lands where the pilot sees it land.
  const toChart = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  canvas.addEventListener('mousemove', (event) => {
    const point = toChart(event);
    input.mouseX = point.x;
    input.mouseY = point.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    input.clickedAt = toChart(event);
  });

  return input;
}

// True while any of the given codes is held down.
export function anyHeld(input, codes) {
  return codes.some((code) => input.keys.has(code));
}

// Take the set of keys pressed since the last frame, clearing it.
export function takePressed(input) {
  const taken = new Set(input.pressed);
  input.pressed.clear();
  return taken;
}
