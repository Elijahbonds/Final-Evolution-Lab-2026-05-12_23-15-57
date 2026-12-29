import { describe, expect, it } from 'vitest';
import {
  AGENT_OFFICE_DOOR, agentOfficeDoorEnvOn, agentOfficeDoorOn, cameFromWorld, inDoorRing, officeDoorway,
  officeEntryHref, officeExitHref, officeReturnRouteFor, officeRouteFor, routeLength,
} from './agentOfficeDoor';
import { PATH_Z, yardGate } from './yardLayout';

describe('the agent office door switch', () => {
  it('ships off', () => {
    expect(AGENT_OFFICE_DOOR).toBe(0);
    expect(agentOfficeDoorOn({ search: '' })).toBe(false);
    expect(agentOfficeDoorOn({ search: '', env: {} })).toBe(false);
  });

  it('turns on only for its own address value or its server twin set to 1', () => {
    expect(agentOfficeDoorOn({ search: '?world.agentOfficeDoor=1' })).toBe(true);
    expect(agentOfficeDoorOn({ search: '?world.agentOfficeDoor=0', env: { AGENT_OFFICE_DOOR_ENABLED: '1' } })).toBe(false);
    expect(agentOfficeDoorEnvOn({ AGENT_OFFICE_DOOR_ENABLED: '1' })).toBe(true);
    expect(agentOfficeDoorEnvOn({ AGENT_OFFICE_DOOR_ENABLED: 'yes' })).toBe(false);
    expect(agentOfficeDoorOn({ search: '', env: {}, knob: 1 })).toBe(true);
  });
});

describe('the doorway and its links', () => {
  it('stands at the yard gate, on the path', () => {
    const d = officeDoorway();
    expect(d.at[0]).toBe(yardGate().pos.x);
    expect(d.at[1]).toBe(PATH_Z);
    expect(d.ring[0]).toBeLessThan(d.at[0]);
  });

  it('knows when a walker stands in the walk-up ring', () => {
    const d = officeDoorway();
    expect(inDoorRing(d.ring[0], d.ring[1])).toBe(true);
    expect(inDoorRing(d.ring[0] - 10, d.ring[1])).toBe(false);
  });

  it('opens the office with from and spot, and comes back the same way', () => {
    expect(officeEntryHref()).toBe('/owner/agent-yard?from=world&spot=agent-office-door');
    expect(officeExitHref()).toBe('/owner/agent-yard?from=agent-office&spot=agent-office-door&world.agentOfficeDoor=1');
    expect(cameFromWorld('?from=world&spot=agent-office-door')).toBe(true);
    expect(cameFromWorld('')).toBe(false);
  });

  it('routes an agent from its station out through the doorway, and back the same way', () => {
    const r = officeRouteFor([184.5, -48.5]);
    expect(r[0]).toEqual([184.5, -48.5]);
    expect(r[1]).toEqual([184.5, PATH_Z]);
    expect(r[r.length - 1]).toEqual(officeDoorway().back);
    expect(officeReturnRouteFor([184.5, -48.5])).toEqual(r.slice().reverse());
    expect(routeLength(r)).toBeGreaterThan(0);
  });

  it('drops a zero-length step for a station already on the path', () => {
    const r = officeRouteFor([184.5, PATH_Z]);
    expect(r[0]).toEqual([184.5, PATH_Z]);
    expect(r[1]).not.toEqual([184.5, PATH_Z]);
  });
});
