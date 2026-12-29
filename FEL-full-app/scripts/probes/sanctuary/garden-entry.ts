// SANCTUARY phone rig bundle (lane/sanctuary, 2026-11-25): the REAL garden (MODES.sanctuary through runMode → ModeHarness), no React /
// Next, so ./garden-rig.mts can time it, walk it, care for its creatures and take its pictures. The care card is drawn as a plain box
// from the same store the page reads (lib/sanctuary/ui).
//   ?mode=tennis              the same rig on tennis (the control)
//   ?seed=1                   a fresh device save with a partner (a cinderpup) and two Coast creatures met (they visit)
//   &met=all                  (lane/finish-p6) with seed=1: all four Coast creatures met (seven creatures in the garden)
//   &basket=1                 (lane/finish-p6) with seed=1: two of each fruit in the basket
//   &grown=<0..2>             (lane/finish-p6) with seed=1: the partner at that stage, trained toward power, bond 40
//   &species=<id>             (lane/models-k) with seed=1: the partner's species (cinderpup, strideraptor, gardenite; default cinderpup)
//   &lean=<power|speed|focus|none>  (lane/models-k) with grown: what its training leans to (War, Swift, Sage, no line; default power)
//   &chapter=<chNN>           (lane/models-k) with seed=1: the story's current chapter (the Kaelor finishes Sand ch06 and Tide ch07 open)
//   &race=1                   (lane/sanctuary-finish) with seed=1 and sanctuary.exhibitionsOn 1: a Garden run starts as the garden opens
//                             (window.__sanct().race follows it), so the phone sweep measures the frames of a run
//   ?feel=<json>              feel-panel values, e.g. {"sanctuary.careOn":0}
//   ?bodies=1                 no garden: the creature bodies side by side, today's placeholder (adventure/world/view.ts) against the
//                             garden's (lib/sanctuary/body.ts), three species × three stages, for the before/after sheet
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { ArcRotateCamera, Color3, Color4, Engine, HemisphericLight, DirectionalLight, MeshBuilder, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { runMode, InputBus } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { sanctuaryProbe, sanctuaryProbeDrive } from '@/lib/babylon/modes/SanctuaryMode';
import { sanctuaryUi } from '@/lib/sanctuary/ui';
import { MOOD_LABEL } from '@/lib/sanctuary/care';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { emptyAdventureSave, type AdventureActor } from '@/lib/babylon/adventure/contracts';
import { createCreaturePartner } from '@/lib/babylon/adventure/partner/defs';
import { storeAdventureSave } from '@/lib/babylon/adventure/save/deviceStore';
import { adventureSavePolicy } from '@/lib/babylon/adventure/save/policy';
import { buildCreatureBody } from '@/lib/babylon/adventure/world/view';
import { buildGardenBody } from '@/lib/sanctuary/body';
import { ADVENTURE_SPECIES_TABLE } from '@/lib/babylon/adventure/partner/species';
import { SPECIES_SHAPE } from '@/lib/sanctuary/roster';

const W = window as unknown as Record<string, unknown>;
setAgentRunHooksAllowed(true);
const q = new URLSearchParams(window.location.search);
if (q.get('feel')) { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(q.get('feel')!))) setFeelOverride(k, Number(v)); }
const canvas = document.getElementById('c') as HTMLCanvasElement;
const card = document.getElementById('card') as HTMLDivElement;

if (q.get('seed') === '1') {
  try { localStorage.clear(); } catch { /* none */ }
  const save = { ...emptyAdventureSave(Date.now()), partner: createCreaturePartner({ id: 'partner', speciesId: q.get('species') ?? 'cinderpup' }) };   // lane/models-k: &species
  if (q.get('chapter')) save.story.chapterId = q.get('chapter');   // lane/models-k: &chapter
  save.story.flags['coast.log.embergull'] = 2;
  save.story.flags['coast.log.shellhopper'] = 2;
  // lane/finish-p6: &met=all — every Coast creature met, so all four visit (the fullest garden a save makes: 7 creatures)
  if (q.get('met') === 'all') for (const id of ['palmglider', 'reefstone']) save.story.flags[`coast.log.${id}`] = 2;
  // lane/finish-p6: &basket=1 — two of each fruit carried (the care rig feeds without a walk to the trees)
  if (q.get('basket') === '1') save.story.flags['sanctuary.basket'] = '2|2|2';
  // lane/finish-p6: &grown=<stage> — the partner at that stage with some training on its lean (the look sheet's grown partner)
  const grown = Number(q.get('grown') ?? NaN);
  if (Number.isFinite(grown) && save.partner?.creature) {
    save.partner.creature.stage = Math.max(0, Math.min(2, Math.round(grown)));
    save.partner.creature.xp = save.partner.creature.stage * 25 + 15;
    const lean = q.get('lean') ?? 'power';   // lane/models-k: &lean (the care line: War, Swift, Sage, none)
    if (lean === 'power') { save.partner.attrs.power += 6; save.partner.attrs.strength += 4; }
    else if (lean === 'speed') { save.partner.attrs.speed += 6; save.partner.attrs.agility += 4; }
    else if (lean === 'focus') { save.partner.attrs.endurance += 6; }
    save.partner.bond = 40;
  }
  storeAdventureSave(save, { now: Date.now(), policy: adventureSavePolicy({ signedIn: false }) });
}

if (q.get('bodies') === '1') {
  // the before/after sheet: row 1 today's placeholder, row 2 the garden's body; columns: each species at stages 0, 1, 2
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.86, 0.93, 0.86, 1);
  const cam = new ArcRotateCamera('c', -Math.PI / 2 - 0.3, 1.1, 15, new Vector3(-0.6, 0.6, 0.4), scene);
  cam.fov = 0.55;
  new HemisphericLight('h', new Vector3(0, 1, 0), scene).intensity = 0.75;
  const sun = new DirectionalLight('s', new Vector3(-0.4, -1, 0.5), scene); sun.intensity = 0.8;
  const ground = MeshBuilder.CreateGround('g', { width: 30, height: 12 }, scene);
  const gm = new StandardMaterial('gm', scene); gm.diffuseColor = Color3.FromHexString('#7fb77e'); gm.specularColor = Color3.Black(); ground.material = gm;
  const branch = (q.get('branch') ?? '') as '' | 'war' | 'swift' | 'sage';
  let col = 0;
  for (const id of Object.keys(ADVENTURE_SPECIES_TABLE)) {
    for (let stage = 0; stage < 3; stage++) {
      const x = (col - 4) * 1.55;
      const el = ADVENTURE_SPECIES_TABLE[id].element;
      const before = buildCreatureBody(scene, { id: `b_${id}${stage}` } as AdventureActor, el, stage);
      before.root.position.set(x, 0, 2.2); before.root.rotation.y = -0.6;
      const after = buildGardenBody(scene, { id: `a_${id}${stage}`, shape: SPECIES_SHAPE[id] as 'quad', element: el, stage, branch: branch || null });
      after.root.position.set(x, 0, -1.2); after.root.rotation.y = -0.6;
      col++;
    }
  }
  engine.runRenderLoop(() => scene.render());
  setTimeout(() => { W.__ttfp = performance.now(); }, 800);
} else {
  // the page's care card and basket, drawn as plain boxes from the same store (app/play/sanctuary/stage.tsx's stand-in)
  sanctuaryUi.subscribe(() => {
    const { near, basket } = sanctuaryUi.getSnapshot();
    W.__near = near ? `${near.id}:${near.mood}:${near.hearts}` : null;
    if (!near) { card.style.display = 'none'; return; }
    card.style.display = 'block';
    const hearts = '♥'.repeat(near.hearts) + '♡'.repeat(5 - near.hearts);
    card.innerHTML = `<div style="display:flex;justify-content:space-between"><b>${near.name.replace('[PLACEHOLDER] ', '')}</b><span class="tag">${MOOD_LABEL[near.mood]}</span></div>`
      + `<div style="font-weight:400;opacity:.75">${near.form}</div><div style="color:#ff4d6d;margin-top:4px">${hearts}</div>`
      + `<div class="bar"><span style="width:${Math.round(near.full)}%"></span></div>`
      + `<div class="row"><div class="btn pet">Pet</div><div class="btn play">Play</div></div>`
      + `<div class="row"><div class="btn f">Feed ${basket.red}</div><div class="btn f">Feed ${basket.blue}</div><div class="btn f">Feed ${basket.gold}</div></div>`;
  });
  W.__sanct = sanctuaryProbe;
  W.__drive = sanctuaryProbeDrive;
  W.__ui = sanctuaryUi;
  const bus = new InputBus();
  W.__bus = bus;
  void runMode(MODES[q.get('mode') ?? 'sanctuary'], {
    canvas, input: bus, guest: true,
    onPhase: (p, d) => {
      W.__phase = p;
      if (p === 'error') W.__err = String(d);
      if (p === 'ready') { W.__readyAt = performance.now(); setTimeout(() => bus.emit({ t: 'button', btn: 'START', pressed: true }), 50); }
      if (p === 'playing' && !W.__ttfp) requestAnimationFrame(() => { W.__ttfp = performance.now(); });
      if (p === 'playing' && q.get('race') === '1' && !W.__raced) { W.__raced = true; sanctuaryUi.startRace(); }   // lane/sanctuary-finish
    },
    onHud: () => {},
    resultSink: async () => {},
  }).catch((e) => { W.__err = String(e?.message ?? e); });
}
