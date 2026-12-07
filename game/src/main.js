// Boot and the one loop: input is read every frame, the match advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title (an attract match behind it), play, paused and the
// full-time report. Match events become sounds and celebrations here, nowhere else.
//
// ?seed=N fixes the match. ?shot=title|attack|goal|fulltime (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { STEP, TEAM_FOX } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_HALFTIME, EVENT_KICK, EVENT_PASS, EVENT_POST,
  EVENT_SAVE, EVENT_SHOT, EVENT_TACKLE, EVENT_WHISTLE, PHASE_FULLTIME,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_SWITCH, ACTION_TACKLE, ACTION_THROUGH, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { createEffects } from './effects.js';
import { createAutopilot, stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const BEST_KEY = 'ember-league.best';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const effects = createEffects(createRandom(seed ^ 0x9e3779b9));
const audio = createAudio();

function announce(message) {
  status.textContent = message;
}

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(state) {
  const line = `Last match: Solar Foxes ${state.score[0]} — ${state.score[1]} Midnight Owls (${state.difficulty.label})`;
  try {
    window.localStorage.setItem(BEST_KEY, line);
  } catch {
    // Storage can be off (private windows): the line then lasts this visit only.
  }
  return line;
}

/** Turn match events into sound and celebration. */
function reactToEvents(events) {
  if (events & EVENT_GOAL) {
    const scorerTeam = world.state.players[world.state.lastScorer]?.team;
    effects.burstGoal(scorerTeam ?? TEAM_FOX, world.state.ball);
    if (scorerTeam === TEAM_FOX) audio.crowdCheer();
    else audio.crowdGroan();
    const scorer = world.state.players[world.state.lastScorer];
    announce(`Goal by ${scorer ? scorer.name : 'a striker'}. Solar Foxes ${world.state.score[0]}, Midnight Owls ${world.state.score[1]}.`);
  }
  if (events & EVENT_SHOT) audio.kickShoot();
  else if (events & EVENT_PASS || events & EVENT_KICK) audio.kickPass();
  if (events & EVENT_TACKLE) audio.tackleThud();
  if (events & EVENT_POST) {
    audio.postPing();
    effects.stirCrowd(0.4);
  }
  if (events & EVENT_SAVE) {
    audio.saveSwell();
    effects.stirCrowd(0.35);
  }
  if (events & EVENT_HALFTIME) audio.whistle(2);
  else if (events & EVENT_FULLTIME) audio.whistle(3);
  else if (events & EVENT_WHISTLE) audio.whistle(1);
}

function runShot(name) {
  const scene = stageShot(name, world, effects);
  const ui = {
    aim: { x: 1188, y: 320, seen: true },
    touch: null,
    muted: false,
    selectedDifficulty: 'pro',
    bestLine: 'Last match: Solar Foxes 2 — 1 Midnight Owls (Pro)',
  };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, effects, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, renderer.toLogical);
  const autopilot = createAutopilot();
  let screen = SCREEN_TITLE;
  let selectedDifficulty = 'pro';
  let bestLine = readBest();
  let muted = false;
  let accumulator = 0;
  let last = performance.now();

  function startMatch(difficultyKey) {
    selectedDifficulty = difficultyKey;
    world.reset(difficultyKey);
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistle(1);
    announce(`Kick off. Solar Foxes against Midnight Owls, ${world.state.difficulty.label}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    const actions = input.takeActions();
    const chosen = input.takeDifficulty();
    if (actions & ACTION_MUTE) muted = audio.toggleMute();
    if (actions) audio.unlock();

    if (screen === SCREEN_TITLE) {
      if (chosen) startMatch(chosen);
      else if (actions & ACTION_CONFIRM) startMatch(selectedDifficulty);
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) startMatch(selectedDifficulty);
      else if (actions & ACTION_PAUSE) {
        screen = SCREEN_TITLE;
        world.reset(selectedDifficulty);
        announce('Ember League. Pick a difficulty to kick off.');
      }
    }

    const move = input.moveVector();
    const shoot = input.shootState();
    const aim = input.aim();
    const humanInput = {
      moveX: move.x,
      moveY: move.y,
      sprint: input.sprinting(),
      pass: Boolean(actions & ACTION_PASS),
      through: Boolean(actions & ACTION_THROUGH),
      tackle: Boolean(actions & ACTION_TACKLE),
      switchPlayer: Boolean(actions & ACTION_SWITCH),
      shootHeld: shoot.held,
      shootReleased: shoot.released,
      aimX: aim.x,
      aimY: aim.y,
      hasAim: aim.seen,
    };

    if (screen === SCREEN_TITLE) {
      // Attract mode: the autopilot plays the Foxes behind the title panel.
      while (accumulator >= STEP) {
        world.step(STEP, autopilot(world.state));
        effects.update(STEP);
        accumulator -= STEP;
      }
      if (world.state.phase === PHASE_FULLTIME) world.reset(selectedDifficulty);
    } else if (screen === SCREEN_PLAY) {
      let firstStep = true;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        const stepInput = firstStep ? humanInput : { ...humanInput, pass: false, through: false, tackle: false, switchPlayer: false, shootReleased: false };
        firstStep = false;
        const events = world.step(STEP, stepInput);
        effects.update(STEP);
        reactToEvents(events);
        accumulator -= STEP;
        if (world.state.phase === PHASE_FULLTIME) {
          screen = SCREEN_OVER;
          bestLine = saveBest(world.state);
          announce(`Full time. Solar Foxes ${world.state.score[0]}, Midnight Owls ${world.state.score[1]}.`);
        }
      }
    } else {
      accumulator = 0;
    }

    renderer.draw(world.state, screen, effects, {
      aim,
      touch: input.touch,
      muted,
      selectedDifficulty,
      bestLine,
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember League. Pick a difficulty to kick off.');
  requestAnimationFrame(frame);
}

// A small handle for play-testing in the browser console; the game needs nothing from it.
window.__ember = { world, effects };

if (shot) runShot(shot);
else runGame();
