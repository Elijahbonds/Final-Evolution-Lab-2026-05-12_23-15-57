// EVERY STUDIO COMMAND AGAINST ITS TOUCH PATH (finish pass phase 9; docs/NEXUS-ROADMAP.md §2.5: "a table of every command against its
// touch path, held by a test: none is keyboard-only"). NEX-05's TOUCH_PATHS (phone-bar.tsx) holds the venue editor's keys; this
// table is the whole Studio: the shell's keys, the venue editor's, the asset list's, the script graph's, the two sheets' and
// Play here's. touch-table.test.ts reads every keyboard handler in components/nexus-studio and fails on a key with no row here, and
// on a row whose touch control is not in the file it names. Pure data.

import { TOUCH_PATHS } from './phone-bar';

export type TouchArea = 'everywhere' | 'venue' | 'assets' | 'script' | 'help' | 'projects' | 'play';

export interface TouchRow {
  area: TouchArea;
  /** The key(s), as the handler names them (lower case; `mod+` = Ctrl / ⌘). */
  key: string;
  command: string;
  /** Where the thumb goes, in words. */
  touch: string;
  /** The component file holding that control, and a string that is in it only because the control is (its test id, label or title). */
  file: string;
  find: string;
}

const NEX05_FILES: Record<string, { file: string; find: (name: string) => string }> = {
  bar: { file: 'components/nexus-studio/phone-bar.tsx', find: (n) => `id="${n}"` },
  toolbar: { file: 'components/nexus-studio/venue-editor.tsx', find: (n) => n },
  header: { file: 'components/nexus-studio/studio-app.tsx', find: (n) => n },
};

/** The venue editor's keys: NEX-05's table, as rows of this one. */
const VENUE: TouchRow[] = TOUCH_PATHS.map((r) => {
  const [where, name] = r.touch.split(': ');
  const f = NEX05_FILES[where];
  return { area: 'venue' as const, key: r.key, command: r.command, touch: r.touch, file: f.file, find: f.find(name) };
});

export const STUDIO_TOUCH_TABLE: readonly TouchRow[] = [
  // the shell (studio-app.tsx shellCommand): on every track
  { area: 'everywhere', key: 'mod+z', command: 'Undo', touch: 'header: Undo', file: 'components/nexus-studio/studio-app.tsx', find: "'Undo'" },
  { area: 'everywhere', key: 'mod+shift+z', command: 'Redo', touch: 'header: Redo', file: 'components/nexus-studio/studio-app.tsx', find: "'Redo'" },
  { area: 'everywhere', key: 'mod+y', command: 'Redo', touch: 'header: Redo', file: 'components/nexus-studio/studio-app.tsx', find: "'Redo'" },
  { area: 'everywhere', key: 'mod+s', command: 'Save now', touch: 'header: Save now', file: 'components/nexus-studio/studio-app.tsx', find: 'title="Save now"' },
  { area: 'everywhere', key: '?', command: 'Show the keys', touch: 'header: Help and keys', file: 'components/nexus-studio/studio-app.tsx', find: 'title="Help and keys"' },
  ...VENUE,
  // the asset list (asset-browser.tsx gridMove): the arrows walk the grid for a keyboard; a finger taps the thing itself
  ...(['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'home', 'end'] as const).map((key) => ({
    area: 'assets' as const, key, command: 'Move through the things to add', touch: 'Add sheet: scroll, then tap the thing', file: 'components/nexus-studio/asset-browser.tsx', find: 'data-testid="asset-list"',
  })),
  // the script graph (script-editor.tsx GraphCanvas onKey)
  { area: 'script', key: 'delete', command: 'Delete the selected node or wire', touch: 'node: Delete node · wire: Delete wire', file: 'components/nexus-studio/script-editor.tsx', find: 'data-testid="script-wire-delete"' },
  { area: 'script', key: 'backspace', command: 'Delete the selected node or wire', touch: 'node: Delete node · wire: Delete wire', file: 'components/nexus-studio/script-editor.tsx', find: 'aria-label="Delete node"' },
  ...(['arrowleft', 'arrowright', 'arrowup', 'arrowdown'] as const).map((key) => ({
    area: 'script' as const, key, command: 'Move the selected node', touch: 'drag the node', file: 'components/nexus-studio/script-editor.tsx', find: "setDrag({ kind: 'node'",
  })),
  // the two sheets
  { area: 'help', key: 'escape', command: 'Close help', touch: 'Close help (or tap outside)', file: 'components/nexus-studio/help-sheet.tsx', find: 'aria-label="Close help"' },
  { area: 'projects', key: 'escape', command: 'Close projects', touch: 'Close projects (or tap outside)', file: 'components/nexus-studio/projects-sheet.tsx', find: 'aria-label="Close projects"' },
  // Play here (play-here.tsx): the mode's own keys are its touch deck (TouchOverlay, the one every game page shows on a phone)
  { area: 'play', key: 'game keys', command: 'Play the round (move, swing, shots)', touch: 'the game touch deck', file: 'components/nexus-studio/play-here.tsx', find: '<TouchOverlay bus={bus}' },
  { area: 'play', key: '(button)', command: 'Play here / back to editing', touch: 'toolbar: Play here', file: 'components/nexus-studio/venue-editor.tsx', find: "'Play here (edit while it plays)'" },
  { area: 'play', key: '(button)', command: 'Stop playing', touch: 'Back to editing', file: 'components/nexus-studio/play-here.tsx', find: 'data-testid="play-stop"' },
  { area: 'play', key: '(button)', command: 'Play the round again', touch: 'Play again', file: 'components/nexus-studio/play-here.tsx', find: 'data-testid="play-again"' },
  // lane/made-mp (§4e): a made game on the test pad / online (made-game-play.tsx): player 1 aims on the board and shoots with SHOOT;
  // player 2 on one screen is a second pad, or the party room (every phone is a pad)
  ...(['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 'a', 's', 'd'] as const).map((key) => ({
    area: 'play' as const, key, command: 'Aim (player 1)', touch: 'drag on the board', file: 'components/nexus-studio/made-game-board.tsx', find: 'onPointerMove={aimFrom}',
  })),
  { area: 'play', key: 'space', command: 'Shoot (player 1)', touch: 'SHOOT (or tap the board)', file: 'components/nexus-studio/made-game-play.tsx', find: 'data-testid="made-shoot"' },
  ...(['i', 'j', 'k', 'l', 'enter'] as const).map((key) => ({
    area: 'play' as const, key, command: 'Aim and shoot (player 2 on one screen)', touch: 'a second pad, or the party room (each phone is a pad)', file: 'components/nexus-studio/made-game-play.tsx', find: 'getGamepads',
  })),
];
