export type ComponentType =
  | 'aisle'
  | 'rack'
  | 'bay'
  | 'storage_location'
  | 'loading_dock'
  | 'storage_area'
  | 'order_picking_area'
  | 'packing_area'
  | 'shipping_area';

export type LayoutTool = 'select' | 'move' | 'delete' | 'pan' | 'path' | 'divider';

export type SaveStatus = 'unsaved' | 'saving' | 'saved' | 'error';

export const PIXELS_PER_METER = 20;

export interface WarehouseComponent {
  id: string;
  type: ComponentType;
  name: string;
  x: number;
  y: number;
  width: number; // in pixels
  height: number; // in pixels
  physicalWidth?: number; // in metres
  physicalLength?: number; // in metres
  parentId?: string | null; // ID of parent component
  isVerified?: boolean; // whether physical dimensions have been verified
}

export interface PathEndpointAttachment {
  componentId: string;
  relX: number; // clicked offset from component x
  relY: number; // clicked offset from component y
  relRatioX: number; // normalized ratio (0..1)
  relRatioY: number; // normalized ratio (0..1)
}

export interface PathPoint {
  x: number; // in warehouse canvas coordinates (pixels)
  y: number; // in warehouse canvas coordinates (pixels)
  attachment?: PathEndpointAttachment | null;
}

export interface WarehousePath {
  id: string;
  name: string;
  points: PathPoint[];
  startComponentId?: string | null;
  endComponentId?: string | null;
  startAttachment?: PathEndpointAttachment | null;
  endAttachment?: PathEndpointAttachment | null;
  createdAt: string;
}

export interface WarehouseDivider {
  id: string;
  name: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  createdAt: string;
}

export interface LayoutExportData {
  schemaVersion: number;
  exportedAt: string;
  canvasSize?: { width: number; height: number };
  components: WarehouseComponent[];
  paths?: WarehousePath[];
  dividers?: WarehouseDivider[];
}

export interface CanvasRecord {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  lastSavedAt: string | null;
  canvasSize: { width: number; height: number };
  components: WarehouseComponent[];
  paths?: WarehousePath[];
  dividers?: WarehouseDivider[];
}

export interface MultiCanvasStorageData {
  schemaVersion: number;
  activeCanvasId: string;
  canvases: CanvasRecord[];
}

