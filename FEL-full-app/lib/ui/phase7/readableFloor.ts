import { phase7ModeAllowed } from './guard';
import { isP7PurpleGlassOn, isP7ReadableFloorOn } from './switches';

export const P7_READABLE_ATTR: Readonly<Record<string, string>> = {
  'data-fel-p7-readable': '1',
};

export function p7ReadableProps(mode?: string | null, pathname?: string | null): Record<string, string> {
  if (!isP7ReadableFloorOn()) return {};
  if (!phase7ModeAllowed(mode, pathname)) return {};
  return { 'data-fel-p7-readable': '1' };
}

export function p7GlassProps(): Record<string, string> {
  if (!isP7PurpleGlassOn()) return {};
  return { 'data-fel-p7-glass': '1' };
}
