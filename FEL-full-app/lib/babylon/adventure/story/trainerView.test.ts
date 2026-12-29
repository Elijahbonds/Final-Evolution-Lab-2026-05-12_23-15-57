// lane/open-fire: the trainer's picture. The body is a finished player in a trainer's own colours; without the file the ring and the lesson stay.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CharacterLibrary } from '../../core/CharacterLibrary';
import { HERO_WOMAN_MOBILE_URL } from '../../core/playerBody';
import { headlessScene } from '../host/fireKit';
import { TRAINER_AT } from './trainer';
import { mountTrainerView, TRAINER_BODY } from './trainerView';

vi.spyOn(console, 'info').mockImplementation(() => {});
afterEach(() => { vi.restoreAllMocks(); });

describe('the trainer, drawn', () => {
  it('asks for one finished body, only when you come near, never as the player and never in the player\'s look', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const spawn = vi.spyOn(CharacterLibrary, 'spawn').mockRejectedValue(new Error('no file'));
    const scene = headlessScene(), view = mountTrainerView(scene), at = (d: number) => ({ x: TRAINER_AT.x + d, y: 0, z: TRAINER_AT.z });
    view.sync(at(TRAINER_BODY.near + 5)); expect(spawn).not.toHaveBeenCalled();
    view.sync(at(3)); view.sync(at(3)); expect(spawn).toHaveBeenCalledTimes(1);
    const [, url, o] = spawn.mock.calls[0];
    expect(url).toBe(HERO_WOMAN_MOBILE_URL);   // on a computer too: its own file is 227 MB of pictures
    expect([o?.role, o?.identity, o?.playerLook]).toEqual(['opponent', false, undefined]);
    // the file would not load: the ring stays, and nothing throws
    expect(await view.body()).toBeNull(); expect(warn).toHaveBeenCalled();
    view.taught(); view.sync(at(1)); expect(scene.meshes.map((m) => m.name)).toEqual(['story_hub_trainer_ring']);
    view.dispose(); expect(scene.meshes.length).toBe(0); scene.dispose();
  });
});
