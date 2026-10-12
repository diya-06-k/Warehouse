import React from 'react';
import {
  Columns,
  Boxes,
  LayoutGrid,
  MapPin,
  Truck,
  Archive,
  ClipboardList,
  Package,
  Send,
  MousePointer,
  Move,
  Trash2,
  Hand,
  Route,
  Split,
} from 'lucide-react';
import { useWarehouseStore } from '../store/warehouseStore';
import { COMPONENT_PALETTE } from '../utils/colors';

export const Sidebar: React.FC = () => {
  const addComponent = useWarehouseStore((state) => state.addComponent);
  const activeTool = useWarehouseStore((state) => state.activeTool);
  const setActiveTool = useWarehouseStore((state) => state.setActiveTool);

  return (
    <aside className="app-sidebar" aria-label="Warehouse components, areas, and tools">
      {/* Warehouse Components Section */}
      <section className="sidebar-section">
        <h2 className="sidebar-section-title">Warehouse Components</h2>
        <div className="component-list">
          <button
            type="button"
            className="tool-item"
            title="Add Aisle"
            onClick={() => addComponent('aisle')}
          >
            <span
              className="sidebar-color-swatch"
              style={{
                backgroundColor: COMPONENT_PALETTE.aisle.fill,
                borderColor: COMPONENT_PALETTE.aisle.stroke,
              }}
              aria-hidden="true"
            />
            <Columns className="tool-icon" size={17} aria-hidden="true" />
            <span className="tool-label">Aisle</span>
          </button>

          <button
            type="button"
            className="tool-item"
            title="Add Rack"
            onClick={() => addComponent('rack')}
          >
            <span
              className="sidebar-color-swatch"
              style={{
                backgroundColor: COMPONENT_PALETTE.rack.fill,
                borderColor: COMPONENT_PALETTE.rack.stroke,
              }}
              aria-hidden="true"
            />
            <Boxes className="tool-icon" size={17} aria-hidden="true" />
            <span className="tool-label">Rack</span>
          </button>

          <button
            type="button"
            className="tool-item"
            title="Add Bay"
            onClick={() => addComponent('bay')}
          >
            <span
              className="sidebar-color-swatch"
              style={{
                backgroundColor: COMPONENT_PALETTE.bay.fill,
                borderColor: COMPONENT_PALETTE.bay.stroke,
              }}
              aria-hidden="true"
            />
            <LayoutGrid className="tool-icon" size={17} aria-hidden="true" />
            <span className="tool-label">Bay</span>
          </button>

          <button
            type="button"
            className="tool-item"
            title="Add Storage Location"
            onClick={() => addComponent('storage_location')}
          >
            <span
              className="sidebar-color-swatch"
              style={{
                backgroundColor: COMPONENT_PALETTE.storage_location.fill,
                borderColor: COMPONENT_PALETTE.storage_location.stroke,
              }}
              aria-hidden="true"
            />
            <MapPin className="tool-icon" size={17} aria-hidden="true" />
            <span className="tool-label">Storage Location</span>
          </button>
        </div>
      </section>

      {/* Warehouse Areas Section */}
      <section className="sidebar-section">
        <h2 className="sidebar-section-title">Warehouse Areas</h2>
        <div className="component-list">
          <button
            type="button"
            className="tool-item"
            title="Add Loading / Unloading Dock"
            onClick={() => addComponent('loading_dock')}
          >
            <span
              className="sidebar-color-swatch"
              style={{
                backgroundColor: COMPONENT_PALETTE.loading_dock.fill,
                borderColor: COMPONENT_PALETTE.loading_dock.stroke,
              }}
              aria-hidden="true"
            />
            <Truck className="tool-icon" size={17} aria-hidden="true" />
            <span className="tool-label">Loading / Unloading Dock</span>
          </button>

          <button
            type="button"
            className="tool-item"
            title="Add Storage Area"
            onClick={() => addComponent('storage_area')}
          >
            <span
              className="sidebar-color-swatch"
              style={{
                backgroundColor: COMPONENT_PALETTE.storage_area.fill,
                borderColor: COMPONENT_PALETTE.storage_area.stroke,
              }}
              aria-hidden="true"
            />
            <Archive className="tool-icon" size={17} aria-hidden="true" />
            <span className="tool-label">Storage Area</span>
          </button>

          <button
            type="button"
            className="tool-item"
            title="Add Order Picking Area"
            onClick={() => addComponent('order_picking_area')}
          >
            <span
              className="sidebar-color-swatch"
              style={{
                backgroundColor: COMPONENT_PALETTE.order_picking_area.fill,
                borderColor: COMPONENT_PALETTE.order_picking_area.stroke,
              }}
              aria-hidden="true"
            />
            <ClipboardList className="tool-icon" size={17} aria-hidden="true" />
            <span className="tool-label">Order Picking Area</span>
          </button>

          <button
            type="button"
            className="tool-item"
            title="Add Packing Area"
            onClick={() => addComponent('packing_area')}
          >
            <span
              className="sidebar-color-swatch"
              style={{
                backgroundColor: COMPONENT_PALETTE.packing_area.fill,
                borderColor: COMPONENT_PALETTE.packing_area.stroke,
              }}
              aria-hidden="true"
            />
            <Package className="tool-icon" size={17} aria-hidden="true" />
            <span className="tool-label">Packing Area</span>
          </button>

          <button
            type="button"
            className="tool-item"
            title="Add Shipping / Dispatch Area"
            onClick={() => addComponent('shipping_area')}
          >
            <span
              className="sidebar-color-swatch"
              style={{
                backgroundColor: COMPONENT_PALETTE.shipping_area.fill,
                borderColor: COMPONENT_PALETTE.shipping_area.stroke,
              }}
              aria-hidden="true"
            />
            <Send className="tool-icon" size={17} aria-hidden="true" />
            <span className="tool-label">Shipping / Dispatch Area</span>
          </button>
        </div>
      </section>

      {/* Layout Tools Section */}
      <section className="sidebar-section">
        <h2 className="sidebar-section-title">Layout Tools</h2>
        <div className="component-list">
          <button
            type="button"
            className={`tool-item ${activeTool === 'select' ? 'is-active' : ''}`}
            title="Select tool"
            onClick={() => setActiveTool('select')}
          >
            <MousePointer className="tool-icon" size={18} aria-hidden="true" />
            <span className="tool-label">Select</span>
          </button>

          <button
            type="button"
            className={`tool-item ${activeTool === 'move' ? 'is-active' : ''}`}
            title="Move tool"
            onClick={() => setActiveTool('move')}
          >
            <Move className="tool-icon" size={18} aria-hidden="true" />
            <span className="tool-label">Move</span>
          </button>

          <button
            type="button"
            className={`tool-item ${activeTool === 'path' ? 'is-active' : ''}`}
            title="Path / Connect tool (draw routes between components)"
            onClick={() => setActiveTool('path')}
          >
            <Route className="tool-icon" size={18} aria-hidden="true" />
            <span className="tool-label">Path / Route</span>
          </button>

          <button
            type="button"
            className={`tool-item ${activeTool === 'divider' ? 'is-active' : ''}`}
            title="Divider Line tool (draw manual dotted divider lines to separate spaces)"
            onClick={() => setActiveTool('divider')}
          >
            <Split className="tool-icon" size={18} aria-hidden="true" />
            <span className="tool-label">Divider Line</span>
          </button>

          <button
            type="button"
            className={`tool-item ${activeTool === 'pan' ? 'is-active' : ''}`}
            title="Pan tool (drag canvas to navigate)"
            onClick={() => setActiveTool('pan')}
          >
            <Hand className="tool-icon" size={18} aria-hidden="true" />
            <span className="tool-label">Pan</span>
          </button>

          <button
            type="button"
            className={`tool-item tool-item-danger ${activeTool === 'delete' ? 'is-active' : ''}`}
            title="Delete tool"
            onClick={() => setActiveTool('delete')}
          >
            <Trash2 className="tool-icon" size={18} aria-hidden="true" />
            <span className="tool-label">Delete</span>
          </button>
        </div>
      </section>
    </aside>
  );
};
