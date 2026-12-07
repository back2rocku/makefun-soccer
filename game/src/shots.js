// The screenshot scenes behind ?shot=title|attack|goal|fulltime. Each one stages the real
// match — hand-placed attacking shapes, a struck shot that beats the keeper, a whole match
// played out by an autopilot — so every frame is what the game really looks like, and the
// same seed always gives the same frame.
import { PITCH, PITCH_CX, PITCH_CY, STEP, TEAM_FOX, TEAM_OWL } from './config.js';
import { giveBall, placeBall } from './ball.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { PHASE_FULLTIME, PHASE_GOAL } from './world.js';
import { nearestOpponent } from './ai.js';

const IDLE = { moveX: 0, moveY: 0, sprint: false, pass: false, through: false, tackle: false, switchPlayer: false, shootHeld: false, shootReleased: false, aimX: 0, aimY: 0, hasAim: false };

function place(state, team, slot, x, y) {
  const player = state.players[team * 6 + slot];
  player.x = x;
  player.y = y;
  player.vx = 0;
  player.vy = 0;
  return player;
}

/**
 * A simple autopilot for the human's Foxes: dribble at goal, pass under pressure, shoot in
 * range, chase and tackle when defending. It plays the attract mode and the full-time scene.
 */
export function createAutopilot() {
  let chargeSteps = 0;
  let passCount = 0;
  return function autopilotInput(state) {
    const me = state.players[state.controlled];
    const ball = state.ball;
    const goalX = state.attackDirs[TEAM_FOX] > 0 ? PITCH.x + PITCH.width : PITCH.x;
    const input = { ...IDLE, aimX: goalX, aimY: PITCH_CY - 40, hasAim: true };
    const steer = (tx, ty, sprint) => {
      const dx = tx - me.x;
      const dy = ty - me.y;
      const len = Math.hypot(dx, dy) || 1;
      input.moveX = dx / len;
      input.moveY = dy / len;
      input.sprint = sprint;
    };
    if (ball.owner === me.index) {
      const pressure = nearestOpponent(state, me).dist;
      const toGoal = Math.hypot(goalX - me.x, PITCH_CY - me.y);
      if (toGoal < 340 && Math.abs(me.y - PITCH_CY) < 190) {
        // Aim for the corner away from the keeper, like a human placing the shot.
        const keeper = state.players.find((p) => p.team === TEAM_OWL && p.role === 'GK');
        input.aimY = keeper && keeper.y < PITCH_CY ? PITCH_CY + 54 : PITCH_CY - 54;
        chargeSteps += 1;
        input.shootHeld = chargeSteps < 26;
        input.shootReleased = chargeSteps === 26;
        if (chargeSteps >= 26) chargeSteps = 0;
        steer(goalX, PITCH_CY, false);
      } else if (pressure < 80) {
        passCount += 1;
        if (passCount % 3 === 0) input.through = true;
        else input.pass = true;
        chargeSteps = 0;
        steer(goalX, PITCH_CY, false);
      } else {
        chargeSteps = 0;
        // Dribble at goal, bending away from the nearest Owl.
        const marker = nearestOpponent(state, me).player;
        let ty = PITCH_CY + (me.y < PITCH_CY ? 60 : -60);
        if (marker && pressure < 150) ty = Math.min(PITCH.y + PITCH.height - 40, Math.max(PITCH.y + 40, me.y + (me.y < marker.y ? -130 : 130)));
        steer(goalX, ty, pressure > 120);
      }
    } else if (ball.owner >= 0 && state.players[ball.owner].team === TEAM_OWL) {
      const carrier = state.players[ball.owner];
      steer(carrier.x, carrier.y, true);
      input.tackle = Math.hypot(carrier.x - me.x, carrier.y - me.y) < 52;
    } else {
      steer(ball.x, ball.y, true);
    }
    return input;
  };
}

/** The cover scene: a Foxes attack at 2–1, the striker shaping to shoot, the move in full flow. */
function stageAttack(world) {
  const state = world.state;
  world.reset('pro');
  state.score = [2, 1];
  state.clockMin = 38.4;
  state.stats.passes = [31, 24];
  state.stats.shots = [6, 4];
  state.stats.possession = [52, 41];
  state.phase = 'play';
  const cy = PITCH_CY;
  // Foxes (team 0) attacking right.
  place(state, 0, 0, PITCH.x + 26, cy);
  place(state, 0, 1, PITCH.x + 250, cy - 150);
  place(state, 0, 2, PITCH.x + 270, cy + 140);
  place(state, 0, 3, PITCH.x + 560, cy + 30);
  place(state, 0, 4, PITCH.x + 820, cy - 190);
  const striker = place(state, 0, 5, PITCH.x + 800, cy + 46);
  // Owls (team 1) defending the right goal.
  place(state, 1, 0, PITCH.x + PITCH.width - 24, cy - 10);
  place(state, 1, 1, PITCH.x + 965, cy - 95);
  place(state, 1, 2, PITCH.x + 975, cy + 115);
  place(state, 1, 3, PITCH.x + 700, cy - 115);
  place(state, 1, 4, PITCH.x + 630, cy + 160);
  place(state, 1, 5, PITCH.x + 430, cy - 20);
  giveBall(state.ball, striker);
  state.controlled = striker.index;
  striker.faceX = 1;
  striker.faceY = -0.2;
  // A few live steps: the defence steps up, the aim guide and pass hint settle, power builds.
  const goalX = PITCH.x + PITCH.width;
  for (let i = 0; i < 20; i += 1) {
    world.step(STEP, { ...IDLE, moveX: 0.55, moveY: -0.18, sprint: false, shootHeld: i > 3, aimX: goalX, aimY: cy - 52, hasAim: true });
  }
  state.bannerT = 0;
  return { screen: SCREEN_PLAY };
}

/** The goal scene: the shot is struck, beats the keeper, and the crowd goes up. */
function stageGoal(world, effects) {
  const state = world.state;
  stageAttack(world);
  const cy = PITCH_CY;
  const goalX = PITCH.x + PITCH.width;
  // The striker is in behind the defence, the keeper caught on the wrong side of his goal.
  const striker = place(state, 0, 5, goalX - 132, cy + 30);
  place(state, 1, 0, goalX - 22, cy + 64);
  place(state, 1, 1, goalX - 120, cy - 150);
  place(state, 1, 2, goalX - 105, cy + 150);
  giveBall(state.ball, striker);
  state.controlled = striker.index;
  striker.faceX = 1;
  striker.faceY = -0.3;
  state.charge = 0.5;
  state.charging = true;
  world.step(STEP, { ...IDLE, shootReleased: true, aimX: goalX, aimY: cy - 60, hasAim: true });
  for (let i = 0; i < 300 && state.phase !== PHASE_GOAL; i += 1) {
    world.step(STEP, IDLE);
  }
  effects.burstGoal(TEAM_FOX, state.ball);
  for (let i = 0; i < 26; i += 1) {
    world.step(STEP, IDLE);
    effects.update(STEP);
  }
  return { screen: SCREEN_PLAY };
}

/** The full-time scene: a whole match played out by the autopilot against the Amateur Owls. */
function stageFullTime(world) {
  const state = world.state;
  world.reset('amateur');
  const autopilot = createAutopilot();
  for (let i = 0; i < 60 * 400 && state.phase !== PHASE_FULLTIME; i += 1) {
    world.step(STEP, autopilot(state));
  }
  return { screen: SCREEN_OVER };
}

/**
 * Set `world` to the named scene (title, attack, goal or fulltime; anything else is the
 * title) and return the screen to draw over it.
 */
export function stageShot(name, world, effects) {
  if (name === 'attack') return stageAttack(world);
  if (name === 'goal') return stageGoal(world, effects);
  if (name === 'fulltime') return stageFullTime(world);
  world.reset('pro');
  const autopilot = createAutopilot();
  for (let i = 0; i < 60 * 14; i += 1) world.step(STEP, autopilot(world.state));
  return { screen: SCREEN_TITLE };
}
