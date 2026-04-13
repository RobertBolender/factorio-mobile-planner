import React, { useState } from 'react';
import { SavedDesign } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  designs: SavedDesign[];
  activeDesignId: string | null;
  onSave: (name?: string) => void;
  onLoad: (designId: string) => void;
  onNew: () => void;
  onDelete: (designId: string) => void;
  onRename: (designId: string, newName: string) => void;
}

export default function DesignManager({
  isOpen,
  onClose,
  designs,
  activeDesignId,
  onSave,
  onLoad,
  onNew,
  onDelete,
  onRename,
}: Props) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  if (!isOpen) return null;

  const handleSave = () => {
    const name = newName.trim() || undefined;
    onSave(name);
    setNewName('');
  };

  const handleStartRename = (design: SavedDesign) => {
    setEditingId(design.id);
    setEditName(design.name);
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
          <span style={{ fontSize: 16 }}>💾</span>
          <span style={{ fontSize: 14, fontWeight: 700, color: '#f4a015', flex: 1 }}>Designs</span>
          <button onClick={onClose} aria-label="Close design manager" style={{ fontSize: 18, color: '#888', padding: '0 4px' }}>✕</button>
        </div>

        {/* Save / New row */}
        <div style={{ display: 'flex', gap: 6, padding: '10px 14px', borderBottom: '1px solid #2e3040', alignItems: 'center' }}>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={activeDesignId ? 'Rename & save...' : 'Design name...'}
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
          <PanelButton onClick={handleSave} color="#4e8ee8">
            💾 Save
          </PanelButton>
          <PanelButton onClick={onNew} color="#666">
            ✚ New
          </PanelButton>
        </div>

        {/* Design list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '6px 10px' }}>
          {designs.length === 0 && (
            <div style={{ padding: 20, textAlign: 'center', color: '#666', fontSize: 13 }}>
              No saved designs yet
            </div>
          )}
          {designs.map((design) => (
            <div
              key={design.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '7px 8px',
                borderRadius: 6,
                background: design.id === activeDesignId ? '#1a3a5a' : 'transparent',
                border: design.id === activeDesignId ? '1px solid #4e8ee8' : '1px solid transparent',
                marginBottom: 2,
              }}
            >
              {editingId === design.id ? (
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
                <div style={{ flex: 1, cursor: 'pointer', minWidth: 0 }} onClick={() => onLoad(design.id)}>
                  <div style={{ fontSize: 12, fontWeight: 500, color: design.id === activeDesignId ? '#7ab4f8' : '#e0e0e0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {design.name}
                  </div>
                  <div style={{ fontSize: 10, color: '#666' }}>
                    {Object.keys(design.placedEntities).length} entities · {new Date(design.updatedAt).toLocaleDateString()}
                  </div>
                </div>
              )}
              <button onClick={() => handleStartRename(design)} title="Rename" aria-label="Rename design" style={{ fontSize: 12, color: '#888', padding: '2px 4px' }}>✏️</button>
              <button
                onClick={() => { if (window.confirm(`Delete "${design.name}"?`)) onDelete(design.id); }}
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

function PanelButton({ children, onClick, color }: { children: React.ReactNode; onClick: () => void; color: string }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '5px 10px',
        borderRadius: 5,
        background: `${color}22`,
        border: `1px solid ${color}66`,
        color,
        fontSize: 12,
        fontWeight: 600,
        whiteSpace: 'nowrap',
        cursor: 'pointer',
      }}
    >
      {children}
    </button>
  );
}
