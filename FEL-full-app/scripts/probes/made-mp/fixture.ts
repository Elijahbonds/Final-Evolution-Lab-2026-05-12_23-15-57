// lane/made-mp probe fixture: a three-seat made game (a still row, a pop-up and a slider), as a maker would export it. Read-only.
export const MADE_FIXTURE = {
  kind: 'nexus-studio-mode', version: 1, id: 'mode_madeq1', name: 'Party Pops', archetype: 'targetAttack',
  params: { round: { kind: 'shots', shots: 6 }, combo: { every: 3, bonus: 10 }, winLine: 0, distance: 11, board: { halfW: 3.66, height: 2.44 } },
  targets: [
    { id: 'a', kind: 'still', at: [-2.4, 1.0], size: 0.55, points: 10 },
    { id: 'b', kind: 'still', at: [2.4, 1.0], size: 0.55, points: 10 },
    { id: 'c', kind: 'pop', at: [0, 1.9], size: 0.5, points: 20, pop: { up: 2, cycle: 4, offset: 0 } },
    { id: 'd', kind: 'path', at: [-3, 0.6], size: 0.5, points: 15, path: { to: [3, 0.6], seconds: 3 } },
  ],
  rules: [],
  players: { min: 2, max: 3 }, sync: ['players', 'objects', 'score', 'timer'], authority: 'host', lateJoin: false, spectators: 1,
};
