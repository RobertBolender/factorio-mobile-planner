import { useState, useMemo } from 'react';
import { EntityDefinition, EntityCategory } from '../types';
import { ENTITIES, ENTITIES_MAP, CATEGORIES, getWikiImageUrl } from '../data/entities';

interface Props {
  selectedEntityTypeId: string | null;
  onSelectEntityType: (id: string) => void;
  isOpen: boolean;
}

export default function Sidebar({ selectedEntityTypeId, onSelectEntityType, isOpen }: Props) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<EntityCategory | 'all'>('all');
  const [hoveredEntityId, setHoveredEntityId] = useState<string | null>(null);

  const filteredEntities = useMemo(() => {
    let list = ENTITIES;
    if (activeCategory !== 'all') {
      list = list.filter((e) => e.category === activeCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (e) => e.name.toLowerCase().includes(q) || e.category.toLowerCase().includes(q)
      );
    }
    return list;
  }, [searchQuery, activeCategory]);

  const hoveredEntity = hoveredEntityId ? ENTITIES_MAP[hoveredEntityId] : null;

  if (!isOpen) return null;

  return (
    <div
      style={{
        width: 260,
        minWidth: 220,
        background: '#1e2028',
        borderRight: '1px solid #2e3040',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        overflow: 'hidden',
      }}
    >
      {/* Search */}
      <div
        style={{
          padding: '10px 8px 6px',
          borderBottom: '1px solid #2e3040',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            background: '#2a2d38',
            borderRadius: 6,
            padding: '4px 8px',
            gap: 6,
          }}
        >
          <span style={{ fontSize: 14, opacity: 0.5 }}>🔍</span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search entities..."
            style={{
              flex: 1,
              background: 'none',
              border: 'none',
              color: '#e0e0e0',
              fontSize: 13,
            }}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              style={{ opacity: 0.5, fontSize: 16, lineHeight: 1 }}
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* Category tabs */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 2,
          padding: '6px 8px',
          borderBottom: '1px solid #2e3040',
        }}
      >
        <CategoryTab
          label="All"
          emoji="🗂"
          active={activeCategory === 'all'}
          onClick={() => setActiveCategory('all')}
        />
        {CATEGORIES.map((cat) => (
          <CategoryTab
            key={cat.id}
            label={cat.label}
            emoji={cat.emoji}
            active={activeCategory === cat.id}
            onClick={() => setActiveCategory(cat.id)}
          />
        ))}
      </div>

      {/* Entity list */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '4px 6px',
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
        }}
      >
        {filteredEntities.length === 0 && (
          <div style={{ padding: 16, textAlign: 'center', color: '#666', fontSize: 13 }}>
            No entities found
          </div>
        )}
        {filteredEntities.map((entity) => (
          <EntityRow
            key={entity.id}
            entity={entity}
            isSelected={selectedEntityTypeId === entity.id}
            isHovered={hoveredEntityId === entity.id}
            onSelect={() => onSelectEntityType(entity.id)}
            onHover={() => setHoveredEntityId(entity.id)}
            onUnhover={() => setHoveredEntityId(null)}
          />
        ))}
      </div>

      {/* Hover tooltip / entity details */}
      {hoveredEntity && (
        <EntityDetails entity={hoveredEntity} />
      )}
    </div>
  );
}

// ─── Category Tab ─────────────────────────────────────────────────────────────

interface CategoryTabProps {
  label: string;
  emoji: string;
  active: boolean;
  onClick: () => void;
}

function CategoryTab({ label, emoji, active, onClick }: CategoryTabProps) {
  return (
    <button
      onClick={onClick}
      title={label}
      style={{
        background: active ? '#f4a015' : '#2a2d38',
        color: active ? '#1a1a1e' : '#aaa',
        borderRadius: 4,
        padding: '3px 7px',
        fontSize: 11,
        fontWeight: active ? 700 : 400,
        transition: 'background 0.1s',
        display: 'flex',
        alignItems: 'center',
        gap: 3,
      }}
    >
      <span>{emoji}</span>
    </button>
  );
}

// ─── Entity Row ──────────────────────────────────────────────────────────────

interface EntityRowProps {
  entity: EntityDefinition;
  isSelected: boolean;
  isHovered: boolean;
  onSelect: () => void;
  onHover: () => void;
  onUnhover: () => void;
}

function EntityRow({ entity, isSelected, isHovered, onSelect, onHover, onUnhover }: EntityRowProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <button
      onClick={onSelect}
      onMouseEnter={onHover}
      onMouseLeave={onUnhover}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '5px 8px',
        borderRadius: 6,
        background: isSelected ? '#1a3a5a' : isHovered ? '#2a2d38' : 'transparent',
        border: isSelected ? '1px solid #4e8ee8' : '1px solid transparent',
        cursor: 'pointer',
        textAlign: 'left',
        width: '100%',
        transition: 'background 0.1s',
      }}
    >
      {/* Entity icon */}
      <div
        style={{
          width: 36,
          height: 36,
          flexShrink: 0,
          borderRadius: 4,
          overflow: 'hidden',
          background: '#2a2d38',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
        }}
      >
        {imgError ? (
          <span style={{ fontSize: 20 }}>
            {getCategoryEmoji(entity.category)}
          </span>
        ) : (
          <img
            src={getWikiImageUrl(entity.wikiImageName)}
            alt={entity.name}
            onError={() => setImgError(true)}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              imageRendering: 'pixelated',
            }}
          />
        )}
      </div>

      {/* Name and size */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 12,
            fontWeight: 500,
            color: isSelected ? '#7ab4f8' : '#e0e0e0',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {entity.name}
        </div>
        <div style={{ fontSize: 10, color: '#666', marginTop: 1 }}>
          {entity.width}×{entity.height}
          {entity.rotatable ? ' · rotatable' : ''}
          {entity.isUnderground ? ` · max ${entity.undergroundMaxDistance}t` : ''}
        </div>
      </div>

      {/* Tier indicator for belts */}
      {entity.tier && (
        <div
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            background: entity.tier === 1 ? '#e8c84e' : entity.tier === 2 ? '#e84e4e' : entity.tier === 3 ? '#4e8ee8' : '#4ee84e',
            flexShrink: 0,
          }}
        />
      )}
    </button>
  );
}

// ─── Entity Details Panel ────────────────────────────────────────────────────

function EntityDetails({ entity }: { entity: EntityDefinition }) {
  return (
    <div
      style={{
        padding: '8px 10px',
        borderTop: '1px solid #2e3040',
        background: '#191c24',
        maxHeight: 140,
        overflow: 'hidden',
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 700, color: '#f4a015', marginBottom: 4 }}>
        {entity.name}
      </div>
      <div style={{ fontSize: 11, color: '#888', marginBottom: 4 }}>
        Size: {entity.width}×{entity.height}
        {entity.rotatable ? ' · Rotatable' : ''}
        {entity.connectsToFluid ? ' · Fluid' : ''}
        {entity.isUnderground ? ` · Underground (max ${entity.undergroundMaxDistance} tiles)` : ''}
      </div>
      {entity.stats && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {Object.entries(entity.stats).map(([k, v]) => (
            <div key={k} style={{ display: 'flex', gap: 4, fontSize: 10 }}>
              <span style={{ color: '#666', minWidth: 60 }}>{k}:</span>
              <span style={{ color: '#ccc' }}>{v}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function getCategoryEmoji(category: EntityCategory): string {
  const map: Record<EntityCategory, string> = {
    belts: '➡️',
    inserters: '🦾',
    machines: '⚙️',
    fluids: '💧',
    power: '⚡',
    logistics: '📦',
    mining: '⛏️',
    combat: '🔫',
    trains: '🚂',
    space: '🚀',
    other: '❓',
  };
  return map[category] ?? '❓';
}
