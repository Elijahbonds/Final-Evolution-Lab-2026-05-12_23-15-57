import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdventureCombatBars, AdventureComboBadge } from './adventure-combat-bars';

describe('AdventureCombatBars (#15, #17, #18)', () => {
  it('renders HEART, STAM, MAGIC, SPELL and locked target bar when energy is OFF', () => {
    const html = renderToStaticMarkup(
      <AdventureCombatBars
        hp={80} hpMax={100} stamina={65} staminaMax={100} energy={40} energyMax={100}
        special={50} drive={0} energyOn={false} lockHp={30} lockHpMax={100}
        lockKind="monster" lockPart={null} finisherReady={false}
      />,
    );
    expect(html).toContain('HEART');
    expect(html).toContain('STAM');
    expect(html).toContain('65/100');
    expect(html).toContain('MAGIC');
    expect(html).toContain('SPELL');
    expect(html).toContain('TARGET');
    expect(html).toContain('30/100');
    expect(html).not.toContain('DRIVE');
  });

  it('a lock on a thing to home onto says TARGET, with no number and no bar (lane/monster-bar)', () => {
    const at = (lockAnchor: boolean) => renderToStaticMarkup(<AdventureCombatBars hp={80} hpMax={100} stamina={65} staminaMax={100} energy={40} energyMax={100} special={50} drive={0} energyOn={false}
      lockHp={99987} lockHpMax={99999} lockKind="monster" lockPart={null} lockAnchor={lockAnchor} finisherReady={false} />);
    const line = (h: string) => h.slice(h.indexOf('adventure-locked-target-bar'));
    expect(line(at(true))).toContain('◎ TARGET'); expect(line(at(true))).not.toMatch(/99987|99999|bg-rose-400/); expect(line(at(false))).toMatch(/bg-rose-400.*99987\/99999/);
  });

  it('renders 3-segment DRIVE bar and steady finisher outline when energy is ON', () => {
    const html = renderToStaticMarkup(
      <AdventureCombatBars
        hp={100} hpMax={100} stamina={100} staminaMax={100} energy={100} energyMax={100}
        special={0} drive={70} energyOn={true} lockHp={20} lockHpMax={100}
        lockKind="boss" lockPart="core" finisherReady={true} reducedMotion={true}
      />,
    );
    expect(html).toContain('DRIVE');
    expect(html).toContain('70%');
    expect(html).toContain('BOSS · CORE');
    expect(html).toContain('data-finisher-ready="1"');
    expect(html).toContain('transition:none');
  });

  it('renders AdventureComboBadge only for >= 2 hits', () => {
    expect(renderToStaticMarkup(<AdventureComboBadge count={1} decay01={0.8} />)).toBe('');
    const html = renderToStaticMarkup(<AdventureComboBadge count={4} decay01={0.5} />);
    expect(html).toContain('4 HITS');
  });
});
