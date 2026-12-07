// Drawing only: match state in, pixels out. The striped pitch with its marked areas, both
// goals and nets, readable kits with shirt numbers, a ball that rises off its shadow, the
// scoreboard and clock, the aim guide and the power and stamina bars. The 1280x720 playfield
// is scaled to fit the window and centred.
import { BALL, FIELD, FONT, GOAL, PALETTE, PITCH, PITCH_CX, PITCH_CY, PLAYER, TEAMS, TOUCH_BUTTONS } from './config.js';
import { formatClock, PHASE_FULLTIME, PHASE_GOAL } from './world.js';
import { ROLE_GK } from './teams.js';
import { drawFullTimeScreen, drawPauseScreen, drawTitleScreen } from './screens.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function text(ctx, value, x, y, size, color, align = 'center', weight = 400) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }

  function toLogical(clientX, clientY) {
    const ratio = window.devicePixelRatio || 1;
    return {
      x: (clientX * ratio - view.x) / view.scale,
      y: (clientY * ratio - view.y) / view.scale,
    };
  }

  function drawStands(effects) {
    ctx.fillStyle = PALETTE.standDark;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.standLight;
    ctx.fillRect(0, 96, FIELD.width, 10);
    ctx.fillRect(0, 644, FIELD.width, 10);
    const bounce = effects.crowdEnergy;
    for (const dot of effects.crowd) {
      const jump = Math.abs(Math.sin(effects.time * (2 + bounce * 7) + dot.phase)) * (2 + bounce * 7);
      ctx.fillStyle = dot.color;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - jump, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    const stripes = 10;
    const stripeW = PITCH.width / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH_CX, PITCH.y);
    ctx.lineTo(PITCH_CX, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Boxes, penalty spots and corner arcs at both ends.
    for (const side of [0, 1]) {
      const lineX = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(lineX, lineX + dir * 128), PITCH_CY - 158, 128, 316);
      ctx.strokeRect(Math.min(lineX, lineX + dir * 52), PITCH_CY - 92, 52, 184);
      ctx.beginPath();
      ctx.arc(lineX + dir * 92, PITCH_CY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(lineX + dir * 92, PITCH_CY, 62, dir > 0 ? -0.93 : Math.PI - 0.93, dir > 0 ? 0.93 : Math.PI + 0.93);
      ctx.stroke();
    }
    // Corner arcs: a quarter circle inside each corner of the pitch.
    const corners = [
      { cx: PITCH.x, cy: PITCH.y, start: 0 },
      { cx: PITCH.x + PITCH.width, cy: PITCH.y, start: Math.PI / 2 },
      { cx: PITCH.x + PITCH.width, cy: PITCH.y + PITCH.height, start: Math.PI },
      { cx: PITCH.x, cy: PITCH.y + PITCH.height, start: Math.PI * 1.5 },
    ];
    for (const corner of corners) {
      ctx.beginPath();
      ctx.arc(corner.cx, corner.cy, 12, corner.start, corner.start + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawGoal(lineX, dir) {
    const top = PITCH_CY - GOAL.mouth / 2;
    const netX = dir > 0 ? lineX : lineX - GOAL.depth;
    ctx.fillStyle = 'rgba(10,20,36,0.35)';
    ctx.fillRect(netX, top, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = PALETTE.net;
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(netX + (GOAL.depth / 4) * i, top);
      ctx.lineTo(netX + (GOAL.depth / 4) * i, top + GOAL.mouth);
      ctx.stroke();
    }
    for (let i = 1; i < 8; i += 1) {
      ctx.beginPath();
      ctx.moveTo(netX, top + (GOAL.mouth / 8) * i);
      ctx.lineTo(netX + GOAL.depth, top + (GOAL.mouth / 8) * i);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(netX, top, GOAL.depth, GOAL.mouth);
    ctx.fillStyle = '#ffffff';
    for (const postY of [top, top + GOAL.mouth]) {
      ctx.beginPath();
      ctx.arc(lineX, postY, GOAL.postRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawAimGuide(state, aim) {
    if (state.ball.owner !== state.controlled || !aim || !aim.seen) return;
    const me = state.players[state.controlled];
    ctx.strokeStyle = PALETTE.aim;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(me.x, me.y);
    ctx.lineTo(aim.x, aim.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, 9, 0, Math.PI * 2);
    ctx.stroke();
    if (state.passHint >= 0) {
      const mate = state.players[state.passHint];
      ctx.strokeStyle = PALETTE.good;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(mate.x, mate.y, PLAYER.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawPlayer(state, player, effects) {
    const team = TEAMS[player.team];
    const shirt = player.role === ROLE_GK ? team.gkShirt : team.shirt;
    const isControlled = player.index === state.controlled && player.team === 0;
    const hasBall = state.ball.owner === player.index;
    const celebrating = state.phase === PHASE_GOAL && player.index === state.lastScorer;
    const hop = celebrating ? Math.abs(Math.sin(effects.time * 9)) * 8 : 0;
    const y = player.y - hop;

    // Shadow, then the controlled player's ring and marker.
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 9, PLAYER.radius + 2, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isControlled) {
      const pulse = 3 + Math.sin(effects.time * 6) * 1.6;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(player.x - 7, y - PLAYER.radius - 16);
      ctx.lineTo(player.x + 7, y - PLAYER.radius - 16);
      ctx.lineTo(player.x, y - PLAYER.radius - 7);
      ctx.closePath();
      ctx.fill();
    } else if (hasBall) {
      ctx.strokeStyle = 'rgba(255,228,94,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Body: stretched along a lunge or a dive, a plain disc otherwise.
    const stretch = player.lungeT > 0 ? 1.5 : player.diveT > 0 ? 1.45 : 1;
    const angle = player.lungeT > 0
      ? Math.atan2(player.lungeY, player.lungeX)
      : player.diveT > 0
        ? Math.sign(player.diveY - player.y || 1) * Math.PI / 2
        : Math.atan2(player.faceY, player.faceX);
    ctx.save();
    ctx.translate(player.x, y);
    ctx.rotate(angle);
    ctx.scale(stretch, 1 / Math.sqrt(stretch));
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.arc(0, 0, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team.shorts;
    ctx.beginPath();
    ctx.arc(0, 0, PLAYER.radius, Math.PI * 0.72, Math.PI * 1.28);
    ctx.lineTo(0, 0);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, PLAYER.radius - 1, 0, Math.PI * 2);
    ctx.stroke();
    // Facing tick: the nose of the disc.
    ctx.fillStyle = team.trim;
    ctx.beginPath();
    ctx.arc(PLAYER.radius - 3, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Head and shirt number.
    ctx.fillStyle = team.skin;
    ctx.beginPath();
    ctx.arc(player.x, y, 5.2, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, String(player.number), player.x, y + PLAYER.radius + 12, 11, 'rgba(255,255,255,0.92)', 'center', 700);
    if (hasBall) text(ctx, player.name, player.x, y - PLAYER.radius - 10, 12, '#ffffff', 'center', 700);
  }

  function drawBall(state) {
    const ball = state.ball;
    const lift = ball.z;
    const shadowScale = Math.max(0.45, 1 - lift * 0.008);
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 4, BALL.radius * shadowScale + 2, 4.5 * shadowScale + 1, 0, 0, Math.PI * 2);
    ctx.fill();
    const drawY = ball.y - lift * 0.55;
    const r = BALL.radius * (1 + lift * 0.01);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, drawY, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#20304a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#20304a';
    for (let i = 0; i < 3; i += 1) {
      const a = ball.spin + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(a) * r * 0.55, drawY + Math.sin(a) * r * 0.55, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawConfetti(effects) {
    for (const piece of effects.confetti) {
      ctx.save();
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.rot);
      ctx.globalAlpha = Math.min(1, piece.life);
      ctx.fillStyle = piece.color;
      ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawScoreboard(state) {
    const w = 430;
    const x = (FIELD.width - w) / 2;
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, 14, w, 58, 12);
    ctx.fill();
    ctx.stroke();
    text(ctx, `${TEAMS[0].short}  ${state.score[0]} — ${state.score[1]}  ${TEAMS[1].short}`, FIELD.width / 2 - 62, 52, 27, PALETTE.text, 'center', 800);
    text(ctx, formatClock(state.clockMin), FIELD.width / 2 + 128, 52, 27, PALETTE.accent, 'center', 800);
    text(ctx, state.half === 1 ? '1ST HALF' : '2ND HALF', FIELD.width / 2 + 128, 68, 10, PALETTE.muted, 'center', 700);
    text(ctx, state.difficulty.label.toUpperCase(), x + 16, 66, 10, PALETTE.muted, 'left', 700);

    // The controlled Fox: name and stamina, top-left.
    const me = state.players[state.controlled];
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(14, 14, 196, 58, 12);
    ctx.fill();
    text(ctx, `${me.name} · ${me.number} · ${me.role}`, 28, 38, 15, PALETTE.text, 'left', 700);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(28, 48, 168, 9);
    ctx.fillStyle = me.stamina < 0.25 ? PALETTE.danger : PALETTE.good;
    ctx.fillRect(28, 48, 168 * me.stamina, 9);
    text(ctx, 'STAMINA', 28, 68, 9, PALETTE.muted, 'left', 700);

    // Possession, top-right.
    const total = Math.max(state.stats.possession[0] + state.stats.possession[1], 0.001);
    const foxShare = state.stats.possession[0] / total;
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(FIELD.width - 210, 14, 196, 58, 12);
    ctx.fill();
    text(ctx, 'POSSESSION', FIELD.width - 196, 38, 12, PALETTE.muted, 'left', 700);
    ctx.fillStyle = TEAMS[1].shirt;
    ctx.fillRect(FIELD.width - 196, 46, 168, 10);
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.fillRect(FIELD.width - 196, 46, 168 * foxShare, 10);
    text(ctx, `${Math.round(foxShare * 100)}%`, FIELD.width - 196, 68, 11, PALETTE.text, 'left', 700);
  }

  function drawPowerBar(state) {
    if (!state.charging) return;
    const w = 280;
    const x = (FIELD.width - w) / 2;
    const y = PITCH.y + PITCH.height + 16;
    ctx.fillStyle = 'rgba(8,18,32,0.8)';
    ctx.fillRect(x - 4, y - 4, w + 8, 22);
    const gradient = ctx.createLinearGradient(x, 0, x + w, 0);
    gradient.addColorStop(0, PALETTE.good);
    gradient.addColorStop(0.65, PALETTE.accent);
    gradient.addColorStop(1, PALETTE.danger);
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, w * state.charge, 14);
    text(ctx, state.charge > 0.85 ? 'TOO MUCH LIFT!' : 'SHOT POWER', FIELD.width / 2, y - 10, 12, '#ffffff', 'center', 700);
  }

  function drawBanner(state) {
    if (state.bannerT <= 0 || state.phase === PHASE_FULLTIME) return;
    const big = state.bannerText === 'GOAL!';
    const scale = big ? 1 + Math.max(0, state.bannerT - 2.4) * 0.35 : 1;
    ctx.save();
    ctx.translate(FIELD.width / 2, 300);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(8,18,32,0.72)';
    ctx.beginPath();
    ctx.roundRect(-300, -62, 600, 118, 16);
    ctx.fill();
    text(ctx, state.bannerText, 0, 8, big ? 58 : 42, big ? PALETTE.accent : PALETTE.text, 'center', 800);
    text(ctx, state.bannerSub, 0, 40, 17, PALETTE.muted, 'center', 600);
    ctx.restore();
  }

  function drawTouchControls(touch) {
    if (!touch || !touch.active) return;
    if (touch.joyId !== -1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(touch.joyX, touch.joyY, 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(touch.knobX, touch.knobY, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const button of TOUCH_BUTTONS) {
      const held = touch.buttons.has(button.id);
      ctx.fillStyle = held ? 'rgba(255,179,71,0.85)' : 'rgba(8,18,32,0.55)';
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(button.x, button.y, button.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      text(ctx, button.label, button.x, button.y + 4, 12, held ? '#14213a' : '#ffffff', 'center', 700);
    }
  }

  /** Paint one frame: stands, pitch, goals, players, ball, effects, scoreboard, then the screen. */
  function draw(state, screen, effects, ui) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    drawStands(effects);
    drawPitch();
    drawGoal(PITCH.x, -1);
    drawGoal(PITCH.x + PITCH.width, 1);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawAimGuide(state, ui.aim);

    const sorted = [...state.players].sort((a, b) => a.y - b.y);
    for (const player of sorted) drawPlayer(state, player, effects);
    drawBall(state);
    drawConfetti(effects);
    if (effects.goalFlash > 0) {
      ctx.fillStyle = `rgba(255,240,190,${effects.goalFlash * 0.22})`;
      ctx.fillRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    }

    drawScoreboard(state);
    drawPowerBar(state);
    drawBanner(state);
    if (screen === SCREEN_PLAY) drawTouchControls(ui.touch);
    if (ui.muted) text(ctx, 'MUTED (M)', FIELD.width - 16, FIELD.height - 12, 12, PALETTE.muted, 'right', 700);

    if (screen === SCREEN_TITLE) drawTitleScreen(ctx, ui.selectedDifficulty, ui.bestLine);
    else if (screen === SCREEN_PAUSED) drawPauseScreen(ctx);
    else if (screen === SCREEN_OVER) drawFullTimeScreen(ctx, state);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toLogical };
}
