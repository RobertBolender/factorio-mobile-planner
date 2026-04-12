import React from 'react';
import { AppMode, GridAction, Rotation, SurfaceType } from '../types';

interface Props {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  rotation: Rotation;
  onRotate: () => void;
  isUndergroundInput: boolean;
  onToggleUnderground: () => void;
  hasSelection: boolean;
  hasClipboard: boolean;
  hasSelectedUg: boolean;
  selectedEntityName: string | null;
  dispatch: React.Dispatch<GridAction>;
  onSidebarToggle: () => void;
  sidebarOpen: boolean;
  totalEntities: number;
  surfaceType: SurfaceType;
  onSurfaceTypeChange: (surface: SurfaceType) => void;
}

const ROTATION_LABELS = ['↑ N', '→ E', '↓ S', '← W'];

export default function Toolbar({
  mode,
  onModeChange,
  rotation,
  onRotate,
  isUndergroundInput,
  onToggleUnderground,
  hasSelection,
  hasClipboard,
  hasSelectedUg,
  selectedEntityName,
  dispatch,
  onSidebarToggle,
  sidebarOpen,
  totalEntities,
  surfaceType,
  onSurfaceTypeChange,
}: Props) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        padding: '4px 8px',
        background: '#1e2028',
        borderBottom: '1px solid #2e3040',
        flexShrink: 0,
        flexWrap: 'wrap',
        minHeight: 42,
      }}
    >
      {/* Logo */}
      <div
        style={{
          fontSize: 14,
          fontWeight: 700,
          color: '#f4a015',
          marginRight: 4,
          whiteSpace: 'nowrap',
        }}
      >
        🏭 Factorio Planner
      </div>

      <Divider />

      {/* Sidebar toggle */}
      <ToolButton
        title={sidebarOpen ? 'Hide entity panel' : 'Show entity panel'}
        onClick={onSidebarToggle}
      >
        {sidebarOpen ? '◀' : '▶'}
      </ToolButton>

      <Divider />

      {/* Mode buttons */}
      <ToolButton
        active={mode === 'place'}
        title="Place mode (click to place selected entity)"
        onClick={() => onModeChange('place')}
      >
        🖊
      </ToolButton>
      <ToolButton
        active={mode === 'select'}
        title="Select mode (click or drag to select entities)"
        onClick={() => onModeChange('select')}
      >
        ⬚
      </ToolButton>
      <ToolButton
        active={mode === 'erase'}
        title="Erase mode (click to remove entities)"
        onClick={() => onModeChange('erase')}
      >
        🗑
      </ToolButton>

      <Divider />

      {/* Rotation */}
      <ToolButton
        title={`Rotate (current: ${ROTATION_LABELS[rotation]})`}
        onClick={onRotate}
      >
        🔄 {ROTATION_LABELS[rotation]}
      </ToolButton>

      {/* Underground type toggle */}
      {hasSelectedUg && (
        <ToolButton
          active={isUndergroundInput}
          title="Toggle underground input/output"
          onClick={onToggleUnderground}
        >
          {isUndergroundInput ? '▶ In' : '◀ Out'}
        </ToolButton>
      )}

      <Divider />

      {/* Selection actions */}
      <ToolButton
        title="Copy selection (Ctrl+C)"
        disabled={!hasSelection}
        onClick={() => dispatch({ type: 'COPY' })}
      >
        📋 Copy
      </ToolButton>
      <ToolButton
        title="Paste clipboard at center"
        disabled={!hasClipboard}
        onClick={() => dispatch({ type: 'PASTE', x: 48, y: 48 })}
      >
        📄 Paste
      </ToolButton>
      <ToolButton
        title="Rotate selected entities"
        disabled={!hasSelection}
        onClick={() => dispatch({ type: 'ROTATE_SELECTION' })}
      >
        ↺ Rot
      </ToolButton>
      <ToolButton
        title="Move selection: ← West"
        disabled={!hasSelection}
        onClick={() => dispatch({ type: 'MOVE_SELECTION', dx: -1, dy: 0 })}
      >
        ←
      </ToolButton>
      <ToolButton
        title="Move selection: ↑ North"
        disabled={!hasSelection}
        onClick={() => dispatch({ type: 'MOVE_SELECTION', dx: 0, dy: -1 })}
      >
        ↑
      </ToolButton>
      <ToolButton
        title="Move selection: ↓ South"
        disabled={!hasSelection}
        onClick={() => dispatch({ type: 'MOVE_SELECTION', dx: 0, dy: 1 })}
      >
        ↓
      </ToolButton>
      <ToolButton
        title="Move selection: → East"
        disabled={!hasSelection}
        onClick={() => dispatch({ type: 'MOVE_SELECTION', dx: 1, dy: 0 })}
      >
        →
      </ToolButton>
      <ToolButton
        title="Delete selected entities (Del)"
        disabled={!hasSelection}
        onClick={() => dispatch({ type: 'DELETE_SELECTION' })}
        danger
      >
        🗑 Del
      </ToolButton>

      <Divider />

      <ToolButton
        title="Clear all entities"
        danger
        onClick={() => {
          if (window.confirm('Clear all entities?')) {
            dispatch({ type: 'CLEAR_ALL' });
          }
        }}
      >
        ✕ Clear
      </ToolButton>

      <Divider />

      {/* Surface type selector */}
      <SurfaceSelector surfaceType={surfaceType} onChange={onSurfaceTypeChange} />

      {/* Entity count & selected entity display */}
      <div
        style={{
          marginLeft: 'auto',
          display: 'flex',
          gap: 8,
          alignItems: 'center',
          flexShrink: 0,
        }}
      >
        {selectedEntityName && (
          <span
            style={{
              fontSize: 12,
              color: '#f4a015',
              background: '#2a2d38',
              padding: '2px 8px',
              borderRadius: 4,
              whiteSpace: 'nowrap',
            }}
          >
            ✓ {selectedEntityName}
          </span>
        )}
        <span style={{ fontSize: 11, color: '#555', whiteSpace: 'nowrap' }}>
          {totalEntities} {totalEntities === 1 ? 'entity' : 'entities'}
        </span>
      </div>
    </div>
  );
}

// ─── ToolButton ──────────────────────────────────────────────────────────────

interface ToolButtonProps {
  children: React.ReactNode;
  onClick?: () => void;
  title?: string;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
}

function ToolButton({ children, onClick, title, active, disabled, danger }: ToolButtonProps) {
  return (
    <button
      onClick={onClick}
      title={title}
      disabled={disabled}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 3,
        padding: '3px 8px',
        borderRadius: 5,
        background: active
          ? '#2a4a7a'
          : danger
            ? 'rgba(180,40,40,0.2)'
            : '#2a2d38',
        color: active
          ? '#7ab4f8'
          : danger
            ? '#e87070'
            : disabled
              ? '#444'
              : '#ccc',
        border: active ? '1px solid #4e8ee8' : danger ? '1px solid rgba(180,40,40,0.4)' : '1px solid #3a3d48',
        fontSize: 12,
        whiteSpace: 'nowrap',
        cursor: disabled ? 'default' : 'pointer',
        transition: 'background 0.1s',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {children}
    </button>
  );
}

function Divider() {
  return (
    <div
      style={{
        width: 1,
        height: 20,
        background: '#2e3040',
        margin: '0 2px',
        flexShrink: 0,
      }}
    />
  );
}

// ─── Surface Type Selector ───────────────────────────────────────────────────

const SURFACE_OPTIONS: { value: SurfaceType; label: string; emoji: string }[] = [
  { value: 'nauvis', label: 'Nauvis', emoji: '🌿' },
  { value: 'vulcanus', label: 'Vulcanus', emoji: '🌋' },
  { value: 'space-platform', label: 'Platform', emoji: '🛰️' },
  { value: 'space', label: 'Space', emoji: '✨' },
];

interface SurfaceSelectorProps {
  surfaceType: SurfaceType;
  onChange: (surface: SurfaceType) => void;
}

function SurfaceSelector({ surfaceType, onChange }: SurfaceSelectorProps) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
      <span style={{ fontSize: 11, color: '#888', whiteSpace: 'nowrap' }}>🗺️</span>
      {SURFACE_OPTIONS.map((opt) => (
        <ToolButton
          key={opt.value}
          title={`${opt.label} ground cover`}
          active={surfaceType === opt.value}
          onClick={() => onChange(opt.value)}
        >
          {opt.emoji}
        </ToolButton>
      ))}
    </div>
  );
}
