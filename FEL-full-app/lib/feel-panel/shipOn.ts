/**
 * lib/feel-panel/shipOn.ts — SWITCHED ON FOR EVERYONE (owner, 2026-12-30: "I'd rather have changes switched on ... see if there's
 * anything built out that's switched off and switch it on").
 *
 * One line here turns a built feature on for every player; taking the line out turns it off again. The knob's own default and its
 * constant stay 0, so "0 is the game as it was" stays true and tested, and no lane's file is touched. feel() answers 1 for these
 * once this module is loaded, which the app does first thing (app/layout.tsx on the server, components/providers.tsx in the browser).
 *
 * What may stand here: finished work. Not money, law, age, health data, accounts, playing online with strangers, words the owner has
 * not read, or anything the owner asked to see first. docs/SWITCH-ONS-2026-12-30.md says why each of the others is not here.
 */
import { setShipped } from './feel';

export const SHIP_ON: readonly string[] = [
  // traverse
  'traverse.climb', 'traverse.vault', 'traverse.superJump', 'traverse.hoverBoard',
  // city
  'city.peopleReact', 'city.peopleRemember', 'city.peopleGreetLines', 'city.peopleReputation', 'city.worldEvents', 'city.dressKit', 'city.dressCrossroads', 'city.dressAll', 'city.dressRooms', 'city.districtDressed', 'city.lifeTime',
  // rep
  'rep.reputation', 'rep.rivalries', 'rep.card', 'rep.hype',
  // audio
  'audio.districtAmbienceOn', 'audio.weatherSoundOn', 'audio.cityRadioOn', 'audio.p6PlantWeight', 'audio.p6CutSqueaks', 'audio.p6RimNetSfx', 'audio.p6CombatLayers', 'audio.p6CrowdMusicDyn', 'audio.p6MixPhoneOrder',
  // env
  'env.ambientBeds', 'env.storyStorm',
  // coast
  'coast.rideRule', 'coast.wayfinding', 'coast.richGround', 'coast.assetDetail', 'coast.creatureAware', 'coast.seaGlass', 'coast.richSound', 'coast.events', 'coast.ground',
  // travel
  'travel.poses', 'travel.whistle',
  // combat
  'combat.bars2', 'combat.feel', 'combat.ultimates',
  // advSkills
  'advSkills.trees',
  // advRoam
  'advRoam.encounters', 'advRoam.challenges',
  // progress
  'progress.focusGrade', 'progress.challenges', 'progress.playerCard', 'progress.yearGrid',
  // tourney
  'tourney.solo', 'tourney.reputation',
  // ui
  'ui.p7PurpleGlass', 'ui.p7ReadableFloor', 'ui.p7PlainWords', 'ui.hudSafeZones', 'ui.placeholderSweep', 'ui.pauseSheet', 'ui.sanctuaryHintLift',
  // look
  'look.p5KeyLight', 'look.p5ContactGround', 'look.p5SkyHaze', 'look.p5CourtSurfaces', 'look.p5NightArena', 'look.ringChevronFit', 'look.phoneFeetPoolStrong',
  // venue
  'venue.p5LivingArena', 'venue.veniceGroundV2', 'venue.veniceMinimapPaths',
  // hoops
  'hoops.handChangeSmoothOn', 'hoops.contactReactVariedOn', 'hoops.swatLiveBoardOn', 'hoops.threePtSkillShotOn', 'hoops.rimNetFeelOn', 'hoops.shotBodyFeelOn', 'hoops.shotEntryMatch', 'hoops.rivalChaseAroundBody',
  // anim
  'anim.polishLand', 'anim.popGuard', 'anim.cleanClipsOn',
  // arena
  'arena.soccer3v3Tab', 'arena.bodyLod',
  // studio
  'studio.playHere', 'studio.touchGizmo',
  // made
  'made.testPad',
  // hud
  'hud.strayIconFix', 'hud.evoChipCompact', 'hud.shortDefenceHint',
  // touch
  'touch.hideHollowSlots', 'touch.hideWalkHubDpad', 'touch.tagsInside',
  // art
  'art.inkDaylightSoft', 'art.kitSeamFix', 'art.duelRivalClean',
  // chars
  'chars.builderTabs',
  // closet
  'closet.stageV2', 'closet.outfitSwing',
  // mirrorLoop
  'mirrorLoop.captureGuide', 'mirrorLoop.rescreenReveal', 'mirrorLoop.winsFocus', 'mirrorLoop.planLinks',
];
export function installShipOn(): void { setShipped(new Map(SHIP_ON.map((id) => [id, 1]))); }
installShipOn();   // on load, so whatever is imported after this already reads the list
