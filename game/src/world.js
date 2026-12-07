// The match itself: players, ball, clock, phases and rules, with no drawing and no browser in
// it. step() advances one fixed step from the human's input plus every AI intent, and returns
// what happened as bit flags so the caller can play sounds and banners without the world
// knowing about either. A match runs kickoff, two halves, goals, restarts and full time.
import { BALL, CLOCK_RATE, DIFFICULTY, GOAL, MATCH, PITCH, PITCH_CX, PITCH_CY, PLAYER, TEAM_FOX, TEAM_OWL } from './config.js';
import { BALL_GOAL_LEFT, BALL_GOAL_RIGHT, BALL_OUT_END, BALL_OUT_SIDE, BALL_POST, ballSpeed, createBall, dribbleBall, giveBall, kickBall, placeBall, stepBall } from './ball.js';
import { buildTeams, resetFormation, ROLE_GK, ROLE_ST } from './teams.js';
import { choosePassTarget, chooseShotAim, decideIntent, nearestOpponent, openness } from './ai.js';

export const EVENT_GOAL = 1;
export const EVENT_WHISTLE = 2;
export const EVENT_KICK = 4;
export const EVENT_SHOT = 8;
export const EVENT_TACKLE = 16;
export const EVENT_POST = 32;
export const EVENT_SAVE = 64;
export const EVENT_FULLTIME = 128;
export const EVENT_HALFTIME = 256;
export const EVENT_PASS = 512;
export const EVENT_RESTART = 1024;

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_HALFTIME = 'halftime';
export const PHASE_FULLTIME = 'fulltime';
export const PHASE_RESTART = 'restart';

const KICKOFF_SECONDS = 1.3;
const GOAL_SECONDS = 2.9;
const HALFTIME_SECONDS = 2.6;
const RESTART_SECONDS = 0.8;
const CHARGE_SECONDS = 0.75;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The match clock as the scoreboard shows it: 67:24. */
export function formatClock(clockMin) {
  const totalSeconds = Math.floor(clockMin * 60);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function createWorld(random) {
  const players = buildTeams();
  const ball = createBall();
  const state = {
    players,
    ball,
    attackDirs: [1, -1],
    score: [0, 0],
    clockMin: 0,
    half: 1,
    phase: PHASE_KICKOFF,
    phaseT: KICKOFF_SECONDS,
    kickoffTeam: TEAM_FOX,
    controlled: 5,
    switchCooldown: 0,
    graceT: 0,
    charge: 0,
    charging: false,
    passHint: -1,
    difficultyKey: 'pro',
    difficulty: DIFFICULTY.pro,
    bannerText: '',
    bannerSub: '',
    bannerT: 0,
    lastScorer: -1,
    restartKind: '',
    restartTaker: -1,
    stats: {
      shots: [0, 0],
      passes: [0, 0],
      tackles: [0, 0],
      saves: [0, 0],
      possession: [0, 0],
    },
  };

  function setBanner(text, sub, seconds) {
    state.bannerText = text;
    state.bannerSub = sub;
    state.bannerT = seconds;
  }

  function strikerOf(team) {
    return players.find((p) => p.team === team && p.role === ROLE_ST);
  }

  function keeperOf(team) {
    return players.find((p) => p.team === team && p.role === ROLE_GK);
  }

  function nearestFieldPlayer(team, point) {
    let best = null;
    let bestDist = Infinity;
    for (const player of players) {
      if (player.team !== team || player.role === ROLE_GK) continue;
      const d = dist(player, point);
      if (d < bestDist) {
        bestDist = d;
        best = player;
      }
    }
    return best;
  }

  /** Put both teams on their spots and give the kickoff to `team`'s striker at the centre spot. */
  function setupKickoff(team, banner) {
    resetFormation(players, state.attackDirs);
    placeBall(ball, PITCH_CX, PITCH_CY);
    const striker = strikerOf(team);
    striker.x = PITCH_CX - state.attackDirs[team] * 14;
    striker.y = PITCH_CY;
    giveBall(ball, striker);
    state.kickoffTeam = team;
    state.graceT = 1.1;
    state.phase = PHASE_KICKOFF;
    state.phaseT = KICKOFF_SECONDS;
    state.charge = 0;
    state.charging = false;
    if (team === TEAM_FOX) state.controlled = striker.index;
    else state.controlled = nearestFieldPlayer(TEAM_FOX, ball).index;
    setBanner(banner, `${state.score[TEAM_FOX]} — ${state.score[TEAM_OWL]}`, KICKOFF_SECONDS);
  }

  /** Start a fresh match at the chosen difficulty. */
  function reset(difficultyKey) {
    state.difficultyKey = difficultyKey;
    state.difficulty = DIFFICULTY[difficultyKey];
    state.attackDirs = [1, -1];
    state.score = [0, 0];
    state.clockMin = 0;
    state.half = 1;
    state.stats = { shots: [0, 0], passes: [0, 0], tackles: [0, 0], saves: [0, 0], possession: [0, 0] };
    for (const player of players) {
      player.stamina = 1;
      player.goals = 0;
      player.tackleCooldown = 0;
    }
    setupKickoff(TEAM_FOX, 'KICK OFF');
  }

  /** The speed a player may reach right now: role pace, sprint, dribble and tired legs. */
  function maxSpeed(player, sprint) {
    let speed = PLAYER.baseSpeed;
    if (player.role === ROLE_GK) speed *= 1.16;
    if (player.team === TEAM_OWL) {
      speed *= state.difficulty.aiSpeed;
      if (state.clockMin > 75 && state.score[TEAM_OWL] < state.score[TEAM_FOX]) speed *= 1.06;
    }
    if (sprint) speed *= PLAYER.sprintMul;
    if (ball.owner === player.index) speed *= PLAYER.dribbleMul;
    if (player.stamina < PLAYER.tiredBelow) speed *= PLAYER.tiredMul;
    return speed;
  }

  /** Run a player toward a point at a share of their top speed, easing in and out. */
  function movePlayer(player, tx, ty, speedFrac, sprint, dt) {
    if (player.lungeT > 0) {
      player.lungeT -= dt;
      player.vx = player.lungeX * 540;
      player.vy = player.lungeY * 540;
    } else if (player.diveT > 0) {
      player.diveT -= dt;
      // A dive winds up: the keeper pushes off and gathers speed across the goal.
      const dy = player.diveY - player.y;
      const targetVy = clamp(dy * 11, -540, 540);
      player.vy += (targetVy - player.vy) * Math.min(dt * 9, 1);
      player.vx *= 0.8;
    } else {
      const dx = tx - player.x;
      const dy = ty - player.y;
      const d = Math.hypot(dx, dy);
      const top = maxSpeed(player, sprint) * clamp(speedFrac, 0, 1);
      const wantX = d > 4 ? (dx / d) * Math.min(top, d * 6) : 0;
      const wantY = d > 4 ? (dy / d) * Math.min(top, d * 6) : 0;
      const blend = clamp(PLAYER.accel * dt / Math.max(top, 1), 0, 1);
      player.vx += (wantX - player.vx) * Math.min(blend * 3.2, 1);
      player.vy += (wantY - player.vy) * Math.min(blend * 3.2, 1);
    }
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.x = clamp(player.x, PITCH.x - 8, PITCH.x + PITCH.width + 8);
    player.y = clamp(player.y, PITCH.y - 6, PITCH.y + PITCH.height + 6);
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > 24) {
      player.faceX = player.vx / speed;
      player.faceY = player.vy / speed;
    }
    const sprinting = sprint && speed > PLAYER.baseSpeed * 1.05;
    player.stamina = clamp(player.stamina + (sprinting ? -PLAYER.staminaDrain : PLAYER.staminaRegen) * dt, 0, 1);
    if (player.kickCooldown > 0) player.kickCooldown -= dt;
    if (player.tackleCooldown > 0) player.tackleCooldown -= dt;
    if (player.reactT > 0) player.reactT -= dt;
  }

  /** Pass the ball to a teammate, led into their stride; a through pass plays it in behind. */
  function executePass(player, targetIndex, through) {
    const mate = players[targetIndex];
    if (!mate || player.kickCooldown > 0) return 0;
    const attackDir = state.attackDirs[player.team];
    const d = dist(player, mate);
    const speed = clamp(d * 1.25, BALL.passSpeedMin, BALL.passSpeedMax);
    const lead = clamp(d / speed, 0, 0.9) * 0.75;
    let tx = mate.x + mate.vx * lead;
    let ty = mate.y + mate.vy * lead;
    if (through) {
      tx += attackDir * 92;
      ty += (PITCH_CY - ty) * 0.18;
    }
    kickBall(ball, tx - ball.x, ty - ball.y, speed, through ? 55 : 0, player);
    ball.passTarget = targetIndex;
    player.kickCooldown = PLAYER.kickCooldown;
    state.stats.passes[player.team] += 1;
    return EVENT_PASS | EVENT_KICK;
  }

  /** Strike a shot at an aim point: power sets the pace and how high the ball rises. */
  function executeShoot(player, aimX, aimY, power) {
    if (player.kickCooldown > 0) return 0;
    const p = clamp(power, 0.15, 1);
    const speed = BALL.shotSpeedMin + (BALL.shotSpeedMax - BALL.shotSpeedMin) * p;
    const lift = 40 + p * 230;
    kickBall(ball, aimX - ball.x, aimY - ball.y, speed, lift, player);
    ball.shotBy = player.index;
    player.kickCooldown = PLAYER.kickCooldown;
    state.stats.shots[player.team] += 1;
    return EVENT_SHOT | EVENT_KICK;
  }

  /** Lunge at the carrier: win the ball clean, pop it loose, or slide past and pay for it. */
  function executeTackle(player) {
    if (player.tackleCooldown > 0 || ball.owner < 0) return 0;
    const carrier = players[ball.owner];
    if (carrier.team === player.team) return 0;
    const d = dist(player, carrier);
    const dx = carrier.x + carrier.vx * 0.1 - player.x;
    const dy = carrier.y + carrier.vy * 0.1 - player.y;
    const len = Math.hypot(dx, dy) || 1;
    player.lungeX = dx / len;
    player.lungeY = dy / len;
    player.lungeT = PLAYER.tackleLunge;
    player.tackleCooldown = PLAYER.tackleCooldown;
    if (d > PLAYER.tackleRange + 20) return 0;
    // Just after a kickoff the taker gets a breath to play the first pass.
    if (state.graceT > 0 && carrier.team === state.kickoffTeam) return EVENT_TACKLE;
    const carrierSpeed = Math.hypot(carrier.vx, carrier.vy);
    let chance = 0.7;
    if (carrierSpeed > PLAYER.baseSpeed * 1.15) chance -= 0.16;
    if (player.team === TEAM_OWL) chance *= 0.7 + state.difficulty.aiSkill * 0.35;
    if (random() < chance) {
      state.stats.tackles[player.team] += 1;
      if (d < 26) giveBall(ball, player);
      else {
        kickBall(ball, player.lungeX, player.lungeY, 210, 0, player);
        ball.lastTouch = player.team;
      }
      onPossessionChange();
      return EVENT_TACKLE;
    }
    player.stamina = clamp(player.stamina - 0.05, 0, 1);
    return EVENT_TACKLE;
  }

  /** After the ball changes hands, hand the human the right Fox to steer. */
  function onPossessionChange() {
    if (ball.owner < 0) return;
    const owner = players[ball.owner];
    if (owner.team === TEAM_FOX) {
      if (owner.role !== ROLE_GK) state.controlled = owner.index;
    } else {
      state.controlled = nearestFieldPlayer(TEAM_FOX, ball).index;
    }
    state.switchCooldown = 0.35;
    state.charging = false;
    state.charge = 0;
  }

  /** The teammate the human's aim is asking for: best aligned with the aim, open, and reachable. */
  function humanPassTarget(player, aimX, aimY, hasAim) {
    const aimDx = hasAim ? aimX - player.x : player.faceX;
    const aimDy = hasAim ? aimY - player.y : player.faceY;
    const aimLen = Math.hypot(aimDx, aimDy) || 1;
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== TEAM_FOX || mate.index === player.index || mate.role === ROLE_GK) continue;
      const dx = mate.x - player.x;
      const dy = mate.y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      const align = (dx * aimDx + dy * aimDy) / (d * aimLen);
      const score = align * 150 + openness(state, mate) * 0.32 - d * 0.09 + (mate.x - player.x) * state.attackDirs[TEAM_FOX] * 0.12;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  /** Steer the human's Fox: move, sprint, pass, through-ball, charged shot, tackle, switch. */
  function applyHumanInput(input, dt) {
    let events = 0;
    const me = players[state.controlled];
    const iHaveBall = ball.owner === me.index;

    if (input.switchPlayer && state.switchCooldown <= 0 && !iHaveBall) {
      const sorted = players
        .filter((p) => p.team === TEAM_FOX && p.role !== ROLE_GK && p.index !== me.index)
        .sort((a, b) => dist(a, ball) - dist(b, ball));
      if (sorted[0]) {
        state.controlled = sorted[0].index;
        state.switchCooldown = 0.3;
      }
    }
    const player = players[state.controlled];
    const mine = ball.owner === player.index;

    let speedFrac = clamp(Math.hypot(input.moveX, input.moveY), 0, 1);
    if (state.charging) speedFrac *= 0.5;
    const tx = player.x + input.moveX * 120;
    const ty = player.y + input.moveY * 120;
    movePlayer(player, tx, ty, speedFrac, input.sprint, dt);
    if (input.hasAim && mine && speedFrac < 0.15) {
      const dx = input.aimX - player.x;
      const dy = input.aimY - player.y;
      const len = Math.hypot(dx, dy);
      if (len > 8) {
        player.faceX = dx / len;
        player.faceY = dy / len;
      }
    }

    state.passHint = mine ? (humanPassTarget(player, input.aimX, input.aimY, input.hasAim)?.index ?? -1) : -1;

    if (mine && input.pass && state.passHint >= 0) {
      events |= executePass(player, state.passHint, false);
      onPossessionChange();
    } else if (mine && input.through && state.passHint >= 0) {
      events |= executePass(player, state.passHint, true);
      onPossessionChange();
    }

    if (mine && input.shootHeld) {
      state.charging = true;
      state.charge = clamp(state.charge + dt / CHARGE_SECONDS, 0, 1);
    }
    if (state.charging && (input.shootReleased || !mine)) {
      if (mine) {
        const aim = input.hasAim ? { x: input.aimX, y: input.aimY } : chooseShotAim(state, player, 0.82, random);
        events |= executeShoot(player, aim.x, aim.y, state.charge);
        onPossessionChange();
      }
      state.charging = false;
      state.charge = 0;
    }

    if (!mine && input.tackle) events |= executeTackle(player);
    return events;
  }

  /** Run one AI player's intent through the same kick and tackle rules as the human. */
  function applyAiIntent(player, dt) {
    let events = 0;
    const skill = player.team === TEAM_OWL ? state.difficulty.aiSkill : 0.72;
    const reactInterval = player.team === TEAM_OWL ? state.difficulty.aiReact : 0.24;
    const decisionTick = player.reactT <= 0;
    if (decisionTick) player.reactT = reactInterval * (0.7 + random() * 0.6);
    const intent = decideIntent(state, player, skill, random, decisionTick);
    if (intent.dive) {
      player.diveT = 0.42;
      player.diveY = intent.ty;
    }
    movePlayer(player, intent.tx, intent.ty, intent.speedFrac, intent.sprint, dt);
    if (intent.action === 'pass' || intent.action === 'through') {
      events |= executePass(player, intent.targetIndex, intent.action === 'through');
      if (ball.owner < 0) onPossessionChange();
    } else if (intent.action === 'shoot') {
      events |= executeShoot(player, intent.aimX, intent.aimY, intent.power);
      onPossessionChange();
    } else if (intent.action === 'tackle') {
      events |= executeTackle(player);
    }
    return events;
  }

  /** A loose ball meets feet and gloves: control it, intercept it, catch it or parry it. */
  function settleLooseBall() {
    if (ball.owner >= 0 || ball.looseT < 0.06 || ball.z > 30) return 0;
    const speed = ballSpeed(ball);

    for (const team of [TEAM_FOX, TEAM_OWL]) {
      const keeper = keeperOf(team);
      const reach = (team === TEAM_OWL ? state.difficulty.gkReach : 44) + 12;
      if (dist(keeper, ball) < reach && ball.z < GOAL.barZ) {
        const towardGoal = Math.sign(ball.vx) === Math.sign((team === TEAM_FOX ? PITCH.x : PITCH.x + PITCH.width) - ball.x) || speed < 120;
        if (ball.shotBy >= 0 && towardGoal) {
          state.stats.saves[team] += 1;
          if (speed < 720) {
            giveBall(ball, keeper);
            onPossessionChange();
          } else {
            const away = ball.y < PITCH_CY ? -1 : 1;
            ball.vx = -ball.vx * 0.32;
            ball.vy = away * 260;
            ball.vz = 130;
            ball.shotBy = -1;
            ball.passTarget = -1;
          }
          return EVENT_SAVE;
        }
        if (speed < 330) {
          giveBall(ball, keeper);
          onPossessionChange();
          return 0;
        }
      }
    }

    // A defender in the shot's path blocks it: the ball deflects away instead of flying through.
    if (ball.shotBy >= 0 && speed >= 470) {
      const shooterTeam = players[ball.shotBy].team;
      for (const player of players) {
        if (player.team === shooterTeam || player.role === ROLE_GK) continue;
        if (dist(player, ball) < 16) {
          ball.vx = -ball.vx * 0.22;
          ball.vy = (ball.y < player.y ? -1 : 1) * 190;
          ball.vz = 110;
          ball.shotBy = -1;
          ball.passTarget = -1;
          return EVENT_TACKLE;
        }
      }
    }

    let best = null;
    let bestDist = Infinity;
    for (const player of players) {
      if (player.role === ROLE_GK) continue;
      if (ball.looseT < 0.24 && ball.lastTouch === player.team && ball.shotBy === player.index) continue;
      const d = dist(player, ball);
      if (d < bestDist) {
        bestDist = d;
        best = player;
      }
    }
    if (!best || bestDist > PLAYER.controlRadius + BALL.radius) return 0;
    const isTarget = ball.passTarget === best.index;
    const limit = isTarget ? 610 : 470;
    if (speed > limit) return 0;
    if (!isTarget && ball.passTarget >= 0 && best.team !== players[ball.passTarget].team) {
      // An interception must be earned: the defender has to be right on the ball's path.
      if (bestDist > 17) return 0;
      const skill = best.team === TEAM_OWL ? state.difficulty.aiSkill : 0.7;
      if (random() > 0.35 + skill * 0.55) return 0;
    }
    giveBall(ball, best);
    onPossessionChange();
    return 0;
  }

  /** A goal: credit the scorer, celebrate, and line up the kickoff for the team that conceded. */
  function handleGoal(scoringTeam) {
    state.score[scoringTeam] += 1;
    const scorer = ball.shotBy >= 0 ? players[ball.shotBy] : strikerOf(scoringTeam);
    scorer.goals += 1;
    state.lastScorer = scorer.index;
    state.phase = PHASE_GOAL;
    state.phaseT = GOAL_SECONDS;
    const name = scoringTeam === TEAM_FOX ? 'SOLAR FOXES' : 'MIDNIGHT OWLS';
    setBanner('GOAL!', `${name} · ${scorer.name} ${scorer.number} · ${formatClock(state.clockMin)}`, GOAL_SECONDS);
    return EVENT_GOAL | EVENT_WHISTLE;
  }

  /** Ball out of play: throw-in, corner or goal kick, with the taker placed on the spot. */
  function handleOut(kind) {
    let events = EVENT_RESTART | EVENT_WHISTLE;
    if (kind === BALL_OUT_SIDE) {
      const team = ball.lastTouch === TEAM_FOX ? TEAM_OWL : TEAM_FOX;
      const spotX = clamp(ball.x, PITCH.x + 30, PITCH.x + PITCH.width - 30);
      const spotY = ball.y < PITCH_CY ? PITCH.y + 4 : PITCH.y + PITCH.height - 4;
      const taker = nearestFieldPlayer(team, { x: spotX, y: spotY });
      taker.x = spotX;
      taker.y = spotY + (spotY < PITCH_CY ? 14 : -14);
      placeBall(ball, spotX, spotY);
      giveBall(ball, taker);
      state.restartKind = 'Throw-in';
      state.restartTaker = taker.index;
      if (team === TEAM_FOX) state.controlled = taker.index;
      setBanner('THROW-IN', team === TEAM_FOX ? 'Solar Foxes ball' : 'Midnight Owls ball', RESTART_SECONDS);
    } else {
      const leftEnd = ball.x < PITCH_CX;
      const attackingTeam = state.attackDirs[TEAM_FOX] === (leftEnd ? -1 : 1) ? TEAM_FOX : TEAM_OWL;
      const defendingTeam = attackingTeam === TEAM_FOX ? TEAM_OWL : TEAM_FOX;
      if (ball.lastTouch === attackingTeam) {
        const keeper = keeperOf(defendingTeam);
        placeBall(ball, keeper.x, keeper.y);
        giveBall(ball, keeper);
        state.restartKind = 'Goal kick';
        state.restartTaker = keeper.index;
        setBanner('GOAL KICK', defendingTeam === TEAM_FOX ? 'Solar Foxes ball' : 'Midnight Owls ball', RESTART_SECONDS);
      } else {
        const team = attackingTeam;
        const spotX = leftEnd ? PITCH.x + 6 : PITCH.x + PITCH.width - 6;
        const spotY = ball.y < PITCH_CY ? PITCH.y + 6 : PITCH.y + PITCH.height - 6;
        const taker = nearestFieldPlayer(team, { x: spotX, y: spotY });
        taker.x = spotX + (leftEnd ? 16 : -16);
        taker.y = spotY + (spotY < PITCH_CY ? 16 : -16);
        placeBall(ball, spotX, spotY);
        giveBall(ball, taker);
        state.restartKind = 'Corner';
        state.restartTaker = taker.index;
        if (team === TEAM_FOX) state.controlled = taker.index;
        setBanner('CORNER', team === TEAM_FOX ? 'Solar Foxes corner' : 'Midnight Owls corner', RESTART_SECONDS);
      }
    }
    state.phase = PHASE_RESTART;
    state.phaseT = RESTART_SECONDS;
    state.charging = false;
    state.charge = 0;
    return events;
  }

  /** Move every player a little during a stoppage so the scene stays alive. */
  function driftPlayers(dt) {
    for (const player of players) {
      if (player.index === state.restartTaker && state.phase === PHASE_RESTART) continue;
      const intent = decideIntent(state, player, 0.7, random, false);
      movePlayer(player, intent.tx, intent.ty, Math.min(intent.speedFrac, 0.55), false, dt);
    }
  }

  /** Advance the match one fixed step. `input` is the human's steering for this step. */
  function step(dt, input) {
    let events = 0;
    if (state.bannerT > 0) state.bannerT -= dt;
    if (state.switchCooldown > 0) state.switchCooldown -= dt;

    if (state.phase === PHASE_FULLTIME) return 0;

    if (state.phase === PHASE_KICKOFF || state.phase === PHASE_HALFTIME) {
      driftPlayers(dt);
      if (ball.owner >= 0) dribbleBall(ball, players[ball.owner], false);
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        state.phase = PHASE_PLAY;
        events |= EVENT_WHISTLE;
      }
      return events;
    }

    if (state.phase === PHASE_GOAL) {
      stepBall(ball, dt);
      driftPlayers(dt);
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        const conceded = state.lastScorer >= 0 && players[state.lastScorer].team === TEAM_FOX ? TEAM_OWL : TEAM_FOX;
        setupKickoff(conceded, 'KICK OFF');
      }
      return events;
    }

    if (state.phase === PHASE_RESTART) {
      driftPlayers(dt);
      if (ball.owner >= 0) dribbleBall(ball, players[ball.owner], false);
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        state.phase = PHASE_PLAY;
        const taker = players[state.restartTaker];
        if (taker && state.restartKind === 'Corner' && taker.team === TEAM_OWL) {
          const target = choosePassTarget(state, taker, false);
          if (target) events |= executePass(taker, target.index, false);
        }
        if (taker) taker.reactT = 0;
        state.restartTaker = -1;
        state.restartKind = '';
      }
      return events;
    }

    // PHASE_PLAY
    if (state.graceT > 0) state.graceT -= dt;
    state.clockMin += CLOCK_RATE * dt;
    if (state.half === 1 && state.clockMin >= MATCH.halfMinutes) {
      state.clockMin = MATCH.halfMinutes;
      state.half = 2;
      state.attackDirs = [-1, 1];
      state.phase = PHASE_HALFTIME;
      state.phaseT = HALFTIME_SECONDS;
      setBanner('HALF TIME', `${state.score[TEAM_FOX]} — ${state.score[TEAM_OWL]} · teams swap ends`, HALFTIME_SECONDS);
      setupKickoff(TEAM_OWL, 'SECOND HALF');
      state.phase = PHASE_HALFTIME;
      state.phaseT = HALFTIME_SECONDS;
      setBanner('HALF TIME', `${state.score[TEAM_FOX]} — ${state.score[TEAM_OWL]} · teams swap ends`, HALFTIME_SECONDS);
      return EVENT_HALFTIME | EVENT_WHISTLE;
    }
    if (state.clockMin >= MATCH.minutes) {
      state.clockMin = MATCH.minutes;
      state.phase = PHASE_FULLTIME;
      const result = state.score[TEAM_FOX] > state.score[TEAM_OWL] ? 'SOLAR FOXES WIN' : state.score[TEAM_FOX] < state.score[TEAM_OWL] ? 'MIDNIGHT OWLS WIN' : 'A DRAW';
      setBanner('FULL TIME', result, 99);
      return EVENT_FULLTIME | EVENT_WHISTLE;
    }

    if (ball.owner >= 0) state.stats.possession[players[ball.owner].team] += dt;

    events |= applyHumanInput(input, dt);
    for (const player of players) {
      if (player.index === state.controlled && player.team === TEAM_FOX) continue;
      events |= applyAiIntent(player, dt);
    }

    // The human's nearest teammate presses alongside when the Owls have the ball.
    if (ball.owner >= 0 && players[ball.owner].team === TEAM_OWL && state.switchCooldown <= 0) {
      const nearest = nearestFieldPlayer(TEAM_FOX, ball);
      const current = players[state.controlled];
      if (nearest && nearest.index !== current.index && dist(nearest, ball) + 70 < dist(current, ball)) {
        state.controlled = nearest.index;
        state.switchCooldown = 0.4;
      }
    }

    if (ball.owner >= 0) {
      const carrier = players[ball.owner];
      const sprinting = Math.hypot(carrier.vx, carrier.vy) > PLAYER.baseSpeed * 1.08;
      dribbleBall(ball, carrier, sprinting);
    } else {
      const crossing = stepBall(ball, dt);
      if (crossing === BALL_POST) events |= EVENT_POST;
      else if (crossing === BALL_GOAL_LEFT || crossing === BALL_GOAL_RIGHT) {
        const scoringTeam = state.attackDirs[TEAM_FOX] === (crossing === BALL_GOAL_LEFT ? -1 : 1) ? TEAM_FOX : TEAM_OWL;
        events |= handleGoal(scoringTeam);
        return events;
      } else if (crossing === BALL_OUT_SIDE || crossing === BALL_OUT_END) {
        events |= handleOut(crossing);
        return events;
      }
      events |= settleLooseBall();
    }
    return events;
  }

  reset('pro');
  return { state, reset, step, setupKickoff };
}
