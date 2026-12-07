// The panels over the pitch: the title screen with its difficulty buttons, the pause card and
// the full-time report with the match stats. Drawing only — the loop decides which screen is up.
import { FIELD, FONT, PALETTE, TEAMS, TITLE_BUTTONS } from './config.js';
import { formatClock } from './world.js';

function text(ctx, value, x, y, size, color, align = 'center', weight = 400) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fill();
  ctx.stroke();
}

const CONTROLS = [
  'Move  WASD / Arrows        Sprint  Shift (watch stamina)',
  'Pass  Click / J        Through ball  E        Aim with the mouse',
  'Shoot  Hold & release Right-click / Space — power lifts the ball',
  'Tackle  K        Switch player  Q        Pause  P        Mute  M',
];

/** The title screen: name, the two teams, how to play, and the difficulty to kick off at. */
export function drawTitleScreen(ctx, selectedDifficulty, bestLine) {
  ctx.fillStyle = 'rgba(4,10,20,0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  panel(ctx, 320, 66, 640, 588);
  text(ctx, 'EMBER LEAGUE', FIELD.width / 2, 148, 58, PALETTE.accent, 'center', 800);
  text(ctx, 'Solar Foxes  vs  Midnight Owls', FIELD.width / 2, 188, 24, PALETTE.text, 'center', 600);
  text(ctx, '6-a-side · two halves · shape the move, then strike', FIELD.width / 2, 218, 17, PALETTE.muted);
  for (let i = 0; i < CONTROLS.length; i += 1) {
    text(ctx, CONTROLS[i], FIELD.width / 2, 262 + i * 30, 16.5, PALETTE.text);
  }
  text(ctx, 'Pick a difficulty to kick off', FIELD.width / 2, 428, 18, PALETTE.accent, 'center', 700);
  for (const button of TITLE_BUTTONS) {
    const selected = button.id === selectedDifficulty;
    ctx.fillStyle = selected ? PALETTE.accent : 'rgba(255,255,255,0.08)';
    ctx.strokeStyle = selected ? '#ffffff' : PALETTE.muted;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(button.x, button.y, button.w, button.h, 10);
    ctx.fill();
    ctx.stroke();
    text(ctx, button.label, button.x + button.w / 2, button.y + 30, 20, selected ? '#14213a' : PALETTE.text, 'center', 700);
  }
  if (bestLine) text(ctx, bestLine, FIELD.width / 2, 640, 15, PALETTE.muted);
}

/** The pause card, with the controls one glance away. */
export function drawPauseScreen(ctx) {
  ctx.fillStyle = 'rgba(4,10,20,0.5)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  panel(ctx, 360, 210, 560, 300);
  text(ctx, 'PAUSED', FIELD.width / 2, 292, 44, PALETTE.text, 'center', 800);
  for (let i = 0; i < CONTROLS.length; i += 1) {
    text(ctx, CONTROLS[i], FIELD.width / 2, 340 + i * 28, 15, PALETTE.muted);
  }
  text(ctx, 'Press P to play on', FIELD.width / 2, 478, 18, PALETTE.accent, 'center', 700);
}

/** Full time: the result, the scorers and the numbers behind the match. */
export function drawFullTimeScreen(ctx, state) {
  ctx.fillStyle = 'rgba(4,10,20,0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  panel(ctx, 300, 84, 680, 552);
  const fox = state.score[0];
  const owl = state.score[1];
  text(ctx, 'FULL TIME', FIELD.width / 2, 152, 40, PALETTE.text, 'center', 800);
  text(ctx, `${TEAMS[0].name}  ${fox} — ${owl}  ${TEAMS[1].name}`, FIELD.width / 2, 202, 27, PALETTE.accent, 'center', 700);
  const result = fox > owl ? 'The Solar Foxes take it!' : fox < owl ? 'The Midnight Owls take it.' : 'Honours even.';
  text(ctx, result, FIELD.width / 2, 236, 19, PALETTE.muted);

  const scorers = state.players.filter((p) => p.goals > 0);
  const scorerLine = scorers.length > 0
    ? scorers.map((p) => `${p.name} ${p.goals > 1 ? `×${p.goals}` : ''} (${TEAMS[p.team].short})`).join('   ·   ')
    : 'No goals — the keepers ruled the night.';
  text(ctx, scorerLine, FIELD.width / 2, 272, 16, PALETTE.text);

  const possTotal = Math.max(state.stats.possession[0] + state.stats.possession[1], 0.001);
  const rows = [
    ['Shots', state.stats.shots[0], state.stats.shots[1]],
    ['Passes', state.stats.passes[0], state.stats.passes[1]],
    ['Tackles won', state.stats.tackles[0], state.stats.tackles[1]],
    ['Saves', state.stats.saves[0], state.stats.saves[1]],
    ['Possession', `${Math.round((state.stats.possession[0] / possTotal) * 100)}%`, `${Math.round((state.stats.possession[1] / possTotal) * 100)}%`],
  ];
  text(ctx, TEAMS[0].short, 520, 316, 17, PALETTE.accent, 'center', 700);
  text(ctx, TEAMS[1].short, 760, 316, 17, '#7ef0e0', 'center', 700);
  for (let i = 0; i < rows.length; i += 1) {
    const y = 350 + i * 34;
    text(ctx, rows[i][0], FIELD.width / 2, y, 16, PALETTE.muted);
    text(ctx, String(rows[i][1]), 520, y, 18, PALETTE.text, 'center', 700);
    text(ctx, String(rows[i][2]), 760, y, 18, PALETTE.text, 'center', 700);
  }
  text(ctx, `Match clock ${formatClock(state.clockMin)} · ${state.difficulty.label}`, FIELD.width / 2, 540, 15, PALETTE.muted);
  text(ctx, 'Press Enter for a rematch · Esc for the title', FIELD.width / 2, 592, 18, PALETTE.accent, 'center', 700);
}
