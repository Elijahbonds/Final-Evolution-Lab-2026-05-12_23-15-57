/** lane/travel: a door's card belongs to somebody on the ground. In the air over a shop, or on its roof, no door is yours. Pure. */
/** Doors stand on the street; a kerb, a ramp or a jump is under this (m). [TUNE] */
export const CARD_MAX_Y = 4;
export const atStreetDoor = (a: { state: string; pos: { y: number } }, groundY = 0): boolean => a.state !== 'flight' && a.pos.y - groundY < CARD_MAX_Y;
/** Where nobody stands: a spot's step is asked there instead, so a card you held closes the way it does when you walk off. */
export const NOWHERE = 1e6;
