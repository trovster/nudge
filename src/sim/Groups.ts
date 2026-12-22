export const STEP = 1 / 60
/** What each solid is, and what it touches. Rapier keeps who you are in the top 16 bits and what you touch in the bottom 16. */
export const WALL = 1, FURNITURE = 2, STEPS = 4, RAMP = 8, THING = 16, SHARD = 32, CAT = 64, PANE = 128
const ASK = 256
export const group = (is: number, touches: number) => (is << 16 | touches | ASK) >>> 0
/** For a question to the world: which kinds of solid may answer. */
export const only = (mask: number) => (ASK << 16 | mask) >>> 0
