// closet.starterNoPick: the clothes an account is born in give way to a mode's uniform (lane/cloth-bar, 2026-12-29). On since the owner's "Switch on what's built"; off: exactly as before.
import { afterEach, describe, expect, it } from 'vitest';
import { Mesh, NullEngine, PBRMaterial, Scene } from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { defaultEquipped, defaultFace, defaultJersey } from '../../closet/wearable-catalog';
import { MODES } from '../modes/registry';
import { LOCKED_MODES } from '../scene/lookPolicy';
import { applyKit } from './kit';
import { identityFrom, type PlayerIdentity } from './playerIdentity';
import { STARTER_NO_PICK, starterNoPickOn, withoutStarter } from './starterPick';

const on = (more: Record<string, number> = {}) => { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries({ 'closet.starterNoPick': 1, ...more })) setFeelOverride(k, v); };
afterEach(() => resetFeelForTests());
/** What GET /api/v1/closet answers for an account that never opened the Closet, with some slots changed. */
const account = (equipped: Record<string, string | null> = {}, palette: Record<string, string> | null = null, face: object = {}): PlayerIdentity =>
  identityFrom({ look: { face: { ...defaultFace(), ...face }, equipped: { ...defaultEquipped(), ...equipped }, jersey: defaultJersey(), skinCardId: null }, skins: [] }, { body: 'kit-male', guest: false, palette } as never, null);
/** The kit garments a body shows in this mode. */
function shown(id: PlayerIdentity, mode: string): string[] {
  const scene = new Scene(new NullEngine()); scene.metadata = { felModeId: mode }; const ms = ['tops_top_lab', 'tops_top_bonds', 'tops_top_basketball', 'tops_top_football', 'shorts_shorts_court', 'shoes_shoes_flight', 'shoes_shoes_evo'].map((n) => { const m = new Mesh(`Kit_${n}`, scene); m.material = new PBRMaterial(n, scene); return m; });
  applyKit(ms, withoutStarter(id, mode).wardrobe, mode); const out = ms.filter((m) => m.isVisible).map((m) => m.name.replace(/^Kit_[a-z]+_/, '')); scene.dispose(); return out;
}

describe('closet.starterNoPick', () => {
  it('ships on; off, it hands back the very same look in every mode', () => {
    expect(STARTER_NO_PICK).toBe(1); expect(starterNoPickOn('onevone')).toBe(true); on({ 'closet.starterNoPick': 0 }); const id = account();
    for (const m of Object.keys(MODES)) { expect(starterNoPickOn(m), m).toBe(false); expect(withoutStarter(id, m), m).toBe(id); }
    expect(shown(id, 'onevone')).toEqual(['top_lab', 'shorts_court', 'shoes_flight']);
  });
  it('on: an account that never dressed wears the uniform', () => {
    on(); const id = account();
    expect(shown(id, 'onevone')).toEqual(['top_basketball', 'shorts_court', 'shoes_evo']); expect(shown(id, 'threevthree')[0]).toBe('top_basketball'); expect(shown(id, 'football')[0]).toBe('top_football'); expect(shown(id, 'soccer')[0]).toBe('top_bonds');
    expect(id.wardrobe).toEqual({ tops: 'top_lab', shorts: 'shorts_court', shoes: 'shoes_flight' });   // the look itself is not written to
  });
  it('on: what the player chose wins, slot by slot', () => {
    on(); expect(shown(account({ tops: 'top_bonds' }), 'onevone')).toEqual(['top_bonds', 'shorts_court', 'shoes_evo']); expect(shown(account({ shoes: 'shoes_evo' }), 'football')).toEqual(['top_football', 'shorts_court', 'shoes_evo']);
    const all = account({ tops: 'top_bonds', shorts: 'shorts_glitch', shoes: 'shoes_evo' }); expect(withoutStarter(all, 'onevone')).toBe(all);
  });
  it('on: a colour nobody picked is the uniform\'s own; a picked one tints it, from the Athlete Creator or the look itself', () => {
    on(); expect(account().palette.jersey).toBe('#A855F7'); expect(withoutStarter(account(), 'onevone').palette).toMatchObject({ jersey: '#00E5FF', shorts: '#0b1220' }); expect(withoutStarter(account(), 'football').palette.jersey).toBe('#b2ccd8');
    expect(withoutStarter(account({}, { jersey: '#B0202A' }), 'onevone').palette.jersey).toBe('#B0202A');
    const doc = { v: 1, parts: [], paint: [], colours: { jersey: '#a855f7' }, shape: { face: {}, body: {} }, flags: {} }; const id = account({}, null, { creator: doc }); expect(id.creator?.colours.jersey).toBeTruthy();
    expect(withoutStarter(id, 'onevone').palette.jersey.toLowerCase()).toBe('#a855f7');   // even the starter's own violet, when it was picked
    expect(withoutStarter(account({ tops: 'top_bonds' }), 'onevone').palette.jersey).toBe(account({ tops: 'top_bonds' }).palette.jersey);
  });
  it('on, with the gi on too: Karate VS is white and barefoot, and shoes the player chose stay on', () => {
    on({ 'art.clothGi': 1, 'art.clothTailored': 1 }); const g = withoutStarter(account(), 'karate-vs'); expect(g.wardrobe).toEqual({ tops: null, shorts: null, shoes: null }); expect([g.palette.jersey, g.palette.shorts]).toEqual(['#f1efe8', '#f1efe8']);
    expect(withoutStarter(account({ shoes: 'shoes_evo' }), 'karate-vs').wardrobe.shoes).toBe('shoes_evo');
  });
  it('on: never in the dunk modes or the locked ones, and nothing where a place has no uniform or no mode is named', () => {
    on(); const id = account(), arenas = Object.keys(MODES).filter((m) => m.startsWith('physics_arena')); expect(arenas.length).toBeGreaterThanOrEqual(5);
    for (const m of ['dunk', 'dunkduel', ...LOCKED_MODES, ...arenas, 'city', 'coast_zone', 'adventure', 'adventure_br', 'venice_hub', 'sanctuary', null, undefined]) expect(withoutStarter(id, m), String(m)).toBe(id);
  });
});
