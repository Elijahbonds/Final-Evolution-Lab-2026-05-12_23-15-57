'use client';

// /play/city — Lanternside, the city shell (lane/city-shell, phase C1), on the real ModeHarness: mounts MODES.city (the Venice hub
// grown into the city, lib/babylon/modes/CityMode) and starts it as soon as it is ready (a place, not a match). Over the scene:
//   * the place line (the district you are in) and the Map button (the city map with fast travel, and the quick menu of modes);
//   * the walk-up card: a Venice court (its games in one tap, back to the city after), the boat and the Lamplit Gate (Venice's own
//     doors, unchanged), the Stonerise gate (the story, its own route), the Map Stone (the map);
//   * the touch deck with the floating stick on a phone; the pause screen when the page was hidden.
//   * lane/city-c2 (phase C2): a door's card (its real pages in one tap, back to the city after; "Play with your party" for the
//     party's host on a court with a seat; a drained door says so and still opens), a dark arch's card (its name, not built yet,
//     the Play menu), and the story's gates and the boat coming back to the city (city.returnExits).
//   * lane/city-c3 (phase C3, the real services; city.services): a service door's card — its name, what it is, a rule it keeps, and
//     its real pages one tap each, opened directly (the page keeps its own sign-in, age and coaches-only gates; no price here). A
//     page a server switch keeps closed (lib/flags.ts) is not offered. The return mark brings the "Back to the city" chip.
//   * lane/city-c4a (phase 4 part A; city.arts, city.artsRooms): an arts door's card (./artsCard: its games and pages one tap each, a
//     drained line, "Go inside" where it has a room); inside a room, the desk's card and "Step outside", with a short fade each way.
//   * lane/city-c5 (phase 5, sports grounds and the fighting quarter; city.sports, city.sportsRooms): a sports door's card is the arts
//     card (its games and pages one tap each; a fight's page keeps its own sign-in and age gate), with its room where it has one.
//   * lane/city-c6 (phase 6, wheels and edges; city.edges, city.edgesRooms): an edges place's or start grid's card is the arts card
//     (its modes one tap each: a racing grid opens its circuit, `?circuit=`), with its room where it has one.
//   * lane/city-c8 (phase 8, Life I: people, without the channel; city.lifeNpcs): a life place's card (./lifeCard: the walls' cleared
//     cards, each opening /card/<slug>; the portals' approved games), and on a court door's card who is here, the poster, the trophies.
// Venice's own page (/play/venice) is untouched: this page reuses its stores and helpers, never its component.

import { sweepPlaceholder } from '@/lib/ui/placeholderTags';   // lane/fel-quality-phase1 #4 (ui.placeholderSweep, ships 0)
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, DoorClosed, Map as MapIcon, Play, Sailboat, Users } from 'lucide-react';
import { runMode, InputBus, type ModePhase } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { showMovesOn } from '@/lib/babylon/adventure/host/showMovesOn';   // lane/open-fire (0 = jump and dash only, as before)
import { TouchOverlay } from '@/lib/babylon/ui/TouchOverlay';
import { PausedLayer } from '@/components/games/paused-layer';
import { hubUi, sidewaysPanelClass } from '@/lib/adventure/venice/hubUi';
import { MODE_INFO } from '@/lib/game-data';
import { coastEntryHref } from '@/lib/adventure/coast/door';
import { PIER_SPOT_ID } from '@/lib/adventure/venice/coastDoor';
import { STORY_PLAY_LABEL, STORY_SPOT_ID, storyEntryHref } from '@/lib/adventure/venice/storyDoor';
import { useCardKeys } from '../venice/wayfinding';
import { CITY_DISTRICTS, MAP_STONE, STONERISE_SPOT_ID } from '@/lib/adventure/city/cityLayout';
import { cityHrefFor, cityLaunchChoices, cityNavigationHref, stoneriseEntryHref, writeCityReturn } from '@/lib/adventure/city/cityReturn';
import { cityDoorsOn, cityPartySeatOn, cityReturnExitsOn, cityUi } from '@/lib/adventure/city/cityUi';
import { CityMap } from './map';
import { WorldMapBody } from '@/components/adventure/world-map';   // lane/travel (world.seams, ships 0)
import type { GoId } from '@/lib/adventure/world/worldMap';
import { STORY_NAMES } from '@/lib/babylon/adventure/story/names';
import { sanctuaryDoorOn } from '@/lib/sanctuary/door';
// lane/city-c2 (phase C2): the doors' cards (their pages, the party seat), the dark arches' cards, the story's and the boat's way back
import { cityDoorById, doorDrained, type CityDoor, type DoorsOn } from '@/lib/adventure/city/cityDoors';
import { cityDoorsLive } from '@/lib/adventure/city/cityLife';
import { darkArchById } from '@/lib/adventure/city/cityArches';
import { cityCoastHref, cityDoorHref, cityStoryHref } from '@/lib/adventure/city/cityReturn';
import { cityActivity, cityPartyMode } from '@/lib/adventure/city/cityLinks';
import { partyClient } from '@/lib/party/social/client';
import { isHost } from '@/lib/party/social/state';
import { arenaOn } from '@/lib/babylon/arena/arenaConfig';
// lane/city-c3: the real services' doors and their cards
import { serviceDoorById } from '@/lib/adventure/city/cityServices';
import { SERVICE_FLAGS_OFF, serviceOpens, type ServiceFlags } from '@/lib/adventure/city/cityServiceLinks';
// lane/city-c4b: the house's cards (Evolution Hall, the Nexus, the Broadcast House) ride C3's card; a promo surface adds the day's
// house promo (FEL's own, label 'FEL'; no tracking) and a closed room says it opens soon
import { houseCardById } from '@/lib/adventure/city/cityServiceLinks';
import { cityPromoOpen } from '@/lib/adventure/city/cityHouse';
// owner 2026-12-26 ("Show 'Opens soon'"): a door to a room that is not open (lib/nav/rooms.ts) says so and goes nowhere
import { cityOpensSplit, cityPageOpen } from '@/lib/adventure/city/cityClosedRooms';
import { SoonLines } from './soonLines';
// lane/city-c4a: the arts and the party (city.arts) and their rooms (city.artsRooms)
import { artsDoorById, artsRoomOf } from '@/lib/adventure/city/cityArts';
import { cityArtsRoomsOn } from '@/lib/adventure/city/cityUi';
import { roomSpotOf } from '@/lib/adventure/city/interior/roomKit';
import { ArtsCardBody, RoomExitBody, RoomFadeLayer, artsButtons, useRoomFade } from './artsCard';
// lane/city-c5: sports grounds and the fighting quarter (city.sports) and their rooms (city.sportsRooms), on the arts card
import { sportsDoorById, sportsRoomOf } from '@/lib/adventure/city/citySports';
import { citySportsRoomsOn } from '@/lib/adventure/city/cityUi';
// lane/city-c6: wheels and edges (city.edges) and their rooms (city.edgesRooms), on the arts card
import { edgesDoorById, edgesRoomOf } from '@/lib/adventure/city/cityEdges';
import { cityEdgesRoomsOn } from '@/lib/adventure/city/cityUi';
// lane/city-c7 (phase 7; city.stormside, city.restore): Stormside's six on the arts card (C4a's), the Corner Store's room, the line
// that says your play relights a drained place
import { stormDoorById, stormRoomOf } from '@/lib/adventure/city/cityStormside';
import { PLAY_RELIGHTS_LINE, cityRestoreOn, markRelit } from '@/lib/adventure/city/cityRestoreLinks';
// lane/city-c8: the life places' cards and the court doors' life lines (city.lifeNpcs)
import { lifeDoorById, withLifeDrained } from '@/lib/adventure/city/cityLifePlaces';
// lane/city-c9 (phase 9, life II; city.lifeTime, city.vehicles, city.lifeSpots): the clock chip, the ride chip, the rack and errand cards
import { ClockChip, ErrandCardBody, RackCardBody, RideChip, useLifeTwoOn } from './lifeTwo';
import { errandById } from '@/lib/adventure/city/cityErrands';
import { CourtLifeLines, LifeCardBody, useCityLife } from './lifeCard';
import { DailyCardLines, EnterRoomButton } from './houseCard';   // lane/city-finish (§4c item 7; the house rooms)
import { cityHouseRoomsOn, houseRoomOf } from '@/lib/adventure/city/cityHouseRooms';   // lane/city-finish
// lane/city-c10 (phase 10, Together; city.presence ships 0 = none of it): friends' chips, the bench, Watch, the portals' rooms
import { TogetherChips, TogetherDoorLines, TogetherPortalLines, togetherBenchStart, useTogetherOn } from './together';
import { PeopleLine } from './peopleLine';   // quality pass 13 (city.peopleGreetLines, ships 0: draws nothing)
import { EventPrompt, HypePoster } from './eventPrompt';   // quality pass 15 (city.worldEvents, rep.hype; both ship 0: draw nothing)
import { litPortals } from '@/lib/adventure/city/cityLifeLinks';
// lane/homes-cities (homes.on, homes.build; ship 0): your home's cards and its build tool
import { HomeVisitBar } from './homeVisits';
import { HomeBuildLayer, HomeCardBody, HomeChip, HomeDoorNote, isHomeSpot, useHomes } from './homeLayer';
import { StoreDoorCard } from './storeDoorCard';
import { isStoreSpot } from '@/lib/adventure/city/storeDoor';   // city.storeDoor
import { StreetCardBody, streetSpot } from './streetCard';   // homes.city
import { HOME_ID } from '@/lib/homes/uses';
import { streetBuilding } from '@/lib/homes/cityStreet';
import { homeUi } from '@/lib/homes/ui';
import { FindNote } from '@/components/adventure/travel-finds';   // lane/travel (travel.finds, 0 = nothing)
import { TravelHint, useTravelDeck } from '@/components/adventure/travel-deck';   // lane/travel (travel.flow, 0 = the deck and the page as before)
import { worldSeamsOn } from '@/lib/adventure/world/seam';
import { worldStage } from '@/lib/adventure/world/stage';

const MODE_KEY = 'city';
const AGENT_MARK = 'fel-city-agent';

export function CityStage({ signedIn, flags = SERVICE_FLAGS_OFF, storeOpen = false }: { signedIn: boolean; flags?: ServiceFlags; storeOpen?: boolean }) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const busRef = useRef<InputBus | null>(null);
  const [phase, setPhase] = useState<ModePhase>('loading');
  const [err, setErr] = useState<string | null>(null);
  const [touch, setTouch] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapTab, setMapTab] = useState<'map' | 'modes'>('map');   // lane/city-c2: a dark arch's card opens the map on its Modes list
  const party = useSyncExternalStore(partyClient().subscribe, partyClient().getState, partyClient().getState);
  // C2's switches, read on the client after mount (the feel panel lives in the browser)
  const [c2, setC2] = useState<{ doors: DoorsOn; exits: boolean; seat: boolean; arena: boolean }>(() => ({ doors: { hoops: false, story: false, dark: false, drained: false, services: false }, exits: false, seat: false, arena: false }));
  useEffect(() => { setC2({ doors: withLifeDrained(cityDoorsLive(cityDoorsOn())), exits: cityReturnExitsOn(), seat: cityPartySeatOn(), arena: arenaOn() }); }, []);
  const [roomsOn, setRoomsOn] = useState(false);   // lane/city-c4a: city.artsRooms, read on the client
  useEffect(() => { setRoomsOn(cityArtsRoomsOn()); }, []);
  const [houseRoomsOn, setHouseRoomsOn] = useState(false);   // lane/city-finish: city.houseRooms, read on the client
  useEffect(() => { setHouseRoomsOn(cityHouseRoomsOn()); }, []);
  const [sportsRoomsOn, setSportsRoomsOn] = useState(false);   // lane/city-c5: city.sportsRooms, read on the client
  useEffect(() => { setSportsRoomsOn(citySportsRoomsOn()); }, []);
  const [edgesRoomsOn, setEdgesRoomsOn] = useState(false);   // lane/city-c6: city.edgesRooms, read on the client
  useEffect(() => { setEdgesRoomsOn(cityEdgesRoomsOn()); }, []);
  const [restoreOn, setRestoreOn] = useState(false);   // lane/city-c7: city.restore, read on the client
  useEffect(() => { setRestoreOn(cityRestoreOn()); }, []);
  const fade = useRoomFade();
  const travelDeck = useTravelDeck(showMovesOn());   // lane/travel
  const lifeData = useCityLife(!!c2.doors.life, signedIn);   // lane/city-c8: nothing is fetched while city.lifeNpcs is 0
  const two = useLifeTwoOn();   // lane/city-c9: every switch 0 = nothing of it on the page
  const together = useTogetherOn();   // lane/city-c10: city.presence, read on the client
  const homes = useHomes(signedIn);   // lane/homes-cities
  const ui = useSyncExternalStore(hubUi.subscribe, hubUi.getSnapshot, hubUi.getSnapshot);
  const city = useSyncExternalStore(cityUi.subscribe, cityUi.getSnapshot, cityUi.getSnapshot);
  const [sideways, setSideways] = useState('');
  useEffect(() => { setSideways(sidewaysPanelClass()); }, []);
  useEffect(() => { try { setTouch(window.matchMedia('(pointer: coarse)').matches); } catch { setTouch(false); } }, []);
  // a probe's run (?agent=1): the walk seams (window.__VENICE__, window.__CITY__), loopback hosts only (lib/agentRunHooks)
  useEffect(() => {
    try {
      const probe = new URLSearchParams(window.location.search).get('agent') === '1' || sessionStorage.getItem(AGENT_MARK) === '1';
      if (probe) { sessionStorage.setItem(AGENT_MARK, '1'); void import('@/lib/agentRunHooks').then((m) => m.setAgentRunHooksAllowed(true)); }
    } catch { /* not a probe */ }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const def = MODES[MODE_KEY];
    if (!canvas) return;
    if (!def) { setErr('the city is not registered'); return; }
    // lane/travel (world.seams, ships 0): the place lives on the lasting stage, so flying to the next one changes the page and not the picture
    if (worldSeamsOn()) {
      const stage = worldStage();
      busRef.current = stage.bus;
      return stage.attach('city', canvas.parentElement!, canvas.nextSibling, {
        guest: !signedIn, onPhase: (p, d) => { setPhase(p); if (p === 'error') setErr(String(d)); }, go: (href) => router.push(href), warm: (href) => router.prefetch(href),
      });
    }
    const bus = new InputBus();
    busRef.current = bus;
    let stop: (() => void) | null = null;
    let disposed = false;
    runMode(def, {
      canvas,
      input: bus,
      onPhase: (p, d) => {
        if (disposed) return;
        setPhase(p);
        if (p === 'error') setErr(String(d));
        if (p === 'ready') setTimeout(() => { if (!disposed) bus.emit({ t: 'button', btn: 'START', pressed: true }); }, 50);
      },
      onHud: () => {},
      guest: !signedIn,
      resultSink: async () => {},   // the city posts no session: the games it opens post their own
    }).then((s) => { if (disposed) s(); else stop = s; })
      .catch((e) => { if (!disposed) setErr(String(e?.message ?? e)); });
    return () => { disposed = true; stop?.(); };
  }, [signedIn]);

  // M opens and closes the map (a keyboard player's quick menu)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'm' || e.key === 'M') setMapOpen((v) => !v);
      else if (e.key === 'Escape') setMapOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const spot = ui.spot;
  const boat = spot?.id === PIER_SPOT_ID;
  const lamplit = spot?.id === STORY_SPOT_ID;
  const stonerise = spot?.id === STONERISE_SPOT_ID;
  const stone = spot?.id === MAP_STONE.id;
  const door: CityDoor | undefined = cityDoorById(spot?.id);   // lane/city-c2
  const svc = door ? undefined : serviceDoorById(spot?.id, c2.doors) ?? (roomSpotOf(spot?.id) ? serviceDoorById(roomSpotOf(spot?.id)!.place, c2.doors) : undefined);   // lane/city-c3   // lane/city-finish: inside a house room, its card
  // lane/city-c4a: an arts door, or a room's ring (the desk: its place's card; the way out)
  const inRoom = roomSpotOf(spot?.id);
  const art = door || svc ? undefined : artsDoorById(inRoom ? inRoom.place : spot?.id, { ...c2.doors, arts: true })
    ?? stormDoorById(inRoom ? inRoom.place : spot?.id, c2.doors);   // lane/city-c7: a Stormside place rides the arts card
  const sport = door || svc || art ? undefined : sportsDoorById(inRoom ? inRoom.place : spot?.id, { ...c2.doors, sports: true });   // lane/city-c5
  const edge = door || svc || art || sport ? undefined : edgesDoorById(inRoom ? inRoom.place : spot?.id, { ...c2.doors, edges: true, edgesHighpine: true });   // lane/city-c6
  const life = door || svc || art || sport || edge ? undefined : lifeDoorById(spot?.id, c2.doors);   // lane/city-c8
  const arch = door || svc || art || sport || edge || life ? undefined : darkArchById(spot?.id, c2.doors);
  const atHome = homes.on && isHomeSpot(spot?.id);   // lane/homes-cities
  const street = c2.doors.street ? streetSpot(spot?.id) : null;   // lane/homes-cities
  const errand = errandById(spot?.id), rack = !!spot?.id.startsWith('ride.rack.');   // lane/city-c9
  const choices = spot && !boat && !lamplit && !stonerise && !stone && !door && !arch && !svc && !art && !sport && !edge && !life && !errand && !rack && !atHome && !street ? cityLaunchChoices(spot, MODE_INFO) : [];
  // lane/city-c3: a service door's pages, told they came from the city (the chip reads it); a page closed by a server switch is not offered
  const house = houseCardById(svc?.id);   // lane/city-c4b
  const promo = house?.promo && svc ? cityPromoOpen(svc.id, Date.now()) : null;
  // owner 2026-12-26: a button whose page is in a closed room is not offered; its words are drawn as an "Opens soon" line (svcSoon).
  // A promo for a closed room (the channel's /live) is the same: its headline stays, its button is a line.
  const promoOpen = !!promo && (!!promo.at || cityPageOpen(promo.path));
  const svcSplit = cityOpensSplit(svc ? serviceOpens(svc, flags) : []);
  const svcOpens: Array<{ key: string; label: string; href: string; at?: string }> = svc ? [...(promo && promoOpen ? [{ key: `promo:${promo.path}`, label: promo.cta, href: promo.at ? '' : `${cityDoorHref(svc, promo.path)}${promo.hash}`, at: promo.at }] : []),
    ...svcSplit.open.map((o) => ({ key: o.href, label: o.label, href: cityDoorHref(svc, o.href) }))] : [];
  const svcSoon: Array<{ label: string }> = svc ? [...(promo && !promoOpen ? [{ label: promo.cta }] : []), ...svcSplit.soon].filter((o, i, all) => all.findIndex((x) => x.label === o.label) === i) : [];
  // a door's page (its own route and query), told it came from the city; the Physics Arena's only while its own switch is on
  const doorSplit = cityOpensSplit(door && (door.needs !== 'arena' || c2.arena) ? door.opens : []);
  const doorOpens = door && (door.needs !== 'arena' || c2.arena) ? doorSplit.open.map((o) => ({ key: o.href, label: o.mode ? `Play ${MODE_INFO[o.mode]?.name ?? o.label}` : o.label, href: cityDoorHref(door, o.href) })) : [];
  // the party seat (city.partySeat): the party's host on a court with an online seat; your party only, never strangers
  const partyMode = c2.seat ? cityPartyMode(spot?.id) : undefined;
  const crowd = party.members.filter((m) => m.connected).length;
  const canPartyStart = !!spot && !!partyMode && isHost(party) && crowd >= 2;
  const cardUp = !!spot && !homes.building && phase === 'playing' && !mapOpen && !fade.dark;
  const district = CITY_DISTRICTS.find((d) => d.id === city.district);

  // every door leaves a way back: the browser's Back lands beside the place (the page reads ?spot=)
  const markBack = (id: string) => { try { window.history.replaceState(window.history.state, '', cityHrefFor(id)); } catch { /* history is a convenience */ } };
  const play = (href: string | undefined = choices[0]?.href ?? doorOpens[0]?.href) => {
    if (!spot || !href || !cityPageOpen(href)) return;
    writeCityReturn(spot.id, href, Date.now());
    markBack(spot.id);
    router.push(cityNavigationHref(href, signedIn));
  };
  // lane/city-c2 (city.returnExits): the boat and the two story gates carry the city's way back; 0 = C1 (back to Venice or Play)
  const takeBoat = () => { if (worldSeamsOn() && worldStage().ferry('coast')) return;   // lane/travel: the boat sails without leaving the picture
    markBack(PIER_SPOT_ID); router.push(c2.exits ? cityCoastHref() : coastEntryHref(PIER_SPOT_ID)); };
  const enterLamplit = () => { markBack(STORY_SPOT_ID); router.push(c2.exits ? cityStoryHref(STORY_SPOT_ID) : storyEntryHref()); };
  const enterStonerise = () => { const href = c2.exits ? cityStoryHref(STONERISE_SPOT_ID) : stoneriseEntryHref(); writeCityReturn(STONERISE_SPOT_ID, href, Date.now()); markBack(STONERISE_SPOT_ID); router.push(href); };
  // lane/travel (world.seams): a place picked on the one map: the same boat, gates and stops as on foot
  const goPlace = (id: GoId) => {
    setMapOpen(false);
    if (id === 'coast') { takeBoat(); return; }
    if (id === 'story') { enterLamplit(); return; }
    if (id === 'sanctuary') { const d = cityDoorById('sts.gardengate'); if (!d || worldStage().ferry('sanctuary')) return; const href = cityDoorHref(d, d.opens[0].href); writeCityReturn(d.id, href, Date.now()); markBack(d.id); router.push(cityNavigationHref(href, signedIn)); return; }
    cityUi.travel(id.slice(5));
  };
  const openMenu = () => { setMapTab('modes'); setMapOpen(true); };
  // lane/city-c3: a service page opens directly — the page's own gate (sign-in, age, coaches only) decides, never the city
  const openService = (href: string | undefined = svcOpens[0]?.href) => {
    if (!spot || !href || !cityPageOpen(href)) return;
    writeCityReturn(spot.id, href, Date.now());
    markBack(spot.id);
    router.push(href);
  };
  // lane/city-c4a: an arts button — a game as a door's game (sign-in for a guest, its end screen comes back), a page as a service's
  // (opened directly, its own gate decides); the way back is the place's door, inside a room too
  const openArts = (o: { href: string; game: boolean } | undefined = art ? artsButtons(art, flags)[0] : undefined) => {
    if (!art || !o || !cityPageOpen(o.href)) return;
    const href = cityDoorHref(art, o.href);
    // lane/city-c7 (city.restore): a place with no game (the Corner Store, the Fence) is relit by opening its page from its door;
    // a game relights its place when its end screen brings you back (cityReturn.consumeCityReturnHref)
    if (!o.game && !artsButtons(art, flags).some((b) => b.game)) markRelit(art.id, Date.now());
    writeCityReturn(art.id, href, Date.now());
    markBack(art.id);
    router.push(o.game ? cityNavigationHref(href, signedIn) : href);
  };
  const canEnter = !!art && !inRoom && ((roomsOn && !!artsRoomOf(art.id)) || !!stormRoomOf(art.id));   // lane/city-c7: the Corner Store's room
  // lane/city-c5: a sports button, as an arts button (a game: sign-in for a guest; a page: its own gate decides, the fights' age rule too)
  const openSports = (o: { href: string; game: boolean } | undefined = sport ? artsButtons(sport, flags)[0] : undefined) => {
    if (!sport || !o || !cityPageOpen(o.href)) return;
    const href = cityDoorHref(sport, o.href);
    writeCityReturn(sport.id, href, Date.now());
    markBack(sport.id);
    router.push(o.game ? cityNavigationHref(href, signedIn) : href);
  };
  const canEnterSport = !!sport && !inRoom && sportsRoomsOn && !!sportsRoomOf(sport.id);
  const canEnterHouse = !!svc && !inRoom && houseRoomsOn && !!houseRoomOf(svc.id);   // lane/city-finish
  // lane/city-c6: an edges button, as an arts button (a mode: sign-in for a guest, its end screen comes back to the place or grid)
  const openEdges = (o: { href: string; game: boolean } | undefined = edge ? artsButtons(edge, flags)[0] : undefined) => {
    if (!edge || !o || !cityPageOpen(o.href)) return;
    const href = cityDoorHref(edge, o.href);
    writeCityReturn(edge.id, href, Date.now());
    markBack(edge.id);
    router.push(o.game ? cityNavigationHref(href, signedIn) : href);
  };
  const canEnterEdge = !!edge && !inRoom && edgesRoomsOn && !!edgesRoomOf(edge.id);
  // lane/city-c8: a life card's button: a card page opens directly (public); a game (a court's, a portal's) as a door's game
  const openLife = (href: string, game: boolean) => {
    if (!life || !cityPageOpen(href)) return;
    writeCityReturn(life.id, href, Date.now());
    markBack(life.id);
    router.push(game ? cityNavigationHref(href, signedIn) : href);
  };
  // lane/city-c9: an errand place's page opens directly (its own gate decides); the way back is beside the place
  const openErrand = (href: string | undefined = errand ? cityOpensSplit(errand.opens).open[0]?.href : undefined) => {
    if (!errand || !href || !cityPageOpen(href)) return;
    writeCityReturn(errand.id, href, Date.now());
    markBack(errand.id);
    router.push(href);
  };
  const playParty = () => {
    if (!spot || !partyMode) return;
    writeCityReturn(spot.id, `/play/${partyMode}`, Date.now());
    markBack(spot.id);
    // every member comes back here: the host's activity names the court before the start offer goes out (cityLinks)
    const c = partyClient();
    // lane/city-c10 (city.presence): the friends at the bench are seated (only they); else the plain Start together, as before
    if (together) { c.setActivity(cityActivity(spot.id)); if (togetherBenchStart(spot.id, spot.at, partyMode)) return; }
    c.setActivity(cityActivity(spot.id));
    c.startTogether(partyMode);
  };
  // lane/city-c4b: a button of a house card; a promo for a place of the city takes you there (fast travel to its stop)
  const openSvc = (o: { href: string; at?: string } | undefined = svcOpens[0]) => { if (o?.at) cityUi.travel(o.at); else openService(o?.href); };
  // lane/homes-cities: a home thing's page opens directly (its own gate decides); the way back is your own door
  const openFrom = (from: string, href: string, game: boolean) => { if (!cityPageOpen(href)) return; writeCityReturn(from, href, Date.now()); markBack(from); router.push(game ? cityNavigationHref(`${href}?from=city&spot=${from}`, signedIn) : href); };
  const openStreet = () => { const b = streetBuilding(street), o = b ? cityOpensSplit(b.opens).open[0] : undefined; if (street && o) openFrom(street, o.href, !!o.game); };
  const openHome = (href: string, game: boolean) => openFrom(HOME_ID, href, game);
  const primary = () => (street ? openStreet() : atHome ? (homeUi.getSnapshot().live ? homeUi.ask({ do: 'use' }) : homeUi.getSnapshot().useAt === 'hoop' ? homeUi.ask({ do: 'shoot' }) : undefined) : inRoom?.kind === 'exit' ? fade.exit() : art ? openArts() : sport ? openSports() : edge ? openEdges() : life ? undefined : errand ? openErrand() : rack ? undefined : boat ? takeBoat() : lamplit ? enterLamplit() : stonerise ? enterStonerise() : stone ? setMapOpen(true) : arch ? openMenu() : svc ? openSvc() : play());
  useCardKeys(cardUp ? busRef.current : null, cardUp, primary, canPartyStart ? playParty : null);

  const btn = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#facc15] px-4 text-base font-bold text-black';
  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-black text-white">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none outline-none" aria-label="Lanternside: walk the city; step into a gold ring to play" tabIndex={0} />
      {err && <p role="alert" className="absolute inset-x-4 top-[4.25rem] rounded-lg bg-fel-backdrop-80 p-3 text-base">The city did not load. {err}</p>}
      {phase === 'loading' && !err && <p className="absolute inset-x-0 top-1/2 text-center text-base text-fel-white-80">Heading into Lanternside…</p>}
      {phase === 'playing' && !homes.building && (
        <div className="absolute right-3 top-3 z-20 flex items-center gap-2">
          <ClockChip on={two.clock} stormside={!!c2.doors.stormside} />{/* lane/city-c9 */}
          <RideChip on={two.vehicles && !(touch && travelDeck)} />{/* lane/city-c9 */}
          {district && <p data-testid="city-place" aria-live="polite" className="hidden rounded-full bg-fel-backdrop-60 px-3 py-2 text-base font-bold sm:block">{district.name}</p>}
          <HomeChip build={homes.build} />{/* lane/homes-cities */}
          <button type="button" data-testid="city-map-open" onClick={() => setMapOpen(true)} aria-label="Open the city map"
            className="inline-flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-full bg-fel-backdrop-60 px-3 text-base font-bold">
            <MapIcon aria-hidden className="h-5 w-5" /> Map{!touch && <span className="ml-1 rounded border border-fel-wire-30 px-1 text-xs" aria-hidden>M</span>}
          </button>
        </div>
      )}
      {!cardUp && phase === 'playing' && !homes.building && !mapOpen && <div className="absolute inset-x-4 top-[4.25rem] z-10 mx-auto max-w-sm"><HomeDoorNote /></div>}{/* lane/homes-cities */}
      {homes.on && <div className="pointer-events-none absolute inset-x-4 top-[7.5rem] z-10 mx-auto max-w-sm"><HomeVisitBar homes={homes.on} show={!cardUp && phase === 'playing' && !homes.building && !mapOpen} /></div>}{/* lane/homes-cities: homes.visits, 0 = nothing */}
      {cardUp && spot && (
        <div data-testid="city-walkup" className={homes.seated ? `absolute inset-x-4 ${touch ? 'bottom-[14.75rem] landscape:bottom-2' : 'bottom-6'} z-10 mx-auto flex max-w-[17rem] items-center justify-between gap-3 rounded-2xl border border-fel-wire-15 bg-fel-backdrop-75 p-2 pl-4 backdrop-blur` : `absolute inset-x-4 top-[4.25rem] z-10 mx-auto max-w-sm ${sideways} rounded-2xl border border-fel-wire-15 bg-fel-backdrop-75 p-3 backdrop-blur`}>{/* lane/homes-cities: on a seat, a low bar at the foot: your face and feet stay clear */}
          <p className="text-base font-bold">{spot.label.replace('[PLACEHOLDER] ', '').replace(' [PLACEHOLDER]', '')}</p>
          <div className={homes.seated ? 'shrink-0' : 'mt-2 flex flex-col gap-2'}>
            {atHome && spot && <HomeCardBody inside={homes.indoors} build={homes.build} signedIn={signedIn} onOpen={openHome} />}{/* lane/homes-cities */}
            {spot && isStoreSpot(spot.id) && <StoreDoorCard open={storeOpen} onEnter={(href) => openFrom(spot.id, href, false)} />}{/* lane/homes-cities: city.storeDoor */}
            {street && spot && <StreetCardBody spotId={spot.id} signedIn={signedIn} onOpen={openFrom} />}{/* lane/homes-cities */}
            {boat && <button type="button" data-testid="city-boat" onClick={takeBoat} className={btn}><Sailboat aria-hidden className="h-4 w-4" /> Take the boat to the coast</button>}
            {lamplit && <button type="button" data-testid="city-lamplit" onClick={enterLamplit} className={btn}><BookOpen aria-hidden className="h-4 w-4" /> {STORY_PLAY_LABEL}</button>}
            {stonerise && <button type="button" data-testid="city-stonerise" onClick={enterStonerise} className={btn}><BookOpen aria-hidden className="h-4 w-4" /> {STORY_PLAY_LABEL}</button>}
            {stone && <button type="button" data-testid="city-stone" onClick={() => setMapOpen(true)} className={btn}><MapIcon aria-hidden className="h-4 w-4" /> Open the city map</button>}
            {choices.map((c, i) => (
              <button key={c.mode} type="button" data-testid={i === 0 ? 'city-play' : `city-play-${c.mode}`} onClick={() => play(c.href)} className={btn}>
                <Play aria-hidden className="h-4 w-4" /> {signedIn ? `Play ${c.label}` : `Sign in to play ${c.label}`}
              </button>
            ))}
            {door && <p className="text-base text-fel-white-80">{door.line}</p>}
            {door && c2.doors.life && <CourtLifeLines doorId={door.id} life={lifeData} />}{/* lane/city-c8 */}
            {door && doorDrained(door, c2.doors) && <p data-testid="city-door-drained" className="text-base text-fel-white-70">{door.drained}</p>}
            {restoreOn && door && doorDrained(door, c2.doors) && <p data-testid="city-play-relights" className="text-sm text-fel-white-70">{PLAY_RELIGHTS_LINE}</p>}{/* lane/city-c7 */}
            {door && !doorOpens.length && !doorSplit.soon.length && <p className="text-base text-fel-white-70">Closed for now.</p>}
            {door && <SoonLines soon={doorSplit.soon} />}
            {doorOpens.map((o, i) => (
              <button key={o.key} type="button" data-testid={i === 0 ? 'city-door-open' : `city-door-open-${i}`} onClick={() => play(o.href)} className={btn}>
                <Play aria-hidden className="h-4 w-4" /> {signedIn ? o.label : `Sign in: ${o.label}`}
              </button>
            ))}
            {canPartyStart && (
              <button type="button" data-testid="city-party" onClick={playParty} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-fel-them/60 px-4 text-base font-bold text-white">
                <Users aria-hidden className="h-4 w-4" /> Play with your party
              </button>
            )}
            {together && spot && cityPartyMode(spot.id) && <TogetherDoorLines on spotId={spot.id} at={spot.at} party={party} />}{/* lane/city-c10 */}
            {svc && inRoom?.kind === 'exit' && <RoomExitBody name={sweepPlaceholder(svc.name)} onExit={fade.exit} />}{/* lane/city-finish */}
            {svc && inRoom?.kind !== 'exit' && (
              <>
                <p data-testid="city-service-line" className="text-base text-fel-white-80">{svc.line}</p>
                {svc.note && <p data-testid="city-service-note" className="text-sm text-fel-white-70">{svc.note}</p>}
                {promo && <p data-testid="city-promo" className="text-base font-bold text-fel-them">{promo.headline}</p>}
                {canEnterHouse && <EnterRoomButton onEnter={() => fade.enter(svc.id)} />}{/* lane/city-finish: the house rooms */}
                {svc.id === 'xr.board' && <DailyCardLines daily={lifeData.cards.daily} onOpen={(h) => openService(h)} />}{/* lane/city-finish: the daily card challenge */}
                {house?.soon && !svcOpens.length && <p data-testid="city-service-soon" className="text-sm text-fel-white-70">{house.soon}</p>}
                <div className={`grid gap-2 ${svcOpens.length > 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {svcOpens.map((o, i) => (
                    <button key={o.key} type="button" data-testid={i === 0 ? 'city-service-open' : `city-service-open-${i}`} onClick={() => openSvc(o)}
                      className={`inline-flex min-h-[44px] min-w-0 items-center justify-center rounded-xl bg-[#facc15] px-2 text-center text-sm font-bold leading-tight text-black ${i === 0 && svcOpens.length % 2 === 1 && svcOpens.length > 2 ? 'col-span-2' : ''}`}>
                      {o.label}
                    </button>
                  ))}
                </div>
                <SoonLines soon={svcSoon} />
              </>
            )}
            {art && inRoom?.kind === 'exit' && <RoomExitBody name={sweepPlaceholder(art.name)} onExit={fade.exit} />}
            {art && inRoom?.kind !== 'exit' && <ArtsCardBody door={art} flags={flags} signedIn={signedIn} canEnter={canEnter} onOpen={(o) => openArts(o)} onEnter={() => fade.enter(art.id)} />}
            {sport && inRoom?.kind === 'exit' && <RoomExitBody name={sweepPlaceholder(sport.name)} onExit={fade.exit} />}{/* lane/city-c5 */}
            {sport && inRoom?.kind !== 'exit' && <ArtsCardBody door={sport} flags={flags} signedIn={signedIn} canEnter={canEnterSport} onOpen={(o) => openSports(o)} onEnter={() => fade.enter(sport.id)} />}
            {edge && inRoom?.kind === 'exit' && <RoomExitBody name={sweepPlaceholder(edge.name)} onExit={fade.exit} />}{/* lane/city-c6 */}
            {edge && inRoom?.kind !== 'exit' && <ArtsCardBody door={edge} flags={flags} signedIn={signedIn} canEnter={canEnterEdge} onOpen={(o) => openEdges(o)} onEnter={() => fade.enter(edge.id)} />}
            {restoreOn && (art?.isDrained || sport?.isDrained || edge?.isDrained) && inRoom?.kind !== 'exit' && <p data-testid="city-play-relights" className="text-sm text-fel-white-70">{PLAY_RELIGHTS_LINE}</p>}{/* lane/city-c7 */}
            {life && <LifeCardBody door={life} life={lifeData} signedIn={signedIn} onOpen={openLife} />}{/* lane/city-c8 */}
            {together && life?.look === 'portals' && <TogetherPortalLines on portals={litPortals(lifeData.cards)} party={party} />}{/* lane/city-c10 */}
            {errand && <ErrandCardBody place={errand} signedIn={signedIn} party={party} onOpen={openErrand} />}{/* lane/city-c9 */}
            {rack && <RackCardBody />}{/* lane/city-c9 */}
            {arch && (
              <>
                <p data-testid="city-arch" className="text-base text-fel-white-80">{arch.note}</p>
                <button type="button" data-testid="city-arch-menu" onClick={openMenu} className={btn}><DoorClosed aria-hidden className="h-4 w-4" /> Open the menu</button>
              </>
            )}
          </div>
        </div>
      )}
      {homes.building && phase === 'playing' && !mapOpen && <HomeBuildLayer />}{/* lane/homes-cities */}
      <RoomFadeLayer dark={fade.dark} />{/* lane/city-c4a */}
      <TogetherChips on={together && phase === 'playing' && !mapOpen} />{/* lane/city-c10 */}
      <PeopleLine on={phase === 'playing' && !mapOpen} />{/* quality pass 13 */}
      <EventPrompt on={phase === 'playing' && !mapOpen} /><HypePoster on={phase === 'playing' && !mapOpen} district={city.district} />{/* quality pass 15 */}
      {mapOpen && phase === 'playing' && <CityMap key={mapTab} tab0={mapTab} doors={c2.doors} district={city.district} onClose={() => { setMapOpen(false); setMapTab('map'); }} world={worldSeamsOn() ? <WorldMapBody here="city" doors={{ sanctuary: c2.doors.story && sanctuaryDoorOn(), story: STORY_NAMES.mode }} onGo={goPlace} /> : null} />}
      {touch && busRef.current && phase === 'playing' && !mapOpen && !homes.building && <TouchOverlay bus={busRef.current} modeId={showMovesOn() ? 'adventure' : MODE_KEY} visible overrides={travelDeck} />}
      {phase === 'playing' && !mapOpen && !cardUp && !homes.building && <TravelHint press={(d) => busRef.current?.emit({ t: 'button', btn: 'R1', pressed: d })} on={busRef.current?.gamepadActive ? 'pad' : touch ? 'touch' : 'keys'} />}{/* lane/travel */}
      <FindNote on={phase === 'playing' && !mapOpen && !cardUp} />{/* lane/travel */}
      {phase === 'paused' && !err && <PausedLayer onResume={() => busRef.current?.emit({ t: 'button', btn: 'START', pressed: true })} modeId={MODE_KEY} />}
    </div>
  );
}
