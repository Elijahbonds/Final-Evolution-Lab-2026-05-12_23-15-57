// FIVE-ON-FIVE — the box score (rec-run slice, 2026-12-29). Pure: it listens to the headless game's events (./fiveSim FiveEvent)
// and adds them up by player and by team. It holds no rule and changes no game.
//
// A line is what a rec player would ask about afterwards: points, shots made and taken, threes, free throws, boards, assists,
// steals, turnovers, fouls. The team line adds how each possession ENDED (points, a turnover, or nothing), which is the check that
// the game's possessions are whole: every one ends exactly one way.
import type { Team } from './court';
import type { FiveEvent, ShotZone } from './fiveSim';

export interface BoxLine {
  pts: number;
  fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number;
  oreb: number; dreb: number; ast: number; stl: number; tov: number; pf: number;
  /** He reached the foul limit (his seat went to an AI; the line carries on for the seat). */
  fouledOut: boolean;
  /** rec-run: times he left his man to help on a drive. */
  helps: number;
}
export interface TeamBox {
  /** The five lines added up, plus what belongs to nobody: `teamTov` (a throw-in never released). */
  total: BoxLine; teamTov: number;
  possessions: number;
  /** How the possessions ended: with points, with a turnover, with neither (a miss the other team rebounded, or the horn). */
  ended: { scored: number; turnover: number; empty: number };
  fastBreakPts: number; paintPts: number;
  /** Makes by zone. */
  zones: Record<ShotZone, { att: number; made: number }>;
}

const line = (): BoxLine => ({ pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, tov: 0, pf: 0, fouledOut: false, helps: 0 });
const zones = (): TeamBox['zones'] => ({ rim: { att: 0, made: 0 }, paint: { att: 0, made: 0 }, mid: { att: 0, made: 0 }, corner3: { att: 0, made: 0 }, arc3: { att: 0, made: 0 } });
const teamBox = (): TeamBox => ({ total: line(), teamTov: 0, possessions: 0, ended: { scored: 0, turnover: 0, empty: 0 }, fastBreakPts: 0, paintPts: 0, zones: zones() });
const NUMS = ['pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'oreb', 'dreb', 'ast', 'stl', 'tov', 'pf', 'helps'] as const;

export class BoxScore {
  /** [team][seat]: ten lines. */
  readonly lines: [BoxLine[], BoxLine[]] = [Array.from({ length: 5 }, line), Array.from({ length: 5 }, line)];
  readonly teams: [TeamBox, TeamBox] = [teamBox(), teamBox()];
  /** Passes the 5-on-5 read sent to a safer man. */
  passRedirects = 0;
  /** Touches on which it held a pass back for a moment. */
  passHolds = 0;
  periods = 0; final = false; winner: Team | null = null; score: [number, number] = [0, 0];
  /** Points scored by a team while the other team had the possession open (should stay 0: the check on the possession ledger). */
  strayPoints = 0;
  private cur: { team: Team; points: number; turnover: boolean } | null = null;

  /** Hand this to simFiveOnFive as `onEvent`. */
  readonly on = (e: FiveEvent): void => {
    switch (e.t) {
      case 'possession': this.close(); this.cur = { team: e.team, points: 0, turnover: false }; this.teams[e.team].possessions++; break;
      case 'shot': {
        const l = this.lines[e.team][e.seat], T = this.teams[e.team];
        l.fga++; T.zones[e.zone].att++; if (e.points === 3) l.tpa++;
        if (e.made) {
          l.fgm++; l.pts += e.points; T.zones[e.zone].made++; if (e.points === 3) l.tpm++;
          if (e.fastBreak) T.fastBreakPts += e.points;
          if (e.zone === 'rim' || e.zone === 'paint') T.paintPts += e.points;
          if (e.assist >= 0) this.lines[e.team][e.assist].ast++;
          this.credit(e.team, e.points);
        }
        break;
      }
      case 'free_throw': { const l = this.lines[e.team][e.seat]; l.fta++; if (e.made) { l.ftm++; l.pts++; this.credit(e.team, 1); } break; }
      case 'rebound': { const l = this.lines[e.team][e.seat]; if (e.offensive) l.oreb++; else l.dreb++; break; }
      case 'turnover':
        if (e.seat >= 0) this.lines[e.team][e.seat].tov++; else this.teams[e.team].teamTov++;
        if (e.by >= 0 && (e.kind === 'steal' || e.kind === 'intercepted')) this.lines[1 - e.team][e.by].stl++;
        if (this.cur && this.cur.team === e.team) this.cur.turnover = true;
        break;
      case 'foul': { const l = this.lines[e.team][e.seat]; l.pf++; if (e.foulOut) l.fouledOut = true; break; }
      case 'help': this.lines[e.team][e.seat].helps++; break;
      case 'pass_redirect': this.passRedirects++; break;
      case 'pass_held': this.passHolds++; break;
      case 'period_end': this.periods = e.period; break;
      case 'final': this.close(); this.final = true; this.winner = e.winner; this.score = [e.score[0], e.score[1]]; this.sum(); break;
    }
  };

  private credit(team: Team, points: number): void {
    if (this.cur && this.cur.team === team) this.cur.points += points; else this.strayPoints += points;
  }
  private close(): void {
    const c = this.cur; if (!c) return;
    const E = this.teams[c.team].ended;
    if (c.points > 0) E.scored++; else if (c.turnover) E.turnover++; else E.empty++;
    this.cur = null;
  }
  /** Add the five lines into each team's total (called at the final horn; call it yourself to read a game in progress). */
  sum(): void {
    for (const t of [0, 1] as Team[]) {
      const tot = line();
      for (const l of this.lines[t]) for (const k of NUMS) tot[k] += l[k];
      tot.tov += this.teams[t].teamTov;
      this.teams[t].total = tot;
    }
  }
  /** A team's points as its lines add up (the game's own score is `score`; a test holds the two equal). */
  points(team: Team): number { return this.lines[team].reduce((s, l) => s + l.pts, 0); }
}
