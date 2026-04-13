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
  onEntitySearchToggle: () => void;
  entitySearchOpen: boolean;
  onDesignsToggle: () => void;
  onBlueprintsToggle: () => void;
  totalEntities: number;
  surfaceType: SurfaceType;
  onSurfaceTypeChange: (surface: SurfaceType) => void;
  activeDesignName: string | null;
}

const ROTATION_LABELS = ['↑N', '→E', '↓S', '←W'];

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
  onEntitySearchToggle,
  entitySearchOpen,
  onDesignsToggle,
  onBlueprintsToggle,
  totalEntities,
  surfaceType,
  onSurfaceTypeChange,
  activeDesignName,
}: Props) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        background: '#1e2028',
        borderBottom: '1px solid #2e3040',
        flexShrink: 0,
      }}
    >
      {/* Row 1: Primary actions */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 3,
          padding: '3px 6px',
          flexWrap: 'nowrap',
          minHeight: 34,
          overflowX: 'auto',
        }}
      >
        {/* Logo */}
        <span style={{ fontSize: 12, fontWeight: 700, color: '#f4a015', whiteSpace: 'nowrap', marginRight: 2 }}>
          🏭
        </span>

        <Divider />

        {/* Mode buttons */}
        <ToolButton active={mode === 'place'} title="Place (P)" onClick={() => onModeChange('place')}>🖊</ToolButton>
        <ToolButton active={mode === 'select'} title="Select (S)" onClick={() => onModeChange('select')}>⬚</ToolButton>
        <ToolButton active={mode === 'erase'} title="Erase (E)" onClick={() => onModeChange('erase')}>🗑</ToolButton>

        <Divider />

        {/* Rotation & underground */}
        <ToolButton title={`Rotate (R)`} onClick={onRotate}>🔄{ROTATION_LABELS[rotation]}</ToolButton>
        {hasSelectedUg && (
          <ToolButton active={isUndergroundInput} title="Toggle underground" onClick={onToggleUnderground}>
            {isUndergroundInput ? '▶In' : '◀Out'}
          </ToolButton>
        )}

        <Divider />

        {/* Entity search button */}
        <ToolButton active={entitySearchOpen} title="Search entities" onClick={onEntitySearchToggle}>🔍</ToolButton>

        {/* Designs & Blueprints */}
        <ToolButton title="Designs" onClick={onDesignsToggle}>💾</ToolButton>
        <ToolButton title="Blueprint library" onClick={onBlueprintsToggle}>📐</ToolButton>

        <Divider />

        {/* Surface selector - compact */}
        <SurfaceSelector surfaceType={surfaceType} onChange={onSurfaceTypeChange} />

        {/* Right side info */}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 4, alignItems: 'center', flexShrink: 0 }}>
          {activeDesignName && (
            <span style={{ fontSize: 10, color: '#7ab4f8', background: '#1a3a5a', padding: '1px 6px', borderRadius: 3, whiteSpace: 'nowrap', maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {activeDesignName}
            </span>
          )}
          {selectedEntityName && (
            <span style={{ fontSize: 10, color: '#f4a015', background: '#2a2d38', padding: '1px 6px', borderRadius: 3, whiteSpace: 'nowrap', maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis' }}>
              ✓{selectedEntityName}
            </span>
          )}
          <span style={{ fontSize: 10, color: '#555', whiteSpace: 'nowrap' }}>
            {totalEntities}
          </span>
        </div>
      </div>

      {/* Row 2: Selection actions (only visible when relevant) */}
      {(hasSelection || hasClipboard) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 3,
            padding: '2px 6px 3px',
            borderTop: '1px solid #2e3040',
            flexWrap: 'nowrap',
            minHeight: 30,
            overflowX: 'auto',
          }}
        >
          <ToolButton title="Copy (Ctrl+C)" disabled={!hasSelection} onClick={() => dispatch({ type: 'COPY' })}>📋Copy</ToolButton>
          <ToolButton title="Paste" disabled={!hasClipboard} onClick={() => dispatch({ type: 'PASTE', x: 48, y: 48 })}>📄Paste</ToolButton>
          <ToolButton title="Rotate selection" disabled={!hasSelection} onClick={() => dispatch({ type: 'ROTATE_SELECTION' })}>↺Rot</ToolButton>

          <Divider />

          <ToolButton title="← West" disabled={!hasSelection} onClick={() => dispatch({ type: 'MOVE_SELECTION', dx: -1, dy: 0 })}>←</ToolButton>
          <ToolButton title="↑ North" disabled={!hasSelection} onClick={() => dispatch({ type: 'MOVE_SELECTION', dx: 0, dy: -1 })}>↑</ToolButton>
          <ToolButton title="↓ South" disabled={!hasSelection} onClick={() => dispatch({ type: 'MOVE_SELECTION', dx: 0, dy: 1 })}>↓</ToolButton>
          <ToolButton title="→ East" disabled={!hasSelection} onClick={() => dispatch({ type: 'MOVE_SELECTION', dx: 1, dy: 0 })}>→</ToolButton>

          <Divider />

          <ToolButton title="Delete selection" disabled={!hasSelection} danger onClick={() => dispatch({ type: 'DELETE_SELECTION' })}>🗑Del</ToolButton>
          <ToolButton
            title="Clear all"
            danger
            onClick={() => { if (window.confirm('Clear all entities?')) dispatch({ type: 'CLEAR_ALL' }); }}
          >
            ✕Clear
          </ToolButton>
        </div>
      )}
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
        gap: 2,
        padding: '2px 6px',
        borderRadius: 4,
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
        fontSize: 11,
        whiteSpace: 'nowrap',
        cursor: disabled ? 'default' : 'pointer',
        transition: 'background 0.1s',
        opacity: disabled ? 0.5 : 1,
        flexShrink: 0,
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
        height: 18,
        background: '#2e3040',
        margin: '0 1px',
        flexShrink: 0,
      }}
    />
  );
}

// ─── Surface Type Selector (compact) ─────────────────────────────────────────

const SURFACE_OPTIONS: { value: SurfaceType; emoji: string }[] = [
  { value: 'nauvis', emoji: '🌿' },
  { value: 'vulcanus', emoji: '🌋' },
  { value: 'space-platform', emoji: '🛰️' },
  { value: 'space', emoji: '✨' },
];

interface SurfaceSelectorProps {
  surfaceType: SurfaceType;
  onChange: (surface: SurfaceType) => void;
}

function SurfaceSelector({ surfaceType, onChange }: SurfaceSelectorProps) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
      {SURFACE_OPTIONS.map((opt) => (
        <ToolButton
          key={opt.value}
          title={opt.value}
          active={surfaceType === opt.value}
          onClick={() => onChange(opt.value)}
        >
          {opt.emoji}
        </ToolButton>
      ))}
    </div>
  );
}
