// The ball: how it is kicked, dribbled and how it rolls, rises and bounces. The world decides
// what a goal or a ball out of play means; this file only moves the ball and reports crossings.
import { BALL, GOAL, PITCH, PITCH_CY } from './config.js';

export const BALL_GOAL_LEFT = 'goal-left';
export const BALL_GOAL_RIGHT = 'goal-right';
export const BALL_OUT_SIDE = 'out-side';
export const BALL_OUT_END = 'out-end';
export const BALL_POST = 'post';

const POSTS = [
  { x: PITCH.x, y: PITCH_CY - GOAL.mouth / 2 },
  { x: PITCH.x, y: PITCH_CY + GOAL.mouth / 2 },
  { x: PITCH.x + PITCH.width, y: PITCH_CY - GOAL.mouth / 2 },
  { x: PITCH.x + PITCH.width, y: PITCH_CY + GOAL.mouth / 2 },
];

export function createBall() {
  return {
    x: PITCH.x + PITCH.width / 2,
    y: PITCH_CY,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    owner: -1,
    lastTouch: -1,
    shotBy: -1,
    passTarget: -1,
    looseT: 0,
    spin: 0,
  };
}

/** Put the ball down at a spot, still, with nobody holding it. */
export function placeBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.owner = -1;
  ball.shotBy = -1;
  ball.passTarget = -1;
  ball.looseT = 0;
}

/** Give the ball to a player: it now dribbles at their feet. */
export function giveBall(ball, player) {
  ball.owner = player.index;
  ball.lastTouch = player.team;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.shotBy = -1;
  ball.passTarget = -1;
  ball.looseT = 0;
  ball.x = player.x + player.faceX * BALL.dribbleAhead;
  ball.y = player.y + player.faceY * BALL.dribbleAhead;
}

/**
 * Kick the ball loose toward (dirX, dirY) at `speed`, with `lift` of upward z velocity so a
 * struck shot rises off the turf. `kicker` is the player who struck it.
 */
export function kickBall(ball, dirX, dirY, speed, lift, kicker) {
  const len = Math.hypot(dirX, dirY) || 1;
  ball.vx = (dirX / len) * speed;
  ball.vy = (dirY / len) * speed;
  ball.vz = lift;
  ball.z = Math.max(ball.z, 0);
  ball.owner = -1;
  ball.lastTouch = kicker.team;
  ball.shotBy = -1;
  ball.passTarget = -1;
  ball.looseT = 0;
}

/** How fast the ball is travelling across the turf. */
export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

/** Keep the ball at the carrier's feet, pushed further ahead while sprinting. */
export function dribbleBall(ball, player, sprinting) {
  const ahead = sprinting ? BALL.sprintAhead : BALL.dribbleAhead;
  ball.x = player.x + player.faceX * ahead;
  ball.y = player.y + player.faceY * ahead;
  ball.vx = player.vx;
  ball.vy = player.vy;
  ball.z = 0;
  ball.vz = 0;
  ball.spin += Math.hypot(player.vx, player.vy) * 0.004;
}

function inMouth(y) {
  return y > PITCH_CY - GOAL.mouth / 2 && y < PITCH_CY + GOAL.mouth / 2;
}

/** Bounce the ball off a post circle; returns true when it struck one. */
function bounceOffPosts(ball) {
  for (const post of POSTS) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const dist = Math.hypot(dx, dy);
    const minDist = BALL.radius + GOAL.postRadius;
    if (dist > 0 && dist < minDist) {
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x = post.x + nx * minDist;
      ball.y = post.y + ny * minDist;
      const dot = ball.vx * nx + ball.vy * ny;
      ball.vx = (ball.vx - 2 * dot * nx) * 0.72;
      ball.vy = (ball.vy - 2 * dot * ny) * 0.72;
      return true;
    }
  }
  return false;
}

/**
 * Advance a loose ball one step: roll with friction, rise and fall under gravity, bounce off
 * the posts, and settle in the net after a goal. Returns a BALL_* crossing code or null.
 */
export function stepBall(ball, dt) {
  if (ball.owner >= 0) return null;
  ball.looseT += dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.spin += ballSpeed(ball) * dt * 0.06;

  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = ball.vz < -120 ? -ball.vz * 0.38 : 0;
      ball.vx *= 0.82;
      ball.vy *= 0.82;
    }
  } else {
    const keep = BALL.friction ** dt;
    ball.vx *= keep;
    ball.vy *= keep;
    if (ballSpeed(ball) < 6) {
      ball.vx = 0;
      ball.vy = 0;
    }
  }

  if (bounceOffPosts(ball)) return BALL_POST;

  const leftLine = PITCH.x;
  const rightLine = PITCH.x + PITCH.width;
  const topLine = PITCH.y;
  const bottomLine = PITCH.y + PITCH.height;

  // Inside a net: the ball has crossed under the bar for a goal and now dies against the netting.
  // A ball crossing at or over bar height sails over instead and falls to the out-of-play check.
  if (ball.x < leftLine && inMouth(ball.y) && ball.z < GOAL.barZ) {
    ball.x = Math.max(ball.x, leftLine - GOAL.depth + BALL.radius);
    ball.vx *= 0.2;
    ball.vy *= 0.2;
    return BALL_GOAL_LEFT;
  }
  if (ball.x > rightLine && inMouth(ball.y) && ball.z < GOAL.barZ) {
    ball.x = Math.min(ball.x, rightLine + GOAL.depth - BALL.radius);
    ball.vx *= 0.2;
    ball.vy *= 0.2;
    return BALL_GOAL_RIGHT;
  }
  if (ball.x < leftLine - BALL.radius || ball.x > rightLine + BALL.radius) return BALL_OUT_END;
  if (ball.y < topLine - BALL.radius || ball.y > bottomLine + BALL.radius) return BALL_OUT_SIDE;
  return null;
}

/** True when the ball is over the bar height at the goal line, so a shot sails over. */
export function overBar(ball) {
  return ball.z >= GOAL.barZ;
}
