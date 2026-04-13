import { useReducer, useCallback, useEffect, useState } from 'react';
import { GridState, GridAction, PlacedEntity, Rotation, SavedDesign, BlueprintEntry, SurfaceType } from '../types';
import { ENTITIES_MAP, getEffectiveSize } from '../data/entities';

const STORAGE_KEY = 'factorio-planner-v1';

function makeCellKey(x: number, y: number): string {
  return `${x},${y}`;
}

/** Add an entity to the cellMap, occupying all its tiles */
function addToCellMap(
  cellMap: Record<string, string>,
  entity: PlacedEntity
): Record<string, string> {
  const def = ENTITIES_MAP[entity.entityTypeId];
  if (!def) return cellMap;
  const { w, h } = getEffectiveSize(def, entity.rotation);
  const next = { ...cellMap };
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      next[makeCellKey(entity.x + dx, entity.y + dy)] = entity.id;
    }
  }
  return next;
}

/** Remove an entity from the cellMap */
function removeFromCellMap(
  cellMap: Record<string, string>,
  entity: PlacedEntity
): Record<string, string> {
  const def = ENTITIES_MAP[entity.entityTypeId];
  if (!def) return cellMap;
  const { w, h } = getEffectiveSize(def, entity.rotation);
  const next = { ...cellMap };
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const key = makeCellKey(entity.x + dx, entity.y + dy);
      if (next[key] === entity.id) delete next[key];
    }
  }
  return next;
}

/** Check if placement overlaps any existing entity (excluding a set of ids) */
function hasOverlap(
  cellMap: Record<string, string>,
  x: number,
  y: number,
  w: number,
  h: number,
  excludeIds: Set<string> = new Set()
): boolean {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const existing = cellMap[makeCellKey(x + dx, y + dy)];
      if (existing && !excludeIds.has(existing)) return true;
    }
  }
  return false;
}

const GRID_SIZE = 100;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

let idCounter = 0;
function newId(): string {
  return `e${++idCounter}_${Date.now()}`;
}

const initialState: GridState = {
  placedEntities: {},
  cellMap: {},
  selectedIds: new Set(),
  clipboard: null,
};

/** Serialize state to JSON (Set and Map need special handling) */
function serializeState(state: GridState): string {
  return JSON.stringify({
    placedEntities: state.placedEntities,
    cellMap: state.cellMap,
    clipboard: state.clipboard,
  });
}

/** Restore state from JSON, rebuilding cellMap from placed entities */
function deserializeState(json: string): GridState {
  try {
    const parsed = JSON.parse(json) as {
      placedEntities: Record<string, PlacedEntity>;
      cellMap: Record<string, string>;
      clipboard: PlacedEntity[] | null;
    };
    // Rebuild cellMap from scratch to ensure correctness
    let cellMap: Record<string, string> = {};
    for (const entity of Object.values(parsed.placedEntities)) {
      const def = ENTITIES_MAP[entity.entityTypeId];
      if (!def) continue;
      const { w, h } = getEffectiveSize(def, entity.rotation);
      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
          cellMap[`${entity.x + dx},${entity.y + dy}`] = entity.id;
        }
      }
    }
    return {
      placedEntities: parsed.placedEntities,
      cellMap,
      selectedIds: new Set(),
      clipboard: parsed.clipboard ?? null,
    };
  } catch {
    return initialState;
  }
}

function loadInitialState(): GridState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return deserializeState(saved);
  } catch {
    // localStorage not available
  }
  return initialState;
}

function gridReducer(state: GridState, action: GridAction): GridState {
  switch (action.type) {
    case 'PLACE_ENTITY': {
      const entity = action.payload;
      const def = ENTITIES_MAP[entity.entityTypeId];
      if (!def) return state;
      const { w, h } = getEffectiveSize(def, entity.rotation);

      // Clamp to grid bounds
      const x = clamp(entity.x, 0, GRID_SIZE - w);
      const y = clamp(entity.y, 0, GRID_SIZE - h);
      if (x !== entity.x || y !== entity.y) return state;

      if (hasOverlap(state.cellMap, x, y, w, h)) return state;

      const placed: PlacedEntity = { ...entity, x, y, id: entity.id || newId() };
      const nextEntities = { ...state.placedEntities, [placed.id]: placed };
      const nextCellMap = addToCellMap(state.cellMap, placed);
      return { ...state, placedEntities: nextEntities, cellMap: nextCellMap };
    }

    case 'REMOVE_ENTITY': {
      const entity = state.placedEntities[action.entityId];
      if (!entity) return state;
      const nextEntities = { ...state.placedEntities };
      delete nextEntities[action.entityId];
      const nextCellMap = removeFromCellMap(state.cellMap, entity);
      const nextSelected = new Set(state.selectedIds);
      nextSelected.delete(action.entityId);
      return { ...state, placedEntities: nextEntities, cellMap: nextCellMap, selectedIds: nextSelected };
    }

    case 'REMOVE_AT': {
      const entityId = state.cellMap[makeCellKey(action.x, action.y)];
      if (!entityId) return state;
      return gridReducer(state, { type: 'REMOVE_ENTITY', entityId });
    }

    case 'SELECT_IDS': {
      const next = action.additive ? new Set(state.selectedIds) : new Set<string>();
      for (const id of action.ids) next.add(id);
      return { ...state, selectedIds: next };
    }

    case 'CLEAR_SELECTION':
      return { ...state, selectedIds: new Set() };

    case 'SELECT_IN_RECT': {
      const { x1, y1, x2, y2 } = action;
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      const minY = Math.min(y1, y2);
      const maxY = Math.max(y1, y2);
      const ids = new Set<string>();
      for (const entity of Object.values(state.placedEntities)) {
        const def = ENTITIES_MAP[entity.entityTypeId];
        if (!def) continue;
        const { w, h } = getEffectiveSize(def, entity.rotation);
        // Check if entity bounding box overlaps selection rect
        if (
          entity.x < maxX + 1 &&
          entity.x + w > minX &&
          entity.y < maxY + 1 &&
          entity.y + h > minY
        ) {
          ids.add(entity.id);
        }
      }
      return { ...state, selectedIds: ids };
    }

    case 'COPY': {
      if (state.selectedIds.size === 0) return state;
      const entities = [...state.selectedIds]
        .map((id) => state.placedEntities[id])
        .filter(Boolean);
      const minX = Math.min(...entities.map((e) => e.x));
      const minY = Math.min(...entities.map((e) => e.y));
      const clipboard = entities.map((e) => ({ ...e, x: e.x - minX, y: e.y - minY }));
      return { ...state, clipboard };
    }

    case 'PASTE': {
      if (!state.clipboard || state.clipboard.length === 0) return state;
      const { x: pasteX, y: pasteY } = action;
      let nextState = { ...state, placedEntities: { ...state.placedEntities }, cellMap: { ...state.cellMap } };
      const newIds: string[] = [];

      for (const template of state.clipboard) {
        const def = ENTITIES_MAP[template.entityTypeId];
        if (!def) continue;
        const { w, h } = getEffectiveSize(def, template.rotation);
        const tx = clamp(pasteX + template.x, 0, GRID_SIZE - w);
        const ty = clamp(pasteY + template.y, 0, GRID_SIZE - h);
        if (hasOverlap(nextState.cellMap, tx, ty, w, h)) continue;
        const id = newId();
        const placed: PlacedEntity = { ...template, id, x: tx, y: ty };
        nextState.placedEntities[id] = placed;
        nextState.cellMap = addToCellMap(nextState.cellMap, placed);
        newIds.push(id);
      }

      return { ...nextState, selectedIds: new Set(newIds) };
    }

    case 'MOVE_SELECTION': {
      if (state.selectedIds.size === 0) return state;
      const { dx, dy } = action;
      const selected = [...state.selectedIds]
        .map((id) => state.placedEntities[id])
        .filter(Boolean);

      // Remove selected entities from cellMap temporarily
      let tempCellMap = { ...state.cellMap };
      for (const e of selected) {
        tempCellMap = removeFromCellMap(tempCellMap, e);
      }

      // Check that all can be moved
      const movedEntities: PlacedEntity[] = [];
      for (const e of selected) {
        const def = ENTITIES_MAP[e.entityTypeId];
        if (!def) return state;
        const { w, h } = getEffectiveSize(def, e.rotation);
        const nx = clamp(e.x + dx, 0, GRID_SIZE - w);
        const ny = clamp(e.y + dy, 0, GRID_SIZE - h);
        if (hasOverlap(tempCellMap, nx, ny, w, h)) return state; // can't move
        movedEntities.push({ ...e, x: nx, y: ny });
      }

      // Apply the move
      const nextEntities = { ...state.placedEntities };
      let nextCellMap = tempCellMap;
      for (const e of movedEntities) {
        nextEntities[e.id] = e;
        nextCellMap = addToCellMap(nextCellMap, e);
      }

      return { ...state, placedEntities: nextEntities, cellMap: nextCellMap };
    }

    case 'ROTATE_SELECTION': {
      if (state.selectedIds.size === 0) return state;
      const selected = [...state.selectedIds]
        .map((id) => state.placedEntities[id])
        .filter(Boolean)
        .filter((e) => ENTITIES_MAP[e.entityTypeId]?.rotatable);
      if (selected.length === 0) return state;

      let tempCellMap = { ...state.cellMap };
      for (const e of selected) {
        tempCellMap = removeFromCellMap(tempCellMap, e);
      }

      const rotated: PlacedEntity[] = [];
      for (const e of selected) {
        const def = ENTITIES_MAP[e.entityTypeId];
        if (!def) continue;
        const newRotation = ((e.rotation + 1) % 4) as Rotation;
        const { w, h } = getEffectiveSize(def, newRotation);
        const nx = clamp(e.x, 0, GRID_SIZE - w);
        const ny = clamp(e.y, 0, GRID_SIZE - h);
        if (hasOverlap(tempCellMap, nx, ny, w, h)) {
          // Can't rotate this entity - put it back
          tempCellMap = addToCellMap(tempCellMap, e);
          rotated.push(e);
        } else {
          const updated: PlacedEntity = { ...e, rotation: newRotation, x: nx, y: ny };
          rotated.push(updated);
        }
      }

      const nextEntities = { ...state.placedEntities };
      let nextCellMap = tempCellMap;
      for (const e of rotated) {
        nextEntities[e.id] = e;
        nextCellMap = addToCellMap(nextCellMap, e);
      }

      return { ...state, placedEntities: nextEntities, cellMap: nextCellMap };
    }

    case 'DELETE_SELECTION': {
      if (state.selectedIds.size === 0) return state;
      let nextState = state;
      for (const id of state.selectedIds) {
        nextState = gridReducer(nextState, { type: 'REMOVE_ENTITY', entityId: id });
      }
      return { ...nextState, selectedIds: new Set() };
    }

    case 'CLEAR_ALL':
      return { ...initialState };

    case 'TOGGLE_UNDERGROUND_TYPE': {
      const entity = state.placedEntities[action.entityId];
      if (!entity) return state;
      const updated: PlacedEntity = { ...entity, isUndergroundInput: !entity.isUndergroundInput };
      return { ...state, placedEntities: { ...state.placedEntities, [entity.id]: updated } };
    }

    case 'LOAD_STATE': {
      let cellMap: Record<string, string> = {};
      for (const entity of Object.values(action.placedEntities)) {
        const def = ENTITIES_MAP[entity.entityTypeId];
        if (!def) continue;
        const { w, h } = getEffectiveSize(def, entity.rotation);
        for (let dy = 0; dy < h; dy++) {
          for (let dx = 0; dx < w; dx++) {
            cellMap[`${entity.x + dx},${entity.y + dy}`] = entity.id;
          }
        }
      }
      return {
        placedEntities: action.placedEntities,
        cellMap,
        selectedIds: new Set(),
        clipboard: state.clipboard,
      };
    }

    case 'PASTE_BLUEPRINT': {
      if (!action.entities || action.entities.length === 0) return state;
      const { x: pasteX, y: pasteY } = action;
      let nextState = { ...state, placedEntities: { ...state.placedEntities }, cellMap: { ...state.cellMap } };
      const newIds: string[] = [];

      for (const template of action.entities) {
        const def = ENTITIES_MAP[template.entityTypeId];
        if (!def) continue;
        const { w, h } = getEffectiveSize(def, template.rotation);
        const tx = clamp(pasteX + template.x, 0, GRID_SIZE - w);
        const ty = clamp(pasteY + template.y, 0, GRID_SIZE - h);
        if (hasOverlap(nextState.cellMap, tx, ty, w, h)) continue;
        const id = newId();
        const placed: PlacedEntity = { ...template, id, x: tx, y: ty };
        nextState.placedEntities[id] = placed;
        nextState.cellMap = addToCellMap(nextState.cellMap, placed);
        newIds.push(id);
      }

      return { ...nextState, selectedIds: new Set(newIds) };
    }

    default:
      return state;
  }
}

export function useGridState() {
  const [state, dispatch] = useReducer(gridReducer, undefined, loadInitialState);

  // Persist to localStorage whenever the placed entities change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, serializeState(state));
    } catch {
      // Ignore localStorage errors (e.g., quota exceeded)
    }
  }, [state.placedEntities, state.clipboard]);

  const placeEntity = useCallback(
    (entityTypeId: string, x: number, y: number, rotation: Rotation, isUndergroundInput?: boolean) => {
      dispatch({
        type: 'PLACE_ENTITY',
        payload: {
          id: newId(),
          entityTypeId,
          x,
          y,
          rotation,
          isUndergroundInput,
        },
      });
    },
    []
  );

  return { state, dispatch, placeEntity };
}

// ─── Design Management ───────────────────────────────────────────────────────

const DESIGNS_KEY = 'factorio-designs-v1';
const ACTIVE_DESIGN_KEY = 'factorio-active-design-v1';

function loadDesigns(): SavedDesign[] {
  try {
    const raw = localStorage.getItem(DESIGNS_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return [];
}

function saveDesigns(designs: SavedDesign[]) {
  try {
    localStorage.setItem(DESIGNS_KEY, JSON.stringify(designs));
  } catch { /* ignore */ }
}

function loadActiveDesignId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_DESIGN_KEY);
  } catch { /* ignore */ }
  return null;
}

function saveActiveDesignId(id: string | null) {
  try {
    if (id) localStorage.setItem(ACTIVE_DESIGN_KEY, id);
    else localStorage.removeItem(ACTIVE_DESIGN_KEY);
  } catch { /* ignore */ }
}

let designIdCounter = 0;
function newDesignId(): string {
  return `d${++designIdCounter}_${Date.now()}`;
}

export function useDesignManager(
  state: GridState,
  dispatch: React.Dispatch<GridAction>,
  surfaceType: SurfaceType,
  onSurfaceTypeChange: (s: SurfaceType) => void,
) {
  const [designs, setDesigns] = useState<SavedDesign[]>(loadDesigns);
  const [activeDesignId, setActiveDesignId] = useState<string | null>(loadActiveDesignId);

  // Persist designs list
  useEffect(() => { saveDesigns(designs); }, [designs]);
  useEffect(() => { saveActiveDesignId(activeDesignId); }, [activeDesignId]);

  const saveCurrentDesign = useCallback((name?: string) => {
    const now = Date.now();
    if (activeDesignId) {
      // Update existing design
      setDesigns(prev => prev.map(d =>
        d.id === activeDesignId
          ? { ...d, name: name ?? d.name, placedEntities: { ...state.placedEntities }, surfaceType, updatedAt: now }
          : d
      ));
    } else {
      // Create new design
      const id = newDesignId();
      const design: SavedDesign = {
        id,
        name: name ?? `Design ${designs.length + 1}`,
        placedEntities: { ...state.placedEntities },
        surfaceType,
        updatedAt: now,
      };
      setDesigns(prev => [...prev, design]);
      setActiveDesignId(id);
    }
  }, [activeDesignId, state.placedEntities, surfaceType, designs.length]);

  const loadDesign = useCallback((designId: string) => {
    const design = designs.find(d => d.id === designId);
    if (!design) return;
    dispatch({ type: 'LOAD_STATE', placedEntities: design.placedEntities });
    onSurfaceTypeChange(design.surfaceType);
    setActiveDesignId(designId);
  }, [designs, dispatch, onSurfaceTypeChange]);

  const newDesign = useCallback(() => {
    // Save current if it has entities and is linked to a design
    dispatch({ type: 'CLEAR_ALL' });
    setActiveDesignId(null);
  }, [dispatch]);

  const deleteDesign = useCallback((designId: string) => {
    setDesigns(prev => prev.filter(d => d.id !== designId));
    if (activeDesignId === designId) {
      setActiveDesignId(null);
    }
  }, [activeDesignId]);

  const renameDesign = useCallback((designId: string, newName: string) => {
    setDesigns(prev => prev.map(d => d.id === designId ? { ...d, name: newName } : d));
  }, []);

  const activeDesignName = designs.find(d => d.id === activeDesignId)?.name ?? null;

  return {
    designs,
    activeDesignId,
    activeDesignName,
    saveCurrentDesign,
    loadDesign,
    newDesign,
    deleteDesign,
    renameDesign,
  };
}

// ─── Blueprint Library ───────────────────────────────────────────────────────

const BLUEPRINTS_KEY = 'factorio-blueprints-v1';

function loadBlueprints(): BlueprintEntry[] {
  try {
    const raw = localStorage.getItem(BLUEPRINTS_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return [];
}

function saveBlueprints(blueprints: BlueprintEntry[]) {
  try {
    localStorage.setItem(BLUEPRINTS_KEY, JSON.stringify(blueprints));
  } catch { /* ignore */ }
}

let bpIdCounter = 0;
function newBpId(): string {
  return `bp${++bpIdCounter}_${Date.now()}`;
}

export function useBlueprintLibrary(
  state: GridState,
  dispatch: React.Dispatch<GridAction>,
) {
  const [blueprints, setBlueprints] = useState<BlueprintEntry[]>(loadBlueprints);

  useEffect(() => { saveBlueprints(blueprints); }, [blueprints]);

  const saveSelectionAsBlueprint = useCallback((name: string) => {
    if (state.selectedIds.size === 0) return;
    const entities = [...state.selectedIds]
      .map(id => state.placedEntities[id])
      .filter(Boolean);
    if (entities.length === 0) return;

    // Normalize positions to start from 0,0
    const minX = Math.min(...entities.map(e => e.x));
    const minY = Math.min(...entities.map(e => e.y));
    const normalized = entities.map(e => ({ ...e, x: e.x - minX, y: e.y - minY }));

    const bp: BlueprintEntry = {
      id: newBpId(),
      name,
      entities: normalized,
      createdAt: Date.now(),
    };
    setBlueprints(prev => [...prev, bp]);
  }, [state.selectedIds, state.placedEntities]);

  const pasteBlueprint = useCallback((blueprintId: string) => {
    const bp = blueprints.find(b => b.id === blueprintId);
    if (!bp) return;
    dispatch({ type: 'PASTE_BLUEPRINT', entities: bp.entities, x: 2, y: 2 });
  }, [blueprints, dispatch]);

  const deleteBlueprint = useCallback((blueprintId: string) => {
    setBlueprints(prev => prev.filter(b => b.id !== blueprintId));
  }, []);

  const renameBlueprint = useCallback((blueprintId: string, newName: string) => {
    setBlueprints(prev => prev.map(b => b.id === blueprintId ? { ...b, name: newName } : b));
  }, []);

  return {
    blueprints,
    saveSelectionAsBlueprint,
    pasteBlueprint,
    deleteBlueprint,
    renameBlueprint,
  };
}
