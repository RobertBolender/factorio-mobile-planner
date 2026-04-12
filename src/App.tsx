import { useState, useCallback, useEffect } from 'react';
import Grid from './components/Grid';
import Sidebar from './components/Sidebar';
import Toolbar from './components/Toolbar';
import { AppMode, Rotation, SurfaceType } from './types';
import { useGridState } from './hooks/useGridState';
import { ENTITIES_MAP } from './data/entities';

export default function App() {
  const { state, dispatch } = useGridState();
  const [selectedEntityTypeId, setSelectedEntityTypeId] = useState<string | null>(null);
  const [currentRotation, setCurrentRotation] = useState<Rotation>(0);
  const [isUndergroundInput, setIsUndergroundInput] = useState(true);
  const [mode, setMode] = useState<AppMode>('place');
  const [surfaceType, setSurfaceType] = useState<SurfaceType>('nauvis');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  // Mobile: detect narrow screen
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 640);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleRotate = useCallback(() => {
    setCurrentRotation((r) => ((r + 1) % 4) as Rotation);
  }, []);

  const handleSelectEntityType = useCallback((id: string) => {
    setSelectedEntityTypeId(id);
    setMode('place');
  }, []);

  // Keyboard shortcut: R to rotate, Escape to cancel, E to erase, S to select
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.key === 'r' || e.key === 'R') handleRotate();
      if (e.key === 'Escape') {
        setSelectedEntityTypeId(null);
        setMode('select');
      }
      if (e.key === 'e' || e.key === 'E') setMode('erase');
      if (e.key === 's' || e.key === 'S') setMode('select');
      if (e.key === 'p' || e.key === 'P') setMode('place');
      if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
        dispatch({ type: 'PASTE', x: 48, y: 48 });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleRotate, dispatch]);

  const selectedEntityDef = selectedEntityTypeId ? ENTITIES_MAP[selectedEntityTypeId] : null;
  const hasSelectedUg = selectedEntityDef?.isUnderground ?? false;
  const hasSelection = state.selectedIds.size > 0;
  const hasClipboard = (state.clipboard?.length ?? 0) > 0;
  const totalEntities = Object.keys(state.placedEntities).length;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
      }}
    >
      {/* Toolbar */}
      <Toolbar
        mode={mode}
        onModeChange={setMode}
        rotation={currentRotation}
        onRotate={handleRotate}
        isUndergroundInput={isUndergroundInput}
        onToggleUnderground={() => setIsUndergroundInput((v) => !v)}
        hasSelection={hasSelection}
        hasClipboard={hasClipboard}
        hasSelectedUg={hasSelectedUg}
        selectedEntityName={selectedEntityDef?.name ?? null}
        dispatch={dispatch}
        onSidebarToggle={() => setSidebarOpen((v) => !v)}
        sidebarOpen={sidebarOpen}
        totalEntities={totalEntities}
        surfaceType={surfaceType}
        onSurfaceTypeChange={setSurfaceType}
      />

      {/* Main area */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', flexDirection: isMobile ? 'column' : 'row' }}>
        {/* Desktop sidebar */}
        {!isMobile && (
          <Sidebar
            selectedEntityTypeId={selectedEntityTypeId}
            onSelectEntityType={handleSelectEntityType}
            isOpen={sidebarOpen}
          />
        )}

        {/* Blueprint Grid */}
        <Grid
          state={state}
          dispatch={dispatch}
          selectedEntityTypeId={selectedEntityTypeId}
          currentRotation={currentRotation}
          isUndergroundInput={isUndergroundInput}
          mode={mode}
          onModeChange={setMode}
          surfaceType={surfaceType}
        />

        {/* Mobile bottom entity panel */}
        {isMobile && sidebarOpen && (
          <div style={{ height: 240, flexShrink: 0, borderTop: '1px solid #2e3040', overflow: 'hidden', display: 'flex' }}>
            <Sidebar
              selectedEntityTypeId={selectedEntityTypeId}
              onSelectEntityType={handleSelectEntityType}
              isOpen={true}
            />
          </div>
        )}
      </div>
    </div>
  );
}
