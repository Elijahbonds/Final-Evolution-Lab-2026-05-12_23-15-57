// qaModes — WHICH MODES THE QA GATE COVERS (quality pass 8, plan Phase 10; docs/QA-GATE-RUNBOOK.md).
//
// The plan's rule: the Venice dunk modes are out of scope. So the gate's set is every registered Babylon mode but those.
// The registry is read AS SOURCE (the way scripts/mobile-budget-tests.ts reads it): importing it would pull every mode and
// Babylon into a script that only needs the keys.
//
// Pure: a string in, lists out. The callers read the file.

/** The plan's out-of-scope set: the dunk contest and its duel. */
export const DUNK_MODE_IDS: readonly string[] = ['dunk', 'dunkduel'];

export interface RegistryKeys {
  /** Every key of `MODES`, in source order. */
  registered: string[];
  /** `ENABLED_BABYLON_MODES`, in source order. */
  enabled: string[];
}

/** Pure: the mode keys in lib/babylon/modes/registry.ts. Throws when the file's shape changed (never an empty list). */
export function parseRegistry(src: string): RegistryKeys {
  const at = src.indexOf('export const MODES');
  if (at < 0) throw new Error('qaModes: `export const MODES` not found in the registry source');
  const body = src.slice(at, src.indexOf('};', at));
  const registered = [...body.matchAll(/^\s+([a-z0-9_]+):\s+[A-Z]\w+,/gm)].map((m) => m[1]);
  const enabledBody = src.match(/ENABLED_BABYLON_MODES = new Set<string>\(\[([\s\S]*?)\]\)/)?.[1];
  if (enabledBody === undefined) throw new Error('qaModes: `ENABLED_BABYLON_MODES` not found in the registry source');
  const enabled = [...enabledBody.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  if (!registered.length || !enabled.length) throw new Error('qaModes: the registry source parsed to an empty list');
  return { registered, enabled };
}

export const isDunkMode = (id: string): boolean => DUNK_MODE_IDS.includes(id);

/** Pure: the gate's modes. `scope` 'enabled' = what players can open; 'registered' = those plus the dev-only ones. */
export function nonDunkModes(keys: RegistryKeys, scope: 'enabled' | 'registered' = 'enabled'): string[] {
  return (scope === 'enabled' ? keys.enabled : keys.registered).filter((id) => !isDunkMode(id));
}
