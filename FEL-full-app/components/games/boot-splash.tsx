// BootSplash — the console ritual (Shell 03 §1.2): cartridge insert → venue art
// boot with progress → READY gate → 3-2-1 → GO. Doubles as the loading cover
// (no raw spinner anywhere) and renders the error/retry state from the harness —
// and, since movement play P3 (2026-09-24), the pause: PausedLayer, one for every host.
//
// MOVEMENT PLAY P4 (2026-09-25): BODY PLAY. The card (SplashCard) gains one READY line — the "Play with your body" choice,
// or "coming", or nothing (BodyPlayReady, which runs the space check over the card once chosen) — and BootSplash is now
// the card plus its sibling BodyPlayLayer (the check over a pause, the corner self-view in play). With body play off
// the layer draws nothing, so every screen is the card's alone (pausedLayer.scan.test holds the two to that).

import React, { useEffect, useState } from 'react';
import type { ModePhase } from '@/lib/babylon';
import { venueThumb } from '@/lib/babylon/ui/venueThumbs';
// DEPTH-SCREENS phase 10 (ui.cardDepthV1, lib/ui/depthScreens.ts): the card in layers — picture, vignette, panels
import { CARD_VIGNETTE, cardDepth, cardPicture } from '@/lib/ui/depthScreens';
import { CardSlot } from './card-slot';
import { p7ReadableProps } from '@/lib/ui/phase7/readableFloor';
import { chipInk, pickedChip } from './chip-ink';   // SCREEN-FIXES-2: a picked chip's letters at AA on its own colour
import { MotionSetting } from '@/components/settings/motion-setting';
import { PausedLayer } from './paused-layer';
import { oneStartCard, START_CARD_OPTIONS_LABEL } from '@/lib/ui/firstRun';
import { COLOR } from '@/lib/design/tokens';
import { PauseSheet } from './pause-sheet';
import { HudCountdown } from './tv-hud';
import { inGameKitFor } from '@/lib/ui/inGameKit';
import { pauseSheetFor } from '@/lib/ui/pauseSheet';
import { LearnWhileYouWait } from '@/components/learn/learn-while-you-wait';   // KNOWLEDGE-FEED v1: one card while the arena loads
import { HoopsMatchupCard, isHoopsMatchupMode } from './hoops-matchup-card';
import { HoopsPlayerLink } from './hoops-player-link';   // hoops-builder phase B: the way to /creator/hoops (1v1 / 3v3)   // hoops-p08: the hoops courts load behind the matchup
import { useSoundtrackStage } from '@/components/soundtrack/soundtrack-stage';
import { ControlsPanel } from './controls-panel';
import { BodyPlayReady, BodyPlayReadyLine, BodyPlayLayer } from './body-play';
import { bootErrorRequiresPageReload } from './boot-error';
import { detectPadFamily } from '@/lib/input/padLabels';
import { PlayAsSwitcher } from '@/components/closet/play-as-switcher';   // CREATOR-PLAN phase 4a: "Play as …" a saved character
import { DUNK_GYM, DUNK_GYM_ID, DUNK_GYM_MODES, dunkGymOn, readGymPick, writeGymPick } from '@/lib/babylon/nexus/dunkGym';
import { BASKETBALL_MODE_IDS, COURT_LOCATIONS, readCourtLocation, readyCourtLocations, writeCourtLocation, type CourtLocationId } from '@/lib/babylon/nexus/courtLocations';
import { BALL_SKINS, readBallSkin, readyBallSkins, writeBallSkin, type BallSkinId } from '@/lib/babylon/nexus/ballSkins';
import { readyVenues, readBoardVenue, writeBoardVenue, type BoardDiscipline } from '@/lib/babylon/nexus/boardVenues';
import { readyWeathers, readWeather, writeWeather, readKartWeather, writeKartRain, WEATHER_FAMILY_OF, type WeatherPick } from '@/lib/babylon/nexus/weather';
import { hudColor } from './tv-hud/tokens';
import { MAX_SMALL_WORDS } from '@/lib/design/type';   // the TV HUD palette: the kart's Rain chip lights in its `info` (sky) tone

/** Words in a goal line, as the type scale counts them (lib/design/type.ts lineSize). */
const goalWords = (t: string) => t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
import { readyMusicStages, readMusicStage, writeMusicStage, type MusicStageId } from '@/lib/babylon/music/musicStage';
import { skinsFor, readBoardSkin, writeBoardSkin } from '@/lib/babylon/nexus/boardSkins';
import { readyCourses, readCourse, writeCourse } from '@/lib/babylon/core/RaceCourse';
import { readKartVariant, writeKartVariant, KART_GP_LAPS, type KartVariant } from '@/lib/babylon/racing/kartCircuits';
import { readyVehicles, readVehicle, writeVehicle, type RaceKind } from '@/lib/babylon/racing/garage';
import { readyWeapons, readWeapon, writeWeapon } from '@/lib/babylon/combat/arsenal';
import { arenasFor, readCombatArena, writeCombatArena, COMBAT_MODE_IDS, type CombatModeId } from '@/lib/babylon/combat/arenas';
import { COURT_LAYOUTS, COURT_LAYOUT_MODES, readCourtLayout, writeCourtLayout, type CourtLayoutId } from '@/lib/babylon/nexus/courtLayout';   // COURT LAYOUT (2026-09-18): the 3v3's chokepoint
import { SET_LENGTH_MODES, setLengthsFor, setLengthLabel, readSetLength, writeSetLength, setLengthLocked, type SetLengthId } from '@/lib/babylon/nexus/setLength';   // IMPROVE (2026-10-06): volleyball's short set, tennis's quick match
import { looksFor, readPlaceLook, writePlaceLook } from '@/lib/babylon/nexus/placeLooks';
import { restorePlace } from '@/lib/nexus-studio/published';   // NEX-02: Restore the shipped place over a published Studio venue
import { tierList, readTier, writeTier, profileFor, type Tier } from '@/lib/babylon/core/Difficulty';
import { headToHeadRun } from '@/lib/babylon/modes/onevoneRules';
import { SideBySideOffer } from './side-by-side';   // lane/hoops-online: two players, one screen
import { PickupGameOffer } from './pickup-game';   // lane/hoops-online: pickup games (net.quickMatch, off)
import { OneVOneWinBy2 } from './onevone-win-by-2';   // owner 2026-10-06: the 1v1's win-by-2 pick
import { ThreePointOptions } from './three-point-options';   // IMPROVE (2026-10-06): 3PT #5 #6 #8
import { PartyInvite } from '@/components/party/party-invite';   // MULTIPLAYER: the start screen's door to the party room
import {
  readySchools, readBlend, writeBlend, blendName, schoolById, blendTraits, STYLE_TRAIT_KEYS,
  type StyleBlend,
} from '@/lib/babylon/combat/schools';

/** SCREEN-FIXES (2026-11-10): the start card's middle slot (the loading bar and the learn card, or START and its lines),
 *  held at one height from the first frame so nothing under it moves when the learn card arrives or START replaces it.
 *  NEW number, measured (splash-cls.mts): the loading bar (26 px) + the gap (16) + the compact learn card (175-185 px for a
 *  lesson or fact card at the 2026-11-10 sizes). Not a feel number.
 *  SCREEN-FIXES-2 (2026-11-11): 230 -> 237. Measured with the card pinned (splash-cls.mts [seeds]): the bar, its line and the
 *  gaps above the card take 52 px, and the lesson and fact cards are 150-185 px, so 230 still grew by 7 px for a 185 px card.
 *  237 holds every lesson and fact card whole; a taller one (a quiz, 225 px) scrolls inside the slot while loading. */
export const SPLASH_SLOT_MIN_PX = 237;

// M37 E12 FIX: venue slugs resolve to PROCEDURAL canvas thumbnails (venueThumbs)
// instead of /img/venues/*.jpg files that 404 on every mode route.
const VENUE_ART: Record<string, { venue: string; sub: string; tint: string }> = {
  dunk: { venue: 'venice-court', sub: 'VENICE BEACH COURT', tint: '#ffb36b' },
  karate: { venue: 'shimogamo-dojo', sub: 'CEDAR DOJO', tint: '#ff9d5c' },
  football: { venue: 'gridiron', sub: 'THE GRIDIRON', tint: '#9fb7ff' },
  skateboard: { venue: 'skatepark', sub: 'VENICE SKATEPARK', tint: '#ffd75e' },
  snowboard_slalom: { venue: 'mountain-slope', sub: 'MOUNTAIN SLOPE', tint: '#cfe8ff' },
  snowboard: { venue: 'mountain-slope', sub: 'MOUNTAIN SLOPE', tint: '#cfe8ff' },
  surf: { venue: 'surf-break', sub: 'SURF BREAK', tint: '#37b6d9' },
  tennis: { venue: 'tennis-court', sub: 'VENICE TENNIS COURT', tint: '#7bd88f' },   // LANG-PASS L7: MODE_INFO's name (was CENTER COURT; QA P1-18 US spelling kept)
  golf: { venue: 'coastal-links', sub: 'COASTAL LINKS', tint: '#8fe0a0' },
  baseball: { venue: 'ballpark', sub: 'CATALINA BALLPARK', tint: '#ffd08a' },   // LANG-PASS L7: MODE_INFO's name (was THE BALLPARK)
  soccer: { venue: 'fc-stadium', sub: 'COASTAL FC STADIUM', tint: '#7be0a8' },   // LANG-PASS L7: MODE_INFO's name (was FC STADIUM)
  velocitykart: { venue: 'skatepark', sub: 'SOVEREIGN CIRCUIT', tint: '#ffb36b' },   // LANG-PASS B27: MODE_INFO's one name (was BOARDWALK LOOP; a picked course still shows its own)
  aeroaces: { venue: 'surf-break', sub: 'THE FLYWAY', tint: '#22d3ee' },   // LANG-PASS B27: MODE_INFO's one name (was BAY CIRCUIT)
  default: { venue: 'default', sub: 'FINAL EVOLUTION', tint: '#22d3ee' },
};

/**
 * The fighting modes, split by what they let you choose.
 *
 * WEAPON is for the modes whose fight is a weapon duel; STYLE is for the karate modes, which is what the
 * owner asked for ("for the karate modes allow them to select their fighting style"). Duel gets both: it is
 * the weapon mode, and a school changes how you carry whatever you brought.
 */
const WEAPON_MODES = new Set(['mixedcombat', 'duel']);
const STYLE_MODES = new Set(['karate', 'karate-vs', 'duel', 'showdown', 'mixedcombat']);

/**
 * Modes that face you with an opponent, and therefore offer a DIFFICULTY.
 *
 * Not every mode: a time trial, a routine and a quiz have nobody to be difficult. Offering a tier where
 * nothing reads it is the hollow-picker failure the pickerReach test exists to catch.
 */
const TIER_MODES = new Set(['velocitykart', 'aeroaces', 'football', 'onevone', 'threevthree', 'karate-vs', 'showdown', 'duel', 'mixedcombat']);   // IMPROVE (2026-10-06): 1v1 reads it (onevoneRules ONEVONE_TIER); 3v3 too (threevthreeRules THREEV_TIER); the four duels read it (rivalDifficulty)
/** WEATHER (docs/SPEC-WEATHER.md): the outdoor modes that read the pick — pickerReach keeps this honest; WEATHER_FAMILY_OF in nexus/weather names the family. */
const WEATHER_MODES = new Set(['golf', 'soccer', 'tennis', 'football']);
// Deliberately SHORT, and it grows as modes are wired rather than ahead of them. The first draft listed
// eighteen — every mode with an opponent — and sixteen of those read nothing, which is the exact hollow
// picker the pickerReach guard exists to catch. Dunk, 1v1, 3v3 and the net sports already have their own
// tiering that works; unifying them onto this ladder is follow-up, and until it happens they are not listed.

/** Which racing mode this splash belongs to, or null. */
const RACE_OF: Record<string, RaceKind> = { velocitykart: 'kart', aeroaces: 'aero' };

/** A course's world, as a venueThumbs palette — so the cover art follows the MAP you picked. */
const RACE_THUMB: Record<string, string> = {
  park: 'skatepark', slope: 'mountain-slope', pitch: 'fc-stadium',
  street: 'venice-court', orbit: 'orbit',
  volcano: 'default', city: 'night-rooftop',   // MAP EXPANSION: the caldera keeps the cover, the skyline takes the rooftop's night
  harbor: 'surf-break',                        // the marina shares the coast's card
};

/** A vehicle's three bars, drawn small enough to sit under a chip. */
function Bars({ bars, tint }: { bars: { speed: number; hold: number; edge: number }; tint: string }) {
  return (
    <span aria-hidden className="flex items-end gap-[2px]" style={{ height: 10 }}>
      {([bars.speed, bars.hold, bars.edge]).map((v, i) => (
        <span key={i} className="inline-block w-[3px] rounded-sm"
          style={{ height: Math.max(2, Math.round(v * 10)), background: tint, opacity: 0.55 + v * 0.45 }} />
      ))}
    </span>
  );
}

export interface BootSplashProps {
  modeId: string;
  title: string;
  /** GATE-CRASHER-MAJOR: what winning IS, one line under the title (a mode publishes it as its `goal` HUD key). */
  goal?: string;
  phase: ModePhase;
  detail?: number | string;         // countdown number or error message
  onStart: () => void;              // READY tap
  onRetry: () => void;              // error retry
  /** CONTROLS SCREEN (2026-10-06): the one-line controls a host was built with (the board and timing hosts' `hint`),
   *  shown on the CONTROLS panel for a mode that writes no static hint of its own. */
  controls?: string;
  /** COUCH TURNS (lane/hoops-couch, 2026-10-24): a host's own READY options, under the mode's (the 3PT's SHOOTERS picker). */
  readyExtra?: React.ReactNode;
  /** COUCH TURNS: a host's line under the title on READY (the 3PT's hand-over card: whose run it is). */
  readyLead?: React.ReactNode;
  /** QUALITY-PLAN phase 3 (ui.inGameKit): a host's own setting for the pause (the 3PT's shot-input picker), drawn inside the kit's
   *  pause sheet above the controls. Read only while the kit draws the pause; a host that draws its own over the old layer keeps it. */
  pauseExtra?: React.ReactNode;
}

/** The splash: the card, and body play beside it (the check over a pause, the corner self-view in play). */
export function BootSplash(props: BootSplashProps) {
  useSoundtrackStage(props.phase);   // PIPELINES (2026-10-06): the soundtrack follows every host's phase (loading → bed → end)
  return (
    <>
      <SplashCard {...props} />
      <BodyPlayLayer phase={props.phase} onStart={props.onStart} />
    </>
  );
}

/** The card: boot, READY, the countdown, the error — and the pause (PausedLayer). */
export function SplashCard(props: BootSplashProps) {
  // Court locations (docs/SPEC-COURT-LOCATIONS.md): basketball splashes take their art from the player's pick.
  const isCourt = BASKETBALL_MODE_IDS.has(props.modeId);
  const [loc, setLoc] = useState<CourtLocationId>('venice');
  useEffect(() => { if (isCourt) setLoc(readCourtLocation()); }, [isCourt]);
  // owner 2026-12-26: the Dunk Contest's second place, a dark packed gym (nexus/dunkGym.ts; dunk.gym, 0 = no chip). The beach stays first.
  const [gym, setGym] = useState({ offered: false, on: false });
  useEffect(() => { if (DUNK_GYM_MODES.has(props.modeId) && dunkGymOn()) setGym({ offered: true, on: readGymPick() }); }, [props.modeId]);
  const art0 = VENUE_ART[props.modeId] ?? VENUE_ART.default;
  // The racing splashes take their art from the picked MAP, the same way the basketball splash takes its art
  // from the picked location — otherwise all four tracks boot behind one cover and the pick reads as cosmetic
  // text. Resolved below `race`, which is declared further down; hoisted here so `v` stays one expression.
  const raceKind = RACE_OF[props.modeId] ?? null;
  const picked = raceKind ? readCourse(raceKind) : null;
  const v = picked
    ? { venue: RACE_THUMB[picked.venue] ?? 'default', sub: picked.name, tint: picked.tint }
    : gym.on
      ? { venue: DUNK_GYM.thumb, sub: DUNK_GYM.sub, tint: DUNK_GYM.tint }
    : isCourt && loc !== 'venice'
      ? { venue: COURT_LOCATIONS[loc].thumb, sub: COURT_LOCATIONS[loc].sub, tint: COURT_LOCATIONS[loc].tint }
      : art0;
  const pickLocation = (id: CourtLocationId | typeof DUNK_GYM_ID) => {
    if (gym.on ? id === DUNK_GYM_ID : id === loc) return;
    writeGymPick(id === DUNK_GYM_ID);
    if (id !== DUNK_GYM_ID) writeCourtLocation(id);   // the gym is the Dunk Contest's alone: the court picked for the other modes stays
    // the venue mounts when the mode loads, so a new pick reloads the route with the pick in the URL
    const u = new URL(window.location.href); u.searchParams.set('location', id); window.location.assign(u.toString());
  };
  // WEATHER (owner, 2026-09-17): a chip beside the setting / item / card picks, on the outdoor modes that read it. It
  // reloads the route like a venue pick, because weather dresses the world at load.
  const wxFamily = WEATHER_MODES.has(props.modeId) ? WEATHER_FAMILY_OF[props.modeId] ?? null : null;
  const [wx, setWx] = useState<WeatherPick>('natural');
  useEffect(() => { if (wxFamily) setWx(readWeather(props.modeId)); }, [wxFamily, props.modeId]);
  const pickWeather = (id: WeatherPick) => {
    if (id === wx) return;
    writeWeather(id);
    const u = new URL(window.location.href); u.searchParams.set('weather', id); window.location.assign(u.toString());
  };
  // The BALL pick lives on THIS screen, beside the map pick — the owner asked for one screen that covers
  // where you are playing and what you are playing with, and a second screen for a cosmetic would be worse
  // than no picker. Unlike the location it needs no reload: the ball is dressed when the mode builds it, and
  // the mode reads the pick then, so remembering it is enough.
  const [ball, setBall] = useState<BallSkinId>('classic');
  useEffect(() => { if (isCourt) setBall(readBallSkin()); }, [isCourt]);
  const pickBall = (id: BallSkinId) => { if (id === ball) return; writeBallSkin(id); setBall(id); };

  // THE BOARD SPORTS pick a venue and a deck on this same screen, beside the court and the ball. One ritual, one place
  // to choose everything — a second setup screen for a cosmetic would be worse than no picker.
  const boardOf: Record<string, BoardDiscipline> = { skateboard: 'skate', snowboard_slalom: 'snow', snowboard: 'snow', bigair: 'snow', surf: 'surf' };
  const disc = boardOf[props.modeId] ?? null;
  const [venue, setVenue] = useState<string>('');
  const [deck, setDeck] = useState<string>('');
  useEffect(() => { if (disc) { setVenue(readBoardVenue(disc).id); setDeck(readBoardSkin(disc).id); } }, [disc]);
  const pickVenue = (id: string) => {
    if (!disc || id === venue) return;
    writeBoardVenue(disc, id);
    // the world is built at load, so a new venue reloads the route with the pick in the URL — same as the court does
    const u = new URL(window.location.href); u.searchParams.set('venue', id); window.location.assign(u.toString());
  };
  const pickDeck = (id: string) => {
    if (!disc || id === deck) return;
    writeBoardSkin(disc, id); setDeck(id);   // the deck is dressed when the rig builds; remembering it is enough
  };

  // MUSIC picks its STAGE here — the Academy is both a tool and a scored mode, so which
  // one you are walking into is chosen on the same screen as everyone else's venue. No
  // reload: the stage is the tab StudioMode opens on, and it reads the pick at mount.
  const isMusic = props.modeId === 'music';
  const [stage, setStage] = useState<MusicStageId>('studio');
  useEffect(() => { if (isMusic) setStage(readMusicStage()); }, [isMusic]);
  const pickStage = (id: MusicStageId) => { if (id === stage) return; writeMusicStage(id); setStage(id); };

  // THE RACING MODES pick a MAP and a VEHICLE on this same screen (2026-09-13, owner: "Different maps,
  // different vehicles, like the start up screen from the dunk mode"). Same ritual, same place, same rules as
  // the court and the board venue: the map reloads (the world is built at mount and cannot be swapped under a
  // running scene) and the vehicle does not (its spec is read when the mode loads).
  const race = raceKind;
  const [map, setMap] = useState<string>('');
  const [ride, setRide] = useState<string>('');
  useEffect(() => { if (race) { setMap(readCourse(race).id); setRide(readVehicle(race).id); } }, [race]);
  const pickMap = (id: string) => {
    if (!race || id === map) return;
    writeCourse(race, id);
    const u = new URL(window.location.href); u.searchParams.set('map', id); window.location.assign(u.toString());
  };
  const pickRide = (id: string) => {
    if (!race || id === ride) return;
    writeVehicle(race, id); setRide(id);
  };
  // IMPROVE (2026-10-06), velocitykart #12: the kart's RACE — the standard two laps, a three-lap GRAND PRIX, and the
  // course MIRRORED. The geometry is built at mount, so a change reloads with it in the query, exactly like the map.
  const [kartRace, setKartRace] = useState<KartVariant | null>(null);
  useEffect(() => { if (race === 'kart') setKartRace(readKartVariant()); }, [race]);
  const pickKartRace = (v: KartVariant) => {
    if (!kartRace || (v.laps === kartRace.laps && v.mirror === kartRace.mirror)) return;
    writeKartVariant(v); setKartRace(v);
    const u = new URL(window.location.href); u.searchParams.set('laps', String(v.laps)); u.searchParams.set('mirror', v.mirror ? '1' : '0');
    window.location.assign(u.toString());
  };
  // w3-followups (owner 2026-10-14 "Add a Rain chip"): the kart's RAIN on/off. Looks and weather only: the road wets, the rain falls, the
  // air greys - the model, the field and the clock never read it. Remembered per device (fel-kart-rain, not the golf chip's fel-weather),
  // and the URL still works: ?weather=rain turns it on for that link, and the chip reflects it. Weather dresses the world at load, so a
  // change reloads with the pick in the query, exactly like MIRROR.
  const [kartRain, setKartRain] = useState<boolean | null>(null);
  useEffect(() => { if (race === 'kart') setKartRain(readKartWeather() === 'rain'); }, [race]);
  const toggleKartRain = () => {
    if (kartRain === null) return;
    const on = !kartRain;
    writeKartRain(on); setKartRain(on);
    const u = new URL(window.location.href);
    if (on) u.searchParams.set('weather', 'rain'); else u.searchParams.delete('weather');   // off clears a storm / fog link too: the pick is dry
    window.location.assign(u.toString());
  };

  // THE FIGHT PICKS (2026-09-13). A weapon for the weapon modes, a fighting style — and a blend of two — for
  // the karate ones. Neither reloads: the moveset and the style multipliers are read when the mode loads.
  const isWeaponMode = WEAPON_MODES.has(props.modeId);
  const isStyleMode = STYLE_MODES.has(props.modeId);
  const [weapon, setWeapon] = useState<string>('fists');
  useEffect(() => { if (isWeaponMode) setWeapon(readWeapon().id); }, [isWeaponMode]);
  const pickWeapon = (id: string) => { if (id === weapon) return; writeWeapon(id); setWeapon(id); };

  const [style, setStyle] = useState<StyleBlend>({ primary: 'straight', secondary: 'straight', mix: 0 });
  useEffect(() => { if (isStyleMode) setStyle(readBlend()); }, [isStyleMode]);
  const setBlend = (next: StyleBlend) => { writeBlend(next); setStyle(next); };
  // Tapping a school sets the PRIMARY and keeps the secondary, so a blend survives changing your mind about
  // half of it. Tapping the school that is already primary is how you go back to a pure style.
  const pickSchool = (id: string) => {
    if (id === style.primary) { setBlend({ primary: id, secondary: id, mix: 0 }); return; }
    setBlend({ primary: id, secondary: style.secondary === style.primary ? id : style.secondary, mix: style.mix });
  };
  const errorDetail = typeof props.detail === 'string' ? props.detail : null;
  const reloadRequired = bootErrorRequiresPageReload(errorDetail);
  const recoverFromError = () => {
    if (reloadRequired) {
      window.location.reload();
      return;
    }
    props.onRetry();
  };

  // THE ARENA (2026-09-18, owner: "an arena/map that has walls to run off of", "3 per mode minimum"). Picked here like the
  // court and the board venue, and like them it RELOADS: the walls, the floor and the sky are built at load.
  const arenaMode = (COMBAT_MODE_IDS as readonly string[]).includes(props.modeId) ? (props.modeId as CombatModeId) : null;
  const [arenaId, setArenaId] = useState<string>('');
  useEffect(() => { if (arenaMode) setArenaId(readCombatArena(arenaMode).id); }, [arenaMode]);
  const pickArena = (id: string) => {
    if (!arenaMode || id === arenaId) return;
    writeCombatArena(arenaMode, id);
    const u = new URL(window.location.href); u.searchParams.set('arena', id); window.location.assign(u.toString());
  };

  // THE PLACE (2026-09-18): three looks for every mode that had one room (nexus/placeLooks.ts). Reloads like a venue.
  const placeList = looksFor(props.modeId);
  const [placeId, setPlaceId] = useState<string>('home');
  useEffect(() => { if (placeList.length) setPlaceId(readPlaceLook(props.modeId)?.id ?? 'home'); }, [placeList.length, props.modeId]);
  const restore = restorePlace(placeList, placeId);
  const pickPlace = (id: string) => {
    if (id === placeId) return;
    writePlaceLook(props.modeId, id);
    const u = new URL(window.location.href); u.searchParams.set('place', id); window.location.assign(u.toString());
  };

  // THE COURT LAYOUT (2026-09-18): the 3v3's open court or the chokepoint (rails). Reloads like a place.
  const hasCourt = COURT_LAYOUT_MODES.includes(props.modeId);
  const [courtId, setCourtId] = useState<CourtLayoutId>('open');
  useEffect(() => { if (hasCourt) setCourtId(readCourtLayout(props.modeId)); }, [hasCourt, props.modeId]);
  const pickCourt = (id: CourtLayoutId) => {
    if (id === courtId) return;
    writeCourtLayout(props.modeId, id);
    const u = new URL(window.location.href); u.searchParams.set('court', id); u.searchParams.delete('choke'); window.location.assign(u.toString());
  };

  // SET LENGTH (IMPROVE 2026-10-06): volleyball's set to 25, or a short set to 15 — and tennis's first to 6, or a quick
  // match to 3. Reloads like the court layout — the scorer is built at load. Not offered on a scored run (story / arena /
  // challenge), which always plays the full length.
  const [setLenLocked, setSetLenLocked] = useState(true);
  useEffect(() => { setSetLenLocked(setLengthLocked()); }, []);
  const hasSetLen = SET_LENGTH_MODES.includes(props.modeId) && !setLenLocked;
  const [setLenId, setSetLenId] = useState<SetLengthId>('full');
  useEffect(() => { if (hasSetLen) setSetLenId(readSetLength(props.modeId)); }, [hasSetLen, props.modeId]);
  const pickSetLen = (id: SetLengthId) => {
    if (id === setLenId) return;
    writeSetLength(props.modeId, id);
    const u = new URL(window.location.href); u.searchParams.set('set', setLengthsFor(props.modeId).find((l) => l.id === id)?.param ?? id); window.location.assign(u.toString());
  };

  // DIFFICULTY (2026-09-13). Phase 0 measured four modes with no tiering at all and four more each inventing
  // their own; this is the one picker, reading the one shared ladder.
  // QA #259: no OPPONENT pick on a staked / head-to-head link (?arena= / ?mp= / ?c=) — those runs play PRO
  const [headToHead, setHeadToHead] = useState(false);
  useEffect(() => { setHeadToHead(headToHeadRun(window.location.search)); }, []);
  const hasTiers = TIER_MODES.has(props.modeId) && !headToHead;
  const [tier, setTier] = useState<Tier>('pro');
  useEffect(() => { if (hasTiers) setTier(readTier()); }, [hasTiers]);
  const pickTier = (t: Tier) => { if (t === tier) return; writeTier(t); setTier(t); };

  const [inserted, setInserted] = useState(false);
  // Procedural venue art generated client-side (no network request, no 404).
  const [art, setArt] = useState<string | null>(null);
  useEffect(() => { const t = setTimeout(() => setInserted(true), 60); return () => clearTimeout(t); }, []);
  useEffect(() => {
    try { setArt(venueThumb(v.venue, 960, 540)); } catch { setArt(null); }
  }, [v.venue]);
  const artOk = !!art;
  const depth = cardDepth();
  const oneCard = oneStartCard();   // QUALITY-PLAN Q6 (on: owner 2026-12-26)
  const [optsOpen, setOptsOpen] = useState(false);
  const kit = inGameKitFor(props.modeId);   // QUALITY-PLAN phase 3 (ui.inGameKit, ships 0): the kit's pause sheet and countdown
  // a hoops court at Venice draws the splash's default art (it has no VENUE_ART row of its own); its photograph is Venice's
  const picture = gym.on ? art : cardPicture(isCourt && loc === 'venice' && !picked ? 'venice-court' : v.venue, art, depth);

  // MOVEMENT PLAY P3 (2026-09-24, step 4a): the pause is drawn HERE, once, for every host — each used to draw its own
  // copy straight after this splash (BACKLOG B16). PausedLayer keeps that copy's classes, so it stacks where they did.
  // Step 5 (2026-09-26): Brain Brawl's own copy is gone, and with it the check that drew nothing here for it (the two
  // stacked were 84% black with the headline doubled — the step-4a review); pausedLayer.scan.test holds the two together.
  // quality plan #6 (ui.pauseSheet, 0 = the layer for every mode, as before): the shared Resume / Restart / Quit sheet for the listed modes
  // quality plan phase 3 (ui.inGameKit, 0 = as before): the same sheet drawn with the in-game kit, for the modes on the kit's list
  if (props.phase === 'paused' && kit) return <PauseSheet onResume={props.onStart} kit={{ modeId: props.modeId, title: props.title, accent: v.tint, hint: props.controls, extra: props.pauseExtra }} />;
  if (props.phase === 'paused' && pauseSheetFor(props.modeId)) return <PauseSheet onResume={props.onStart} />;
  if (props.phase === 'paused') return <PausedLayer onResume={props.onStart} modeId={props.modeId} hint={props.controls} />;
  if (props.phase === 'playing' || props.phase === 'ended') return null;

  return (
    // data-fel-fullbleed: in console view the HUD keeps to the title-safe frame, but this card's art is the whole screen
    // (app/game-surface.css). data-splash-column / data-splash-pickers: a sideways screen lays the card out in two
    // columns — title and START on the left, the pickers on the right — instead of one column taller than the screen.
    // data-splash-phase (GAME-HUD, 2026-11-12): game-surface.css lets the shell's ⋯ menu leave the HUD's corner as soon as the
    // countdown starts (the tip-off is play: the score is up), not only once this card is gone
    <div data-fel-fullbleed data-splash-phase={props.phase} {...p7ReadableProps(props.modeId)} data-card-depth={depth || undefined} className="absolute inset-0 z-40 overflow-hidden"
      // SHARED-START-UNSTICK: on READY the whole card is the start button. A press that misses the pill (a thumb on
      // the art, a click in the corner) used to do nothing, and a player reads a card that ignores them as a hang.
      // The pickers are buttons and keep their own clicks; everything else starts on pointer DOWN, so a hold starts too.
      onPointerDown={props.phase === 'ready' ? (e) => {
        if (!e.isPrimary || (e.target as HTMLElement).closest('button, a, input, select, label')) return;
        props.onStart();
      } : undefined}
      style={{ background: '#05060a', fontFamily: 'var(--fel-font-display, ui-monospace)', cursor: props.phase === 'ready' ? 'pointer' : undefined }}>
      {/* cartridge-insert wipe */}
      {depth === 0 ? (
      <div className="absolute inset-0 transition-transform duration-500 ease-out"
        style={{
          transform: inserted ? 'translateY(0)' : 'translateY(-100%)',
          backgroundImage: artOk
            ? `linear-gradient(180deg, rgba(5,6,10,.25), rgba(5,6,10,.92)), url(${art})`
            : `radial-gradient(120% 90% at 50% 0%, ${v.tint}22, rgba(5,6,10,.96) 70%)`,
          backgroundSize: 'cover', backgroundPosition: 'center',
        }} />
      ) : (
      // DEPTH-SCREENS phase 10: the same wipe, its picture now a layer of its own that drifts slowly once READY is up (never while
      // the game loads, none under reduced motion: app/theme.css),
      // the same darkening over it, then a vignette, so the title and the panels sit above the place, not on it
      <div className="absolute inset-0 overflow-hidden transition-transform duration-500 ease-out"
        style={{ transform: inserted ? 'translateY(0)' : 'translateY(-100%)' }}>
        <div aria-hidden className="fel-card-drift absolute inset-0"
          style={{
            backgroundImage: picture
              ? `linear-gradient(180deg, rgba(5,6,10,.25), rgba(5,6,10,.92)), url(${picture})`
              : `radial-gradient(120% 90% at 50% 0%, ${v.tint}22, rgba(5,6,10,.96) 70%)`,
            backgroundSize: 'cover', backgroundPosition: 'center',
          }} />
        <div aria-hidden className="absolute inset-0" style={{ background: CARD_VIGNETTE }} />
      </div>
      )}
      {/* HOTFIX (2026-09-24): MOTION on every mode — the flashes, shake and hit-stops follow the device's reduce-motion
          setting; this is the override, reachable before the first flash (a guest never sees the Profile tab). In the
          corner, out of the picker column. PHONE-FIRST-SCREEN (2026-10-17): data-splash-corner lets app/game-surface.css
          (4d) set it beside the shell's capture menu (⋯), which owns the stage's top-left corner and covered it. */}
      {(props.phase === 'ready' || props.phase === 'loading') && (
        <div data-splash-corner className="absolute left-3 top-3 z-10 flex"><MotionSetting compact /></div>
      )}
      {/* CONTROLS SCREEN (2026-10-06): the column scrolls (safe-centred) rather than clip when a portrait card holds the
          controls and three pickers: START stays at the top of what shows, and no picker is cut off out of reach.
          Where the corner row (MOTION, the shell's ⋯, the controller pills) needs it to start lower: game-surface.css 4d
          (SCREEN-FIXES-2: below the MOTION chip on every screen that shows it, not only where a shell put its ⋯). */}
      <div data-splash-column className="absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-y-auto px-6 py-4 text-center [justify-content:safe_center] [scrollbar-width:none]">
        {/* data-splash-main: display: contents everywhere but a sideways screen, where it is the left column — title,
            START and the CONTROLS panel, which gives up its height (its lines scroll) before START leaves the screen */}
        <div data-splash-main className="contents">
        <p className="text-[12px] font-black tracking-[0.4em]" style={{ color: v.tint }}>{v.sub}</p>
        {/* owner 2026-12-26 (decision 7): one start-button colour everywhere; the mode's own colour is on its title instead */}
        <h1 className="text-4xl font-black tracking-wide text-white drop-shadow-lg" style={oneCard ? { color: v.tint } : undefined}>{props.title}</h1>
        {props.goal && (props.phase === 'ready' || props.phase === 'loading') && (
          // GAME-HUD (2026-11-12): a goal of more than 12 words is body copy (the owner's 2026-11-11 text-size rule, lineSize):
          // 16 px upright, where the card has the room (Gate Crasher's "CLEAR 15 OF 30 GATES TO CRASH IT · …" read 12 px:
          // the scorer's body-small on /play/snowboard). Sideways it keeps 12 px: there the left column is measured tight
          // (game-surface.css 4b, controls-screen-2). Size only; a short goal is exactly as it was.
          <p className={`max-w-md ${goalWords(props.goal) > MAX_SMALL_WORDS ? 'text-[16px] [[data-fel-console]_&]:text-[12px]' : 'text-[12px]'} font-bold tracking-[0.18em] text-fel-white-85`}>{props.goal}</p>
        )}
        {(props.phase === 'ready' || props.phase === 'loading') && props.readyLead}

        {/* SCREEN-FIXES (2026-11-10): ONE SLOT for the part of the card that changes while the arena loads, the same height in
            both phases (SPLASH_SLOT_MIN_PX, a phone held upright; sideways the slot is display: contents, game-surface.css 4b).
            Loading, it holds the bar and the learn card, which arrives after a lazy import; READY, it holds START and its
            lines, centred. Before, the card's arrival pushed the CONTROLS panel and every picker down, and the swap to START
            pulled them back up: a layout shift of 0.06-0.29 on the card alone (scripts/probes/screen-fixes/splash-cls.mts),
            0.21-0.24 on the dunk host (DUNK-FLAGSHIP §15). Layout only: what loads, and when, is unchanged. */}
        {/* SCREEN-FIXES-2 (2026-11-11): and while loading the slot is that height at most, too. A learn card taller than the
            room left under the bar (a quiz, a long lesson: 227 px measured on skateboard) used to grow the slot and push
            the CONTROLS panel down 49 px, then let it back up at READY (0.081 on the card alone). It now scrolls inside
            the slot instead: nothing is cut off, every line and button stays reachable. Sideways the slot is display:
            contents and the card is as it was (game-surface.css 4b). Layout only. */}
        {(props.phase === 'ready' || props.phase === 'loading') && (
        <div data-splash-slot={props.phase} className={`flex w-full shrink-0 flex-col items-center gap-4 ${props.phase === 'ready' ? 'justify-center' : 'justify-start'}`}
          style={props.phase === 'loading' ? { minHeight: SPLASH_SLOT_MIN_PX, maxHeight: SPLASH_SLOT_MIN_PX } : { minHeight: SPLASH_SLOT_MIN_PX }}>
        {props.phase === 'loading' && (
          <div className="w-56 shrink-0">
            <div className="h-1.5 overflow-hidden rounded-full bg-fel-wash-15">
              <div className="fel-boot-bar h-full rounded-full" style={{ background: v.tint }} />
            </div>
            <p className="mt-2 text-[12px] tracking-widest text-fel-white-60">LOADING ARENA…</p>
          </div>
        )}
        {/* hoops-p08: a hoops court loads behind the MATCHUP (the court, who you face, how it is won) instead of the knowledge card */}
        {props.phase === 'loading' && (isHoopsMatchupMode(props.modeId)
          ? <HoopsMatchupCard modeId={props.modeId} location={loc} tier={hasTiers ? tier : null} tint={v.tint} place={gym.on ? DUNK_GYM.name : undefined} />
          : <LearnWhileYouWait compact className="mt-1 min-h-0 shrink overflow-y-auto overscroll-contain" />)}

        {props.phase === 'ready' && (
          <button
            // Blur after starting. A clicked <button> KEEPS FOCUS, and the
            // browser activates a focused button on SPACE — which is the shoot
            // and charge key in every mode here. So a player who started with a
            // mouse and then pressed space to shoot re-fired START, and
            // ModeHarness reads "playing + START" as PAUSE: the game froze
            // mid-shot, on their very first input, with no way to tell why.
            onClick={(e) => { e.currentTarget.blur(); props.onStart(); }}
            className="fel-cta mt-2 rounded-2xl px-10 py-4 text-lg font-black text-black"
            style={oneCard ? { background: COLOR.cyan, boxShadow: `0 0 34px ${COLOR.cyan}66` } : { background: v.tint, boxShadow: `0 0 34px ${v.tint}66` }}>
            TAP TO START
          </button>
        )}
        {/* CONTROLLER-TRY-FIX item 4 (C5): with a pad in, the card says the pad starts it too (any real press wakes play, StartWake) */}
        {props.phase === 'ready' && <PadStartLine />}
        {/* MOVEMENT PLAY P3 (2026-09-24): the hands-up START, said once the camera sees you (it wakes a calibrated body,
            BodySession). The line reads the session itself, so the splash does not re-render with the ring, and holds
            its room while the camera is on, so the card does not jump when a detection is missed (the step-4a review).
            P4 (2026-09-25): while the space check runs, the check's few words in the same place (BodyPlayReadyLine). */}
        {props.phase === 'ready' && <BodyPlayReadyLine />}
        {/* MOVEMENT PLAY P4 (2026-09-25): "Play with your body" (the games the body drives), "coming", or nothing; once
            chosen, the space check over this card. */}
        {props.phase === 'ready' && <BodyPlayReady tint={v.tint} onStart={props.onStart} />}
        {/* CREATOR-PLAN phase 4a (2026-10-06): switch to another saved character (renders nothing for a guest or one character) */}
        {props.phase === 'ready' && <PlayAsSwitcher tint={v.tint} />}
        {/* MULTIPLAYER (2026-10-06): a game friends can play together says so, and opens the party room with it picked */}
        {props.phase === 'ready' && <PartyInvite modeId={props.modeId} />}
        </div>
        )}
        {/* CONTROLS SCREEN (console-view lane, 2026-10-06). Owner: "take off that wall of text when the game starts, maybe
            have that show as a beginning screen for the controls." The mode's button map for the device in use, and its
            own words — which the harness now keeps off the play screen (lib/babylon/ui/staticControls.ts). The pause
            shows the same panel (PausedLayer). It replaces the card slot's collapsed BUTTONS line. */}
        {/* QUALITY-PLAN Q6 (ui.oneStartCard; ON since the owner's "Yes, switch it on", 2026-12-26): the controls and every picker
            sit under one "Settings" button, so the card is its title and one start button. At 0 the button is not drawn and the
            card is as it was. The button is the last thing in the main column before what it opens, so sideways it sits under
            START in the left column (it used to be a loose third column there, which pushed the title off the left edge). */}
        {oneCard && (props.phase === 'ready' || props.phase === 'loading') && (
          <button type="button" data-splash-options aria-expanded={optsOpen} onClick={() => setOptsOpen((o) => !o)}
            className="mt-3 inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-fel-line px-5 font-sans text-[14px] font-semibold text-fel-soft">
            <span aria-hidden>{optsOpen ? '▾' : '▸'}</span>{START_CARD_OPTIONS_LABEL}
          </button>
        )}
        {(props.phase === 'ready' || props.phase === 'loading') && (!oneCard || optsOpen) && (
          <ControlsPanel modeId={props.modeId} hint={props.controls} className="max-h-[26vh] shrink-0 sm:max-h-[38vh]" />
        )}
        </div>

        {/* display: contents everywhere but a sideways screen, so the column above is unchanged in portrait */}
        {/* data-splash-folded: sideways, app/game-surface.css gives the pickers `display: flex !important`, which beat the inline
            display: none and drew every picker with Settings closed; the stylesheet folds them by this mark there. */}
        <div data-splash-folded={oneCard && !optsOpen ? '' : undefined} data-splash-pickers className="contents" style={oneCard && !optsOpen ? { display: 'none' } : undefined}>
        {isCourt && (props.phase === 'ready' || props.phase === 'loading') && readyCourtLocations().length > 1 && (
          <div className="mt-3 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">LOCATION</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {(gym.offered ? [readyCourtLocations()[0], DUNK_GYM, ...readyCourtLocations().slice(1)] : readyCourtLocations()).map((l) => (
                <button key={l.id} type="button" onClick={() => pickLocation(l.id)}
                  className={`rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${l.id === (gym.on ? DUNK_GYM_ID : loc) ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                  style={l.id === (gym.on ? DUNK_GYM_ID : loc) ? pickedChip(l.tint) : { borderColor: `${l.tint}88` }}>
                  {l.name.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        )}

        {isCourt && (props.phase === 'ready' || props.phase === 'loading') && readyBallSkins().length > 1 && (
          <div className="mt-2 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">BALL</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {readyBallSkins().map((b) => (
                <button key={b.id} type="button" onClick={() => pickBall(b.id)} title={b.sub}
                  aria-label={`${b.label} — ${b.sub}`} aria-pressed={b.id === ball}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${b.id === ball ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                  style={b.id === ball ? pickedChip(b.tint) : { borderColor: `${b.tint}88` }}>
                  <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{ background: b.tint2 ? `linear-gradient(135deg, ${b.tint}, ${b.tint2})` : b.tint, boxShadow: `0 0 6px ${b.tint}aa` }} />
                  {b.label}
                </button>
              ))}
            </div>
            <p className="max-w-[22rem] text-[12px] leading-tight tracking-wide text-fel-white-50">{BALL_SKINS[ball].sub}</p>
          </div>
        )}

        {wxFamily && (props.phase === 'ready' || props.phase === 'loading') && readyWeathers(wxFamily).length > 1 && (
          <div className="mt-2 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">WEATHER</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {readyWeathers(wxFamily).map((w) => (
                <button key={w.id} type="button" onClick={() => pickWeather(w.id)} aria-pressed={w.id === wx}
                  className={`rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${w.id === wx ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                  style={w.id === wx ? pickedChip(w.tint) : { borderColor: `${w.tint}88` }}>
                  {w.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {disc && (props.phase === 'ready' || props.phase === 'loading') && readyVenues(disc).length > 1 && (
          <div className="mt-3 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">VENUE</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {readyVenues(disc).map((v) => (
                <button key={v.id} type="button" onClick={() => pickVenue(v.id)} title={v.sub}
                  aria-label={`${v.name} — ${v.sub}`} aria-pressed={v.id === venue}
                  className={`rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${v.id === venue ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                  style={v.id === venue ? pickedChip(v.palette.accent) : { borderColor: `${v.palette.accent}88` }}>
                  {v.name}
                </button>
              ))}
            </div>
            <p className="max-w-[24rem] text-[12px] leading-tight tracking-wide text-fel-white-50">
              {readyVenues(disc).find((v) => v.id === venue)?.sub ?? ''}
            </p>
          </div>
        )}

        {arenaMode && (props.phase === 'ready' || props.phase === 'loading') && arenasFor(arenaMode).length > 1 && (
          <div className="mt-3 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">ARENA</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {arenasFor(arenaMode).map((a) => (
                <button key={a.id} type="button" onClick={() => pickArena(a.id)} title={a.sub}
                  aria-label={`${a.name} — ${a.sub}`} aria-pressed={a.id === arenaId}
                  className={`rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${a.id === arenaId ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                  style={a.id === arenaId ? pickedChip(a.tint) : { borderColor: `${a.tint}88` }}>
                  {a.name.toUpperCase()}
                </button>
              ))}
            </div>
            <p className="max-w-[24rem] text-[12px] leading-tight tracking-wide text-fel-white-50">
              {arenasFor(arenaMode).find((a) => a.id === arenaId)?.sub ?? ''}
            </p>
          </div>
        )}

        {placeList.length > 1 && (props.phase === 'ready' || props.phase === 'loading') && (
          <div className="mt-3 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">PLACE</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {placeList.map((l) => (
                <button key={l.id} type="button" onClick={() => pickPlace(l.id)} title={l.sub}
                  aria-label={`${l.name} — ${l.sub}`} aria-pressed={l.id === placeId}
                  className={`rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${l.id === placeId ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                  style={l.id === placeId ? pickedChip(l.tint) : { borderColor: `${l.tint}88` }}>
                  {l.name.toUpperCase()}
                </button>
              ))}
            </div>
            <p className="max-w-[24rem] text-[12px] leading-tight tracking-wide text-fel-white-50">{placeList.find((l) => l.id === placeId)?.sub ?? ''}</p>
            {/* NEX-02 (owner 2026-10-20): a venue the owner published from Nexus Studio is the default place; one tap puts the shipped one back */}
            {restore && (
              <button type="button" onClick={() => pickPlace(restore.id)} data-testid="place-restore"
                className="rounded-full border border-fel-wire-25 px-3 py-1 text-[12px] font-black tracking-[0.2em] text-fel-white-70 transition hover:bg-fel-wash-10">
                RESTORE {restore.name.toUpperCase()}
              </button>
            )}
          </div>
        )}

        {hasCourt && (props.phase === 'ready' || props.phase === 'loading') && (
          <div className="mt-3 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">COURT</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {COURT_LAYOUTS.map((l) => (
                <button key={l.id} type="button" onClick={() => pickCourt(l.id)} title={l.sub}
                  aria-label={`${l.name} — ${l.sub}`} aria-pressed={l.id === courtId}
                  className={`rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${l.id === courtId ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                  style={l.id === courtId ? pickedChip(l.tint) : { borderColor: `${l.tint}88` }}>
                  {l.name.toUpperCase()}
                </button>
              ))}
            </div>
            <p className="max-w-[24rem] text-[12px] leading-tight tracking-wide text-fel-white-50">{COURT_LAYOUTS.find((l) => l.id === courtId)?.sub ?? ''}</p>
          </div>
        )}
        {hasSetLen && (props.phase === 'ready' || props.phase === 'loading') && (
          <div className="mt-3 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">{setLengthLabel(props.modeId)}</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {setLengthsFor(props.modeId).map((l) => (
                <button key={l.id} type="button" onClick={() => pickSetLen(l.id)} title={l.sub}
                  aria-label={`${l.name} — ${l.sub}`} aria-pressed={l.id === setLenId}
                  className={`rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${l.id === setLenId ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                  style={l.id === setLenId ? pickedChip(l.tint) : { borderColor: `${l.tint}88` }}>
                  {l.name.toUpperCase()}
                </button>
              ))}
            </div>
            <p className="max-w-[24rem] text-[12px] leading-tight tracking-wide text-fel-white-50">{setLengthsFor(props.modeId).find((l) => l.id === setLenId)?.sub ?? ''}</p>
          </div>
        )}
        {disc && (props.phase === 'ready' || props.phase === 'loading') && skinsFor(disc).length > 1 && (
          <div className="mt-2 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">DECK</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {skinsFor(disc).map((d) => (
                <button key={d.id} type="button" onClick={() => pickDeck(d.id)} title={d.sub}
                  aria-label={`${d.label} — ${d.sub}`} aria-pressed={d.id === deck}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${d.id === deck ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                  style={d.id === deck ? pickedChip(d.tint) : { borderColor: `${d.tint}88` }}>
                  <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{ background: d.tint2 ? `linear-gradient(135deg, ${d.tint}, ${d.tint2})` : d.tint, boxShadow: `0 0 6px ${d.tint}aa` }} />
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {isMusic && (props.phase === 'ready' || props.phase === 'loading') && readyMusicStages().length > 1 && (
          <div className="mt-3 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">STAGE</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {readyMusicStages().map((m) => (
                <button key={m.id} type="button" onClick={() => pickStage(m.id)} title={m.sub}
                  aria-label={`${m.label} — ${m.sub}`} aria-pressed={m.id === stage}
                  className={`rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${m.id === stage ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                  style={m.id === stage ? pickedChip(m.tint) : { borderColor: `${m.tint}88` }}>
                  {m.label}
                </button>
              ))}
            </div>
            <p className="max-w-[24rem] text-[12px] leading-tight tracking-wide text-fel-white-50">
              {readyMusicStages().find((m) => m.id === stage)?.sub ?? ''}
            </p>
          </div>
        )}

        {race && (props.phase === 'ready' || props.phase === 'loading') && readyCourses(race).length > 1 && (
          <div className="mt-3 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">MAP</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {readyCourses(race).map((c) => (
                <button key={c.id} type="button" onClick={() => pickMap(c.id)} title={c.sub}
                  aria-label={`${c.name} — ${c.sub}`} aria-pressed={c.id === map}
                  className={`rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${c.id === map ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                  style={c.id === map ? pickedChip(c.tint) : { borderColor: `${c.tint}88` }}>
                  {c.name}
                </button>
              ))}
            </div>
            <p className="max-w-[24rem] text-[12px] leading-tight tracking-wide text-fel-white-50">
              {readyCourses(race).find((c) => c.id === map)?.sub ?? ''}
            </p>
          </div>
        )}

        {race === 'kart' && kartRace && (props.phase === 'ready' || props.phase === 'loading') && (
          <div className="mt-2 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">RACE</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {([['2 LAPS', 2], ['GRAND PRIX · 3 LAPS', KART_GP_LAPS]] as const).map(([label, laps]) => (
                <button key={laps} type="button" onClick={() => pickKartRace({ ...kartRace, laps })} aria-pressed={kartRace.laps === laps}
                  className={`rounded-full border border-white/40 px-3 py-1 text-[12px] font-black tracking-wider transition ${kartRace.laps === laps ? 'bg-white text-black' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}>
                  {label}
                </button>
              ))}
              <button type="button" onClick={() => pickKartRace({ ...kartRace, mirror: !kartRace.mirror })} aria-pressed={kartRace.mirror}
                className={`rounded-full border border-white/40 px-3 py-1 text-[12px] font-black tracking-wider transition ${kartRace.mirror ? 'bg-white text-black' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}>
                MIRROR
              </button>
            </div>
          </div>
        )}

        {race === 'kart' && kartRain !== null && (props.phase === 'ready' || props.phase === 'loading') && (
          <div className="mt-2 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">WEATHER</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button type="button" onClick={toggleKartRain} aria-pressed={kartRain} title="Rain: a wet road and falling rain. Looks only - handling, grip and speed are the same."
                aria-label={`Rain ${kartRain ? 'on' : 'off'} — looks only, handling is unchanged`}
                className={`rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${kartRain ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                style={kartRain ? { background: hudColor('info'), borderColor: hudColor('info'), color: hudColor('ink') } : { borderColor: hudColor('info', 0.53) }}>
                RAIN {kartRain ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        )}

        {race && (props.phase === 'ready' || props.phase === 'loading') && readyVehicles(race).length > 1 && (
          <div className="mt-2 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">{race === 'kart' ? 'KART' : 'AIRCRAFT'}</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {readyVehicles(race).map((r) => (
                <button key={r.id} type="button" onClick={() => pickRide(r.id)} title={r.sub}
                  aria-label={`${r.name} — ${r.sub}`} aria-pressed={r.id === ride}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${r.id === ride ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                  style={r.id === ride ? pickedChip(r.tint) : { borderColor: `${r.tint}88` }}>
                  <Bars bars={r.bars} tint={r.id === ride ? chipInk(r.tint) : r.tint} />
                  {r.name}
                </button>
              ))}
            </div>
            {/* the SUB names the cost. A vehicle pick with no downside is not a choice, so the screen says
                what you are giving up rather than only what you are getting. */}
            <p className="max-w-[24rem] text-[12px] leading-tight tracking-wide text-fel-white-50">
              {readyVehicles(race).find((r) => r.id === ride)?.sub ?? ''}
            </p>
          </div>
        )}

        {isWeaponMode && (props.phase === 'ready' || props.phase === 'loading') && readyWeapons().length > 1 && (
          <div className="mt-3 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">WEAPON</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {readyWeapons().map((w) => (
                <button key={w.id} type="button" onClick={() => pickWeapon(w.id)} title={w.sub}
                  aria-label={`${w.name} — ${w.sub}`} aria-pressed={w.id === weapon}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${w.id === weapon ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                  style={w.id === weapon ? pickedChip(w.tint) : { borderColor: `${w.tint}88` }}>
                  <Bars bars={{ speed: w.bars.reach, hold: w.bars.speed, edge: w.bars.power }} tint={w.id === weapon ? chipInk(w.tint) : w.tint} />
                  {w.name}
                </button>
              ))}
            </div>
            <p className="max-w-[24rem] text-[12px] leading-tight tracking-wide text-fel-white-50">
              {readyWeapons().find((w) => w.id === weapon)?.sub ?? ''}
            </p>
          </div>
        )}

        {isStyleMode && (props.phase === 'ready' || props.phase === 'loading') && (
          <div className="mt-3 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">FIGHTING STYLE</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {readySchools().map((sc) => (
                <button key={sc.id} type="button" onClick={() => pickSchool(sc.id)} title={sc.sub}
                  aria-label={`${sc.name} — ${sc.sub}`} aria-pressed={sc.id === style.primary}
                  className={`rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${sc.id === style.primary ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                  style={sc.id === style.primary ? pickedChip(sc.tint) : { borderColor: `${sc.tint}88` }}>
                  {sc.name}
                </button>
              ))}
            </div>
            <p className="max-w-[24rem] text-[12px] leading-tight tracking-wide text-fel-white-50">
              {schoolById(style.primary).sub}
            </p>

            {/* THE BLEND. A secondary school and a slider between the two — the owner's "ability to create
                different blends of fighting styles". Safe at every setting by construction: both schools
                spend the same trait budget and a mix is a convex combination, so no blend can exceed it. */}
            <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
              <span className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">BLEND WITH</span>
              {readySchools().filter((sc) => sc.id !== style.primary).map((sc) => (
                <button key={sc.id} type="button" aria-pressed={sc.id === style.secondary}
                  onClick={() => setBlend({ primary: style.primary, secondary: sc.id, mix: style.mix > 0 ? style.mix : 0.3 })}
                  className={`rounded-full border px-2 py-0.5 text-[12px] font-bold tracking-wider transition ${sc.id === style.secondary ? '' : 'text-fel-white-60 hover:bg-fel-wash-10'}`}
                  style={sc.id === style.secondary ? pickedChip(sc.tint) : { borderColor: 'rgba(255,255,255,0.18)' }}>
                  {sc.name}
                </button>
              ))}
            </div>

            {style.secondary !== style.primary && (
              <div className="mt-1 flex w-64 flex-col items-center gap-1">
                <input
                  type="range" min={0} max={100} step={1} value={Math.round(style.mix * 100)}
                  aria-label={`Blend balance: ${blendName(style)}`}
                  onChange={(e) => setBlend({ ...style, mix: Number(e.currentTarget.value) / 100 })}
                  className="w-full accent-white"
                />
                <span className="font-mono text-[12px] font-black tracking-wider text-fel-white-80">{blendName(style)}</span>
                {/* the six traits of the blend you are actually going to fight with — the slider is only
                    meaningful if you can see what it does */}
                <div className="flex items-end gap-2">
                  {STYLE_TRAIT_KEYS.map((k) => {
                    const v = blendTraits(style)[k];
                    return (
                      <span key={k} className="flex flex-col items-center gap-0.5">
                        <span className="inline-block w-[6px] rounded-sm"
                          style={{ height: Math.max(2, Math.round(v * 14)), background: v >= 1 ? '#8fe0a0' : '#e0847a', opacity: 0.85 }} />
                        <span className="text-[12px] uppercase tracking-wider text-fel-white-50">{k}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {hasTiers && (props.phase === 'ready' || props.phase === 'loading') && (
          <div className="mt-3 flex flex-col items-center gap-1.5">
            <p className="text-[12px] font-black tracking-[0.3em] text-fel-white-50">OPPONENT</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {tierList().map((t) => (
                <button key={t.id} type="button" onClick={() => pickTier(t.id)} title={t.sub}
                  aria-label={`${t.name} — ${t.sub}`} aria-pressed={t.id === tier}
                  className={`rounded-full border px-3 py-1 text-[12px] font-black tracking-wider transition ${t.id === tier ? '' : 'text-fel-white-80 hover:bg-fel-wash-10'}`}
                  style={t.id === tier ? pickedChip(t.tint) : { borderColor: `${t.tint}88` }}>
                  {t.name}
                </button>
              ))}
            </div>
            {/* the line says what the opponent is LIKE, never "easy" or "hard" — a tier is a different
                opponent, not the same one with a handicap */}
            <p className="max-w-[24rem] text-[12px] leading-tight tracking-wide text-fel-white-50">
              {profileFor(tier).sub}
            </p>
          </div>
        )}

        {/* 1v1 WIN BY 2 (owner 2026-10-06): a player option, off by default; it draws nothing on a staked / head-to-head run */}
        {props.modeId === 'onevone' && (props.phase === 'ready' || props.phase === 'loading') && <OneVOneWinBy2 />}
        {(props.modeId === 'onevone' || props.modeId === 'threevthree') && (props.phase === 'ready' || props.phase === 'loading') && <SideBySideOffer modeId={props.modeId} />}
        {(props.modeId === 'onevone' || props.modeId === 'threevthree') && (props.phase === 'ready' || props.phase === 'loading') && <PickupGameOffer modeId={props.modeId} />}
        {/* hoops-builder phase B (owner 2026-11-12): your hoops player — a link in a casual run, "standard ratings" in a rating-free one */}
        {(props.phase === 'ready' || props.phase === 'loading') && <HoopsPlayerLink modeId={props.modeId} />}
        {/* 3PT OPTIONS (IMPROVE 2026-10-06 #5 #6 #8): the shot input, and — never on a staked / head-to-head run — the practice rack
            and the money rack */}
        {props.modeId === 'threepoint' && (props.phase === 'ready' || props.phase === 'loading') && <ThreePointOptions />}
        {(props.phase === 'ready' || props.phase === 'loading') && props.readyExtra}

        {/* CARD SLOT (FINISH-RELEASE, 2026-09-15): the creator card beside the setting and the items, on every mode —
            and the button map it carries, so a player can read what every press does before the first one. */}
        {(props.phase === 'ready' || props.phase === 'loading') && <CardSlot modeId={props.modeId} />}
        </div>

        {/* quality plan phase 3 (ui.inGameKit): the kit's countdown — the HUD's face, GO! in the mode's colour — for the modes on its list */}
        {props.phase === 'countdown' && kit && <HudCountdown key={String(props.detail)} value={props.detail} accent={v.tint} />}
        {props.phase === 'countdown' && !kit && (
          <div key={String(props.detail)} className="fel-count text-8xl font-black text-white">
            {props.detail === 0 || props.detail === undefined ? 'GO!' : props.detail}
          </div>
        )}

        {props.phase === 'error' && (
          <div className="max-w-sm space-y-3">
            <p className="text-sm text-rose-300">
              {errorDetail ?? 'The arena failed to load.'}
            </p>
            <button onClick={(e) => { e.currentTarget.blur(); recoverFromError(); }}
              className="rounded-2xl bg-white px-8 py-3 font-black text-black">{reloadRequired ? 'RELOAD' : 'RETRY'}</button>
          </div>
        )}
      </div>

      <style>{`
        .fel-boot-bar { width: 30%; animation: felboot 1.1s ease-in-out infinite alternate; }
        @keyframes felboot { from { margin-left: 0; width: 30%; } to { margin-left: 70%; width: 30%; } }
        .fel-cta { transition: transform .12s ease; }
        .fel-cta:active { transform: scale(.95); }
        .fel-count { animation: felcount .8s cubic-bezier(.2,1.4,.4,1); }
        @keyframes felcount { from { transform: scale(1.8); opacity: 0; } to { transform: scale(1); opacity: 1; } }
      `}</style>
    </div>
  );
}

/** Eject wipe on quit-to-hub: call, await, then navigate. */
export function ejectTransition(mount: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.style.cssText =
      'position:fixed;inset:0;background:#05060a;z-index:60;transform:translateY(100%);' +
      'transition:transform .35s cubic-bezier(.4,0,.2,1);';
    mount.appendChild(el);
    requestAnimationFrame(() => { el.style.transform = 'translateY(0)'; });
    setTimeout(() => { resolve(); setTimeout(() => el.remove(), 400); }, 360);
  });
}

/** CONTROLLER-TRY-FIX item 4 (C5): 'or press any button' under TAP TO START while a pad is in — the night card's own words
 *  (dunk-babylon). Read after mount (the browser's pads), so the server's markup is the old card exactly; nothing without a pad. */
export const PAD_START_LINE = 'or press any button';
export function PadStartLine() {
  const [pad, setPad] = useState(false);
  useEffect(() => {
    const read = (): void => setPad(detectPadFamily() !== null);
    read();
    window.addEventListener('gamepadconnected', read);
    window.addEventListener('gamepaddisconnected', read);
    return () => { window.removeEventListener('gamepadconnected', read); window.removeEventListener('gamepaddisconnected', read); };
  }, []);
  return pad ? <span data-pad-start-line className="mt-1 font-mono text-xs text-fel-white-60">{PAD_START_LINE}</span> : null;
}
