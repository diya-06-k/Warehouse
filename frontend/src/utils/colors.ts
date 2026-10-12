import type { ComponentType } from '../types/warehouse';

export interface ComponentPaletteEntry {
  fill: string;
  stroke: string;
  text: string;
  label: string;
}

export const COMPONENT_PALETTE: Record<ComponentType, ComponentPaletteEntry> = {
  aisle: {
    fill: '#DBEAFE',
    stroke: '#60A5FA',
    text: '#1D4ED8',
    label: 'Aisle',
  },
  rack: {
    fill: '#D1FAE5',
    stroke: '#34D399',
    text: '#047857',
    label: 'Rack',
  },
  bay: {
    fill: '#F3E8FF',
    stroke: '#C084FC',
    text: '#7E22CE',
    label: 'Bay',
  },
  storage_location: {
    fill: '#FEF3C7',
    stroke: '#FBBF24',
    text: '#92400E',
    label: 'Storage Location',
  },
  loading_dock: {
    fill: '#FFEDD5',
    stroke: '#FB923C',
    text: '#C2410C',
    label: 'Loading / Unloading Dock',
  },
  storage_area: {
    fill: '#E5E7EB',
    stroke: '#9CA3AF',
    text: '#374151',
    label: 'Storage Area',
  },
  order_picking_area: {
    fill: '#FCE7F3',
    stroke: '#F472B6',
    text: '#BE185D',
    label: 'Order Picking Area',
  },
  packing_area: {
    fill: '#CCFBF1',
    stroke: '#2DD4BF',
    text: '#0F766E',
    label: 'Packing Area',
  },
  shipping_area: {
    fill: '#FEE2E2',
    stroke: '#F87171',
    text: '#B91C1C',
    label: 'Shipping / Dispatch Area',
  },
};

export const ALL_COMPONENT_TYPES = Object.keys(COMPONENT_PALETTE) as ComponentType[];

export function getComponentColor(type: ComponentType): ComponentPaletteEntry {
  return (
    COMPONENT_PALETTE[type] || {
      fill: '#F1F5F9',
      stroke: '#94A3B8',
      text: '#334155',
      label: type,
    }
  );
}
