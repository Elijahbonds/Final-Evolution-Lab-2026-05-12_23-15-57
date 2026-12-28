'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { readToast } from '@/components/ui/fel/toast';
import { Loader2, Shirt, Palette, Check, Coins, Sparkles, Undo2, Redo2, Shuffle, Lock, Unlock, Camera, RotateCw, SplitSquareHorizontal, FlipHorizontal, ClipboardPaste, Sun, X } from 'lucide-react';
import { newIdempotencyKey } from '@/lib/wallet/client';
import { LookConsent } from '@/components/creator/look-consent';
import { askForDeviceLook, readConsent, readLocalLook, writeConsent, writeLocalLook, type StoredConsent } from '@/lib/creator/localLook';
import { closetSaveRequest, decideLookHold } from '@/lib/creator/lookPrivacy';
import { invalidateIdentity } from '@/lib/babylon/core/characterPipeline';
import { canEquip as canEquipItem } from '@/lib/closet/ownership';
import { PublishLookAsCard } from '@/components/pipelines/publish-look';   // PIPELINES (2026-10-06)
import {
  SKIN_TONES, FACE_SHAPES, HAIR_STYLES, HAIR_COLORS, EYE_SHAPES, EYE_COLORS,
  BROWS, MOUTHS, NOSES, defaultFace, defaultEquipped, defaultJersey, sanitizeJersey, SLOTS,
  wearablesForSlot, getWearable, wearableLabel, type FaceConfig, type WearableSlot, type JerseyConfig,
} from '@/lib/closet/wearable-catalog';
import { FACE_MORPH_NAMES, faceFieldRenders, faceOptionRenders, type FaceField } from '@/lib/babylon/core/faceMorphs';
import { SIGNED_FACE_MORPHS, faceMorphsOn } from '@/lib/babylon/core/faceMorphSwitch';
import { closetFaceSliders } from '@/lib/creator/look/faceMorphList';
import { accessoriesForEquipped, wornPartsForEquipped } from '@/lib/closet/wearableAccessories';
import { CLOTH_KIT_SLOT, MAX_SLOTS, emptyCreatorDoc, type ClothKind, type CreatorCloth, type CreatorMark, type ColourSlot, type CreatorEyes, type CreatorHair, type CreatorPart, type CreatorShape, type CreatorSlotV2, type HideKey, type PaintLayer, type PaintRegion, type SlotBody, type SlotFrame } from '@/lib/creator/look/doc';
import { readCreatorDoc, faceOnly, type StoredFace } from '@/lib/creator/look/storage';
import { BORN_STYLE, hairCover, pickHair, withHairExtras } from '@/lib/creator/look/hair';
import {
  addSlot, blankSlot, canAddSlot, duplicateSlot, ensureSlots, heroBodyForSlot, mergeDeviceNumbers, newSlotId, newSlotLabel,
  removeSlot, renameSlot, replaceSlot, slotBodyOf, slotFace, withFace,
} from '@/lib/creator/look/slots';
import { decodeSlotCode, encodeSlotCode, type DecodeError } from '@/lib/creator/look/shareCode';
import type { HeroBodyKind } from '@/lib/babylon/core/heroBody';
import { SlotBar } from '@/components/closet/slot-bar';
import { BodyControls, ColourRow, EyeControls, HideControls } from '@/components/closet/character-controls';
import { effectivePalette } from '@/lib/creator/look/palette';
import { canRedo, canUndo, createHistory, pushHistory, redo, undo, type History } from '@/lib/creator/look/history';
import { RANDOM_SECTIONS, RANDOM_SECTION_FIELDS, randomiseLook, randomiseShape, type RandomSection, type ShapeRandomSection } from '@/lib/creator/look/randomise';
import { sanitizeSlotPresentation, sanitizeStampText } from '@/lib/creator/look/sanitize';
// CREATOR-PLAN phase 4d: the Studio — the stage around the preview, and what the editor tells it
import type { StudioApi, StudioEvents, PreviewLook } from '@/components/closet/avatar-preview';
import { HistoryStrip } from '@/components/closet/studio/history-strip';
import { WalkthroughCard } from '@/components/closet/studio/walkthrough-card';
import { toolRail, walkthroughPlaces } from '@/components/closet/sideways';   // look pass C3 (ui.closetSideways)
import { closetSidewaysOn } from '@/lib/ui/closetSideways';
// the outfit pass (2026-12-26): whole outfits (closet.outfits) and the earned looks in the slot lists (closet.wearEarned)
import { OutfitsBrowse } from '@/components/closet/outfits-browse';
import { closetItemsForSlot } from '@/lib/closet/closetShelf';
import { closetOutfitSwingOn, closetOutfitsOn, closetWearEarnedOn } from '@/lib/outfits/switches';
import type { OutfitLook } from '@/lib/outfits/wear';
import { BUILDER_KEPT_TABS, BUILDER_TABS, builderStudioTab, builderTabsOn, type BuilderTabId } from '@/lib/ui/closetBuilderTabs';
import { subscribeFeel } from '@/lib/feel-panel/feel';
import { BuilderTabBar, BuilderPanel } from '@/components/closet/builder-tabs';
import { TabTools } from '@/components/closet/tab-tools';   // quality pass 9 (chars.builderTabs, ships 0)
import { SKETCH_ONLY_HEADING, SKETCH_ONLY_NOTE, builderTabsOn as toolRowOn, guideFor, resetTab, tabIsAtStart } from '@/lib/creator/look/studio/tabGuide';
import type { VoiceChoice } from '@/lib/creator/look/doc';
import { STUDIO_SHOTS, type StudioFocus, type StudioTab } from '@/lib/creator/look/studio/framing';
import { cycle, isFieldTarget, keyAction, type StudioAction } from '@/lib/creator/look/studio/input';
import { isBigChange, jumpHistory, keepCopy, stripEntries, visibleEntries } from '@/lib/creator/look/studio/historyStrip';
import { STUDIO_POSES, STUDIO_VENUES, backdropFor, type StudioVenue } from '@/lib/creator/look/studio/poses';
import { WALK_COPY, WALK_DONE, WALK_START, rememberWalk, walkCurrent, walkReduce, walkSeen, type WalkEvent, type WalkState } from '@/lib/creator/look/studio/walkthrough';
import { fitsBudget, updatePart } from '@/lib/creator/look/parts';
import { REGION_LABELS, newLayer, updateLayer } from '@/lib/creator/look/paint';
import { readBuilderBar } from '@/lib/creator/look/builderKnob';   // lane/builder-bar: art.builderBar
import { tattooKind } from '@/lib/creator/look/tattooPlaces';
import { FacePanel } from '@/components/closet/face-panel';
import { humanShapes, wearFace } from '@/lib/creator/look/faces';
import { OWN_BRAIDS, canFor, styleWorn } from '@/lib/babylon/core/heroOneWho';
import { withSkin } from '@/lib/creator/look/skin';
import { clothLabel, randomiseClothes, resolveCloth } from '@/lib/creator/look/clothes';
import type { FeelCue } from '@/lib/babylon/creator/studio/feel';
// NEXUS STUDIO "Edit in the Closet" (studio-4b, docs/NEXUS-STUDIO.md §12): /closet?studioEdit=<session> opens ONE character from
// the Studio's hand-off on this device, saves nothing to the account or the device's look, and hands the edited code back.
import { CLOSET_EDIT_PARAM, readClosetEdit, writeClosetReturn, type ClosetEditSession } from '@/lib/nexus-studio/castCloset';
import { browserKV } from '@/lib/nexus-studio/storage';

// The 3D preview is client-only (Babylon engine on a canvas) — never SSR it.
const AvatarPreview = dynamic(() => import('@/components/closet/avatar-preview'), { ssr: false });
// CREATOR-PLAN phase 2: the Parts tab (place generic shapes on any bone).
const PartsTab = dynamic(() => import('@/components/closet/parts-tab').then((m) => m.PartsTab), { ssr: false });
// CREATOR-PLAN phase 3: the Paint tab (fills, patterns, stamps, text, suit mode).
const PaintTab = dynamic(() => import('@/components/closet/paint-tab').then((m) => m.PaintTab), { ssr: false });
// CREATOR-PLAN phase 4b: the Shape tab (proportions, bulk, the Studio size).
const ShapeTab = dynamic(() => import('@/components/closet/shape-tab').then((m) => m.ShapeTab), { ssr: false });
// STORE-READY B1: the face scan (and its tasks-vision + Google model downloads) exists only behind FACE_SCAN_ENABLED —
// it is rendered only under the faceScan prop, and the module loads only then.
const FaceScanCapture = dynamic(() => import('@/components/facescan/face-scan-capture').then((m) => m.FaceScanCapture), { ssr: false });
// CREATOR-PLAN phase 4e: the Clothing tab (code-built clothes from the body itself; free).
const ClothesTab = dynamic(() => import('@/components/closet/clothes-tab').then((m) => m.ClothesTab), { ssr: false });
// 2026-10-07 (the hair expansion): the Hair tab — four packs of code-built styles, a second colour, accessories, beards.
const HairTab = dynamic(() => import('@/components/closet/hair-tab').then((m) => m.HairTab), { ssr: false });
// CREATOR-PLAN phase 4d: photo mode (loaded when opened).
const PhotoMode = dynamic(() => import('@/components/closet/studio/photo-mode').then((m) => m.PhotoMode), { ssr: false });
/** A Closet item's shown name (its display label; the stored name stays what a saved build names). */
const labelOf = (itemId: string): string | null => { const w = getWearable(itemId); return w ? wearableLabel(w) : null; };

/** The editor's tabs, in order (the pad's shoulder buttons and the [ ] keys cycle them). */
const STUDIO_TABS: readonly StudioTab[] = ['face', 'hair', 'shape', 'parts', 'paint', 'clothes', 'wear', 'skins'];
/** Soft UI sounds and haptics, loaded on first use (SoundKit stays out of the page's first bundle). */
const cue = (c: FeelCue) => { void import('@/lib/babylon/creator/studio/feel').then((m) => m.feel(c)).catch(() => undefined); };

type Equipped = Record<WearableSlot, string | null>;
type CardSkin = { id: string; displayName: string; accent: string; rarity: string };

// The free starters come from lib/closet/ownership.ts — the server decides entitlement and this screen
// must not hold a second opinion about it.

function Chip({ label, active, onClick, accent = '#00E5FF' }: { label: string; active: boolean; onClick: () => void; accent?: string }) {
  return (
    <button
      onClick={onClick}
      className="min-h-11 rounded-full px-3 py-1.5 text-xs font-medium transition"
      style={{
        backgroundColor: active ? accent : 'rgba(255,255,255,0.05)',
        color: active ? '#050505' : 'rgba(255,255,255,0.75)',
        border: `1px solid ${active ? accent : 'rgba(255,255,255,0.12)'}`,
      }}
    >
      {label}
    </button>
  );
}

/** Lightweight CSS face preview driven by FaceConfig (no 3D dependency here). */
function FacePreview({ face, accent }: { face: FaceConfig; accent: string }) {
  const radius = face.faceShape === 'Round' ? '50%' : face.faceShape === 'Square' ? '22%' : face.faceShape === 'Long' ? '46% 46% 42% 42%' : '46% 46% 50% 50%';
  return (
    <div className="relative mx-auto" style={{ width: 140, height: 168 }}>
      {/* hair back */}
      <div className="absolute left-1/2 top-2 -translate-x-1/2" style={{ width: 128, height: 120, backgroundColor: face.hairColor, borderRadius: '50% 50% 40% 40%', opacity: face.hairStyle === 'Bald' ? 0 : 1 }} />
      {/* face */}
      <div className="absolute left-1/2 top-6 -translate-x-1/2" style={{ width: 104, height: 124, backgroundColor: face.skinTone, borderRadius: radius, boxShadow: `inset -8px -10px 18px rgba(0,0,0,0.25)` }}>
        {/* brows */}
        <div className="absolute" style={{ top: 44, left: 20, width: 22, height: 4, backgroundColor: face.hairColor, borderRadius: 4, transform: face.brows === 'Arched' ? 'rotate(-8deg)' : 'none' }} />
        <div className="absolute" style={{ top: 44, right: 20, width: 22, height: 4, backgroundColor: face.hairColor, borderRadius: 4, transform: face.brows === 'Arched' ? 'rotate(8deg)' : 'none' }} />
        {/* eyes */}
        <div className="absolute" style={{ top: 52, left: 22, width: 18, height: face.eyeShape === 'Monolid' ? 7 : 11, backgroundColor: '#fff', borderRadius: '50%' }}>
          <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: 8, height: 8, borderRadius: '50%', backgroundColor: face.eyeColor }} />
        </div>
        <div className="absolute" style={{ top: 52, right: 22, width: 18, height: face.eyeShape === 'Monolid' ? 7 : 11, backgroundColor: '#fff', borderRadius: '50%' }}>
          <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: 8, height: 8, borderRadius: '50%', backgroundColor: face.eyeColor }} />
        </div>
        {/* nose */}
        <div className="absolute left-1/2 -translate-x-1/2" style={{ top: 66, width: face.nose === 'Wide' ? 16 : 9, height: 22, backgroundColor: 'rgba(0,0,0,0.10)', borderRadius: '40% 40% 50% 50%' }} />
        {/* mouth */}
        <div className="absolute left-1/2 -translate-x-1/2" style={{ top: 96, width: face.mouth === 'Wide' ? 42 : face.mouth === 'Full' ? 34 : 28, height: face.mouth === 'Full' ? 10 : 6, backgroundColor: '#c0596b', borderRadius: 8 }} />
      </div>
      {/* hair front accent for styles */}
      {face.hairStyle !== 'Bald' && (
        <div className="absolute left-1/2 top-3 -translate-x-1/2" style={{ width: 110, height: 34, backgroundColor: face.hairColor, borderRadius: '50% 50% 30% 30%' }} />
      )}
      <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full px-2 py-0.5 text-[12px] font-semibold" style={{ backgroundColor: accent, color: '#050505' }}>{face.hairStyle}</div>
    </div>
  );
}

/** IMPROVE (2026-10-06): options with no 3D effect yet say so (faceMorphs.faceOptionRenders), instead of pretending. */

const PASTE_ERRORS: Record<DecodeError, string> = {
  empty: 'Paste a share code first.',
  too_long: 'That code is too long to be a character.',
  not_a_code: 'That is not a share code (they start with FEL).',
  unsupported_version: 'That code is from a newer version, or this browser cannot unpack it.',
  corrupt: 'That code is damaged — check it was copied whole.',
  invalid: 'That code holds no character.',
};

export function ClosetView({ adult = false, fullBleed = false, faceScan: faceScanFlag = false }: { adult?: boolean; fullBleed?: boolean; /** STORE-READY B1: /closet passes isFaceScanEnabled(); default OFF everywhere else (dev/studio). */ faceScan?: boolean }) {
  // CREATOR-PLAN phase 4a (owner, 2026-10-06: "5 max slots"): the Closet edits ONE CHARACTER at a time, the selected
  // slot. Its working copy is an undo history of that slot alone (phase 1's history held the whole face, slots and all,
  // in every step): switching slots is not a step, and each slot keeps its own history while you switch between them.
  // `face` / `setFace` are that slot seen as the StoredFace the editors already speak (slots.slotFace / withFace), so
  // every editor below is unchanged; a slider or colour drag still passes a group so the whole drag is one step.
  const initial = useMemo(() => ensureSlots(defaultFace(), 'male'), []);
  const [slots, setSlots] = useState<CreatorSlotV2[]>(initial.slots);
  const [activeId, setActiveId] = useState(initial.active);
  const [selectedId, setSelectedId] = useState(initial.active);
  const [hist, setHist] = useState<History<CreatorSlotV2>>(() => createHistory<CreatorSlotV2>(initial.slots[0]));
  const stash = useRef(new Map<string, History<CreatorSlotV2>>());
  const [savedSig, setSavedSig] = useState('');
  const [scanOwned, setScanOwned] = useState(false);
  const [serverBody, setServerBody] = useState<HeroBodyKind>('kit-male');
  const slot = hist.present;
  const face = useMemo(() => slotFace(slot) as StoredFace, [slot]);
  const setFace = (next: StoredFace | ((p: StoredFace) => StoredFace), group?: string) =>
    setHist((h) => pushHistory(h, withFace(h.present, typeof next === 'function' ? next(slotFace(h.present) as StoredFace) : next), group));
  const setSlot = (fn: (s: CreatorSlotV2) => CreatorSlotV2, group?: string) => setHist((h) => pushHistory(h, fn(h.present), group));
  /** every slot, with the working copy in it */
  const allSlots = useMemo(() => replaceSlot(slots, slot), [slots, slot]);
  const [locks, setLocks] = useState<RandomSection[]>([]);
  const [shapeLocks, setShapeLocks] = useState<ShapeRandomSection[]>([]);
  // the selected character's worn items (each slot wears its own; the save filters them through what you own)
  const equipped = useMemo(() => ({ ...defaultEquipped(), ...(slot.equipped ?? {}) }) as Equipped, [slot]);
  const setEquipped = (fn: (p: Equipped) => Equipped) => setSlot((s) => ({ ...s, equipped: fn({ ...defaultEquipped(), ...(s.equipped ?? {}) } as Equipped) }));
  const [jersey, setJersey] = useState<JerseyConfig>(defaultJersey());
  const [owned, setOwned] = useState<Set<string>>(new Set());
  const [skins, setSkins] = useState<CardSkin[]>([]);
  const [skinCardId, setSkinCardId] = useState<string | null>(null);
  const [tab, setTab] = useState<StudioTab>('face');
  // CREATOR-PLAN phase 4c: the face sliders come from the morph targets the LOADED body carries (the preview reports them
  // on every spawn), so a morph baked into the GLB in phase 5 appears here without code; the forge's seven until it reports
  const [morphNames, setMorphNames] = useState<string[]>(() => [...FACE_MORPH_NAMES]);
  const faceSliders = useMemo(() => closetFaceSliders(morphNames, faceMorphsOn()), [morphNames, faceMorphsOn()]);
  const finished = faceSliders.length > FACE_MORPH_NAMES.length;   // the body on the stage is a finished one: every option shows on it
  const hairWorn = finished ? styleWorn(canFor(slot.body === 'female' ? 'kit-female' : 'kit-male'), face.hairStyle, face.creator?.hair?.picked) : face.hairStyle;   // what stands on the stage, by its own name
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [buying, setBuying] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [consent, setConsent] = useState<StoredConsent>({ saveLookNumbers: false, modelTraining: false });
  const hydrated = useRef(false);
  /** lane/look-keep: what this page showed first. Until that changes, a look this device already keeps is not written over. */
  const opened = useRef<string | null>(null);
  /** The server gave no answer: what is on screen is the device's copy, not the account's. */
  const unread = useRef(false);
  /** The account has no saved character and this device keeps one: the player is asked which to open (askForDeviceLook). */
  const [askDevice, setAskDevice] = useState(false);
  /** Until the answer, and after "Start fresh" until the first save, the device's copy is not written to. */
  const deviceKept = useRef(false);
  // ── CREATOR-PLAN phase 4d: the Studio's own state (none of it is saved; it is how the editor is looked at) ──
  const studioApi = useRef<StudioApi | null>(null);
  const [partSel, setPartSel] = useState<string | null>(null);
  const [layerSel, setLayerSel] = useState<string | null>(null);
  // CREATOR-PLAN phase 4e: the Clothing tab's selection and its randomise locks
  const [clothSel, setClothSel] = useState<string | null>(null);
  const [clothLocks, setClothLocks] = useState<ClothKind[]>([]);
  /** art.builderBar: the new builder (closer camera, light on the face, tabs first, tattoos in the skin). Off: this page as it was. */
  const [bar] = useState(readBuilderBar);
  const mineRef = useRef<HTMLDivElement>(null);
  const [autoSpin, setAutoSpinState] = useState(!bar);
  const [pose, setPose] = useState('idle');
  const [venue, setVenueState] = useState<StudioVenue['id']>('studio');
  const [showPose, setShowPose] = useState(false);
  const [compare, setCompare] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  // look pass C3 (ui.closetSideways): read after mount (the feel panel lives in the browser)
  const [sideways, setSideways] = useState(false);
  useEffect(() => { setSideways(closetSidewaysOn()); }, []);
  // Quality Phase 2 builder tabs (ui.closetBuilderTabs): read after mount, as the feel panel lives in the browser.
  const [builderOn, setBuilderOn] = useState(false);
  const [builderTab, setBuilderTab] = useState<BuilderTabId | null>('body');
  useEffect(() => {
    const sync = () => setBuilderOn(builderTabsOn() && !bar);   // the new builder (art.builderBar) has its own tabs, and the finished faces live there
    sync();
    return subscribeFeel(sync);
  }, []);
  // quality pass 9 (chars.builderTabs, ships 0): one tool row on every tab. Read after mount, so the first paint is the Studio as before.
  const [tabsOn, setTabsOn] = useState(false);
  useEffect(() => { setTabsOn(toolRowOn()); }, []);
  const [openPaste, setOpenPaste] = useState(0);
  const [tapped, setTapped] = useState<{ region: PaintRegion; finest: PaintRegion; xy: { x: number; y: number } | null } | null>(null);
  const [walk, setWalk] = useState<WalkState>(WALK_DONE);
  const [offer, setOffer] = useState<{ before: CreatorSlotV2 } | null>(null);
  /** the look each slot had when it was opened or last saved — what Before shows */
  const baseline = useRef(new Map<string, CreatorSlotV2>());
  /** NEXUS STUDIO: set when this tab edits a Studio character (nothing is read from or saved to the account then).
   *  `numbers`: the code that came in carried face sculpt numbers (the code's `k.sliders`); only then do they go back. */
  const [studioEdit, setStudioEdit] = useState<(ClosetEditSession & { numbers: boolean }) | null>(null);
  /** STORE-READY B1's flag, and never while editing a Studio character: a scan is face data, and that tab has no consent step */
  const faceScan = faceScanFlag && !studioEdit;

  useEffect(() => {
    (async () => {
      // lane/look-keep: no answer from the server (offline, an error): the device's own copy opens, whoever it is. A blank character stood here, and the
      // effect below then saved it over everything the device held.
      let answered = false;
      const openDevice = (kind: HeroBodyKind): void => {
        const local = readLocalLook(); unread.current = true; if (!local?.face) return;
        loadSlots({ ...local.face }, slotBodyOf(kind), { ...defaultEquipped(), ...(local.equipped ?? {}) });
        if (local.jersey) setJersey(sanitizeJersey(local.jersey));
      };
      try {
        // only a hand-off URL touches the hand-off (browserKV probes storage with a write; a plain /closet does nothing new)
        const param = new URLSearchParams(window.location.search).get(CLOSET_EDIT_PARAM);
        const se = param ? readClosetEdit(browserKV(), param) : null;
        const sr = se ? await decodeSlotCode(se.code) : null;
        if (se && sr?.ok) {
          const s: CreatorSlotV2 = {
            id: 'studio', label: sanitizeStampText(se.name) || 'STUDIO', body: sr.slot?.body ?? 'male', base: sr.base, doc: sr.doc, equipped: { ...defaultEquipped() },
            ...(sr.slot?.sliders ? { sliders: sr.slot.sliders } : {}), ...(sr.slot?.frame ? { frame: sr.slot.frame } : {}), ...(sr.slot?.presentation ? { presentation: sr.slot.presentation } : {}),
          };
          setStudioEdit({ ...se, numbers: !!sr.slot?.sliders });
          setSlots([s]); setActiveId(s.id); setSelectedId(s.id); setHist(createHistory(s));
          setSavedSig(JSON.stringify([[s], s.id])); baseline.current = new Map([[s.id, s]]); answered = true;
          return;
        }
        // CREATOR-PLAN phase 4a: hero-body says which body this account plays and whether it owns a scan (a slot may pick it)
        const [res, hb] = await Promise.all([
          fetch('/api/v1/closet'),
          fetch('/api/v1/hero-body').then((r) => (r.ok ? r.json() : null)).catch(() => null) as Promise<{ body?: HeroBodyKind; scanOwned?: boolean } | null>,
        ]);
        const j = await res.json();
        const savedConsent = readConsent();
        const hold = decideLookHold(adult, savedConsent.saveLookNumbers, savedConsent.modelTraining);
        const local = readLocalLook();
        setConsent(savedConsent);
        const kind: HeroBodyKind = hb?.body === 'scan' || hb?.body === 'kit-female' ? hb.body : 'kit-male';
        setServerBody(kind);
        setScanOwned(hb?.scanOwned === true);
        answered = true;
        if (res.ok) {
          let nextFace: StoredFace = { ...defaultFace(), ...(j.look?.face ?? {}) };
          // The server copy is whatever the hold allowed. The device copy wins for the rest (phase 4a: per slot).
          if (!hold.uploadLook && local?.face) nextFace = { ...local.face };
          else if (askForDeviceLook(j.look?.face, local)) { deviceKept.current = true; setAskDevice(true); }
          else if (local?.face && !hold.uploadNumbers) nextFace = mergeDeviceNumbers(nextFace, local.face) as unknown as StoredFace;
          const serverEquipped = { ...defaultEquipped(), ...(j.look?.equipped ?? {}) };
          loadSlots(nextFace, slotBodyOf(kind), !hold.uploadLook && local?.equipped ? { ...defaultEquipped(), ...local.equipped } : serverEquipped);
          setOwned(new Set<string>(j.owned ?? []));
          setSkins(j.skins ?? []);
          setSkinCardId(j.look?.skinCardId ?? null);
          setJersey(!hold.uploadLook && local?.jersey ? sanitizeJersey(local.jersey) : sanitizeJersey(j.look?.jersey ?? defaultJersey()));
        } else openDevice(kind);
      } catch { if (!answered) openDevice('kit-male'); }
      finally { hydrated.current = true; setLoading(false); }
    })();
  }, [adult]);

  // The look the server is not allowed to keep still has to survive a refresh. Phase 4a: every slot, and the face's top
  // level is the playing character (what raceLook and an older reader see).
  const storedFace = useMemo(() => buildStoredFace(allSlots, activeId), [allSlots, activeId]);
  const activeEquippedNow = useMemo(() => ({ ...defaultEquipped(), ...(allSlots.find((s) => s.id === activeId)?.equipped ?? {}) }), [allSlots, activeId]);
  useEffect(() => {
    if (!hydrated.current || loading || studioEdit || deviceKept.current) return;   // a Studio character is not the device's look
    // opening is not a change: only what the player does here reaches the saved look (with nothing saved yet, the look the server gave starts one)
    const shown = JSON.stringify([allSlots, activeId, jersey]), kept = readLocalLook();
    if (opened.current === null) { opened.current = shown; if (kept || unread.current) return; }
    else if (opened.current === shown) return;
    opened.current = '';   // changed: from here on every step is written, a step back to the start included
    writeLocalLook({ ...(kept ?? {}), face: storedFace as FaceConfig, equipped: activeEquippedNow, jersey });
  }, [storedFace, activeEquippedNow, jersey, loading, studioEdit]);
  const sigNow = useMemo(() => JSON.stringify([allSlots, activeId]), [allSlots, activeId]);

  /** Open a face's characters (a look saved before slots becomes one slot), each wearing `eq` unless it has its own. */
  function loadSlots(f: StoredFace, body: SlotBody, eq: Record<string, string | null>) {
    const r = ensureSlots(f, body, eq as CreatorSlotV2['equipped']);
    const list = r.slots.map((s) => (s.equipped ? s : { ...s, equipped: { ...eq } as CreatorSlotV2['equipped'] }));
    stash.current.clear();
    setSlots(list);
    setActiveId(r.active);
    setSelectedId(r.active);
    setHist(createHistory(list.find((s) => s.id === r.active) ?? list[0]));
    setSavedSig(JSON.stringify([list, r.active]));
    baseline.current = new Map(list.map((s) => [s.id, s]));
  }
  /** "Use it": the device's characters open here, not saved yet; Save Look is what sends them to the account. */
  const useDeviceLook = () => {
    const local = readLocalLook(); setAskDevice(false); deviceKept.current = false; if (!local?.face) return;
    opened.current = null;
    loadSlots({ ...local.face }, slotBodyOf(serverBody), { ...defaultEquipped(), ...(local.equipped ?? {}) });
    if (local.jersey) setJersey(sanitizeJersey(local.jersey));
    setSavedSig('device');
  };
  /** Go to a slot of `next` (the slot list after an operation), keeping each slot's own undo history. */
  const goTo = (next: CreatorSlotV2[], id: string) => {
    stash.current.set(selectedId, hist);
    for (const k of [...stash.current.keys()]) if (!next.some((s) => s.id === k)) stash.current.delete(k);
    const target = next.find((s) => s.id === id);
    if (!target) return;
    setSlots(next);
    setSelectedId(id);
    const kept = stash.current.get(id);
    setHist(kept && kept.present === target ? kept : createHistory(target));
    if (!baseline.current.has(id)) baseline.current.set(id, target);
    setPartSel(null); setLayerSel(null); setClothSel(null); setTapped(null); setCompare(false);
  };
  const selectSlot = (id: string) => { if (id !== selectedId) goTo(allSlots, id); };
  const newCharacter = () => {
    if (!canAddSlot(allSlots)) return;
    const s = { ...blankSlot({ id: newSlotId(allSlots), label: newSlotLabel(allSlots), body: slot.body === 'scan' ? 'male' : slot.body }), equipped: { ...defaultEquipped() } };
    goTo(addSlot(allSlots, s), s.id);
  };
  const duplicateCharacter = (id: string) => {
    const next = duplicateSlot(allSlots, id);
    const added = next.find((s) => !allSlots.some((a) => a.id === s.id));
    if (added) goTo(next, added.id);
  };
  const renameCharacter = (id: string, label: string) => {
    const clean = sanitizeStampText(label);
    if (!clean) return;
    if (id === selectedId) setSlot((s) => ({ ...s, label: clean }));
    else setSlots((list) => renameSlot(list, id, clean));
  };
  const deleteCharacter = (id: string) => {
    const r = removeSlot(allSlots, id, activeId);
    if (r.slots === allSlots) return;
    setActiveId(r.active ?? r.slots[0].id);
    if (id === selectedId) { stash.current.delete(id); goTo(r.slots, r.active ?? r.slots[0].id); }
    else { stash.current.delete(id); setSlots(r.slots); }
  };
  const pasteCharacter = async (code: string): Promise<string | null> => {
    const r = await decodeSlotCode(code);
    if (!r.ok) return PASTE_ERRORS[r.error];
    if (!canAddSlot(allSlots)) return `${MAX_SLOTS} characters is the most — delete one first.`;
    const s: CreatorSlotV2 = {
      id: newSlotId(allSlots), label: newSlotLabel(allSlots, 'IMPORT'),
      body: r.slot?.body ?? (slot.body === 'female' ? 'female' : 'male'), base: r.base, doc: r.doc, equipped: { ...defaultEquipped() },
    };
    if (r.slot?.sliders) s.sliders = r.slot.sliders;
    if (r.slot?.frame) s.frame = r.slot.frame;
    if (r.slot?.presentation) s.presentation = r.slot.presentation;
    goTo(addSlot(allSlots, s), s.id);
    toast.success('Added as a new character — Save to keep it.');
    return null;
  };
  const shareCode = (numbers: boolean) => encodeSlotCode(slot, { numbers });
  /** NEXUS STUDIO: the edited character back to the Studio as its own share code. The face sculpt numbers go back only if the
   *  code that came in carried them, so a round trip never adds numbers the Closet's consent step never saw. */
  const backToStudio = async () => {
    if (!studioEdit) return;
    // No name goes back: the label here is the jersey-plate form of the Studio's name (upper case, 12 characters) and this
    // tab has no rename, so sending it would only rename "Nova" to "NOVA" in the Studio on every round trip.
    const code = await encodeSlotCode(slot, { numbers: studioEdit.numbers });
    if (!writeClosetReturn(browserKV(), studioEdit.session, code)) {
      // Share sits in the slot bar, which this tab does not show: copy the code here for the Studio's manual paste
      const copied = await (navigator.clipboard?.writeText(code).then(() => true, () => false) ?? Promise.resolve(false));
      toast.error(copied ? 'The Studio is no longer waiting for this look. Its code is copied: paste it into the character in Nexus Studio.'
        : 'The Studio is no longer waiting for this look. Photo › Code copies its code to paste into Nexus Studio.');
      return;
    }
    toast.success('Sent back to Nexus Studio.');
    walkDo('saved');   // studio-5: the hand-back is this mode's save — it completes the walkthrough's last step (walkthrough-card.tsx)
    window.close();
  };

  const accent = useMemo(() => skins.find((s) => s.id === skinCardId)?.accent || '#00E5FF', [skins, skinCardId]);
  // Draft palette — the same mapping resolveIdentity() applies at spawn time,
  // so the preview and the game can never disagree about what a wearable does.
  const doc = useMemo(() => readCreatorDoc(face), [face]);
  const itemPalette = useMemo(() => ({
    jersey: (equipped.tops && getWearable(equipped.tops)?.accent) || '#00E5FF',
    shorts: (equipped.shorts && getWearable(equipped.shorts)?.accent) || '#0b1220',
    shoes: (equipped.shoes && getWearable(equipped.shoes)?.accent) || '#A855F7',
    accent,
  }), [equipped, accent]);
  // the Creator doc's colours win, exactly as resolveIdentity does at spawn
  const previewPalette = useMemo(() => effectivePalette(itemPalette, doc?.colours), [itemPalette, doc]);
  const previewAccessories = useMemo(() => accessoriesForEquipped(equipped), [equipped]);
  const previewWornParts = useMemo(() => wornPartsForEquipped(equipped), [equipped]);
  const previewFace = useMemo(() => faceOnly(face) as FaceConfig, [face]);
  const setF = (k: keyof FaceConfig, v: string) => {
    setFace((p) => ({ ...p, [k]: v }));
    if (k === 'hairStyle' && doc?.hair?.coachCoily) setHairExtras({ coachCoily: undefined });
  };
  const setSlider = (k: string, v: number) => setFace((p) => ({ ...p, sliders: { ...(p.sliders ?? {}), [k]: v } }), `slider:${k}`);
  /** One kit colour on the Creator doc; null hands the slot back to the equipped item's own colour. */
  const setKitColour = (slot: ColourSlot, hex: string | null) => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    const colours = { ...d.colours };
    if (hex) colours[slot] = hex.toUpperCase(); else delete colours[slot];
    return { ...p, creator: { ...d, colours } };
  }, hex ? `colour:${slot}` : undefined);
  /** The Creator doc's parts (CREATOR-PLAN phase 2). A drag passes a group so it is one undo step. */
  const setParts = (next: CreatorPart[], group?: string) => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    return { ...p, creator: { ...d, parts: next } };
  }, group);
  /** The Creator doc's paint layers (CREATOR-PLAN phase 3). A drag passes a group so it is one undo step. */
  const setPaint = (next: PaintLayer[], group?: string) => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    return { ...p, creator: { ...d, paint: next } };
  }, group);
  /** Phase 4c: paint layers and the player-drawn stamps they use, written together (one undo step; a stroke is one). */
  const setPaintMarks = (next: PaintLayer[], marks: CreatorMark[], group?: string) => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    const out = { ...d, paint: next };
    if (marks.length) out.marks = marks; else delete out.marks;
    return { ...p, creator: out };
  }, group);
  /** Suit mode and the layers it comes with, as one undo step. */
  const setSuit = (on: boolean, paint: PaintLayer[]) => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    return { ...p, creator: { ...d, paint, flags: { ...d.flags, suit: on } } };
  });
  /** Phase 4e: the doc's code-built clothes (innermost first). A drag passes a group so it is one undo step. */
  const setClothes = (next: CreatorCloth[], group?: string) => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    const out = { ...d };
    if (next.length) out.clothes = next; else delete out.clothes;
    return { ...p, creator: out };
  }, group);
  /** The outfit pass (2026-12-26): what an outfit reads and writes on the selected character, as one undo step. */
  const outfitLook = useMemo<OutfitLook>(() => ({ equipped, clothes: doc?.clothes ?? [], parts: doc?.parts ?? [], colours: doc?.colours ?? {} }), [equipped, doc]);
  const setOutfitLook = (next: OutfitLook, group?: string) => setSlot((s) => {
    const f = slotFace(s) as StoredFace;
    const d = readCreatorDoc(f) ?? emptyCreatorDoc();
    const out = { ...d, parts: [...next.parts], colours: { ...next.colours } as typeof d.colours };
    if (next.clothes.length) out.clothes = [...next.clothes]; else delete out.clothes;
    return { ...withFace(s, { ...f, creator: out }), equipped: { ...defaultEquipped(), ...next.equipped } };
  }, group);
  const rollClothes = () => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    const next = randomiseClothes(d.clothes ?? [], clothLocks, Math.random);
    const out = { ...d };
    if (next.length) out.clothes = next; else delete out.clothes;
    return { ...p, creator: out };
  });
  /** 2026-10-07 (the hair expansion): the doc's hair extras — a second colour, accessories, a beard (re-sanitised; an
   *  emptied block is dropped). A picker drag passes a group so it is one undo step. */
  const setHairExtras = (patch: Partial<Record<keyof CreatorHair, unknown>>, group?: string) => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    return { ...p, creator: withHairExtras(d, patch) };
  }, group);
  /** The procedural eyes block (phase 4a). Defaults are dropped by the sanitiser, so an untouched look carries nothing. */
  const setEyes = (e: CreatorEyes, group?: string) => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    return { ...p, creator: { ...d, eyes: e } };
  }, group);
  /** What the doc hides (phase 4a), as one undo step. */
  const setEars = (colour: string | null, group?: string) => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    const out = { ...d };
    if (colour) out.ears = { colour: colour.toUpperCase() }; else delete out.ears;
    return { ...p, creator: out };
  }, group);
  const setVoice = (choice: VoiceChoice | null) => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    const out = { ...d };
    if (choice) out.voice = { choice }; else delete out.voice;
    return { ...p, creator: out };
  });
  const setHide = (h: Partial<Record<HideKey, true>>) => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    return { ...p, creator: { ...d, flags: { ...d.flags, hide: h } } };
  });
  /** The Creator doc's shape (CREATOR-PLAN phase 4b): proportions and bulk. A drag passes a group so it is one undo step. */
  const setShape = (next: CreatorShape, group?: string) => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    return { ...p, creator: { ...d, shape: { ...next, face: d.shape.face } } };
  }, group);
  /** The slot's Studio size (phase 4b): a slot field, never the doc, so no mode can read it. */
  const setPresentation = (scale: number | null, group?: string) => setSlot((s) => {
    const n = { ...s };
    const p = scale == null ? undefined : sanitizeSlotPresentation({ scale });
    if (p) n.presentation = p; else delete n.presentation;
    return n;
  }, group);
  const rollShape = () => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    return { ...p, creator: { ...d, shape: randomiseShape(d.shape, shapeLocks) } };
  });
  const roll = () => setFace((p) => {
    const r = randomiseLook({ face: faceOnly(p) as FaceConfig, doc: readCreatorDoc(p) }, locks);
    return { ...p, ...r.face, ...(r.doc ? { creator: r.doc } : {}) };
  });
  // ── CREATOR-PLAN phase 4d: the Studio ──────────────────────────────────────────────────────────────────────────
  /** Edit the doc's parts / paint from their CURRENT value (a drag fires faster than React renders; `group` makes it one
   *  undo step). */
  const editParts = (fn: (parts: CreatorPart[]) => CreatorPart[], group?: string) => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    return { ...p, creator: { ...d, parts: fn(d.parts) } };
  }, group);
  const editPaint = (fn: (paint: PaintLayer[]) => PaintLayer[], group?: string) => setFace((p) => {
    const d = readCreatorDoc(p) ?? emptyCreatorDoc();
    return { ...p, creator: { ...d, paint: fn(d.paint) } };
  }, group);
  const selectedPart = useMemo(() => (tab === 'parts' ? doc?.parts.find((p) => p.id === partSel) ?? null : null), [tab, doc, partSel]);
  const selectedLayer = useMemo(() => doc?.paint.find((l) => l.id === layerSel) ?? null, [doc, layerSel]);
  const selectedCloth = useMemo(() => (tab === 'clothes' ? doc?.clothes?.find((c) => c.id === clothSel) ?? null : null), [tab, doc, clothSel]);
  const sticker = tab === 'paint' && selectedLayer && (selectedLayer.type === 'stamp' || selectedLayer.type === 'text' || selectedLayer.type === 'mark' || (selectedLayer.type === 'tattoo' && tattooKind(selectedLayer.art!) === 'piece')) ? selectedLayer : null;
  const clothFocus = selectedCloth ? resolveCloth(selectedCloth) : null;
  const focus: StudioFocus = tab === 'parts' && selectedPart ? { kind: 'part', bone: selectedPart.bone }
    : tab === 'paint' && selectedLayer ? { kind: 'layer', region: selectedLayer.region }
      : clothFocus ? { kind: 'cloth', cloth: clothFocus.kind, long: clothFocus.hem === 'thigh' || clothFocus.hem === 'knee', hood: clothFocus.hood === 'up' } : null;
  const setAutoSpin = (on: boolean) => { setAutoSpinState(on); studioApi.current?.setAutoSpin(on); };
  const setVenue = (v: StudioVenue['id']) => { setVenueState(v); studioApi.current?.setVenue(v); };
  const playPose = (id: string) => { setPose(id); studioApi.current?.playPose(id); };
  /** Mirror the selected part or layer (a mirrored part costs two of the 64). */
  const toggleMirror = () => {
    if (tab === 'parts' && selectedPart) {
      if (!selectedPart.mirror && !fitsBudget(doc?.parts ?? [], 1)) { cue('deny'); readToast.error('No room for a mirror copy — the parts budget is full.'); return; }
      editParts((ps) => updatePart(ps, selectedPart.id, { mirror: !selectedPart.mirror }));
    } else if (tab === 'paint' && selectedLayer) editPaint((ls) => updateLayer(ls, selectedLayer.id, { mirror: !selectedLayer.mirror }));
  };
  /** A tap on the body's region → a new layer there (a stamp lands where the tap was). */
  const addAt = (type: 'fill' | 'pattern' | 'stamp' | 'tattoo') => {
    if (!tapped) return;
    const colours = type === 'tattoo' ? ['#1A1D22'] : type === 'fill' ? [previewPalette.accent.toUpperCase()] : [previewPalette.accent.toUpperCase(), '#FFFFFF'];
    const over: Partial<PaintLayer> = type === 'stamp' || type === 'tattoo'
      ? { ...(bar ? { wrap: 2 as const } : {}), region: tapped.finest, at: { x: tapped.xy?.x ?? 0.5, y: tapped.xy?.y ?? 0.5, rot: 0, scale: 1, stretch: 1 } }
      : { ...(bar ? { wrap: 2 as const } : {}), region: tapped.region };
    const l = newLayer(doc?.paint ?? [], type, colours, over);
    if (!l) { cue('deny'); toast.error('The paint budget is full.'); return; }
    editPaint((ls) => [...ls, l]);
    if (builderOn) setBuilderTab(null); setTab('paint'); setLayerSel(l.id); setTapped(null);
  };
  const events: StudioEvents = {
    onTapBody: ({ region, finest, xy }) => {
      if (tab === 'paint' && selectedLayer) {
        // the selected layer goes where the tap was: a stamp to the spot, a fill or a pattern to the region
        if (sticker && xy) editPaint((ls) => updateLayer(ls, sticker.id, { region: finest, at: { ...sticker.at, x: xy.x, y: xy.y } }));
        else editPaint((ls) => updateLayer(ls, selectedLayer.id, { region }));
        setTapped(null);
      } else setTapped({ region, finest, xy });
    },
    onTapPart: (id) => { if (builderOn) setBuilderTab(null); setTab('parts'); setPartSel(id); setTapped(null); },
    onTapEmpty: () => { setTapped(null); if (tab === 'parts') setPartSel(null); if (tab === 'paint') setLayerSel(null); },
    onMovePart: (id, at, group) => editParts((ps) => updatePart(ps, id, at), group),
    onTransformPart: (id, patch, group) => editParts((ps) => updatePart(ps, id, patch), group),
    onMoveSticker: (id, at, group) => editPaint((ls) => updateLayer(ls, id, { region: at.region, at: { ...(ls.find((l) => l.id === id)?.at ?? { rot: 0, scale: 1, stretch: 1, x: 0.5, y: 0.5 }), x: at.x, y: at.y } }), group),
    onPadAction: (a) => act(a),
    onSpin: (on) => setAutoSpinState(on),
  };
  /** One Studio action, from a key, a pad button or a HUD button. */
  const act = (a: StudioAction) => {
    if (typeof a === 'object') { studioApi.current?.setShot(a.shot); return; }
    switch (a) {
      case 'undo': setHist(undo); cue('undo'); break;
      case 'redo': setHist(redo); cue('undo'); break;
      case 'prevTab': case 'nextTab':
        if (builderOn) {
          const order: string[] = [...BUILDER_TABS.map((b) => b.id), ...BUILDER_KEPT_TABS];
          const next = cycle(order, builderTab ?? tab, a === 'nextTab' ? 1 : -1);
          const b = BUILDER_TABS.find((x) => x.id === next);
          if (b) { setBuilderTab(b.id); setTab(builderStudioTab(b.id)); } else { setBuilderTab(null); setTab(next as StudioTab); }
        } else setTab((t) => cycle(STUDIO_TABS, t, a === 'nextTab' ? 1 : -1));
        break;
      case 'prevItem': case 'nextItem': {
        const dir = a === 'nextItem' ? 1 : -1;
        if (tab === 'parts' && doc?.parts.length) setPartSel((id) => cycle(doc.parts.map((p) => p.id), id ?? doc.parts[0].id, dir));
        else if (tab === 'paint' && doc?.paint.length) setLayerSel((id) => cycle(doc.paint.map((l) => l.id), id ?? doc.paint[0].id, dir));
        else if (tab === 'clothes' && doc?.clothes?.length) setClothSel((id) => cycle(doc.clothes!.map((c) => c.id), id ?? doc.clothes![0].id, dir));
        break;
      }
      case 'photo': setPhotoOpen(true); break;
      case 'beforeAfter': setCompare((c) => !c); break;
      case 'turntable': setAutoSpin(!autoSpin); break;
      case 'mirror': toggleMirror(); break;
      case 'shotIn': studioApi.current?.setShot('in'); break;
      case 'shotOut': studioApi.current?.setShot('out'); break;
      case 'back': if (photoOpen) setPhotoOpen(false); else if (compare) setCompare(false); else if (tapped) setTapped(null); else { setPartSel(null); setLayerSel(null); setClothSel(null); } break;
      default: break;
    }
  };
  const actRef = useRef(act);
  actRef.current = act;
  // Ctrl/Cmd+Z undoes, Shift+Ctrl/Cmd+Z or Ctrl+Y redoes — not while typing in a text box (the jersey plate has its own).
  // Phase 4d: the Studio's keys too (1/2/3 shots, [ ] tabs, , . items, T turntable, B before/after, P photo, M mirror,
  // Esc back), never while a field has the focus (input.keyAction).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const f = isFieldTarget(e.target as HTMLInputElement | null);
      const a = keyAction(e, f.field, f.text);
      if (!a) return;
      e.preventDefault();
      actRef.current(a);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // FEARLESS: a big change (a randomise, a pasted look, suit mode, a cluster of parts) offers to keep the look from
  // before it as a new slot — after the change, never in front of it.
  const prevHist = useRef(hist);
  useEffect(() => {
    const prev = prevHist.current;
    prevHist.current = hist;
    if (prev === hist || prev.present.id !== hist.present.id) return;
    const pushed = hist.past.length === prev.past.length + 1 && hist.past[hist.past.length - 1] === prev.present;
    if (pushed && isBigChange(prev.present, hist.present)) setOffer({ before: prev.present });
  }, [hist]);
  const keepBefore = () => {
    if (!offer) return;
    const r = keepCopy(allSlots, offer.before);
    if ('full' in r) { cue('deny'); readToast.error(`All ${MAX_SLOTS} slots are full — Undo still has the old look.`); setOffer(null); return; }
    setSlots(r.slots);   // the copy joins the list; the character being edited stays selected
    baseline.current.set(r.id, offer.before);
    toast.success(`Kept the old look as ${r.slots.find((s) => s.id === r.id)?.label ?? 'a new slot'} — Save to keep it.`);
    setOffer(null);
  };
  // THE WALKTHROUGH: once per device (place a part, paint a layer, save)
  useEffect(() => { if (!walkSeen()) setWalk(WALK_START); }, []);
  const walkDo = (e: WalkEvent) => setWalk((w) => { const n = walkReduce(w, e); if (n.over && !w.over) rememberWalk(n); return n; });
  const counts = useRef({ parts: doc?.parts.length ?? 0, paint: doc?.paint.length ?? 0, slot: slot.id, ready: false });
  useEffect(() => {
    const c = counts.current;
    const parts = doc?.parts.length ?? 0, paint = doc?.paint.length ?? 0;
    // only what the player adds counts: not the saved look arriving on load, not switching to another character
    if (c.ready && !loading && c.slot === slot.id) {
      if (parts > c.parts) walkDo('partAdded');
      if (paint > c.paint) walkDo('layerAdded');
    }
    counts.current = { parts, paint, slot: slot.id, ready: !loading };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, slot.id, loading]);
  const walkStep = walkCurrent(walk);
  // quality pass 9 (chars.builderTabs): the open tab's chip is brought into view (on a phone the chips are one sideways row)
  const toolLabel = bar && tab === 'paint' ? 'Tattoos' : bar && tab === 'shape' ? 'Body' : guideFor(tab).label;   // the chip's own words
  useEffect(() => {
    if (!tabsOn) return;
    [...(document.querySelector('aside[aria-label="Editor"] > .sticky')?.children ?? [])].find((c) => c.textContent === toolLabel)?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [tabsOn, toolLabel]);
  useEffect(() => { const t = walkStep ? WALK_COPY[walkStep].tab : null; if (t) setTab(t); if (t && builderOn) setBuilderTab(null); }, [walkStep]);
  /** What Before shows: the selected character as it was opened or last saved. */
  const beforeLook: PreviewLook | null = useMemo(() => {
    const b = compare ? baseline.current.get(slot.id) : null;
    if (!b) return null;
    const f = slotFace(b) as StoredFace;
    const bd = readCreatorDoc(f);
    const eq = { ...defaultEquipped(), ...(b.equipped ?? {}) } as Equipped;
    const pal = effectivePalette({
      jersey: (eq.tops && getWearable(eq.tops)?.accent) || '#00E5FF', shorts: (eq.shorts && getWearable(eq.shorts)?.accent) || '#0b1220',
      shoes: (eq.shoes && getWearable(eq.shoes)?.accent) || '#A855F7', accent,
    }, bd?.colours);
    return { face: faceOnly(f) as FaceConfig, palette: pal, jersey, wardrobe: { tops: eq.tops ?? null, shorts: eq.shorts ?? null, shoes: eq.shoes ?? null },
      accessories: accessoriesForEquipped(eq), creator: bd, wornParts: wornPartsForEquipped(eq), frame: b.frame ?? null, presentation: b.presentation?.scale ?? null };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compare, slot.id, accent, jersey]);
  const strip = useMemo(() => visibleEntries(stripEntries(hist)), [hist]);
  const back = backdropFor(venue);

  const canEquip = (itemId: string) => canEquipItem(itemId, owned);
  /** Phase 4e: the built piece worn over a store slot (it replaces the item there while worn), or null. */
  const builtOver = (slot: WearableSlot): string | null => {
    const c = doc?.clothes?.find((x) => CLOTH_KIT_SLOT[x.kind] === slot);
    return c ? clothLabel(c).toLowerCase() : null;
  };

  const buy = async (itemId: string) => {
    const w = getWearable(itemId);
    if (!w || studioEdit) return;   // NEXUS STUDIO: a Studio character buys nothing on the account
    setBuying(itemId);
    try {
      const res = await fetch('/api/v1/closet/buy', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId, idempotency_key: newIdempotencyKey() }),
      });
      const j = await res.json();
      if (res.status === 409) { toast.error('Not enough coins. Top up in the Wallet.'); return; }
      if (!res.ok) throw new Error(j?.error || 'buy failed');
      setOwned((p) => new Set(p).add(itemId));
      toast.success(`${wearableLabel(w)} unlocked!`);
    } catch (e: any) { toast.error(e?.message || 'Purchase failed'); }
    finally { setBuying(null); }
  };

  // Phase 4a: a save stores every character and which one is played; "Play as" is a save with another one playing.
  const save = async (playAs?: string) => {
    if (studioEdit) return;   // NEXUS STUDIO: a Studio character is never saved over the account's Closet
    if (adult && unread.current) { readToast.error('Your saved look did not load. Reload the page, then save.'); return; }   // what is on screen is not the account's look
    setSaving(true);
    try {
      const active = playAs ?? activeId;
      const out = buildStoredFace(allSlots, active);
      const eqOut = { ...defaultEquipped(), ...(allSlots.find((s) => s.id === active)?.equipped ?? {}) };
      const res = await fetch('/api/v1/closet', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(closetSaveRequest({
          adult, face: out as FaceConfig, equipped: eqOut, skinCardId, jersey,
          saveLookNumbers: consent.saveLookNumbers, modelTraining: consent.modelTraining,
        })),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || 'save failed');
      if (playAs) setActiveId(playAs);
      setSavedSig(JSON.stringify([allSlots, active]));
      baseline.current = new Map(allSlots.map((s) => [s.id, s]));
      walkDo('saved');
      cue('saved');
      writeConsent(consent);
      deviceKept.current = false;
      writeLocalLook({ ...(readLocalLook() ?? {}), face: out as FaceConfig, equipped: eqOut, jersey });
      invalidateIdentity(); // next spawn picks up the new look everywhere
      toast.success(adult
        ? 'Look saved — this is how you appear across the Lab.'
        : 'Saved on this device. Your look was not uploaded.');
    } catch (e: any) { toast.error(e?.message || 'Save failed'); }
    finally { setSaving(false); }
  };

  if (loading) {
    return <div className="flex min-h-[60vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-cyan-400" /></div>;
  }

  const dirty = !!savedSig && sigNow !== savedSig;
  // quality pass 9 (chars.builderTabs): "Reset this tab" is one undo step on the character; the card skin is kept beside the characters
  const resetThisTab = () => {
    if (tab === 'skins') { setSkinCardId(null); return; }
    setSlot((s) => resetTab(tab, s));
  };
  // …and the face groups with no 3D shape behind any option yet sit under one heading, at the foot of the tab
  const sketchEye = tabsOn && soonField('eyeShape', EYE_SHAPES, finished), sketchMouth = tabsOn && soonField('mouth', MOUTHS, finished), sketchNose = tabsOn && soonField('nose', NOSES, finished);
  const gEyeShape = <Group title="Eye Shape" soon={soonField('eyeShape', EYE_SHAPES, finished)}><div className="flex flex-wrap gap-2">{EYE_SHAPES.map((s) => <Chip key={s} label={s} active={face.eyeShape === s} onClick={() => setF('eyeShape', s)} />)}</div></Group>;
  const gMouth = <Group title="Mouth" soon={soonField('mouth', MOUTHS, finished)}><div className="flex flex-wrap gap-2">{MOUTHS.map((s) => <Chip key={s} label={s} active={face.mouth === s} onClick={() => setF('mouth', s)} />)}</div></Group>;
  const gNose = <Group title="Nose" soon={soonField('nose', NOSES, finished)}><div className="flex flex-wrap gap-2">{NOSES.map((s) => <Chip key={s} label={s} active={face.nose === s} onClick={() => setF('nose', s)} />)}</div></Group>;
  const stageH = fullBleed ? 'h-[100dvh]' : 'h-[calc(100dvh-3.5rem)] max-md:h-[calc(100dvh-3.5rem-4.5rem)]';
  const hudBtn = 'pointer-events-auto flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-fel-wire-10 bg-black/55 px-2.5 py-1.5 max-md:px-2 max-md:py-1 font-display text-[12px] font-semibold uppercase tracking-wider text-white/80 backdrop-blur transition hover:border-cyan-400/50';
  const rail = toolRail(sideways);   // VISUAL-PASS-3: a phone on its side keeps the stage's buttons off the athlete (components/closet/sideways.ts)
  const on = (v: boolean) => (v ? { borderColor: 'var(--fel-cyan)', color: 'var(--fel-cyan)', background: 'rgba(0,229,255,0.12)' } : undefined);
  const selLabel = tab === 'parts' && selectedPart ? `Part · ${selectedPart.shape}` : tab === 'paint' && selectedLayer ? `Layer · ${REGION_LABELS[selectedLayer.region]}`
    : selectedCloth ? `Wearing · ${clothLabel(selectedCloth)}` : null;
  const selMirror = tab === 'parts' ? selectedPart?.mirror : tab === 'paint' ? selectedLayer?.mirror : undefined;
  const walkAt = walkthroughPlaces(sideways);

  // The tools of the whole face: the scan, undo and redo, and the random look with its locks. lane/art-on: the ten builder tabs (ui.closetBuilderTabs) had lost them.
  const faceTools = (
    <>
      {faceScan ? (
        <>
          <button onClick={() => setScanning(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/10 py-2.5 text-sm font-bold text-cyan-300 transition hover:bg-cyan-400/20">
            <Sparkles className="h-4 w-4" /> Scan My Face
          </button>
          <p className="-mt-3 text-[12px] leading-relaxed text-fel-white-50">Auto-build your avatar from your camera or a photo. Runs entirely in your browser — nothing is uploaded. You can fine-tune every option below afterwards.</p>
        </>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-fel-wire-10 bg-white/[0.02] p-3">
        {/* the tab row above has its own undo and redo (TabTools); a panel of the ten-tab builder has only these */}
        {(!tabsOn || (builderOn && builderTab !== null)) && (<>
        <button type="button" onClick={() => setHist(undo)} disabled={!canUndo(hist)} aria-label="Undo" title="Undo (Ctrl+Z)"
          className="flex items-center gap-1 rounded-lg bg-fel-wash-5 px-2.5 py-1.5 text-xs text-fel-white-80 transition hover:bg-fel-wash-10 disabled:opacity-30"><Undo2 className="h-3.5 w-3.5" /> Undo</button>
        <button type="button" onClick={() => setHist(redo)} disabled={!canRedo(hist)} aria-label="Redo" title="Redo (Shift+Ctrl+Z)"
          className="flex items-center gap-1 rounded-lg bg-fel-wash-5 px-2.5 py-1.5 text-xs text-fel-white-80 transition hover:bg-fel-wash-10 disabled:opacity-30"><Redo2 className="h-3.5 w-3.5" /> Redo</button>
        </>)}
        <button type="button" onClick={roll} disabled={locks.length === RANDOM_SECTIONS.length}
          className="flex min-h-11 items-center gap-1 rounded-lg bg-cyan-400/15 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-400/25 disabled:opacity-30"><Shuffle className="h-3.5 w-3.5" /> Randomise</button>
        <div className="flex flex-wrap gap-1.5">
          {RANDOM_SECTIONS.map((sec) => {
            const on = locks.includes(sec);
            return (
              <button key={sec} type="button" title={`${on ? 'Locked' : 'Unlocked'}: ${RANDOM_SECTION_FIELDS[sec]}`} aria-pressed={on}
                onClick={() => setLocks((l) => (on ? l.filter((x) => x !== sec) : [...l, sec]))}
                className="flex items-center gap-1 rounded-full border px-2 py-1 text-[12px] capitalize transition"
                style={{ borderColor: on ? '#FFD700' : 'rgba(255,255,255,0.12)', color: on ? '#FFD700' : 'rgba(255,255,255,0.6)' }}>
                {on ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />} {sec}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  // CREATOR-PLAN phase 4d: THE STUDIO — a full-screen stage (the preview, its HUD, the history strip) and the editor
  // beside it (below it on a phone), one editor: every tab below is the Closet's, unchanged.
  return (
    <div className={`flex ${stageH} flex-col overflow-hidden bg-fel-bg md:grid md:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]`} style={bar ? { overflow: 'clip' } : undefined /* a focused slider may not slide the stage off the top of a phone */}>
      <section aria-label="Studio stage" className="relative min-h-0 flex-[0_0_54%] overflow-hidden md:h-full"
        style={{ background: `radial-gradient(ellipse at 50% 42%, ${back.glow}30 0%, transparent 58%), linear-gradient(180deg, #0c0c11 0%, ${back.base} 100%)` }}>
        {/* The actual game model (forged fel-hero) wearing the draft look —
            what you design here is what spawns in every mode. */}
        <AvatarPreview face={previewFace} palette={previewPalette} jersey={jersey} wardrobe={{ tops: equipped.tops ?? null, shorts: equipped.shorts ?? null, shoes: equipped.shoes ?? null }} accessories={previewAccessories} creator={doc} wornParts={previewWornParts} onMorphs={setMorphNames}
          body={heroBodyForSlot(slot.body, { scanOwned, fallback: serverBody })} frame={slot.frame ?? null} presentation={slot.presentation?.scale ?? null}
          cardAccent={skinCardId ? accent : null}
          before={beforeLook}
          studio={{ tab, focus, selectedPart, sticker, region: selectedLayer?.region ?? tapped?.region ?? null, knobs: !compare && !photoOpen, events, apiRef: studioApi, bar, wrap: bar && (selectedLayer ? selectedLayer.wrap === 2 : true) }} />

        {/* top: the title and the character, the shots and the tools */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3">
          <div className="min-w-[7rem]">
            <h1 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-[0.22em] text-white max-md:text-base max-md:tracking-[0.15em]"><Shirt className="h-5 w-5 text-cyan-400" /> Studio</h1>
            <p className="truncate font-display text-[12px] uppercase tracking-[0.18em] text-fel-white-55">{slot.label || 'This character'}{dirty ? ' · unsaved' : ''}</p>
            {selLabel && (
              <div className="pointer-events-auto mt-2 flex items-center gap-1.5">
                <span className="rounded-md bg-black/55 px-2 py-1 font-display text-[12px] uppercase tracking-wider text-cyan-200 backdrop-blur">{selLabel}</span>
                <button type="button" className={hudBtn} style={on(!!selMirror)} onClick={toggleMirror} aria-pressed={!!selMirror} title="Mirror left and right (M, pad R3)"><FlipHorizontal className="h-3.5 w-3.5" /> Mirror</button>
              </div>
            )}
            {tapped && !selLabel && (
              <div className="pointer-events-auto mt-2 flex flex-wrap items-center gap-1.5" aria-label="Tapped region">
                <span className="rounded-md bg-black/55 px-2 py-1 font-display text-[12px] uppercase tracking-wider text-cyan-200 backdrop-blur">{REGION_LABELS[tapped.region]}</span>
                {bar && <button type="button" className={hudBtn} onClick={() => addAt('tattoo')}>+ Tattoo here</button>}
                <button type="button" className={hudBtn} onClick={() => addAt('fill')}>+ Fill</button>
                <button type="button" className={hudBtn} onClick={() => addAt('pattern')}>+ Pattern</button>
                <button type="button" className={hudBtn} onClick={() => addAt('stamp')}>+ Stamp here</button>
                <button type="button" className="pointer-events-auto grid h-11 w-11 place-items-center rounded text-fel-white-50 hover:text-white" onClick={() => setTapped(null)} aria-label="Clear"><X className="h-3.5 w-3.5" /></button>
              </div>
            )}
          </div>
          <div className="flex min-w-0 shrink flex-col items-end gap-1.5">
            {studioEdit ? (
              <button onClick={() => { void backToStudio(); }} className="pointer-events-auto flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 max-md:px-3 max-md:py-1.5 font-display text-xs font-bold uppercase tracking-wider text-black shadow-[0_0_18px_rgba(0,229,255,0.35)] transition hover:bg-cyan-300">
                <Check className="h-4 w-4" /> Back to Nexus Studio
              </button>
            ) : (
            <button onClick={() => save()} disabled={saving} className="pointer-events-auto flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 max-md:px-3 max-md:py-1.5 font-display text-xs font-bold uppercase tracking-wider text-black shadow-[0_0_18px_rgba(0,229,255,0.35)] transition hover:bg-cyan-300 disabled:opacity-60">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save Look
            </button>
            )}
            <div className={bar ? 'flex justify-end gap-1 max-md:absolute max-md:left-3 max-md:top-[4.5rem] max-md:flex-col' : `flex flex-wrap justify-end gap-1 ${rail.btn}`} role="group" aria-label="Camera">
              {STUDIO_SHOTS.map((sh, i) => <button key={sh} type="button" className={hudBtn} onClick={() => act({ shot: sh })} title={`${sh} (${i + 1})`}>{sh}</button>)}
            </div>
            {/* EVERY-SCREEN P8b: at 44 px a phone's row of five ran across the character's face; two columns down the
                stage's right edge keep him clear */}
            <div className={`flex flex-wrap justify-end gap-1 max-md:grid max-md:grid-cols-2 ${rail.tools} ${rail.btn}`}>
              <button type="button" className={hudBtn} style={on(autoSpin)} onClick={() => setAutoSpin(!autoSpin)} aria-pressed={autoSpin} title="Turntable (T, pad L3) — or drag the stage to spin"><RotateCw className="h-3.5 w-3.5" /> <span className={`max-md:hidden ${rail.label}`}>Spin</span></button>
              <button type="button" className={hudBtn} style={on(compare)} onClick={() => setCompare((c) => !c)} aria-pressed={compare} title="Before / after (B, pad Select)"><SplitSquareHorizontal className="h-3.5 w-3.5" /> <span className={`max-md:hidden ${rail.label}`}>Before</span></button>
              <button type="button" className={hudBtn} style={on(showPose)} onClick={() => setShowPose((v) => !v)} aria-pressed={showPose} title="Poses and venue light"><Sun className="h-3.5 w-3.5" /> <span className={`max-md:hidden ${rail.label}`}>Pose</span></button>
              <button type="button" className={hudBtn} onClick={() => setPhotoOpen(true)} title="Photo mode (P, pad Start)"><Camera className="h-3.5 w-3.5" /> <span className={`max-md:hidden ${rail.label}`}>Photo</span></button>
              {/* NEXUS STUDIO: hidden while editing a Studio character (it opens the slot bar's paste, which that tab does not show) */}
              {!studioEdit && !bar && <button type="button" className={hudBtn} onClick={() => setOpenPaste((n) => n + 1)} title="Paste a share code as a new character"><ClipboardPaste className="h-3.5 w-3.5" /> <span className={`max-md:hidden ${rail.label}`}>Code</span></button>}
            </div>
          </div>
        </div>

        {compare && <div className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 rounded-full border border-fel-gold/60 bg-fel-backdrop-60 px-3 py-1 font-display text-[12px] font-bold uppercase tracking-[0.25em] text-fel-gold">Before</div>}

        {showPose && (
          <div className="absolute inset-x-3 top-[7.5rem] z-10 rounded-xl border border-fel-wire-10 bg-fel-surface/90 p-3 backdrop-blur md:left-auto md:w-[340px]" aria-label="Pose and light">
            <div className="mb-1.5 font-display text-[12px] uppercase tracking-[0.2em] text-fel-white-50">Pose — from the modes</div>
            <div className="mb-2 flex flex-wrap gap-1.5">{STUDIO_POSES.map((p) => <button key={p.id} type="button" className={hudBtn} style={on(pose === p.id)} onClick={() => playPose(p.id)}>{p.label}</button>)}</div>
            <div className="mb-1.5 font-display text-[12px] uppercase tracking-[0.2em] text-fel-white-50">Light — each venue&apos;s</div>
            <div className="flex flex-wrap gap-1.5">{STUDIO_VENUES.map((v) => <button key={v.id} type="button" className={hudBtn} style={on(venue === v.id)} onClick={() => setVenue(v.id)}>{v.label}</button>)}</div>
            <p className="mt-2 text-[12px] text-fel-white-50">Poses and light are for looking only — they never change the look or the save.</p>
          </div>
        )}

        {askDevice && (
          <div role="dialog" aria-modal="true" aria-label="Use the character saved on this device?" className="fixed inset-0 z-[80] flex items-end justify-center bg-fel-bg/70 p-4 md:items-center">
            <div className="w-full max-w-[420px] rounded-2xl border border-fel-gold/40 bg-fel-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-white">
              <p className="font-display text-[20px] font-bold leading-tight">Use the character saved on this device?</p>
              <p className="mt-2 text-[14px] text-fel-soft">Your account has no saved character yet. Nothing is saved to it until you press Save Look.</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button type="button" autoFocus onClick={useDeviceLook} className="min-h-[48px] rounded-lg bg-fel-gold px-3 font-display text-[14px] font-bold uppercase text-black">Use it</button>
                <button type="button" onClick={() => setAskDevice(false)} className="min-h-[48px] rounded-lg border border-fel-line px-3 font-display text-[14px] font-bold uppercase text-white">Start fresh</button>
              </div>
            </div>
          </div>
        )}

        {offer && !studioEdit && (   /* NEXUS STUDIO: one character only — no "keep a copy" slot */
          <div role="status" className="absolute left-1/2 top-[7.5rem] z-10 flex w-[min(420px,calc(100%-1.5rem))] -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border border-fel-gold/40 bg-fel-surface/92 px-3 py-2 text-[12px] text-fel-soft backdrop-blur" style={bar ? { top: 'auto', bottom: '4.25rem' } : undefined /* under the face, not over it */}>
            <span className="flex-1">Big change. Keep the look from before it as a new character?</span>
            <button type="button" onClick={keepBefore} className="rounded-md bg-[#FFD700]/90 px-2.5 py-1 font-display text-[12px] font-bold uppercase text-black">Keep a copy</button>
            <button type="button" onClick={() => setOffer(null)} className="text-[12px] text-fel-white-50 hover:text-white">No thanks</button>
          </div>
        )}

        <div className={`pointer-events-none absolute bottom-14 left-3 z-10 max-md:hidden ${walkAt.stage}`}>
          <WalkthroughCard state={walk} onNext={() => walkDo('next')} onSkip={() => walkDo('skip')} {...(studioEdit ? { studioEdit: true } : {})} />
        </div>

        {photoOpen && (
          <PhotoMode label={slot.label} accent={accent} adult={adult} onClose={() => setPhotoOpen(false)}
            makeCode={(numbers) => encodeSlotCode(slot, { numbers })}
            capture={async (o) => (studioApi.current ? studioApi.current.capture(o) : null)} />
        )}

        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2 pt-6">
          <HistoryStrip entries={strip} canUndo={canUndo(hist)} canRedo={canRedo(hist)} onUndo={() => act('undo')} onRedo={() => act('redo')}
            onJump={(o) => { setHist((h) => jumpHistory(h, o)); cue('undo'); }} />
        </div>
      </section>

      {/* scroll-padding: whatever the editor scrolls into view (a picked row, a focused field) lands below the sticky tabs */}
      <aside aria-label="Editor" className="min-h-0 flex-1 scroll-pt-16 overflow-y-auto border-t border-fel-wire-10 bg-[#0a0a0f] px-4 py-4 md:scroll-pt-28 md:border-l md:border-t-0" style={bar ? { display: 'flex', flexDirection: 'column', position: 'relative' } : undefined}>
        {/* a phone's stage is small: the walkthrough sits at the top of the editor there */}
        <div className={`mb-3 md:hidden ${walkAt.editor}`}><WalkthroughCard state={walk} onNext={() => walkDo('next')} onSkip={() => walkDo('skip')} {...(studioEdit ? { studioEdit: true } : {})} /></div>
        {/* the new builder opens on what you came to change: the characters, sharing and privacy choices follow it, all still here */}
        <div ref={mineRef} className={bar ? 'order-2 mt-8 scroll-mt-16 space-y-3 border-t border-fel-line pt-4' : 'mb-4 space-y-3'}>
          <p className="text-base text-fel-white-50">Design your avatar&apos;s face, gear, and card skin. Everyone belongs here — the options are built to represent you. Tap the body to choose a region, drag the stage to spin, pinch or scroll to zoom.</p>
          {studioEdit ? (
            <p className="rounded-lg border border-cyan-400/30 bg-cyan-400/5 px-3 py-2 text-[12px] text-fel-white-75" role="status">Editing <b>{studioEdit.name}</b> for Nexus Studio. Nothing here is saved to your Closet; <b>Back to Nexus Studio</b> hands the look back.</p>
          ) : (<>
          <LookConsent adult={adult} consent={consent} onChange={(next) => { setConsent(next); writeConsent(next); }} />
          {/* CREATOR-PLAN phase 4a: the characters (up to 5) — select one to edit it, "Play as" to wear it in every mode */}
          <SlotBar slots={allSlots} selected={selectedId} active={activeId} dirty={dirty}
            onSelect={selectSlot} onPlayAs={(id) => { void save(id); }} onNew={newCharacter} onDuplicate={duplicateCharacter}
            onRename={renameCharacter} onDelete={deleteCharacter} onPaste={pasteCharacter} onShare={shareCode} accent={accent} openPaste={openPaste} />
          <PublishLookAsCard />{/* PIPELINES (2026-10-06): publish the look as a fashion card — under the characters, beside the Studio's Save Look */}
          </>)}
        </div>

        {faceScan && scanning && (
          <FaceScanCapture
            onClose={() => setScanning(false)}
            onResult={(partial) => {
              setFace((p) => ({ ...p, ...partial }));
              setScanning(false);
              setTab('face');
              if (builderOn) setBuilderTab('features');
              toast.success(adult
                ? 'Avatar built from your scan — review and Save Look.'
                : 'Built on this device. Your look is not uploaded.');
            }}
          />
        )}
        <div>
          {/* the tabs stick flush to the top of the editor (-top-4 takes back its padding: nothing shows above them), and
              on a phone they are ONE row that scrolls sideways — two rows of chips hid a third of the 390 × 844 editor
              (seen 2026-10-06: the Clothing list's rows cut behind them) */}
          {builderOn ? (
          <BuilderTabBar tab={builderTab} onTab={(t) => { setBuilderTab(t); setTab(builderStudioTab(t)); }} kept={<>
            {BUILDER_KEPT_TABS.map((k) => <Chip key={k} label={{ parts: 'Parts', paint: 'Paint', clothes: 'Clothing', wear: 'Wearables', skins: 'Card Skins' }[k]} active={builderTab === null && tab === k} onClick={() => { setBuilderTab(null); setTab(k); }} accent={k === 'skins' ? '#A855F7' : '#00E5FF'} />)}
          </>} />
          ) : (
          <div className="sticky -top-4 z-20 -mx-4 mb-4 flex gap-2 bg-[#0a0a0f] px-4 py-2 shadow-[0_6px_10px_-6px_rgba(0,0,0,0.8)] max-md:flex-nowrap max-md:overflow-x-auto max-md:[scrollbar-width:none] md:flex-wrap [&>*]:shrink-0">
            <Chip label="Face" active={tab === 'face'} onClick={() => setTab('face')} />
            <Chip label="Hair" active={tab === 'hair'} onClick={() => setTab('hair')} />
            {bar && <Chip label="Tattoos" active={tab === 'paint'} onClick={() => setTab('paint')} />}
            {bar ? <Chip label="Body" active={tab === 'shape'} onClick={() => setTab('shape')} />
              : <Chip label="Shape" active={tab === 'shape'} onClick={() => setTab('shape')} />}
            <Chip label="Parts" active={tab === 'parts'} onClick={() => setTab('parts')} />
            {!bar && <Chip label="Paint" active={tab === 'paint'} onClick={() => setTab('paint')} />}
            <Chip label="Clothing" active={tab === 'clothes'} onClick={() => setTab('clothes')} />
            <Chip label="Wearables" active={tab === 'wear'} onClick={() => setTab('wear')} />
            <Chip label="Card Skins" active={tab === 'skins'} onClick={() => setTab('skins')} accent="#A855F7" />
            {bar && !studioEdit && <Chip label="My characters" active={false} onClick={() => mineRef.current?.scrollIntoView({ block: 'start' })} />}
          </div>
          )}

          {builderOn && (builderTab === 'body' || builderTab === 'features') && <div className="mb-5 space-y-5">{faceTools}</div>}
          {/* the ten-tab builder's own panels keep their own tools: a reset of the whole Face tab does not belong on its Eyebrow panel */}
          {tabsOn && (!builderOn || builderTab === null) && (
            <TabTools tab={tab} label={toolLabel} canUndo={canUndo(hist)} canRedo={canRedo(hist)} onUndo={() => act('undo')} onRedo={() => act('redo')}
              atStart={tabIsAtStart(tab, slot, { skinCardId })} onReset={resetThisTab} />
          )}

          {builderOn && builderTab && (
            <BuilderPanel tab={builderTab} face={face} doc={doc} sliders={faceSliders}
              sketch={<div className="rounded-xl border border-fel-line bg-fel-surface py-3"><FacePreview face={face} accent={accent} /></div>}
              body={<BodyControls body={slot.body} frame={slot.frame ?? null} scanOwned={scanOwned} numbersSaved={consent.saveLookNumbers && adult}
                onBody={(b) => setSlot((s) => ({ ...s, body: b }))}
                onFrame={(f: SlotFrame | null, g?: string) => setSlot((s) => { const n = { ...s }; if (f) n.frame = f; else delete n.frame; return n; }, g)}
                {...(studioEdit ? { studioEdit: true } : {})} />}
              shape={<ShapeTab shape={doc?.shape ?? emptyCreatorDoc().shape} presentation={slot.presentation?.scale ?? null}
                onShape={setShape} onPresentation={setPresentation} locks={shapeLocks} onLocks={setShapeLocks} onRoll={rollShape}
                canUndo={canUndo(hist)} canRedo={canRedo(hist)} onUndo={() => setHist(undo)} onRedo={() => setHist(redo)}
                numbersSaved={consent.saveLookNumbers && adult} {...(studioEdit ? { studioEdit: true } : {})} />}
              hair={<HairTab style={face.hairStyle} colour={face.hairColor} extras={doc?.hair} coachAbove
                onStyle={(st) => setF('hairStyle', st)}
                onColour={(h, g) => setFace((p) => ({ ...p, hairColor: h }), g)}
                onExtras={setHairExtras}
                covered={hairCover(doc, { accessories: previewAccessories, wornParts: previewWornParts }) === 'hide'} />}
              onFace={setF}
              onSlider={setSlider}
              onEyes={setEyes}
              onHair={setHairExtras}
              onHide={setHide}
              onEars={setEars}
              onVoice={setVoice}
              onSkin={(h, g) => setFace((p) => ({ ...p, skinTone: h }), g)}
              onEyeColour={(h, g) => setFace((p) => ({ ...p, eyeColor: h }), g)} />
          )}

          {!builderOn && bar && tab === 'face' && (
            <div className="space-y-6">
              <BodyControls body={slot.body} frame={slot.frame ?? null} scanOwned={scanOwned} numbersSaved={consent.saveLookNumbers && adult}
                onBody={(b) => setSlot((s) => ({ ...s, body: b }))}
                onFrame={(f: SlotFrame | null, g?: string) => setSlot((s) => { const n = { ...s }; if (f) n.frame = f; else delete n.frame; return n; }, g)}
                {...(tabsOn ? { plainWords: true } : {})}
                {...(studioEdit ? { studioEdit: true } : {})} />
              {faceScan ? (
                <div>
                  <button onClick={() => setScanning(true)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/10 text-sm font-bold text-cyan-300 transition hover:bg-cyan-400/20"><Sparkles className="h-4 w-4" /> Scan My Face</button>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-fel-white-50">Auto-build your avatar from your camera or a photo. Runs entirely in your browser — nothing is uploaded. You can fine-tune every option below afterwards.</p>
                </div>
              ) : null}
              <FacePanel numbersSaved={!!studioEdit || (consent.saveLookNumbers && adult)} tone={face.skinTone} eyeColor={face.eyeColor} brows={face.brows} shapes={{ ...(face.sliders ?? {}), ...(doc?.shape.face ?? {}) } as Record<string, number>} sliders={faceSliders}
                skin={doc?.skin} eyes={doc?.eyes} hide={doc?.flags.hide} locks={locks} onLocks={setLocks} onRoll={roll}
                onStart={(f) => setFace((p) => { const w = wearFace(p as FaceConfig, readCreatorDoc(p) ?? emptyCreatorDoc(), f, slot.body === 'female'); return { ...p, ...w.face, creator: w.doc }; })}
                onMix={(m, g) => setFace((p) => { const d = readCreatorDoc(p) ?? emptyCreatorDoc(); return { ...p, skinTone: m.tone, faceShape: 'Oval', sliders: m.shapes, creator: { ...d, shape: { ...d.shape, face: {} } } }; }, g)}
                onTone={(h, g) => setFace((p) => ({ ...p, skinTone: h, creator: withSkin(readCreatorDoc(p) ?? emptyCreatorDoc(), { tone: 2 }) }), g)}
                onSkin={(patch, g) => setFace((p) => ({ ...p, creator: withSkin(readCreatorDoc(p) ?? emptyCreatorDoc(), patch) }), g)}
                onShape={(k, v) => setFace((p) => { const d = readCreatorDoc(p) ?? emptyCreatorDoc(); return { ...p, sliders: humanShapes({ ...(p.sliders ?? {}), ...d.shape.face, [k]: v } as Record<string, number>, k), creator: { ...d, shape: { ...d.shape, face: {} } } }; }, `slider:${k}`)}
                onReset={() => setFace((p) => { const d = readCreatorDoc(p) ?? emptyCreatorDoc(); return { ...p, faceShape: 'Oval', sliders: {}, creator: { ...d, shape: { ...d.shape, face: {} } } }; })}
                onBrows={(b) => setF('brows', b)} onEyeColor={(h, g) => setFace((p) => ({ ...p, eyeColor: h }), g)} onEyes={setEyes} onHide={setHide} />
            </div>
          )}

          {!builderOn && !bar && tab === 'face' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
              {/* the 2D sketch: where the face options without a 3D shape yet still show */}
              <div className="rounded-xl border border-fel-wire-10 bg-white/[0.02] py-3"><FacePreview face={face} accent={accent} /></div>
              {faceTools}
              <Group title={`Body — ${slot.label || 'this character'}`}>
                <BodyControls body={slot.body} frame={slot.frame ?? null} scanOwned={scanOwned} numbersSaved={consent.saveLookNumbers && adult}
                  onBody={(b) => setSlot((s) => ({ ...s, body: b }))}
                  onFrame={(f: SlotFrame | null, g?: string) => setSlot((s) => { const n = { ...s }; if (f) n.frame = f; else delete n.frame; return n; }, g)}
                  {...(tabsOn ? { plainWords: true } : {})}
                  {...(studioEdit ? { studioEdit: true } : {})} />
              </Group>
              {/* CREATOR-PLAN phase 4a (tool #5): any colour for skin, hair and eyes */}
              <Group title="Skin Tone"><ColourRow label="Skin tone" swatches={SKIN_TONES} value={face.skinTone} group="colour:skin" onPick={(h, g) => setFace((p) => ({ ...p, skinTone: h }), g)} /></Group>
              <Group title="Face Shape"><div className="flex flex-wrap gap-2">{FACE_SHAPES.map((s) => <Chip key={s} label={s} active={face.faceShape === s} onClick={() => setF('faceShape', s)} />)}</div></Group>
              <Group title="Hair"><button type="button" onClick={() => setTab('hair')} className="min-h-[44px] w-full rounded-xl border border-fel-wire-10 bg-white/[0.03] px-3 py-2 text-left text-xs text-fel-white-75 hover:bg-white/[0.06]">{hairWorn} · styles, colours, accessories and beards are on the Hair tab →</button></Group>
              {!sketchEye && gEyeShape}
              <Group title="Eye Color"><ColourRow label="Eye colour" swatches={EYE_COLORS} value={face.eyeColor} group="colour:eye" onPick={(h, g) => setFace((p) => ({ ...p, eyeColor: h }), g)} /></Group>
              {/* CREATOR-PLAN phase 4a (tool #3): the procedural eyes */}
              <Group title="Eyes"><EyeControls eyes={doc?.eyes} onChange={setEyes} /></Group>
              {/* CREATOR-PLAN phase 4a (tool #4): hide the eyeballs, ears, head or hair (masks, helmets, mascot heads) */}
              <Group title="Hide"><HideControls hide={doc?.flags.hide} onChange={setHide} /></Group>
              <Group title="Brows" soon={soonField('brows', BROWS, finished)}>
                <div className="flex flex-wrap gap-2">{BROWS.map((s) => <Chip key={s} label={faceOptionRenders('brows', s, finished) ? s : `${s} · soon`} active={face.brows === s} onClick={() => setF('brows', s)} />)}</div>
                {!finished && faceFieldRenders('brows', BROWS) && <p className="mt-1.5 text-[12px] text-fel-white-50">Options marked “soon” show in the sketch only until their 3D shapes land.</p>}
              </Group>
              {!sketchMouth && gMouth}
              {!sketchNose && gNose}
              {(sketchEye || sketchMouth || sketchNose) && (
                <section className="space-y-5 rounded-xl border border-fel-wire-10 p-3" aria-label={SKETCH_ONLY_HEADING}>
                  <div><h3 className="text-sm font-semibold text-fel-white-80">{SKETCH_ONLY_HEADING}</h3><p className="mt-1 text-[12px] text-fel-white-50">{SKETCH_ONLY_NOTE}</p></div>
                  {sketchEye && gEyeShape}{sketchMouth && gMouth}{sketchNose && gNose}
                </section>
              )}
              <Group title="Fine-tune">
                <p className="mb-2 text-[12px] text-fel-white-50">Sculpt on top of the shape preset. These are the same morphs the game renders.</p>
                <div className="space-y-2">
                  {!faceSliders.length && <p className="text-[12px] text-fel-white-50">This body has no face shapes to sculpt. Saved values are kept for a body that has them.</p>}
                  {faceSliders.map(({ key, label }) => (
                    <label key={key} className="flex items-center gap-3 text-xs text-fel-white-70">
                      <span className="w-24 shrink-0">{label}</span>
                      <input type="range" min={faceMorphsOn() && SIGNED_FACE_MORPHS.has(key) ? -100 : 0} max={100} value={Math.round(((face.sliders?.[key] ?? 0) as number) * 100)}
                        onChange={(e) => setSlider(key, Number(e.target.value) / 100)} className="w-full accent-cyan-400" aria-label={label} />
                      <span className="w-8 text-right tabular-nums text-fel-white-50">{Math.round(((face.sliders?.[key] ?? 0) as number) * 100)}</span>
                    </label>
                  ))}
                  <button type="button" onClick={() => setFace((p) => ({ ...p, sliders: {} }))} className="text-[12px] text-cyan-300/80 hover:text-cyan-200">Reset sculpt</button>
                </div>
              </Group>
            </motion.div>
          )}

          {!builderOn && tab === 'shape' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <ShapeTab shape={doc?.shape ?? emptyCreatorDoc().shape} presentation={slot.presentation?.scale ?? null}
                onShape={setShape} onPresentation={setPresentation} locks={shapeLocks} onLocks={setShapeLocks} onRoll={rollShape}
                canUndo={canUndo(hist)} canRedo={canRedo(hist)} onUndo={() => setHist(undo)} onRedo={() => setHist(redo)}
                numbersSaved={consent.saveLookNumbers && adult} {...(tabsOn ? { toolRowAbove: true } : {})} {...(studioEdit ? { studioEdit: true } : {})} />
            </motion.div>
          )}

          {(!builderOn || builderTab === null) && tab === 'parts' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <PartsTab parts={doc?.parts ?? []} onChange={setParts} accent={previewPalette.accent}
                canUndo={canUndo(hist)} canRedo={canRedo(hist)} onUndo={() => setHist(undo)} onRedo={() => setHist(redo)}
                selectedId={partSel} onSelect={(id) => { setPartSel(id); setTapped(null); }} {...(tabsOn ? { toolRowAbove: true } : {})} />
            </motion.div>
          )}

          {(!builderOn || builderTab === null) && tab === 'paint' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <PaintTab layers={doc?.paint ?? []} suit={doc?.flags.suit ?? false} onChange={setPaint} onSuit={setSuit} accent={previewPalette.accent} marks={doc?.marks ?? []} onMarks={setPaintMarks}
                canUndo={canUndo(hist)} canRedo={canRedo(hist)} onUndo={() => setHist(undo)} onRedo={() => setHist(redo)}
                selectedId={layerSel} onSelect={(id) => { setLayerSel(id); setTapped(null); }} bar={bar} {...(tabsOn ? { toolRowAbove: true } : {})} />
            </motion.div>
          )}

          {!builderOn && tab === 'hair' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <HairTab style={hairWorn} own={finished && slot.body === 'female' ? { label: OWN_BRAIDS, blurb: 'Cornrows drawn back to a tail of braids', onPick: () => setFace((p) => ({ ...p, hairStyle: BORN_STYLE, creator: withHairExtras(readCreatorDoc(p) ?? emptyCreatorDoc(), { picked: null }) })) } : undefined} colour={face.hairColor} extras={doc?.hair}
                onStyle={(st) => setFace((p) => ({ ...p, hairStyle: st, creator: pickHair(readCreatorDoc(p) ?? emptyCreatorDoc(), st) }))}
                onColour={(h, g) => setFace((p) => ({ ...p, hairColor: h }), g)}
                onExtras={setHairExtras}
                covered={hairCover(doc, { accessories: previewAccessories, wornParts: previewWornParts }) === 'hide'} />
            </motion.div>
          )}

          {(!builderOn || builderTab === null) && tab === 'clothes' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <ClothesTab clothes={doc?.clothes ?? []} onChange={setClothes} accent={previewPalette.accent}
                locks={clothLocks} onLocks={setClothLocks} onRoll={rollClothes}
                canUndo={canUndo(hist)} canRedo={canRedo(hist)} onUndo={() => setHist(undo)} onRedo={() => setHist(redo)}
                selectedId={clothSel} onSelect={setClothSel}
                storeItems={{ tops: equipped.tops ? labelOf(equipped.tops) : null, shorts: equipped.shorts ? labelOf(equipped.shorts) : null, shoes: equipped.shoes ? labelOf(equipped.shoes) : null }}
                onStore={() => { if (builderOn) setBuilderTab(null); setTab('wear'); }} {...(tabsOn ? { toolRowAbove: true } : {})} />
            </motion.div>
          )}

          {(!builderOn || builderTab === null) && tab === 'wear' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              {closetOutfitsOn() && (
                <OutfitsBrowse body={slot.body} look={outfitLook} owned={owned} swing={closetOutfitSwingOn()} onWear={setOutfitLook} />
              )}
              <div className="rounded-xl border border-fel-wire-10 bg-white/[0.02] p-4">
                <h3 className="mb-1 text-sm font-semibold text-fel-white-80">Jersey ID</h3>
                <p className="mb-3 text-[12px] text-fel-white-50">Your number and name plate, rendered on your hero&apos;s back in every mode.</p>
                <div className="flex items-center gap-3">
                  <div>
                    <label className="mb-1 block text-[12px] uppercase tracking-wider text-fel-white-50">Number</label>
                    <input
                      type="number" min={0} max={99} value={jersey.number}
                      onChange={(e) => setJersey((j) => sanitizeJersey({ ...j, number: e.target.value }))}
                      className="w-20 rounded-md border border-fel-wire-10 bg-fel-wash-5 px-3 py-2 text-center font-mono text-lg font-bold text-white"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="mb-1 block text-[12px] uppercase tracking-wider text-fel-white-50">Name plate</label>
                    <input
                      type="text" maxLength={12} value={jersey.name} placeholder="YOUR NAME"
                      onChange={(e) => setJersey((j) => sanitizeJersey({ ...j, name: e.target.value }))}
                      className="w-full rounded-md border border-fel-wire-10 bg-fel-wash-5 px-3 py-2 font-mono text-sm font-bold uppercase tracking-wider text-white placeholder:text-fel-white-50"
                    />
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-fel-wire-10 bg-white/[0.02] p-4">
                <h3 className="mb-1 text-sm font-semibold text-fel-white-80">Kit colours</h3>
                <p className="mb-3 text-[12px] text-fel-white-50">Any colour, on top of each item&apos;s own. Shows in every mode. Reset hands a slot back to the item&apos;s colour.</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {KIT_COLOUR_SLOTS.map(([slot, label]) => {
                    const own = doc?.colours[slot];
                    const shown = (own ?? previewPalette[slot]).slice(0, 7).toLowerCase();
                    return (
                      <label key={slot} className="flex flex-col gap-1 text-[12px] text-fel-white-60">
                        <span>{label}</span>
                        <span className="flex items-center gap-2">
                          <input type="color" value={/^#[0-9a-f]{6}$/.test(shown) ? shown : '#000000'} aria-label={`${label} colour`}
                            onChange={(e) => setKitColour(slot, e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-fel-wire-15 bg-transparent" />
                          <span className="font-mono text-[12px] uppercase text-fel-white-50">{shown}</span>
                        </span>
                        {own && <button type="button" onClick={() => setKitColour(slot, null)} className="self-start text-[12px] text-cyan-300/80 hover:text-cyan-200">Reset</button>}
                      </label>
                    );
                  })}
                </div>
              </div>
              {SLOTS.map((slot) => (
                <div key={slot}>
                  <h3 className="mb-2 text-sm font-semibold capitalize text-fel-white-80">{slot}</h3>
                  {builtOver(slot) && (
                    <p className="mb-2 text-[12px] text-[#FFD700]/80" role="note">Your built {builtOver(slot)} is worn over this slot (Clothing tab) — the item here shows again when you take it off.</p>
                  )}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <button onClick={() => setEquipped((p) => ({ ...p, [slot]: null }))} className="rounded-xl border border-fel-wire-10 bg-white/[0.02] p-3 text-left text-xs text-fel-white-50 transition hover:border-fel-wire-25">None</button>
                    {(closetWearEarnedOn() ? closetItemsForSlot(slot, owned) : wearablesForSlot(slot).map((item) => ({ item, earned: false, draw: 'garment' as const }))).map(({ item: w, earned, draw }) => {
                      const isOwned = canEquip(w.itemId);
                      const isOn = equipped[slot] === w.itemId;
                      return (
                        <div key={w.itemId} data-item={w.itemId} className="rounded-xl border p-3 transition" style={{ borderColor: isOn ? w.accent : 'rgba(255,255,255,0.1)', backgroundColor: isOn ? `${w.accent}18` : 'rgba(255,255,255,0.02)' }}>
                          <div className="mb-2 h-10 rounded-lg" style={{ background: `linear-gradient(135deg, ${w.accent}, transparent)` }} />
                          <div className="text-xs font-semibold text-white">{wearableLabel(w)}</div>
                          {earned && <div className="text-[12px] text-fel-dim">Earned</div>}
                          {draw === null ? (
                            <p className="mt-2 rounded-lg border border-fel-line py-1.5 text-center text-[12px] text-fel-dim">Yours. Not wearable yet.</p>
                          ) : isOwned ? (
                            <button onClick={() => setEquipped((p) => ({ ...p, [slot]: w.itemId }))} className="mt-2 w-full rounded-lg py-1.5 text-[12px] font-bold" style={{ backgroundColor: isOn ? w.accent : 'rgba(255,255,255,0.08)', color: isOn ? '#050505' : '#fff' }}>{isOn ? 'Equipped' : 'Equip'}</button>
                          ) : (
                            <button onClick={() => buy(w.itemId)} disabled={buying === w.itemId} className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg bg-yellow-400/90 py-1.5 text-[12px] font-bold text-black disabled:opacity-60">
                              {buying === w.itemId ? <Loader2 className="h-3 w-3 animate-spin" /> : <Coins className="h-3 w-3" />} {w.coinPrice}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </motion.div>
          )}

          {(!builderOn || builderTab === null) && tab === 'skins' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <p className="mb-3 flex items-center gap-2 text-sm text-fel-white-60"><Sparkles className="h-4 w-4 text-purple-400" /> Apply one of your Creator Cards as your avatar&apos;s aura skin.</p>
              {skins.length === 0 ? (
                <div className="rounded-xl border border-fel-wire-10 bg-white/[0.02] p-6 text-center text-sm text-fel-white-50">No Creator Cards yet. Build one from the Cards tab to unlock card skins.</div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <button onClick={() => setSkinCardId(null)} className="rounded-xl border border-fel-wire-10 bg-white/[0.02] p-4 text-left text-xs text-fel-white-50 transition hover:border-fel-wire-25">No skin</button>
                  {skins.map((s) => {
                    const on = skinCardId === s.id;
                    return (
                      <button key={s.id} onClick={() => setSkinCardId(s.id)} className="rounded-xl border p-4 text-left transition" style={{ borderColor: on ? s.accent : 'rgba(255,255,255,0.1)', backgroundColor: on ? `${s.accent}18` : 'rgba(255,255,255,0.02)' }}>
                        <div className="mb-2 h-12 rounded-lg" style={{ background: `linear-gradient(135deg, ${s.accent}, transparent)` }} />
                        <div className="text-xs font-semibold text-white">{s.displayName}</div>
                        <div className="text-[12px] uppercase text-fel-white-50">{s.rarity}</div>
                        {on && <div className="mt-1 text-[12px] font-bold" style={{ color: s.accent }}>Applied</div>}
                      </button>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}
        </div>
      </aside>
    </div>
  );
}

const KIT_COLOUR_SLOTS: [ColourSlot, string][] = [['jersey', 'Jersey'], ['shorts', 'Shorts'], ['shoes', 'Shoes'], ['accent', 'Accent']];

/** The face a save stores (phase 4a): every character, which one is played, and the played one materialised on the top
 *  level (the server re-derives that top level itself; this keeps the device copy the same shape). */
function buildStoredFace(all: CreatorSlotV2[], active: string): StoredFace {
  const a = all.find((s) => s.id === active) ?? all[0];
  return { ...(slotFace(a) as StoredFace), creatorSlots: all, activeSlot: a.id };
}

/** The whole field has no 3D effect yet → the group says so. */
function soonField(field: FaceField, options: readonly string[], finished: boolean): boolean {
  return !faceFieldRenders(field, options, finished);
}

function Group({ title, soon = false, children }: { title: string; soon?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-fel-white-80">
        <Palette className="h-3.5 w-3.5 text-cyan-400" /> {title}
      </h3>
      {soon ? <p className="mb-2 text-[12px] text-fel-white-50">Saved with your look; 3D shape not on body yet.</p> : null}
      {children}
    </div>
  );
}
