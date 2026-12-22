import table from './things.json'
import shardTable from './shards.json'
import type { Material, Spill } from './Happening.ts'

export interface Kind {
  shape: 'cylinder' | 'box' | 'ball' | 'lamp'
  size: [number, number, number]
  mass: number
  /** How far one tap slides it, in metres. */
  slide: number
  sound: Material
  /** Breaks when it stops this suddenly, in metres a second. */
  breaks?: number
  shards?: number
  spills?: Spill
  rolls?: boolean
  bounce?: number
  /** How far leaves and flowers reach above it. */
  over?: number
}
export const kinds = table as unknown as Record<string, Kind>
/** Each piece's middle and size, in the whole object's own space, as scripts/house/things.py broke it. */
export const shards = shardTable as unknown as Record<string, [number, number, number, number, number, number][]>
