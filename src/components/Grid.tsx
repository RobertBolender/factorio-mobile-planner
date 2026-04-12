import React, { useRef, useCallback, useEffect, useState, useMemo } from 'react';
import { EntityDefinition, GridState, GridAction, AppMode, PlacedEntity, Rotation, SurfaceType } from '../types';
import { ENTITIES_MAP, getEffectiveSize, getWikiImageUrl, rotationToDir } from '../data/entities';

const GRID_SIZE = 100;
const CELL_SIZE = 48;

const BELT_TIER_COLORS: Record<number, string> = {
  1: '#e8c84e', // yellow
  2: '#e84e4e', // red
  3: '#4e8ee8', // blue
  4: '#4ee84e', // green (turbo)
};

const ROTATION_ARROWS = ['↑', '→', '↓', '←'];

/** Background color and grid line colors per surface type */
const SURFACE_STYLES: Record<SurfaceType, { bg: string; gridMajor: string; gridMinor: string }> = {
  nauvis:           { bg: '#1a2e1a', gridMajor: 'rgba(120,180,80,0.10)',  gridMinor: 'rgba(120,180,80,0.05)' },
  vulcanus:         { bg: '#2e1c14', gridMajor: 'rgba(200,120,60,0.10)',  gridMinor: 'rgba(200,120,60,0.05)' },
  'space-platform': { bg: '#1a1e2e', gridMajor: 'rgba(100,140,220,0.10)', gridMinor: 'rgba(100,140,220,0.05)' },
  space:            { bg: '#0a0a14', gridMajor: 'rgba(255,255,255,0.04)', gridMinor: 'rgba(255,255,255,0.02)' },
};

interface Props {
  state: GridState;
  dispatch: React.Dispatch<GridAction>;
  selectedEntityTypeId: string | null;
  currentRotation: Rotation;
  isUndergroundInput: boolean;
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  surfaceType: SurfaceType;
}

interface ViewState {
  zoom: number;
  panX: number;
  panY: number;
}

interface PointerState {
  isPanning: boolean;
  panStart: { x: number; y: number } | null;
  panStartPan: { x: number; y: number } | null;
  isSelecting: boolean;
  selectStart: { gx: number; gy: number } | null;
  selectEnd: { gx: number; gy: number } | null;
  isPlacing: boolean;
  lastPlacedCell: { gx: number; gy: number } | null;
  // Pinch
  pinchStartDist: number | null;
  pinchStartZoom: number | null;
  pinchMidpoint: { x: number; y: number } | null;
  pinchStartPan: { x: number; y: number } | null;
}

function getTouchDistance(t1: React.Touch, t2: React.Touch) {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.sqrt(dx * dx + dy * dy);
}

function screenToGrid(
  screenX: number,
  screenY: number,
  rect: DOMRect,
  panX: number,
  panY: number,
  zoom: number
): { gx: number; gy: number } {
  const relX = (screenX - rect.left - panX) / zoom;
  const relY = (screenY - rect.top - panY) / zoom;
  return {
    gx: Math.floor(relX / CELL_SIZE),
    gy: Math.floor(relY / CELL_SIZE),
  };
}

/** Checks whether two placed entities should visually connect (belts or pipes) */
function shouldConnect(
  entityA: PlacedEntity,
  entityB: PlacedEntity,
  dx: number,
  dy: number
): boolean {
  const defA = ENTITIES_MAP[entityA.entityTypeId];
  const defB = ENTITIES_MAP[entityB.entityTypeId];
  if (!defA || !defB) return false;

  // Belt connections: A must be pointing toward B
  if (defA.isBelt && defB.isBelt) {
    const dir = rotationToDir(entityA.rotation);
    return dir.dx === dx && dir.dy === dy;
  }

  // Pipe connections: any two adjacent pipes/fluid-machines connect
  if (defA.isPipe || defA.connectsToFluid) {
    if (defB.isPipe || defB.connectsToFluid) return true;
  }

  return false;
}

interface ConnectionInfo {
  entityId: string;
  side: 'north' | 'east' | 'south' | 'west';
}

/** Builds a set of connection indicators for the rendered grid */
function buildConnections(
  placedEntities: Record<string, PlacedEntity>,
  cellMap: Record<string, string>
): ConnectionInfo[] {
  const connections: ConnectionInfo[] = [];
  const seen = new Set<string>();

  for (const entity of Object.values(placedEntities)) {
    const def = ENTITIES_MAP[entity.entityTypeId];
    if (!def || (!def.isBelt && !def.isPipe && !def.connectsToFluid)) continue;

    const { w, h } = getEffectiveSize(def, entity.rotation);

    // Check all 4 sides of the entity's bounding box
    const sides: Array<{ side: 'north' | 'east' | 'south' | 'west'; dx: number; dy: number; cells: [number, number][] }> = [
      { side: 'north', dx: 0, dy: -1, cells: Array.from({ length: w }, (_, i) => [entity.x + i, entity.y] as [number, number]) },
      { side: 'south', dx: 0, dy: 1, cells: Array.from({ length: w }, (_, i) => [entity.x + i, entity.y + h - 1] as [number, number]) },
      { side: 'west', dx: -1, dy: 0, cells: Array.from({ length: h }, (_, i) => [entity.x, entity.y + i] as [number, number]) },
      { side: 'east', dx: 1, dy: 0, cells: Array.from({ length: h }, (_, i) => [entity.x + w - 1, entity.y + i] as [number, number]) },
    ];

    for (const { side, dx, dy, cells } of sides) {
      for (const [cx, cy] of cells) {
        const neighborKey = `${cx + dx},${cy + dy}`;
        const neighborId = cellMap[neighborKey];
        if (!neighborId || neighborId === entity.id) continue;
        const neighbor = placedEntities[neighborId];
        if (!neighbor) continue;

        const pairKey = [entity.id, neighborId, side].sort().join('|');
        if (seen.has(pairKey)) continue;
        seen.add(pairKey);

        if (shouldConnect(entity, neighbor, dx, dy)) {
          connections.push({ entityId: entity.id, side });
        }
      }
    }
  }

  return connections;
}

/** Find underground belt/pipe pairs and validate distances */
function findUndergroundPairs(
  placedEntities: Record<string, PlacedEntity>
): Map<string, { partnerId: string | null; valid: boolean; distance: number }> {
  const result = new Map<string, { partnerId: string | null; valid: boolean; distance: number }>();

  const undergroundEntities = Object.values(placedEntities).filter((e) => {
    const def = ENTITIES_MAP[e.entityTypeId];
    return def?.isUnderground;
  });

  // For each input, find matching output
  for (const entity of undergroundEntities) {
    if (result.has(entity.id)) continue;

    const def = ENTITIES_MAP[entity.entityTypeId];
    if (!def?.undergroundMaxDistance) continue;

    if (entity.isUndergroundInput === false) {
      // output - will be matched by an input
      result.set(entity.id, { partnerId: null, valid: false, distance: 0 });
      continue;
    }

    // Input: look for matching output in the direction it's facing
    const dir = rotationToDir(entity.rotation);
    let partnerId: string | null = null;
    let distance = 0;

    for (let d = 1; d <= def.undergroundMaxDistance + 1; d++) {
      const tx = entity.x + dir.dx * d;
      const ty = entity.y + dir.dy * d;

      // Find any underground entity of same type at this position
      const candidate = undergroundEntities.find(
        (e) =>
          e.id !== entity.id &&
          e.entityTypeId === entity.entityTypeId &&
          e.x === tx &&
          e.y === ty &&
          e.isUndergroundInput === false &&
          e.rotation === entity.rotation &&
          !result.has(e.id)
      );

      if (candidate) {
        partnerId = candidate.id;
        distance = d - 1; // tiles between them (not counting the entities themselves)
        result.set(candidate.id, { partnerId: entity.id, valid: d - 1 <= def.undergroundMaxDistance, distance: d - 1 });
        break;
      }
    }

    result.set(entity.id, {
      partnerId,
      valid: partnerId !== null && distance <= def.undergroundMaxDistance,
      distance,
    });
  }

  return result;
}

export default function Grid({
  state,
  dispatch,
  selectedEntityTypeId,
  currentRotation,
  isUndergroundInput,
  mode,
  surfaceType,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<ViewState>(() => {
    // Center the view on the middle of the grid
    const w = typeof window !== 'undefined' ? window.innerWidth : 800;
    const h = typeof window !== 'undefined' ? window.innerHeight : 600;
    return {
      zoom: 1,
      panX: w / 2 - (GRID_SIZE * CELL_SIZE) / 2,
      panY: h / 2 - (GRID_SIZE * CELL_SIZE) / 2,
    };
  });

  const pointerRef = useRef<PointerState>({
    isPanning: false,
    panStart: null,
    panStartPan: null,
    isSelecting: false,
    selectStart: null,
    selectEnd: null,
    isPlacing: false,
    lastPlacedCell: null,
    pinchStartDist: null,
    pinchStartZoom: null,
    pinchMidpoint: null,
    pinchStartPan: null,
  });

  // Selection rect for visual display
  const [selRect, setSelRect] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  // Ghost entity position
  const [ghostCell, setGhostCell] = useState<{ gx: number; gy: number } | null>(null);

  const getRect = useCallback(() => containerRef.current?.getBoundingClientRect() ?? null, []);

  const handlePlaceOrErase = useCallback(
    (gx: number, gy: number) => {
      if (mode === 'erase') {
        dispatch({ type: 'REMOVE_AT', x: gx, y: gy });
        return;
      }
      if (mode === 'place' && selectedEntityTypeId) {
        const def = ENTITIES_MAP[selectedEntityTypeId];
        if (!def) return;
        const { w, h } = getEffectiveSize(def, currentRotation);
        const adjustedX = gx - Math.floor(w / 2);
        const adjustedY = gy - Math.floor(h / 2);
        dispatch({
          type: 'PLACE_ENTITY',
          payload: {
            id: '',
            entityTypeId: selectedEntityTypeId,
            x: Math.max(0, Math.min(GRID_SIZE - w, adjustedX)),
            y: Math.max(0, Math.min(GRID_SIZE - h, adjustedY)),
            rotation: currentRotation,
            isUndergroundInput: def.isUnderground ? isUndergroundInput : undefined,
          },
        });
      }
    },
    [mode, selectedEntityTypeId, currentRotation, isUndergroundInput, dispatch]
  );

  // ─── Mouse Events ───────────────────────────────────────────────────────────
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button === 1 || (e.button === 0 && e.altKey)) {
        // Middle click / alt+click = pan
        const ptr = pointerRef.current;
        ptr.isPanning = true;
        ptr.panStart = { x: e.clientX, y: e.clientY };
        ptr.panStartPan = { x: view.panX, y: view.panY };
        e.preventDefault();
        return;
      }

      if (e.button === 2) return; // right click handled elsewhere

      const rect = getRect();
      if (!rect) return;

      const { gx, gy } = screenToGrid(e.clientX, e.clientY, rect, view.panX, view.panY, view.zoom);

      if (mode === 'select') {
        const entityId = state.cellMap[`${gx},${gy}`];
        if (entityId) {
          dispatch({ type: 'SELECT_IDS', ids: [entityId], additive: e.shiftKey });
        } else {
          // Start rectangle selection
          if (!e.shiftKey) dispatch({ type: 'CLEAR_SELECTION' });
          const ptr = pointerRef.current;
          ptr.isSelecting = true;
          ptr.selectStart = { gx, gy };
          ptr.selectEnd = { gx, gy };
          setSelRect({ x1: gx, y1: gy, x2: gx, y2: gy });
        }
      } else {
        handlePlaceOrErase(gx, gy);
        const ptr = pointerRef.current;
        ptr.isPlacing = true;
        ptr.lastPlacedCell = { gx, gy };
      }
    },
    [view, mode, state.cellMap, dispatch, getRect, handlePlaceOrErase]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      const ptr = pointerRef.current;
      const rect = getRect();

      if (ptr.isPanning && ptr.panStart && ptr.panStartPan) {
        const dx = e.clientX - ptr.panStart.x;
        const dy = e.clientY - ptr.panStart.y;
        setView((v) => ({ ...v, panX: ptr.panStartPan!.x + dx, panY: ptr.panStartPan!.y + dy }));
        return;
      }

      if (!rect) return;
      const { gx, gy } = screenToGrid(e.clientX, e.clientY, rect, view.panX, view.panY, view.zoom);

      // Update ghost position
      if (mode === 'place' && selectedEntityTypeId) {
        setGhostCell({ gx, gy });
      } else {
        setGhostCell(null);
      }

      if (ptr.isSelecting) {
        ptr.selectEnd = { gx, gy };
        setSelRect({ x1: ptr.selectStart!.gx, y1: ptr.selectStart!.gy, x2: gx, y2: gy });
        return;
      }

      if (ptr.isPlacing && ptr.lastPlacedCell) {
        if (ptr.lastPlacedCell.gx !== gx || ptr.lastPlacedCell.gy !== gy) {
          handlePlaceOrErase(gx, gy);
          ptr.lastPlacedCell = { gx, gy };
        }
      }
    },
    [view, mode, selectedEntityTypeId, getRect, handlePlaceOrErase]
  );

  const handleMouseUp = useCallback(() => {
    const ptr = pointerRef.current;

    if (ptr.isSelecting && ptr.selectStart && ptr.selectEnd) {
      dispatch({
        type: 'SELECT_IN_RECT',
        x1: ptr.selectStart.gx,
        y1: ptr.selectStart.gy,
        x2: ptr.selectEnd.gx,
        y2: ptr.selectEnd.gy,
      });
    }

    ptr.isPanning = false;
    ptr.isSelecting = false;
    ptr.isPlacing = false;
    ptr.panStart = null;
    ptr.panStartPan = null;
    ptr.selectStart = null;
    ptr.selectEnd = null;
    ptr.lastPlacedCell = null;
    setSelRect(null);
  }, [dispatch]);

  const handleMouseLeave = useCallback(() => {
    setGhostCell(null);
    const ptr = pointerRef.current;
    if (ptr.isSelecting || ptr.isPanning || ptr.isPlacing) {
      handleMouseUp();
    }
  }, [handleMouseUp]);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const rect = getRect();
      if (!rect) return;
      const { gx, gy } = screenToGrid(e.clientX, e.clientY, rect, view.panX, view.panY, view.zoom);
      dispatch({ type: 'REMOVE_AT', x: gx, y: gy });
    },
    [view, dispatch, getRect]
  );

  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setView((v) => {
      const newZoom = Math.max(0.2, Math.min(4, v.zoom * factor));
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const newPanX = mouseX - (mouseX - v.panX) * (newZoom / v.zoom);
      const newPanY = mouseY - (mouseY - v.panY) * (newZoom / v.zoom);
      return { zoom: newZoom, panX: newPanX, panY: newPanY };
    });
  }, []);

  // ─── Touch Events ────────────────────────────────────────────────────────────
  const handleTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (e.touches.length === 2) {
        const ptr = pointerRef.current;
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        ptr.pinchStartDist = dist;
        ptr.pinchStartZoom = view.zoom;
        ptr.pinchMidpoint = {
          x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
          y: (e.touches[0].clientY + e.touches[1].clientY) / 2,
        };
        ptr.pinchStartPan = { x: view.panX, y: view.panY };
        e.preventDefault();
        return;
      }

      if (e.touches.length === 1) {
        const t = e.touches[0];
        const rect = getRect();
        if (!rect) return;
        const { gx, gy } = screenToGrid(t.clientX, t.clientY, rect, view.panX, view.panY, view.zoom);

        // Start pan gesture (two-finger is above, single-finger is place/select)
        const ptr = pointerRef.current;
        ptr.panStart = { x: t.clientX, y: t.clientY };
        ptr.panStartPan = { x: view.panX, y: view.panY };

        if (mode === 'select') {
          const entityId = state.cellMap[`${gx},${gy}`];
          if (entityId) {
            dispatch({ type: 'SELECT_IDS', ids: [entityId] });
          } else {
            dispatch({ type: 'CLEAR_SELECTION' });
            ptr.isSelecting = true;
            ptr.selectStart = { gx, gy };
            ptr.selectEnd = { gx, gy };
          }
        } else {
          ptr.isPlacing = true;
          ptr.lastPlacedCell = { gx, gy };
          handlePlaceOrErase(gx, gy);
        }
      }
    },
    [view, mode, state.cellMap, dispatch, getRect, handlePlaceOrErase]
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      e.preventDefault();
      const ptr = pointerRef.current;

      if (e.touches.length === 2 && ptr.pinchStartDist !== null && ptr.pinchStartZoom !== null) {
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;

        const newZoom = Math.max(0.2, Math.min(4, ptr.pinchStartZoom * (dist / ptr.pinchStartDist)));
        const mid = {
          x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
          y: (e.touches[0].clientY + e.touches[1].clientY) / 2,
        };

        // Pan from pinch midpoint movement + zoom adjustment
        const startMid = ptr.pinchMidpoint!;
        const startPan = ptr.pinchStartPan!;
        const midRelX = startMid.x - rect.left;
        const midRelY = startMid.y - rect.top;
        const panDx = mid.x - startMid.x;
        const panDy = mid.y - startMid.y;
        const newPanX = midRelX - (midRelX - startPan.x) * (newZoom / ptr.pinchStartZoom) + panDx;
        const newPanY = midRelY - (midRelY - startPan.y) * (newZoom / ptr.pinchStartZoom) + panDy;

        setView({ zoom: newZoom, panX: newPanX, panY: newPanY });
        return;
      }

      if (e.touches.length === 1) {
        const t = e.touches[0];
        const rect = getRect();
        if (!rect) return;

        // Single touch: check if it's a pan (moved significantly) or a place
        const dx = ptr.panStart ? t.clientX - ptr.panStart.x : 0;
        const dy = ptr.panStart ? t.clientY - ptr.panStart.y : 0;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist > 8 && ptr.isPlacing) {
          // Switched to panning
          ptr.isPlacing = false;
          ptr.isPanning = true;
        }

        if (ptr.isPanning && ptr.panStart && ptr.panStartPan) {
          const newPanX = ptr.panStartPan.x + dx;
          const newPanY = ptr.panStartPan.y + dy;
          setView((v) => ({ ...v, panX: newPanX, panY: newPanY }));
          return;
        }

        const { gx, gy } = screenToGrid(t.clientX, t.clientY, rect, view.panX, view.panY, view.zoom);

        if (ptr.isSelecting) {
          ptr.selectEnd = { gx, gy };
          setSelRect({ x1: ptr.selectStart!.gx, y1: ptr.selectStart!.gy, x2: gx, y2: gy });
          return;
        }

        if (ptr.isPlacing && ptr.lastPlacedCell) {
          if (ptr.lastPlacedCell.gx !== gx || ptr.lastPlacedCell.gy !== gy) {
            handlePlaceOrErase(gx, gy);
            ptr.lastPlacedCell = { gx, gy };
          }
        }
      }
    },
    [view, getRect, handlePlaceOrErase]
  );

  const handleTouchEnd = useCallback(() => {
    const ptr = pointerRef.current;
    if (ptr.isSelecting && ptr.selectStart && ptr.selectEnd) {
      dispatch({
        type: 'SELECT_IN_RECT',
        x1: ptr.selectStart.gx,
        y1: ptr.selectStart.gy,
        x2: ptr.selectEnd.gx,
        y2: ptr.selectEnd.gy,
      });
    }
    ptr.isPanning = false;
    ptr.isSelecting = false;
    ptr.isPlacing = false;
    ptr.panStart = null;
    ptr.panStartPan = null;
    ptr.selectStart = null;
    ptr.selectEnd = null;
    ptr.lastPlacedCell = null;
    ptr.pinchStartDist = null;
    ptr.pinchStartZoom = null;
    ptr.pinchMidpoint = null;
    ptr.pinchStartPan = null;
    setSelRect(null);
  }, [dispatch]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
        dispatch({ type: 'COPY' });
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        dispatch({ type: 'DELETE_SELECTION' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch]);

  // Prevent default touch behavior on the grid (for pinch zoom) and attach touch move
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      // Create a synthetic React TouchEvent-like call
      handleTouchMove({ touches: e.touches, preventDefault: () => {} } as unknown as React.TouchEvent);
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('touchmove', onTouchMove);
    };
  }, [handleWheel, handleTouchMove]);

  // ─── Computed Data ────────────────────────────────────────────────────────
  const undergroundPairs = useMemo(
    () => findUndergroundPairs(state.placedEntities),
    [state.placedEntities]
  );

  const connectionSet = useMemo(
    () => buildConnections(state.placedEntities, state.cellMap),
    [state.placedEntities, state.cellMap]
  );

  // Build per-entity connection map: entityId -> Set<side>
  const entityConnections = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const { entityId, side } of connectionSet) {
      if (!map.has(entityId)) map.set(entityId, new Set());
      map.get(entityId)!.add(side);
    }
    return map;
  }, [connectionSet]);

  // ─── Render ───────────────────────────────────────────────────────────────
  const { zoom, panX, panY } = view;

  // Ghost entity rendering
  const ghostEntity = useMemo(() => {
    if (!ghostCell || !selectedEntityTypeId || mode !== 'place') return null;
    const def = ENTITIES_MAP[selectedEntityTypeId];
    if (!def) return null;
    const { w, h } = getEffectiveSize(def, currentRotation);
    const gx = Math.max(0, Math.min(GRID_SIZE - w, ghostCell.gx - Math.floor(w / 2)));
    const gy = Math.max(0, Math.min(GRID_SIZE - h, ghostCell.gy - Math.floor(h / 2)));

    // Check overlap
    const hasOvlap = (() => {
      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
          if (state.cellMap[`${gx + dx},${gy + dy}`]) return true;
        }
      }
      return false;
    })();

    return { def, w, h, gx, gy, hasOvlap };
  }, [ghostCell, selectedEntityTypeId, currentRotation, mode, state.cellMap]);

  return (
    <div
      ref={containerRef}
      style={{
        flex: 1,
        overflow: 'hidden',
        position: 'relative',
        background: SURFACE_STYLES[surfaceType].bg,
        cursor: mode === 'erase' ? 'crosshair' : mode === 'select' ? 'default' : 'cell',
        touchAction: 'none',
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseLeave}
      onContextMenu={handleContextMenu}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Inner grid world */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: GRID_SIZE * CELL_SIZE,
          height: GRID_SIZE * CELL_SIZE,
          transform: `translate(${panX}px, ${panY}px) scale(${zoom})`,
          transformOrigin: '0 0',
          backgroundImage: `
            linear-gradient(${SURFACE_STYLES[surfaceType].gridMajor} 1px, transparent 1px),
            linear-gradient(90deg, ${SURFACE_STYLES[surfaceType].gridMajor} 1px, transparent 1px),
            linear-gradient(${SURFACE_STYLES[surfaceType].gridMinor} 1px, transparent 1px),
            linear-gradient(90deg, ${SURFACE_STYLES[surfaceType].gridMinor} 1px, transparent 1px)
          `,
          backgroundSize: `${CELL_SIZE * 10}px ${CELL_SIZE * 10}px, ${CELL_SIZE * 10}px ${CELL_SIZE * 10}px, ${CELL_SIZE}px ${CELL_SIZE}px, ${CELL_SIZE}px ${CELL_SIZE}px`,
        }}
      >
        {/* Placed entities */}
        {Object.values(state.placedEntities).map((entity) => (
          <PlacedEntityView
            key={entity.id}
            entity={entity}
            isSelected={state.selectedIds.has(entity.id)}
            connections={entityConnections.get(entity.id) ?? new Set()}
            undergroundInfo={undergroundPairs.get(entity.id) ?? null}
          />
        ))}

        {/* Ghost entity preview */}
        {ghostEntity && (
          <div
            style={{
              position: 'absolute',
              left: ghostEntity.gx * CELL_SIZE,
              top: ghostEntity.gy * CELL_SIZE,
              width: ghostEntity.w * CELL_SIZE,
              height: ghostEntity.h * CELL_SIZE,
              border: `2px dashed ${ghostEntity.hasOvlap ? '#e84e4e' : '#4ee84e'}`,
              borderRadius: 4,
              background: ghostEntity.hasOvlap ? 'rgba(232,78,78,0.15)' : 'rgba(78,232,78,0.15)',
              pointerEvents: 'none',
              zIndex: 100,
            }}
          >
            <EntityImage
              def={ghostEntity.def}
              rotation={currentRotation}
              w={ghostEntity.w}
              h={ghostEntity.h}
              opacity={0.6}
            />
          </div>
        )}

        {/* Selection rectangle */}
        {selRect && (
          <div
            style={{
              position: 'absolute',
              left: Math.min(selRect.x1, selRect.x2) * CELL_SIZE,
              top: Math.min(selRect.y1, selRect.y2) * CELL_SIZE,
              width: (Math.abs(selRect.x2 - selRect.x1) + 1) * CELL_SIZE,
              height: (Math.abs(selRect.y2 - selRect.y1) + 1) * CELL_SIZE,
              border: '2px solid #4e8ee8',
              background: 'rgba(78,142,232,0.12)',
              pointerEvents: 'none',
              zIndex: 200,
            }}
          />
        )}

        {/* Underground pair connection lines */}
        {Array.from(undergroundPairs.entries()).map(([entityId, info]) => {
          if (!info.partnerId) return null;
          const entityA = state.placedEntities[entityId];
          const entityB = state.placedEntities[info.partnerId];
          if (!entityA || !entityB) return null;
          // Only render once per pair (render from input to output)
          const defA = ENTITIES_MAP[entityA.entityTypeId];
          if (!defA || entityA.isUndergroundInput === false) return null;

          const x1 = (entityA.x + 0.5) * CELL_SIZE;
          const y1 = (entityA.y + 0.5) * CELL_SIZE;
          const x2 = (entityB.x + 0.5) * CELL_SIZE;
          const y2 = (entityB.y + 0.5) * CELL_SIZE;
          const lineW = Math.abs(x2 - x1) || 2;
          const lineH = Math.abs(y2 - y1) || 2;
          const tier = defA.tier ?? 1;
          const beltColor = BELT_TIER_COLORS[tier] ?? '#fff';

          return (
            <div
              key={`ug-line-${entityId}`}
              style={{
                position: 'absolute',
                left: Math.min(x1, x2),
                top: Math.min(y1, y2),
                width: Math.max(lineW, 2),
                height: Math.max(lineH, 2),
                border: `2px dashed ${info.valid ? beltColor : '#e84e4e'}`,
                opacity: 0.6,
                pointerEvents: 'none',
                zIndex: 5,
                borderRadius: 2,
              }}
            />
          );
        })}

        {/* Underground distance labels */}
        {Array.from(undergroundPairs.entries()).map(([entityId, info]) => {
          if (!info.partnerId) return null;
          const entityA = state.placedEntities[entityId];
          const entityB = state.placedEntities[info.partnerId];
          if (!entityA || !entityB) return null;
          const defA = ENTITIES_MAP[entityA.entityTypeId];
          if (!defA || entityA.isUndergroundInput === false) return null;

          const mx = ((entityA.x + entityB.x) / 2 + 0.5) * CELL_SIZE;
          const my = ((entityA.y + entityB.y) / 2 + 0.5) * CELL_SIZE;

          return (
            <div
              key={`ug-label-${entityId}`}
              style={{
                position: 'absolute',
                left: mx - 16,
                top: my - 10,
                width: 32,
                height: 20,
                background: info.valid ? '#1a3a1a' : '#3a1a1a',
                border: `1px solid ${info.valid ? '#4ee84e' : '#e84e4e'}`,
                borderRadius: 10,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 10,
                fontWeight: 700,
                color: info.valid ? '#4ee84e' : '#e84e4e',
                pointerEvents: 'none',
                zIndex: 10,
              }}
            >
              {info.distance}
            </div>
          );
        })}
      </div>

      {/* Zoom indicator */}
      <div
        style={{
          position: 'absolute',
          bottom: 8,
          right: 8,
          background: 'rgba(0,0,0,0.5)',
          color: '#aaa',
          padding: '2px 6px',
          borderRadius: 4,
          fontSize: 11,
          pointerEvents: 'none',
        }}
      >
        {Math.round(zoom * 100)}%
      </div>

      {/* Mode indicator */}
      <div
        style={{
          position: 'absolute',
          bottom: 8,
          left: 8,
          background: 'rgba(0,0,0,0.5)',
          color: '#aaa',
          padding: '2px 6px',
          borderRadius: 4,
          fontSize: 11,
          pointerEvents: 'none',
        }}
      >
        {mode === 'place' && '🖊 Place'}
        {mode === 'select' && '⬚ Select'}
        {mode === 'erase' && '🗑 Erase'}
        {mode === 'place' && ' · Right-click to erase · Scroll/pinch to zoom · Alt+drag to pan · R to rotate'}
        {mode === 'select' && ' · Click/drag to select · Del to delete · Ctrl+C to copy · Arrow buttons to move'}
        {mode === 'erase' && ' · Click to erase entities · Right-click also erases'}
      </div>
    </div>
  );
}

// ─── Entity Image Component ─────────────────────────────────────────────────

interface EntityImageProps {
  def: EntityDefinition;
  rotation: number;
  w: number;
  h: number;
  opacity?: number;
}

function EntityImage({ def, rotation, w, h, opacity = 1 }: EntityImageProps) {
  const [imgError, setImgError] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  const imageUrl = getWikiImageUrl(def.wikiImageName);

  // Natural dimensions of the entity (before rotation)
  const naturalW = def.width * CELL_SIZE;
  const naturalH = def.height * CELL_SIZE;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        opacity,
      }}
    >
      {imgError ? (
        <EntityFallback def={def} rotation={rotation} w={w} h={h} />
      ) : (
        <img
          ref={imgRef}
          src={imageUrl}
          alt={def.name}
          onError={() => setImgError(true)}
          style={{
            position: 'absolute',
            width: naturalW,
            height: naturalH,
            top: '50%',
            left: '50%',
            transform: `translate(-50%, -50%) rotate(${rotation * 90}deg)`,
            imageRendering: 'pixelated',
            objectFit: 'contain',
            pointerEvents: 'none',
          }}
        />
      )}
    </div>
  );
}

// ─── Entity Fallback (when wiki image fails) ────────────────────────────────

const CATEGORY_COLORS: Record<string, string> = {
  belts: '#8B6914',
  inserters: '#4a7a2a',
  machines: '#4a4a8a',
  fluids: '#1a6a8a',
  power: '#8a6a1a',
  logistics: '#6a2a8a',
  mining: '#5a3a1a',
  combat: '#8a2a2a',
  trains: '#2a5a2a',
  space: '#1a3a6a',
  other: '#4a4a4a',
};

interface FallbackProps {
  def: EntityDefinition;
  rotation: number;
  w: number;
  h: number;
}

function EntityFallback({ def, rotation, w, h }: FallbackProps) {
  const bg = CATEGORY_COLORS[def.category] ?? '#333';
  const arrow = ROTATION_ARROWS[rotation] ?? '';
  const tileSize = Math.min(w, h) * CELL_SIZE;
  const isSmall = tileSize <= CELL_SIZE; // 1×1 tile

  return (
    <div
      style={{
        width: w * CELL_SIZE,
        height: h * CELL_SIZE,
        background: bg,
        border: '1px solid rgba(255,255,255,0.2)',
        borderRadius: 3,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 2,
        overflow: 'hidden',
      }}
    >
      {def.rotatable && (
        <div style={{ fontSize: Math.min(tileSize * 0.42, 28), lineHeight: 1, flexShrink: 0 }}>
          {arrow}
        </div>
      )}
      {/* Only show name on tiles larger than 1×1 */}
      {!isSmall && (
        <div
          style={{
            fontSize: Math.min(11, tileSize * 0.15),
            textAlign: 'center',
            color: 'rgba(255,255,255,0.85)',
            lineHeight: 1.2,
            overflow: 'hidden',
            maxWidth: '100%',
            wordBreak: 'break-word',
            marginTop: 2,
          }}
        >
          {def.name}
        </div>
      )}
    </div>
  );
}

// ─── Placed Entity View ──────────────────────────────────────────────────────

interface PlacedEntityViewProps {
  entity: PlacedEntity;
  isSelected: boolean;
  connections: Set<string>;
  undergroundInfo: { partnerId: string | null; valid: boolean; distance: number } | null;
}

function PlacedEntityView({ entity, isSelected, connections, undergroundInfo }: PlacedEntityViewProps) {
  const def = ENTITIES_MAP[entity.entityTypeId];
  if (!def) return null;

  const { w, h } = getEffectiveSize(def, entity.rotation);
  const beltColor = def.tier ? BELT_TIER_COLORS[def.tier] : null;

  // Show input/output badge for underground entities
  const ugBadge = def.isUnderground ? (entity.isUndergroundInput !== false ? '▶' : '◀') : null;

  const isInvalidUg =
    def.isUnderground && undergroundInfo && !undergroundInfo.valid && undergroundInfo.partnerId !== null;

  return (
    <div
      style={{
        position: 'absolute',
        left: entity.x * CELL_SIZE,
        top: entity.y * CELL_SIZE,
        width: w * CELL_SIZE,
        height: h * CELL_SIZE,
        zIndex: isSelected ? 50 : 1,
        pointerEvents: 'none',
      }}
    >
      {/* Border / selection */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          border: isSelected
            ? '2px solid #4e8ee8'
            : isInvalidUg
              ? '2px solid #e84e4e'
              : '1px solid rgba(255,255,255,0.12)',
          borderRadius: 3,
          boxShadow: isSelected ? '0 0 8px rgba(78,142,232,0.4)' : 'none',
          zIndex: 10,
          pointerEvents: 'none',
        }}
      />

      {/* Entity image */}
      <EntityImage def={def} rotation={entity.rotation} w={w} h={h} />

      {/* Belt direction arrow overlay */}
      {def.isBelt && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: CELL_SIZE * 0.5,
            color: beltColor ?? '#fff',
            textShadow: '0 0 4px rgba(0,0,0,0.8)',
            pointerEvents: 'none',
            zIndex: 20,
            opacity: 0.7,
          }}
        >
          {ROTATION_ARROWS[entity.rotation]}
        </div>
      )}

      {/* Underground input/output badge */}
      {ugBadge && (
        <div
          style={{
            position: 'absolute',
            top: 2,
            right: 2,
            background: entity.isUndergroundInput !== false ? '#1a6a1a' : '#6a1a1a',
            border: `1px solid ${entity.isUndergroundInput !== false ? '#4ee84e' : '#e84e4e'}`,
            borderRadius: 3,
            fontSize: 10,
            padding: '1px 3px',
            color: entity.isUndergroundInput !== false ? '#4ee84e' : '#e84e4e',
            zIndex: 30,
          }}
        >
          {ugBadge}
        </div>
      )}

      {/* Connection indicators (belt/pipe dots) */}
      {Array.from(connections).map((side) => {
        const sideStyles: Record<string, React.CSSProperties> = {
          north: { top: -3, left: '50%', transform: 'translateX(-50%)', width: 6, height: 6 },
          south: { bottom: -3, left: '50%', transform: 'translateX(-50%)', width: 6, height: 6 },
          west: { left: -3, top: '50%', transform: 'translateY(-50%)', width: 6, height: 6 },
          east: { right: -3, top: '50%', transform: 'translateY(-50%)', width: 6, height: 6 },
        };
        return (
          <div
            key={side}
            style={{
              position: 'absolute',
              background: beltColor ?? '#4e8ee8',
              borderRadius: '50%',
              zIndex: 25,
              ...sideStyles[side],
            }}
          />
        );
      })}
    </div>
  );
}
