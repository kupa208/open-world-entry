// Keyboard and mouse state. Held keys drive movement; pressed keys are consumed once per
// frame by the game logic. Clicks are reported in logical 1280x720 coordinates so menus,
// the map and the craft panel can hit test them whatever the window size is.

import { VIEW } from './config.js';

export const keys = new Set();
export const pressed = new Set();
export const mouse = { x: VIEW.width / 2, y: VIEW.height / 2, down: false, clicked: false, rightClicked: false };

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyJ', 'KeyK', 'KeyM', 'KeyI', 'KeyH',
  'KeyP', 'KeyR', 'Escape', 'Enter', 'Digit1', 'Digit2', 'Digit3', 'Digit4',
]);

export function attachInput(canvas, onFirstGesture) {
  window.addEventListener('keydown', (event) => {
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    keys.add(event.code);
    onFirstGesture();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => { keys.clear(); mouse.down = false; });

  const toLogical = (event) => {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW.width, rect.height / VIEW.height);
    const ox = (rect.width - VIEW.width * scale) / 2;
    const oy = (rect.height - VIEW.height * scale) / 2;
    mouse.x = (event.clientX - rect.left - ox) / scale;
    mouse.y = (event.clientY - rect.top - oy) / scale;
  };
  canvas.addEventListener('mousemove', toLogical);
  canvas.addEventListener('mousedown', (event) => {
    toLogical(event);
    mouse.down = true;
    if (event.button === 2) mouse.rightClicked = true; else mouse.clicked = true;
    onFirstGesture();
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

/** Movement vector from WASD or arrows, normalised. */
export function moveVector() {
  let x = 0, y = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
  const len = Math.hypot(x, y);
  return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}

export const sprinting = () => keys.has('ShiftLeft') || keys.has('ShiftRight');
export const interactHeld = () => keys.has('KeyE') || keys.has('Space');

/** Consume a one-shot key press. */
export function takePress(code) {
  if (!pressed.has(code)) return false;
  pressed.delete(code);
  return true;
}

/** Called at the end of each frame so clicks and presses never leak into the next one. */
export function endFrame() {
  pressed.clear();
  mouse.clicked = false;
  mouse.rightClicked = false;
}
