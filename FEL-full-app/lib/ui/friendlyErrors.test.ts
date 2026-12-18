// LANG-PASS L1/L2: the sentences a player reads when something fails. No status code, no developer text, one thing to do.
import { describe, expect, it, vi } from 'vitest';
import { actionErrorMessage, friendlyLoadError, logged, saveErrorMessage, signupErrorMessage } from './friendlyErrors';

describe('friendly error sentences', () => {
  it('a world that did not load names the place and the next step', () => {
    expect(friendlyLoadError('Venice')).toBe("Venice didn't load. Check your connection and tap to try again.");
  });

  it('saves and actions name the thing, never a status', () => {
    expect(saveErrorMessage()).toBe("Couldn't save that. Check your connection and try again.");
    expect(saveErrorMessage('your notes')).toBe("Couldn't save your notes. Check your connection and try again.");
    expect(actionErrorMessage('assign the program')).toBe("Couldn't assign the program. Check your connection and try again.");
    for (const s of [friendlyLoadError('The arena'), saveErrorMessage(), actionErrorMessage('load your workout')]) {
      expect(s).not.toMatch(/\d{3}|error|undefined|null/i);
    }
  });

  it('logged() sends the detail to the console and returns only the sentence', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(logged('Couldn\'t do it.', 'where', 500)).toBe('Couldn\'t do it.');
    expect(spy).toHaveBeenCalledWith('[where] failed:', 500);
    spy.mockRestore();
  });

  it('sign-up: a known code becomes words, a server sentence is kept, a code or a database line becomes the fallback', () => {
    expect(signupErrorMessage('age_screen_blocked')).toBe("We can't create this account.");
    expect(signupErrorMessage('Too many tries. Wait a minute.')).toBe('Too many tries. Wait a minute.');
    expect(signupErrorMessage('Password must be 6+ characters')).toBe('Password must be 6+ characters');
    expect(signupErrorMessage('Database unreachable (P1001)')).toBe('Sign-up is down for a moment on our side. Try again in a minute.');
    expect(signupErrorMessage('email_taken_x')).toBe("We couldn't create your account. Try again.");
    expect(signupErrorMessage(undefined)).toBe("We couldn't create your account. Try again.");
  });
});
