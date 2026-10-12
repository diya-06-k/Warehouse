import React, { useState } from 'react';
import { Palette, ChevronDown, ChevronUp } from 'lucide-react';
import { COMPONENT_PALETTE } from '../utils/colors';
import type { ComponentType } from '../types/warehouse';

const LEGEND_ITEMS: ComponentType[] = [
  'aisle',
  'rack',
  'bay',
  'storage_location',
  'loading_dock',
  'storage_area',
  'order_picking_area',
  'packing_area',
  'shipping_area',
];

export const ColorLegend: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className={`color-legend-container ${isOpen ? 'is-open' : ''}`}>
      <button
        type="button"
        className="color-legend-toggle"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-controls="color-legend-menu"
        title="Toggle component colour legend"
      >
        <Palette size={14} className="legend-icon" aria-hidden="true" />
        <span className="legend-toggle-label">Colours</span>
        {isOpen ? (
          <ChevronDown size={14} aria-hidden="true" />
        ) : (
          <ChevronUp size={14} aria-hidden="true" />
        )}
      </button>

      {isOpen && (
        <div id="color-legend-menu" className="color-legend-content" role="region" aria-label="Component colour guide">
          <div className="color-legend-header">
            <span className="color-legend-title">Warehouse Elements</span>
          </div>
          <ul className="color-legend-list">
            {LEGEND_ITEMS.map((type) => {
              const pal = COMPONENT_PALETTE[type];
              return (
                <li key={type} className="color-legend-item">
                  <span
                    className="color-legend-swatch"
                    style={{
                      backgroundColor: pal.fill,
                      borderColor: pal.stroke,
                    }}
                    aria-hidden="true"
                  />
                  <span className="color-legend-name">{pal.label}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};
