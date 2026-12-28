// webgpuRoute/engineNote — say which engine is live: a field on the scene, a small corner label, the proof recorder.
// (quality pass 27, audit Phase 16.)
//
// lookStack calls noteEngineOnScene once, right after the scene exists. For a normal player on a normal page it reads
// three cheap things and returns: nothing is written, nothing is mounted. It does something only when
//   - the WebGPU route decided this engine (WebGPU or the fallback): scene.metadata.felEngine says so;
//   - the owner's `gpu.webgpuBadge` knob is on, or the route was asked for by `?engine=route`: the corner label is shown;
//   - the page was opened with `?gpuproof=1` on a dev / agent run: window.__FEL_GPU_PROOF__ is published (proofHook.ts).
import type { AbstractEngine, Scene } from '@babylonjs/core';
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { engineChoice } from '../createEngine';
import { routeOutcomeOf, type RouteOutcome } from './engineRoute';
import { makeProofHook, proofAskFrom, type ProofHook } from './proofHook';
import { webgpuBadgeOn } from './switches';

/** What scene.metadata.felEngine holds when the route decided the engine. */
export interface SceneEngineNote { backend: 'webgpu' | 'webgl'; reason: string; detail: string }

/** Pure: the label's words. Plain: an engine name and, when the route stepped aside, why. */
export function badgeText(backend: string, outcome: RouteOutcome | null): string {
  const name = backend === 'webgpu' ? 'WebGPU' : backend === 'webgl1' ? 'WebGL1' : 'WebGL2';
  if (!outcome) return name;
  return outcome.backend === 'webgpu' ? `${name} · route` : `${name} · route off: ${outcome.reason === 'probe' && outcome.probe ? outcome.probe.reason : outcome.reason}`;
}

function pageSearch(): string {
  try { return typeof window === 'undefined' ? '' : window.location.search; } catch { return ''; }
}

const BADGE_ID = 'fel-engine-badge';

function mountBadge(text: string, title: string): (() => void) | null {
  if (typeof document === 'undefined') return null;
  document.getElementById(BADGE_ID)?.remove();   // one label a page: the newest engine's
  const el = document.createElement('div');
  el.id = BADGE_ID;
  el.textContent = text;
  el.title = title;
  el.setAttribute('aria-hidden', 'true');   // an owner's dev label, not part of the game
  el.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:2147483000;padding:2px 6px;border-radius:4px;font:11px/1.4 ui-monospace,monospace;color:#e5e7eb;background:rgba(17,24,39,.72);pointer-events:none;';
  document.body.appendChild(el);
  return () => { el.remove(); };
}

export interface EngineNoteHandle { note: SceneEngineNote | null; badge: boolean; proof: ProofHook | null; dispose(): void }

/**
 * lookStack: the scene has its engine. Returns null (and does nothing) unless the route decided this engine, the badge is
 * wanted, or a proof run asked for the recorder.
 */
export function noteEngineOnScene(scene: Scene, engine: AbstractEngine, modeId: string, tier: string): EngineNoteHandle | null {
  const outcome = routeOutcomeOf(engine);
  const search = pageSearch();
  const wantBadge = webgpuBadgeOn() || (!!outcome && outcome.explicit);
  const wantProof = proofAskFrom(search) && devOrAgentHooks();
  if (!outcome && !wantBadge && !wantProof) return null;

  let note: SceneEngineNote | null = null;
  if (outcome) {
    note = { backend: outcome.backend, reason: outcome.reason, detail: outcome.detail };
    (scene.metadata ??= {}).felEngine = note;
  }
  const backend = engineChoice(engine)?.backend ?? ((engine as unknown as { isWebGPU?: boolean }).isWebGPU ? 'webgpu' : 'webgl2');
  const unbadge = wantBadge ? mountBadge(badgeText(backend, outcome), outcome?.detail ?? engineChoice(engine)?.note ?? '') : null;

  let proof: ProofHook | null = null;
  const w = typeof window !== 'undefined' ? (window as unknown as { __FEL_GPU_PROOF__?: ProofHook }) : null;
  if (wantProof && w) {
    proof = makeProofHook({ engine, scene, modeId, tier });
    w.__FEL_GPU_PROOF__ = proof;
  }
  let done = false;
  const dispose = () => {
    if (done) return;
    done = true;
    unbadge?.();
    if (proof) { try { if (proof.recording()) proof.stop(); } catch { /* the engine went first */ } }
    if (w && proof && w.__FEL_GPU_PROOF__ === proof) delete w.__FEL_GPU_PROOF__;
  };
  try { scene.onDisposeObservable.addOnce(dispose); } catch { /* a scene without the observable (a fake) */ }
  return { note, badge: !!unbadge, proof, dispose };
}
