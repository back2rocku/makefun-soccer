// Every tuning number, colour and layout rect in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle inside the stands: goals sit on its left and right lines. */
export const PITCH = { x: 92, y: 108, width: 1096, height: 528 };
export const PITCH_CX = PITCH.x + PITCH.width / 2;
export const PITCH_CY = PITCH.y + PITCH.height / 2;

/** Goal mouth: height on screen, depth of the net behind the line, and the bar's height in ball-z units. */
export const GOAL = { mouth: 156, depth: 30, barZ: 46, postRadius: 5 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match is 90 match-minutes shown on the clock, played in about 150 real seconds, two halves. */
export const MATCH = { minutes: 90, realSeconds: 150, halfMinutes: 45 };
export const CLOCK_RATE = MATCH.minutes / MATCH.realSeconds; // match-minutes per real second

export const PLAYER = {
  radius: 13,
  accel: 1500,
  baseSpeed: 208,
  sprintMul: 1.42,
  dribbleMul: 0.93,
  tiredMul: 0.74,
  staminaDrain: 0.24, // per second of sprinting
  staminaRegen: 0.11, // per second while not sprinting
  tiredBelow: 0.25,
  kickCooldown: 0.32,
  tackleCooldown: 1.3,
  tackleRange: 34,
  tackleLunge: 0.18,
  controlRadius: 20,
};

export const BALL = {
  radius: 8,
  friction: 0.55, // velocity kept per second while rolling loose
  dribbleAhead: 17,
  sprintAhead: 30,
  passSpeedMin: 300,
  passSpeedMax: 560,
  shotSpeedMin: 430,
  shotSpeedMax: 860,
  gravity: 620, // z units per second squared; a struck shot rises, then drops
  bounce: 0.62,
  maxZ: 90,
};

/** Difficulty scales the Owls: speed, how fast they react, and how clean their passing and shooting are. */
export const DIFFICULTY = {
  amateur: { label: 'Amateur', aiSpeed: 0.86, aiReact: 0.42, aiSkill: 0.55, gkReach: 38 },
  pro: { label: 'Pro', aiSpeed: 0.97, aiReact: 0.26, aiSkill: 0.74, gkReach: 45 },
  legend: { label: 'Legend', aiSpeed: 1.07, aiReact: 0.15, aiSkill: 0.9, gkReach: 52 },
};

export const TEAM_FOX = 0;
export const TEAM_OWL = 1;

export const TEAMS = [
  {
    id: TEAM_FOX,
    name: 'Solar Foxes',
    short: 'FOX',
    shirt: '#ff7a1a',
    shirtDark: '#d95d08',
    shorts: '#20304a',
    trim: '#ffffff',
    skin: '#f2c49b',
    gkShirt: '#ffd23f',
  },
  {
    id: TEAM_OWL,
    name: 'Midnight Owls',
    short: 'OWL',
    shirt: '#5b3df0',
    shirtDark: '#4329bd',
    shorts: '#101828',
    trim: '#7ef0e0',
    skin: '#c98d64',
    gkShirt: '#ff5d8f',
  },
];

export const PALETTE = {
  backdrop: '#0a1420',
  standDark: '#12233a',
  standLight: '#1a3153',
  grassA: '#2e9e4f',
  grassB: '#279347',
  line: 'rgba(255,255,255,0.92)',
  net: 'rgba(255,255,255,0.55)',
  panel: 'rgba(8,18,32,0.88)',
  panelEdge: '#ffb347',
  text: '#f4f8ff',
  muted: '#a9bcd6',
  accent: '#ffb347',
  danger: '#ff5d5d',
  good: '#5dff9d',
  aim: '#ffe45e',
  shadow: 'rgba(0,0,0,0.35)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Touch buttons, bottom-right, in logical coords; input.js hit-tests these same rects. */
export const TOUCH_BUTTONS = [
  { id: 'pass', label: 'PASS', x: 1062, y: 596, r: 40 },
  { id: 'shoot', label: 'SHOOT', x: 1162, y: 556, r: 44 },
  { id: 'sprint', label: 'SPRINT', x: 1162, y: 648, r: 36 },
  { id: 'switch', label: 'SWITCH', x: 1002, y: 648, r: 34 },
];

/** Title-screen difficulty buttons; screens.js draws them, input.js reports clicks on them. */
export const TITLE_BUTTONS = [
  { id: 'amateur', label: '1 · Amateur', x: 440, y: 452, w: 400, h: 46 },
  { id: 'pro', label: '2 · Pro', x: 440, y: 508, w: 400, h: 46 },
  { id: 'legend', label: '3 · Legend', x: 440, y: 564, w: 400, h: 46 },
];
