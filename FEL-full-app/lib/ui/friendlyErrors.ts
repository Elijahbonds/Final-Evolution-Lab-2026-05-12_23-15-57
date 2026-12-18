// lib/ui/friendlyErrors.ts — LANG-PASS L1/L2 (the 2026-12-17 language review, table A rows A1 and A2): a player never reads developer
// text. A world that fails to load, or a save that fails, used to print the raw error or the HTTP status ("The courts did not load.
// the Venice hub is not registered", "Could not save (500)"). These are the sentences the screens show instead; the raw detail
// goes to the console only (logLoadError / logSaveError), where a developer still finds it.
//
// Pure: no React, no network. Unit-tested in friendlyErrors.test.ts; scripts/lang-guard-tests.ts keeps raw `{err}` and
// `${r.status}` out of player-facing text.

/** A world stage that did not load: the place's own name, then one thing the player can do. */
export function friendlyLoadError(place: string): string {
  return `${place} didn't load. Check your connection and tap to try again.`;
}

/** A save that did not go through, naming the thing when the screen knows it ("that", "the program", "your notes"). */
export function saveErrorMessage(thing = 'that'): string {
  return `Couldn't save ${thing}. Check your connection and try again.`;
}

/** Any other action that did not go through ("assign the program", "load your clients"). */
export function actionErrorMessage(action: string): string {
  return `Couldn't ${action}. Check your connection and try again.`;
}

/** The raw detail, for the console only. */
export function logLoadError(place: string, detail: unknown): void {
  if (detail) console.error(`[${place}] load failed:`, detail);
}

export function logSaveError(where: string, detail: unknown): void {
  if (detail !== undefined && detail !== null) console.error(`[${where}] failed:`, detail);
}

/** Log the detail, return the friendly line: `toast.error(logged(actionErrorMessage('assign the program'), 'assign', j.error))`. */
export function logged(message: string, where: string, detail: unknown): string {
  logSaveError(where, detail);
  return message;
}

/** Sign-up's answer in words (A2): a known code becomes a sentence, a sentence the server already wrote is kept, and anything
 *  else (a code, a status, a database line) becomes the plain fallback. */
export const SIGNUP_ERROR_WORDS: Readonly<Record<string, string>> = {
  age_screen_blocked: "We can't create this account.",
};
export function signupErrorMessage(error: unknown): string {
  const e = typeof error === 'string' ? error.trim() : '';
  if (e in SIGNUP_ERROR_WORDS) return SIGNUP_ERROR_WORDS[e];
  if (/database|server|\b\d{3}\b/i.test(e)) return "Sign-up is down for a moment on our side. Try again in a minute.";
  if (/\s/.test(e)) return e;   // already words the server wrote for a person ("Password must be 6+ characters", the rate limit, the birth year)
  return "We couldn't create your account. Try again.";
}
