/** 0 = North/Up, 1 = East/Right, 2 = South/Down, 3 = West/Left */
export type Rotation = 0 | 1 | 2 | 3;

export type AppMode = 'place' | 'select' | 'erase';

export type SurfaceType = 'nauvis' | 'vulcanus' | 'space-platform' | 'space';

export type EntityCategory =
  | 'belts'
  | 'inserters'
  | 'machines'
  | 'fluids'
  | 'power'
  | 'logistics'
  | 'mining'
  | 'combat'
  | 'trains'
  | 'space'
  | 'other';

export interface EntityDefinition {
  id: string;
  name: string;
  /** Width in tiles at rotation 0 (North) */
  width: number;
  /** Height in tiles at rotation 0 (North) */
  height: number;
  category: EntityCategory;
  rotatable: boolean;
  /** Belt tier for transport/underground/splitter (1=yellow,2=red,3=blue,4=green/turbo) */
  tier?: 1 | 2 | 3 | 4;
  isBelt?: boolean;
  isPipe?: boolean;
  isUnderground?: boolean;
  /** Max tiles between underground belt/pipe entry and exit (not counting entry/exit tiles) */
  undergroundMaxDistance?: number;
  connectsToFluid?: boolean;
  /** Factorio wiki image filename without extension */
  wikiImageName: string;
  /** Short description */
  description?: string;
  /** Tooltip stats */
  stats?: Record<string, string>;
}

export interface PlacedEntity {
  id: string;
  entityTypeId: string;
  /** Grid column (0-indexed, from left) */
  x: number;
  /** Grid row (0-indexed, from top) */
  y: number;
  rotation: Rotation;
  /** For underground belts/pipes: true = input, false = output */
  isUndergroundInput?: boolean;
}

export interface GridState {
  placedEntities: Record<string, PlacedEntity>;
  /** Maps "x,y" to placed entity id occupying that cell */
  cellMap: Record<string, string>;
  selectedIds: Set<string>;
  clipboard: PlacedEntity[] | null;
}

export type GridAction =
  | { type: 'PLACE_ENTITY'; payload: PlacedEntity }
  | { type: 'REMOVE_ENTITY'; entityId: string }
  | { type: 'REMOVE_AT'; x: number; y: number }
  | { type: 'SELECT_IDS'; ids: string[]; additive?: boolean }
  | { type: 'CLEAR_SELECTION' }
  | { type: 'SELECT_IN_RECT'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'COPY' }
  | { type: 'PASTE'; x: number; y: number }
  | { type: 'MOVE_SELECTION'; dx: number; dy: number }
  | { type: 'ROTATE_SELECTION' }
  | { type: 'DELETE_SELECTION' }
  | { type: 'CLEAR_ALL' }
  | { type: 'TOGGLE_UNDERGROUND_TYPE'; entityId: string }
  | { type: 'LOAD_STATE'; placedEntities: Record<string, PlacedEntity> }
  | { type: 'PASTE_BLUEPRINT'; entities: PlacedEntity[]; x: number; y: number };

// ─── Design Management ──────────────────────────────────────────────────────

export interface SavedDesign {
  id: string;
  name: string;
  placedEntities: Record<string, PlacedEntity>;
  surfaceType: SurfaceType;
  updatedAt: number;
}

export interface BlueprintEntry {
  id: string;
  name: string;
  entities: PlacedEntity[];
  createdAt: number;
}
