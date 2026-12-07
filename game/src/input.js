// Keyboard, mouse and touch input. Held keys and the touch joystick give a steering vector;
// the mouse gives the aim point passes and shots are played toward; one-shot presses (pass,
// tackle, switch, pause, confirm) are queued as flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice.
import { FIELD, TITLE_BUTTONS, TOUCH_BUTTONS } from './config.js';

export const ACTION_PASS = 1;
export const ACTION_THROUGH = 2;
export const ACTION_TACKLE = 4;
export const ACTION_SWITCH = 8;
export const ACTION_PAUSE = 16;
export const ACTION_CONFIRM = 32;
export const ACTION_MUTE = 64;

const MOVE_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function createInput(canvas, toLogical) {
  const held = new Set();
  let actions = 0;
  let shootHeld = false;
  let shootReleased = false;
  let sprintHeld = false;
  let mouse = { x: FIELD.width / 2, y: FIELD.height / 2, seen: false };
  let clickedButton = null;
  let difficultyKey = null;

  // Touch state: a floating joystick on the left half, hold-buttons on the right.
  const touch = {
    active: false,
    joyId: -1,
    joyX: 0,
    joyY: 0,
    knobX: 0,
    knobY: 0,
    buttons: new Set(),
  };

  function queue(code) {
    if (code === 'KeyJ' || code === 'KeyX') actions |= ACTION_PASS;
    else if (code === 'KeyE' || code === 'KeyC') actions |= ACTION_THROUGH;
    else if (code === 'KeyK' || code === 'KeyZ') actions |= ACTION_TACKLE;
    else if (code === 'KeyQ' || code === 'Tab') actions |= ACTION_SWITCH;
    else if (code === 'KeyP' || code === 'Escape') actions |= ACTION_PAUSE;
    else if (code === 'Enter') actions |= ACTION_CONFIRM;
    else if (code === 'KeyM') actions |= ACTION_MUTE;
  }

  window.addEventListener('keydown', (event) => {
    if (MOVE_KEYS[event.code]) held.add(event.code);
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') sprintHeld = true;
    else if (event.code === 'Space' || event.code === 'KeyL') {
      if (!event.repeat) shootHeld = true;
    } else if (event.code === 'Digit1') difficultyKey = 'amateur';
    else if (event.code === 'Digit2') difficultyKey = 'pro';
    else if (event.code === 'Digit3') difficultyKey = 'legend';
    else if (!event.repeat) queue(event.code);
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (MOVE_KEYS[event.code]) held.delete(event.code);
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') sprintHeld = false;
    else if (event.code === 'Space' || event.code === 'KeyL') {
      shootHeld = false;
      shootReleased = true;
    }
  });
  window.addEventListener('blur', () => {
    held.clear();
    sprintHeld = false;
    shootHeld = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const point = toLogical(event.clientX, event.clientY);
    mouse = { x: point.x, y: point.y, seen: true };
  });
  canvas.addEventListener('pointerdown', (event) => {
    const point = toLogical(event.clientX, event.clientY);
    mouse = { x: point.x, y: point.y, seen: true };
    if (event.pointerType === 'touch') {
      touch.active = true;
      const button = TOUCH_BUTTONS.find((b) => Math.hypot(point.x - b.x, point.y - b.y) < b.r + 8);
      if (button) {
        touch.buttons.add(button.id);
        if (button.id === 'pass') actions |= ACTION_PASS;
        else if (button.id === 'switch') actions |= ACTION_SWITCH;
        else if (button.id === 'shoot') shootHeld = true;
        return;
      }
      if (point.x < FIELD.width * 0.55 && touch.joyId === -1) {
        touch.joyId = event.pointerId;
        touch.joyX = point.x;
        touch.joyY = point.y;
        touch.knobX = point.x;
        touch.knobY = point.y;
      }
      actions |= ACTION_CONFIRM;
      return;
    }
    if (event.button === 0) {
      actions |= ACTION_PASS | ACTION_CONFIRM;
      const hit = TITLE_BUTTONS.find((b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
      if (hit) clickedButton = hit.id;
    } else if (event.button === 2) {
      shootHeld = true;
    }
  });
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'touch') {
      const point = toLogical(event.clientX, event.clientY);
      const button = TOUCH_BUTTONS.find((b) => Math.hypot(point.x - b.x, point.y - b.y) < b.r + 8);
      if (button) {
        touch.buttons.delete(button.id);
        if (button.id === 'shoot') {
          shootHeld = false;
          shootReleased = true;
        }
      }
      if (event.pointerId === touch.joyId) touch.joyId = -1;
      return;
    }
    if (event.button === 2) {
      shootHeld = false;
      shootReleased = true;
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' && event.pointerId === touch.joyId) {
      const point = toLogical(event.clientX, event.clientY);
      touch.knobX = point.x;
      touch.knobY = point.y;
    }
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    touch,
    /** The steering vector for this frame: keys, or the touch joystick past its dead zone. */
    moveVector() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        x += MOVE_KEYS[code][0];
        y += MOVE_KEYS[code][1];
      }
      if (x !== 0 || y !== 0) {
        const len = Math.hypot(x, y);
        return { x: x / len, y: y / len };
      }
      if (touch.joyId !== -1) {
        const dx = touch.knobX - touch.joyX;
        const dy = touch.knobY - touch.joyY;
        const len = Math.hypot(dx, dy);
        if (len > 12) {
          const scale = Math.min(len / 56, 1) / len;
          return { x: dx * scale, y: dy * scale };
        }
      }
      return { x: 0, y: 0 };
    },
    sprinting() {
      return sprintHeld || touch.buttons.has('sprint');
    },
    aim() {
      return mouse;
    },
    /** One-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Shot charging: held now, and released since the last call. */
    shootState() {
      const released = shootReleased;
      shootReleased = false;
      return { held: shootHeld, released };
    },
    /** A title-screen difficulty chosen by click or number key since the last call. */
    takeDifficulty() {
      const chosen = clickedButton ?? difficultyKey;
      clickedButton = null;
      difficultyKey = null;
      return chosen;
    },
  };
}
