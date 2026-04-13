import { useState } from 'react';
import { BlueprintEntry } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  blueprints: BlueprintEntry[];
  hasSelection: boolean;
  onSaveSelection: (name: string) => void;
  onPaste: (blueprintId: string) => void;
  onDelete: (blueprintId: string) => void;
  onRename: (blueprintId: string, newName: string) => void;
}

export default function BlueprintLibrary({
  isOpen,
  onClose,
  blueprints,
  hasSelection,
  onSaveSelection,
  onPaste,
  onDelete,
  onRename,
}: Props) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  if (!isOpen) return null;

  const handleSave = () => {
    const name = newName.trim();
    if (!name) return;
    onSaveSelection(name);
    setNewName('');
  };

  const handleStartRename = (bp: BlueprintEntry) => {
    setEditingId(bp.id);
    setEditName(bp.name);
  };

  const handleFinishRename = () => {
    if (editingId && editName.trim()) {
      onRename(editingId, editName.trim());
    }
    setEditingId(null);
    setEditName('');
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.6)',
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        style={{
          background: '#1e2028',
          borderRadius: 10,
          border: '1px solid #3a3d48',
          width: '90%',
          maxWidth: 400,
          maxHeight: '80vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', padding: '12px 14px', borderBottom: '1px solid #2e3040', gap: 8 }}>
          <span style={{ fontSize: 16 }}>📐</span>
          <span style={{ fontSize: 14, fontWeight: 700, color: '#f4a015', flex: 1 }}>Blueprint Library</span>
          <button onClick={onClose} aria-label="Close blueprint library" style={{ fontSize: 18, color: '#888', padding: '0 4px' }}>✕</button>
        </div>

        {/* Save selection row */}
        <div style={{ display: 'flex', gap: 6, padding: '10px 14px', borderBottom: '1px solid #2e3040', alignItems: 'center' }}>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Blueprint name..."
            style={{
              flex: 1,
              background: '#2a2d38',
              border: '1px solid #3a3d48',
              borderRadius: 5,
              padding: '5px 8px',
              color: '#e0e0e0',
              fontSize: 12,
            }}
            onKeyDown={(e) => { if (e.key === 'Enter') handleSave(); }}
          />
          <button
            onClick={handleSave}
            disabled={!hasSelection || !newName.trim()}
            style={{
              padding: '5px 10px',
              borderRadius: 5,
              background: hasSelection && newName.trim() ? '#4e8ee822' : '#33333344',
              border: `1px solid ${hasSelection && newName.trim() ? '#4e8ee866' : '#44444466'}`,
              color: hasSelection && newName.trim() ? '#4e8ee8' : '#555',
              fontSize: 12,
              fontWeight: 600,
              whiteSpace: 'nowrap',
              cursor: hasSelection && newName.trim() ? 'pointer' : 'default',
              opacity: hasSelection ? 1 : 0.6,
            }}
          >
            📋 Save Selection
          </button>
        </div>
        {!hasSelection && (
          <div style={{ padding: '4px 14px', fontSize: 10, color: '#888' }}>
            Select entities on the grid first, then save as a blueprint
          </div>
        )}

        {/* Blueprint list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '6px 10px' }}>
          {blueprints.length === 0 && (
            <div style={{ padding: 20, textAlign: 'center', color: '#666', fontSize: 13 }}>
              No blueprints saved yet
            </div>
          )}
          {blueprints.map((bp) => (
            <div
              key={bp.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '7px 8px',
                borderRadius: 6,
                background: 'transparent',
                border: '1px solid transparent',
                marginBottom: 2,
              }}
            >
              {editingId === bp.id ? (
                <input
                  autoFocus
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  onBlur={handleFinishRename}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleFinishRename(); if (e.key === 'Escape') { setEditingId(null); } }}
                  style={{
                    flex: 1,
                    background: '#2a2d38',
                    border: '1px solid #4e8ee8',
                    borderRadius: 4,
                    padding: '3px 6px',
                    color: '#e0e0e0',
                    fontSize: 12,
                  }}
                />
              ) : (
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 500, color: '#e0e0e0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {bp.name}
                  </div>
                  <div style={{ fontSize: 10, color: '#666' }}>
                    {bp.entities.length} entities · {new Date(bp.createdAt).toLocaleDateString()}
                  </div>
                </div>
              )}
              <button
                onClick={() => { onPaste(bp.id); onClose(); }}
                title="Paste into design"
                style={{
                  padding: '3px 8px',
                  borderRadius: 4,
                  background: '#4e8ee822',
                  border: '1px solid #4e8ee866',
                  color: '#4e8ee8',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                📋 Paste
              </button>
              <button onClick={() => handleStartRename(bp)} title="Rename" aria-label="Rename blueprint" style={{ fontSize: 12, color: '#888', padding: '2px 4px' }}>✏️</button>
              <button
                onClick={() => { if (window.confirm(`Delete "${bp.name}"?`)) onDelete(bp.id); }}
                title="Delete"
                style={{ fontSize: 12, color: '#e87070', padding: '2px 4px' }}
              >
                🗑
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
