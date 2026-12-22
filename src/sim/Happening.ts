export interface Point { x: number; y: number; z: number }
/** What things are made of, for sound. */
export type Material = 'glass' | 'china' | 'pot' | 'paper' | 'rubber' | 'soft' | 'book' | 'wood' | 'metal' | 'squeak'
/** What the cat and things land on. */
export type Surface = 'wood' | 'tile' | 'stone' | 'metal' | 'china' | 'rug' | 'cushion'
export type Spill = 'water' | 'tea' | 'soil' | 'cereal' | 'snow'

/** Everything the world tells the picture and the sound about, in the order it happened. */
export type Happening =
  | { type: 'tap'; at: Point; material: Material; mass: number }
  | { type: 'hit'; at: Point; material: Material; surface: Surface; speed: number; mass: number }
  | { type: 'break'; at: Point; thing: number; material: Material; mass: number }
  | { type: 'spill'; at: Point; thing: number; spill: Spill; /** Roughly how wide the thing was, in metres. */ size: number }
  | { type: 'jump' | 'wake' | 'sleep' | 'meow' | 'bite' }
  | { type: 'land'; surface: Surface; heavy: boolean }
  | { type: 'fill'; at: Point }
  | { type: 'tidy'; at: Point; thing: number }
