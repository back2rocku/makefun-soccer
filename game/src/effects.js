// Celebration and atmosphere: confetti over the pitch, a crowd in both stands that bounces
// when a goal goes in, and the flash that follows the ball over the line. Effects read the
// match's events; they never touch its rules.
import { FIELD, PITCH, PITCH_CY } from './config.js';

const CONFETTI_COLORS = ['#ffb347', '#ff7a1a', '#7ef0e0', '#5b3df0', '#ffffff', '#ffd23f'];
const CROWD_COLORS = ['#d9e6f5', '#ffb347', '#7ef0e0', '#ff8fa3', '#9db8dd', '#f4f8ff', '#ffd23f'];

function buildCrowd(random) {
  const dots = [];
  const stands = [
    { y0: 10, y1: 92 },
    { y0: 656, y1: 710 },
  ];
  for (const stand of stands) {
    for (let y = stand.y0; y < stand.y1; y += 13) {
      for (let x = 14; x < FIELD.width - 10; x += 15) {
        dots.push({
          x: x + (random() * 6 - 3),
          y: y + (random() * 4 - 2),
          phase: random() * Math.PI * 2,
          color: CROWD_COLORS[Math.floor(random() * CROWD_COLORS.length) % CROWD_COLORS.length],
        });
      }
    }
  }
  return dots;
}

export function createEffects(random) {
  const confetti = [];
  const effects = {
    time: 0,
    crowdEnergy: 0.12,
    goalFlash: 0,
    crowd: buildCrowd(random),
    confetti,

    /** A goal: confetti from the goal mouth, the crowd on its feet, a flash over the pitch. */
    burstGoal(team, ball) {
      effects.crowdEnergy = 1;
      effects.goalFlash = 1;
      const colors = team === 0 ? ['#ffb347', '#ff7a1a', '#ffffff', '#ffd23f'] : ['#7ef0e0', '#5b3df0', '#ffffff', '#ff5d8f'];
      for (let i = 0; i < 130; i += 1) {
        confetti.push({
          x: ball.x,
          y: PITCH_CY + (random() * 160 - 80),
          vx: (random() * 2 - 1) * 240,
          vy: -(120 + random() * 260),
          size: 4 + random() * 5,
          rot: random() * Math.PI,
          spin: (random() * 2 - 1) * 9,
          life: 1.6 + random() * 1.6,
          color: colors[Math.floor(random() * colors.length) % colors.length],
        });
      }
    },

    /** A save or a post: the crowd gasps, a smaller stir. */
    stirCrowd(amount) {
      effects.crowdEnergy = Math.min(1, effects.crowdEnergy + amount);
    },

    update(dt) {
      effects.time += dt;
      effects.crowdEnergy = Math.max(0.12, effects.crowdEnergy - dt * 0.22);
      effects.goalFlash = Math.max(0, effects.goalFlash - dt * 1.8);
      for (let i = confetti.length - 1; i >= 0; i -= 1) {
        const piece = confetti[i];
        piece.life -= dt;
        if (piece.life <= 0) {
          confetti.splice(i, 1);
          continue;
        }
        piece.vy += 300 * dt;
        piece.vx *= 1 - 0.7 * dt;
        piece.x += piece.vx * dt;
        piece.y += piece.vy * dt;
        piece.rot += piece.spin * dt;
        if (piece.y > PITCH.y + PITCH.height + 30) piece.life = Math.min(piece.life, 0.2);
      }
    },
  };
  return effects;
}
