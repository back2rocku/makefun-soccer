// The brains: what every player the human is not steering decides to do. A decision is an
// intent — run to a point, and maybe pass, shoot or tackle — which the world then carries out
// under the same rules as the human's inputs. Passing, pressing and runs into space live here.
import { GOAL, PITCH, PITCH_CY, PLAYER } from './config.js';
import { ROLE_CM, ROLE_GK, ROLE_ST, ROLE_WM, attackingGoal, defendingGoal, homePosition } from './teams.js';

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** The nearest opponent of `player`, and how far away they are. */
export function nearestOpponent(state, player) {
  let best = null;
  let bestDist = Infinity;
  for (const other of state.players) {
    if (other.team === player.team) continue;
    const d = dist(player, other);
    if (d < bestDist) {
      bestDist = d;
      best = other;
    }
  }
  return { player: best, dist: bestDist };
}

/** How much room a player has: distance to the nearest opponent, capped. */
export function openness(state, player) {
  return Math.min(nearestOpponent(state, player).dist, 220);
}

/** How close the nearest opponent stands to the passing lane from `from` to `to`. */
function laneClearance(state, from, to, team) {
  let worst = Infinity;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lenSq = dx * dx + dy * dy || 1;
  for (const other of state.players) {
    if (other.team === team) continue;
    const t = clamp(((other.x - from.x) * dx + (other.y - from.y) * dy) / lenSq, 0, 1);
    const px = from.x + dx * t;
    const py = from.y + dy * t;
    worst = Math.min(worst, Math.hypot(other.x - px, other.y - py));
  }
  return worst;
}

/**
 * The best teammate to pass to: open, forward, with a clear lane, and not so far that the
 * ball dies on the way. A through pass favours runners who can take it in stride upfield.
 */
export function choosePassTarget(state, player, through) {
  const attackDir = state.attackDirs[player.team];
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== player.team || mate.index === player.index) continue;
    if (mate.role === ROLE_GK && !through) continue;
    const d = dist(player, mate);
    if (d < 40) continue;
    const forward = (mate.x - player.x) * attackDir;
    const lane = laneClearance(state, player, mate, player.team);
    let score = openness(state, mate) * 0.55 + forward * 0.4 - d * 0.16;
    if (lane < 26) score -= (26 - lane) * 3.2;
    if (through) score += forward * 0.5 + (mate.role === ROLE_ST || mate.role === ROLE_WM ? 40 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Where a shot should go: the corner farthest from the keeper, with skill-based error. */
export function chooseShotAim(state, player, skill, random) {
  const goal = attackingGoal(state.attackDirs[player.team]);
  const keeper = state.players.find((p) => p.team !== player.team && p.role === ROLE_GK);
  const farSide = keeper && keeper.y < PITCH_CY ? 1 : -1;
  const aimY = PITCH_CY + farSide * (GOAL.mouth / 2 - 16);
  const error = (1 - skill) * 46;
  return { x: goal.x, y: aimY + (random() * 2 - 1) * error };
}

/** The home spot shifted with the ball, so the whole team slides as one block. */
function shiftedHome(state, player) {
  const home = homePosition(state.attackDirs[player.team], player.slot);
  const ballShiftX = (state.ball.x - (PITCH.x + PITCH.width / 2)) * 0.16;
  const ballShiftY = (state.ball.y - PITCH_CY) * 0.12;
  const attacking = state.ball.owner >= 0 && state.players[state.ball.owner].team === player.team;
  const push = attacking ? state.attackDirs[player.team] * 46 : 0;
  return {
    x: clamp(home.x + ballShiftX + push, PITCH.x + 16, PITCH.x + PITCH.width - 16),
    y: clamp(home.y + ballShiftY, PITCH.y + 16, PITCH.y + PITCH.height - 16),
  };
}

/** Off the ball while our team attacks: hold shape, offer a lane, or run in behind. */
function decideSupport(state, player) {
  const home = shiftedHome(state, player);
  const ball = state.ball;
  const attackDir = state.attackDirs[player.team];
  if (player.role === ROLE_ST || player.role === ROLE_WM) {
    // Runners attack the far side and the space behind the last defender.
    const goal = attackingGoal(attackDir);
    const farY = ball.y < PITCH_CY ? PITCH_CY + 120 : PITCH_CY - 120;
    const runX = clamp(goal.x - attackDir * 150, PITCH.x + 30, PITCH.x + PITCH.width - 30);
    if (Math.abs(ball.x - player.x) < 420) return { tx: runX, ty: player.role === ROLE_ST ? PITCH_CY + (player.y < PITCH_CY ? -60 : 60) : farY, speedFrac: 0.92, sprint: player.stamina > 0.35 };
  }
  if (player.role === ROLE_CM) {
    // The playmaker drifts away from the nearest marker to stay passable.
    const marker = nearestOpponent(state, player).player;
    if (marker && dist(player, marker) < 70) {
      const away = player.y < marker.y ? -1 : 1;
      return { tx: home.x, ty: clamp(player.y + away * 90, PITCH.y + 30, PITCH.y + PITCH.height - 30), speedFrac: 0.8, sprint: false };
    }
  }
  return { tx: home.x, ty: home.y, speedFrac: 0.72, sprint: false };
}

/** Off the ball while defending: the nearest presses, the next contains goal-side, the rest cover. */
function decideDefender(state, player) {
  const ball = state.ball;
  const carrier = ball.owner >= 0 ? state.players[ball.owner] : null;
  const home = shiftedHome(state, player);
  if (!carrier) return { tx: home.x, ty: home.y, speedFrac: 0.7, sprint: false };

  const defenders = state.players
    .filter((p) => p.team === player.team && p.role !== ROLE_GK)
    .sort((a, b) => dist(a, carrier) - dist(b, carrier));
  const rank = defenders.findIndex((p) => p.index === player.index);
  const ownGoal = defendingGoal(state.attackDirs[player.team]);

  if (rank === 0) {
    const d = dist(player, carrier);
    const intent = { tx: carrier.x + carrier.vx * 0.12, ty: carrier.y + carrier.vy * 0.12, speedFrac: 1, sprint: player.stamina > 0.2 };
    if (d < PLAYER.tackleRange + 8 && player.tackleCooldown <= 0) intent.action = 'tackle';
    return intent;
  }
  if (rank === 1) {
    // Contain: stand between the carrier and our goal, close enough to step in.
    const gx = ownGoal.x - carrier.x;
    const gy = ownGoal.y - carrier.y;
    const len = Math.hypot(gx, gy) || 1;
    return { tx: carrier.x + (gx / len) * 64, ty: carrier.y + (gy / len) * 64, speedFrac: 0.9, sprint: false };
  }
  // Cover: goal-side of the nearest attacker in our half, else the shifted home spot.
  let mark = null;
  let markDist = Infinity;
  for (const other of state.players) {
    if (other.team === player.team || other.role === ROLE_GK) continue;
    const d = dist(player, other);
    if (d < markDist) {
      markDist = d;
      mark = other;
    }
  }
  if (mark && markDist < 260) {
    const gx = ownGoal.x - mark.x;
    const gy = ownGoal.y - mark.y;
    const len = Math.hypot(gx, gy) || 1;
    return { tx: mark.x + (gx / len) * 30, ty: mark.y + (gy / len) * 30, speedFrac: 0.78, sprint: false };
  }
  return { tx: home.x, ty: home.y, speedFrac: 0.7, sprint: false };
}

/** With the ball: shape a move — dribble into space, pass under pressure, shoot in range. */
function decideCarrier(state, player, skill, random, decisionTick) {
  const goal = attackingGoal(state.attackDirs[player.team]);
  const pressure = nearestOpponent(state, player).dist;
  const toGoal = dist(player, goal);
  const angle = Math.abs(player.y - PITCH_CY) / (PITCH.height / 2);

  if (decisionTick) {
    if (toGoal < 330 && angle < 0.85 && (pressure > 34 || toGoal < 190)) {
      const aim = chooseShotAim(state, player, skill, random);
      return { tx: goal.x, ty: goal.y, speedFrac: 0.9, sprint: false, action: 'shoot', aimX: aim.x, aimY: aim.y, power: clamp(1 - toGoal / 620, 0.45, 0.92) };
    }
    if (pressure < 62 || (pressure < 95 && random() < 0.4)) {
      const through = random() < 0.3;
      const target = choosePassTarget(state, player, through);
      if (target) return { tx: target.x, ty: target.y, speedFrac: 0.6, sprint: false, action: through ? 'through' : 'pass', targetIndex: target.index };
    }
    if (toGoal > 430 && random() < 0.25) {
      const target = choosePassTarget(state, player, false);
      if (target) return { tx: target.x, ty: target.y, speedFrac: 0.6, sprint: false, action: 'pass', targetIndex: target.index };
    }
  }

  // Dribble: head for goal, bending away from the nearest defender; sprint in open field.
  const marker = nearestOpponent(state, player).player;
  let tx = goal.x;
  let ty = goal.y + (player.y < PITCH_CY ? 40 : -40);
  if (marker && pressure < 120) {
    const bend = player.y < marker.y ? -1 : 1;
    ty = clamp(player.y + bend * 130, PITCH.y + 40, PITCH.y + PITCH.height - 40);
    tx = player.x + state.attackDirs[player.team] * 160;
  }
  return { tx, ty, speedFrac: 1, sprint: pressure > 110 && player.stamina > 0.3 };
}

/** The keeper: guard the angle, rush loose balls in the box, and distribute after a catch. */
function decideGoalkeeper(state, player, decisionTick) {
  const ball = state.ball;
  const ownGoal = defendingGoal(state.attackDirs[player.team]);
  const lineX = ownGoal.x + (ownGoal.x === PITCH.x ? 20 : -20);

  if (ball.owner === player.index) {
    if (decisionTick) {
      const target = choosePassTarget(state, player, false);
      if (target) return { tx: target.x, ty: target.y, speedFrac: 0.4, sprint: false, action: 'pass', targetIndex: target.index };
    }
    return { tx: lineX, ty: PITCH_CY, speedFrac: 0.5, sprint: false };
  }

  const ballInBox = Math.abs(ball.x - ownGoal.x) < 190 && Math.abs(ball.y - PITCH_CY) < 190;
  if (ball.owner < 0 && ballInBox && dist(player, ball) < 200) {
    return { tx: ball.x, ty: ball.y, speedFrac: 1, sprint: true };
  }

  const guardY = clamp(PITCH_CY + (ball.y - PITCH_CY) * 0.72, PITCH_CY - GOAL.mouth / 2 - 26, PITCH_CY + GOAL.mouth / 2 + 26);
  const comeOut = ball.owner >= 0 && state.players[ball.owner].team !== player.team && Math.abs(ball.x - ownGoal.x) < 260 ? 26 : 0;
  const guardX = lineX + (ownGoal.x === PITCH.x ? comeOut : -comeOut);
  const intent = { tx: guardX, ty: guardY, speedFrac: 1, sprint: false };
  // A shot flying at the goal: dive toward where it will cross.
  if (ball.owner < 0 && Math.abs(ball.vx) > 200 && Math.sign(ball.vx) === Math.sign(ownGoal.x - ball.x)) {
    const t = Math.abs(ownGoal.x - ball.x) / Math.max(Math.abs(ball.vx), 1);
    if (t < 0.55) {
      intent.ty = clamp(ball.y + ball.vy * t, PITCH_CY - GOAL.mouth / 2 - 30, PITCH_CY + GOAL.mouth / 2 + 30);
      intent.dive = true;
    }
  }
  return intent;
}

/**
 * Decide one AI player's intent for this step. `decisionTick` is true on the player's reaction
 * beat, the only moments a pass or shot is chosen; movement is decided every step.
 */
export function decideIntent(state, player, skill, random, decisionTick) {
  const ball = state.ball;
  if (player.role === ROLE_GK) return decideGoalkeeper(state, player, decisionTick);
  if (ball.owner === player.index) return decideCarrier(state, player, skill, random, decisionTick);
  if (ball.owner < 0) {
    // Loose ball: the intended receiver and each side's nearest player chase it down.
    if (ball.passTarget === player.index) {
      return { tx: ball.x + ball.vx * 0.18, ty: ball.y + ball.vy * 0.18, speedFrac: 1, sprint: player.stamina > 0.25 };
    }
    const chasers = state.players
      .filter((p) => p.team === player.team && p.role !== ROLE_GK)
      .sort((a, b) => dist(a, ball) - dist(b, ball));
    if (chasers[0] && chasers[0].index === player.index) {
      return { tx: ball.x + ball.vx * 0.15, ty: ball.y + ball.vy * 0.15, speedFrac: 1, sprint: player.stamina > 0.2 };
    }
    const home = shiftedHome(state, player);
    return { tx: home.x, ty: home.y, speedFrac: 0.75, sprint: false };
  }
  const carrierTeam = state.players[ball.owner].team;
  return carrierTeam === player.team ? decideSupport(state, player) : decideDefender(state, player);
}
