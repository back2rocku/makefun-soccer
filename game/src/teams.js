// The two squads: names, shirt numbers and the 6-a-side formation each team keeps its shape in.
// Formation spots are in pitch space: u runs from a team's own goal line (0) to the goal it
// attacks (1), v from the top touchline (0) to the bottom one (1). The world flips u when a
// team defends the other end, so the second half is the same formation mirrored.
import { PITCH, TEAM_FOX, TEAM_OWL } from './config.js';

export const ROLE_GK = 'GK';
export const ROLE_DF = 'DF';
export const ROLE_CM = 'CM';
export const ROLE_WM = 'WM';
export const ROLE_ST = 'ST';

const FORMATION = [
  { role: ROLE_GK, u: 0.035, v: 0.5 },
  { role: ROLE_DF, u: 0.21, v: 0.3 },
  { role: ROLE_DF, u: 0.21, v: 0.7 },
  { role: ROLE_CM, u: 0.43, v: 0.5 },
  { role: ROLE_WM, u: 0.58, v: 0.2 },
  { role: ROLE_ST, u: 0.64, v: 0.56 },
];

const SQUADS = {
  [TEAM_FOX]: [
    { number: 1, name: 'Raka' },
    { number: 2, name: 'Bimo' },
    { number: 3, name: 'Dimas' },
    { number: 4, name: 'Arka' },
    { number: 5, name: 'Fajar' },
    { number: 9, name: 'Guntur' },
  ],
  [TEAM_OWL]: [
    { number: 1, name: 'Voss' },
    { number: 2, name: 'Korv' },
    { number: 3, name: 'Malk' },
    { number: 4, name: 'Orin' },
    { number: 5, name: 'Syth' },
    { number: 9, name: 'Nyx' },
  ],
};

/** The pitch-space spot (u, v) a formation slot holds. */
export function formationSpot(slot) {
  return FORMATION[slot];
}

/**
 * Where a formation spot sits on screen for a team attacking with `attackDir`
 * (+1 attacks the right goal, -1 the left). The whole team's block also shifts a little
 * toward the ball, which the world adds on top of this home spot.
 */
export function homePosition(attackDir, slot) {
  const spot = FORMATION[slot];
  const u = attackDir > 0 ? spot.u : 1 - spot.u;
  return { x: PITCH.x + u * PITCH.width, y: PITCH.y + spot.v * PITCH.height };
}

/** The goal a team attacks, as a point on the goal line, for a given attack direction. */
export function attackingGoal(attackDir) {
  return { x: attackDir > 0 ? PITCH.x + PITCH.width : PITCH.x, y: PITCH.y + PITCH.height / 2 };
}

/** The goal a team defends, as a point on the goal line, for a given attack direction. */
export function defendingGoal(attackDir) {
  return { x: attackDir > 0 ? PITCH.x : PITCH.x + PITCH.width, y: PITCH.y + PITCH.height / 2 };
}

/** Build the twelve players, six a side, standing on their formation spots. */
export function buildTeams() {
  const players = [];
  for (const team of [TEAM_FOX, TEAM_OWL]) {
    const attackDir = team === TEAM_FOX ? 1 : -1;
    for (let slot = 0; slot < FORMATION.length; slot += 1) {
      const home = homePosition(attackDir, slot);
      players.push({
        index: players.length,
        team,
        slot,
        role: FORMATION[slot].role,
        number: SQUADS[team][slot].number,
        name: SQUADS[team][slot].name,
        x: home.x,
        y: home.y,
        vx: 0,
        vy: 0,
        faceX: attackDir,
        faceY: 0,
        stamina: 1,
        kickCooldown: 0,
        tackleCooldown: 0,
        lungeT: 0,
        lungeX: 0,
        lungeY: 0,
        diveT: 0,
        diveY: 0,
        reactT: 0,
        goals: 0,
      });
    }
  }
  return players;
}

/** Send every player back to their formation spot, facing the way their team attacks. */
export function resetFormation(players, attackDirs) {
  for (const player of players) {
    const home = homePosition(attackDirs[player.team], player.slot);
    player.x = home.x;
    player.y = home.y;
    player.vx = 0;
    player.vy = 0;
    player.faceX = attackDirs[player.team];
    player.faceY = 0;
    player.lungeT = 0;
    player.diveT = 0;
    player.kickCooldown = 0;
  }
}
