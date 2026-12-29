import { describe, expect, it } from 'vitest';
import { announce, stepFocus, yardKeyAction } from './agentKeys';

const press = (key: string, extra: Record<string, unknown> = {}) => yardKeyAction({ key, ...extra });

describe('which keys are ours', () => {
  it('j and k move the cursor, Enter travels, Escape goes back', () => {
    expect(press('j')).toBe('next');
    expect(press('k')).toBe('prev');
    expect(press('Enter')).toBe('focus');
    expect(press('Escape')).toBe('clear');
  });

  it('the shifted letters work too, so a stuck caps lock is not a dead end', () => {
    expect(press('J')).toBe('next');
    expect(press('K')).toBe('prev');
  });

  it('THE ARROWS ARE NOT OURS — both cameras in this scene already own them', () => {
    for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) expect(press(k)).toBeNull();
  });

  it('nor is WASD — the walk camera binds those', () => {
    for (const k of ['w', 'a', 's', 'd', 'W', 'A', 'S', 'D']) expect(press(k)).toBeNull();
  });

  it('every other key does nothing at all', () => {
    for (const k of ['x', '1', ' ', 'Tab', 'Home', 'F5', 'PageDown', 'Backspace']) expect(press(k)).toBeNull();
  });
});

describe('it never swallows a shortcut that is not its own', () => {
  it('a held modifier means the press belongs to the browser or the system', () => {
    expect(press('j', { metaKey: true })).toBeNull();
    expect(press('j', { ctrlKey: true })).toBeNull();
    expect(press('k', { altKey: true })).toBeNull();
    expect(press('Enter', { metaKey: true })).toBeNull();
  });

  it('and someone typing keeps their letters', () => {
    expect(press('j', { target: { tagName: 'INPUT' } })).toBeNull();
    expect(press('j', { target: { tagName: 'textarea' } })).toBeNull();
    expect(press('j', { target: { tagName: 'SELECT' } })).toBeNull();
    expect(press('j', { target: { isContentEditable: true } })).toBeNull();
  });

  it('but a press on an ordinary element is ours', () => {
    expect(press('j', { target: { tagName: 'CANVAS' } })).toBe('next');
    expect(press('j', { target: { tagName: 'DIV', isContentEditable: false } })).toBe('next');
    expect(press('j', { target: null })).toBe('next');
  });
});

describe('moving the cursor', () => {
  const ids = ['a', 'b', 'c'];

  it('steps forward and back', () => {
    expect(stepFocus(ids, 'a', 1)).toBe('b');
    expect(stepFocus(ids, 'b', -1)).toBe('a');
  });

  it('wraps at both ends rather than stopping dead', () => {
    expect(stepFocus(ids, 'c', 1)).toBe('a');
    expect(stepFocus(ids, 'a', -1)).toBe('c');
  });

  it('from nobody, forward starts at the top and back starts at the bottom', () => {
    expect(stepFocus(ids, null, 1)).toBe('a');
    expect(stepFocus(ids, null, -1)).toBe('c');
  });

  it('an agent that left the roster is an ordinary event, not a crash', () => {
    // the cursor can name an agent a refresh has just removed
    expect(stepFocus(ids, 'gone', 1)).toBe('a');
    expect(stepFocus(ids, 'gone', -1)).toBe('c');
  });

  it('an empty yard selects nobody', () => {
    expect(stepFocus([], null, 1)).toBeNull();
    expect(stepFocus([], 'a', -1)).toBeNull();
  });

  it('one agent stays itself however long you press', () => {
    expect(stepFocus(['only'], 'only', 1)).toBe('only');
    expect(stepFocus(['only'], 'only', -1)).toBe('only');
  });

  it('never mutates the list it was given', () => {
    const list = ['a', 'b', 'c'];
    stepFocus(list, 'b', 1);
    expect(list).toEqual(['a', 'b', 'c']);
  });
});

describe('what is read aloud', () => {
  it('names who it is, then what they are doing', () => {
    expect(announce({ name: 'Asset Pipeline', state: 'working', line: 'hub/textures', age: '12m' }))
      .toBe('Asset Pipeline, working, hub/textures, 12m');
  });

  it('says where in the list you are, so a listener is not lost in thirty rows', () => {
    expect(announce({ name: 'QA', state: 'idle' }, { index: 4, of: 30 })).toBe('5 of 30, QA, idle');
  });

  it('leaves out what a row does not have, instead of reading empty fields', () => {
    expect(announce({ name: 'Ops', state: 'offline' })).toBe('Ops, offline');
    expect(announce({ name: 'Ops', state: 'offline', line: '', age: '' })).toBe('Ops, offline');
  });

  it('says plainly when nobody is selected', () => {
    expect(announce(null)).toBe('nobody selected');
  });
});
