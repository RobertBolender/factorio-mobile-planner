import { useState, useCallback, useEffect } from 'react';
import Grid from './components/Grid';
import Sidebar from './components/Sidebar';
import Toolbar from './components/Toolbar';
import DesignManager from './components/DesignManager';
import BlueprintLibrary from './components/BlueprintLibrary';
import { AppMode, Rotation, SurfaceType } from './types';
import { useGridState, useDesignManager, useBlueprintLibrary } from './hooks/useGridState';
import { ENTITIES_MAP } from './data/entities';

export default function App() {
  const { state, dispatch } = useGridState();
  const [selectedEntityTypeId, setSelectedEntityTypeId] = useState<string | null>(null);
  const [currentRotation, setCurrentRotation] = useState<Rotation>(0);
  const [isUndergroundInput, setIsUndergroundInput] = useState(true);
  const [mode, setMode] = useState<AppMode>('place');
  const [surfaceType, setSurfaceType] = useState<SurfaceType>('nauvis');

  // Modal states
  const [entitySearchOpen, setEntitySearchOpen] = useState(false);
  const [designsOpen, setDesignsOpen] = useState(false);
  const [blueprintsOpen, setBlueprintsOpen] = useState(false);

  // Design manager & blueprint library
  const designManager = useDesignManager(state, dispatch, surfaceType, setSurfaceType);
  const blueprintLibrary = useBlueprintLibrary(state, dispatch);

  const handleRotate = useCallback(() => {
    setCurrentRotation((r) => ((r + 1) % 4) as Rotation);
  }, []);

  const handleSelectEntityType = useCallback((id: string) => {
    setSelectedEntityTypeId(id);
    setMode('place');
    setEntitySearchOpen(false); // Close search after selecting
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.key === 'r' || e.key === 'R') handleRotate();
      if (e.key === 'Escape') {
        setSelectedEntityTypeId(null);
        setMode('select');
        setEntitySearchOpen(false);
        setDesignsOpen(false);
        setBlueprintsOpen(false);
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
        onEntitySearchToggle={() => setEntitySearchOpen((v) => !v)}
        entitySearchOpen={entitySearchOpen}
        onDesignsToggle={() => setDesignsOpen((v) => !v)}
        onBlueprintsToggle={() => setBlueprintsOpen((v) => !v)}
        totalEntities={totalEntities}
        surfaceType={surfaceType}
        onSurfaceTypeChange={setSurfaceType}
        activeDesignName={designManager.activeDesignName}
      />

      {/* Main area: Grid fills the space */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', position: 'relative' }}>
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

        {/* Entity search overlay */}
        {entitySearchOpen && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 100,
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'center',
              background: 'rgba(0,0,0,0.4)',
              paddingTop: 10,
            }}
            onClick={(e) => { if (e.target === e.currentTarget) setEntitySearchOpen(false); }}
          >
            <div
              style={{
                width: '92%',
                maxWidth: 360,
                maxHeight: '70vh',
                borderRadius: 10,
                overflow: 'hidden',
                border: '1px solid #3a3d48',
                boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <Sidebar
                selectedEntityTypeId={selectedEntityTypeId}
                onSelectEntityType={handleSelectEntityType}
                isOpen={true}
              />
            </div>
          </div>
        )}
      </div>

      {/* Design Manager Modal */}
      <DesignManager
        isOpen={designsOpen}
        onClose={() => setDesignsOpen(false)}
        designs={designManager.designs}
        activeDesignId={designManager.activeDesignId}
        onSave={designManager.saveCurrentDesign}
        onLoad={(id) => { designManager.loadDesign(id); setDesignsOpen(false); }}
        onNew={() => { designManager.newDesign(); setDesignsOpen(false); }}
        onDelete={designManager.deleteDesign}
        onRename={designManager.renameDesign}
      />

      {/* Blueprint Library Modal */}
      <BlueprintLibrary
        isOpen={blueprintsOpen}
        onClose={() => setBlueprintsOpen(false)}
        blueprints={blueprintLibrary.blueprints}
        hasSelection={hasSelection}
        onSaveSelection={blueprintLibrary.saveSelectionAsBlueprint}
        onPaste={blueprintLibrary.pasteBlueprint}
        onDelete={blueprintLibrary.deleteBlueprint}
        onRename={blueprintLibrary.renameBlueprint}
      />
    </div>
  );
}
