import { create } from 'zustand';
import { temporal } from 'zundo';
import {
  PIXELS_PER_METER,
  type CanvasRecord,
  type ComponentType,
  type LayoutExportData,
  type LayoutTool,
  type PathPoint,
  type SaveStatus,
  type WarehouseComponent,
  type WarehousePath,
  type WarehouseDivider,
} from '../types/warehouse';
import {
  AREA_TYPES,
  getChildren,
  getDescendants,
  isContainedWithin,
  isDescendantOf,
  isValidHierarchy,
  recalculateComponentCounters,
  validateCurrentLayout,
} from '../utils/layoutValidation';
import { loadAllCanvases, saveAllCanvases } from '../utils/storage';

export { AREA_TYPES, isDescendantOf };

export function canAssignParent(
  child: WarehouseComponent,
  parent: WarehouseComponent,
  components: WarehouseComponent[]
): boolean {
  if (child.id === parent.id) return false;
  if (isDescendantOf(parent.id, child.id, components)) return false;
  return isValidHierarchy(child.type, parent.type);
}

export function getPhysicalDimensions(
  comp: WarehouseComponent
): { width: number; length: number } {
  const width =
    comp.physicalWidth !== undefined
      ? comp.physicalWidth
      : Number((comp.width / PIXELS_PER_METER).toFixed(2));
  const length =
    comp.physicalLength !== undefined
      ? comp.physicalLength
      : Number((comp.height / PIXELS_PER_METER).toFixed(2));
  return { width, length };
}

export function calculatePathLengthMeters(points: PathPoint[]): number {
  if (!points || points.length < 2) return 0;
  let totalPixels = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dy = points[i + 1].y - points[i].y;
    totalPixels += Math.sqrt(dx * dx + dy * dy);
  }
  return Number((totalPixels / PIXELS_PER_METER).toFixed(2));
}

export function calculateDividerLengthMeters(divider: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}): number {
  const dx = divider.x2 - divider.x1;
  const dy = divider.y2 - divider.y1;
  return Number((Math.sqrt(dx * dx + dy * dy) / PIXELS_PER_METER).toFixed(2));
}

export interface WarehouseState {
  // Multi-canvas workspace state
  canvases: CanvasRecord[];
  activeCanvasId: string;

  // Active canvas layout state
  components: WarehouseComponent[];
  selectedId: string | null;
  counts: Record<ComponentType, number>;
  activeTool: LayoutTool;
  canvasSize: { width: number; height: number };
  notification: string | null;
  saveStatus: SaveStatus;
  lastSavedAt: string | null;

  // Active canvas paths
  paths: WarehousePath[];
  selectedPathId: string | null;

  // Active canvas manual dividers
  dividers: WarehouseDivider[];
  selectedDividerId: string | null;

  // Scalable canvas navigation
  zoom: number;
  panOffset: { x: number; y: number };
  setZoom: (zoom: number) => void;
  setPanOffset: (panOffset: { x: number; y: number }) => void;
  resetView: () => void;
  fitToScreen: () => void;

  // Multi-canvas management operations
  createCanvas: (name?: string) => string;
  switchCanvas: (id: string) => boolean;
  renameCanvas: (id: string, name: string) => boolean;
  deleteCanvas: (id: string) => boolean;

  // Layout & component operations
  setCanvasSize: (size: { width: number; height: number }) => void;
  setActiveTool: (tool: LayoutTool) => void;
  setNotification: (msg: string | null) => void;
  addComponent: (type: ComponentType) => void;
  selectComponent: (id: string | null) => void;
  updateComponentPosition: (id: string, x: number, y: number) => void;
  updateComponentDimensions: (
    id: string,
    updates: { x: number; y: number; width: number; height: number }
  ) => void;
  updatePhysicalDimensions: (id: string, width_m: number, length_m: number) => void;
  verifyComponentDimensions: (id: string) => void;
  setComponentParent: (id: string, parentId: string | null) => boolean;
  renameComponent: (id: string, name: string) => void;
  deleteComponent: (id: string) => void;
  deleteSelectedComponent: () => boolean;
  saveCurrentLayout: (isManual?: boolean) => boolean;
  importLayout: (data: LayoutExportData) => void;
  exportLayoutAsJson: () => void;

  // Path operations
  addPath: (path: Omit<WarehousePath, 'id' | 'createdAt'> & { id?: string }) => string;
  deletePath: (id: string) => void;
  selectPath: (id: string | null) => void;
  renamePath: (id: string, name: string) => void;

  // Divider operations
  addDivider: (divider: Omit<WarehouseDivider, 'id' | 'createdAt'> & { id?: string }) => string;
  updateDividerEndpoints: (id: string, x1: number, y1: number, x2: number, y2: number) => void;
  updateDividerPosition: (id: string, dx: number, dy: number) => void;
  deleteDivider: (id: string) => void;
  selectDivider: (id: string | null) => void;
  renameDivider: (id: string, name: string) => void;
}

const DEFAULT_DIMENSIONS: Record<ComponentType, { width: number; height: number }> = {
  aisle: { width: 260, height: 70 },
  rack: { width: 160, height: 70 },
  bay: { width: 90, height: 60 },
  storage_location: { width: 60, height: 60 },
  loading_dock: { width: 220, height: 120 },
  storage_area: { width: 240, height: 160 },
  order_picking_area: { width: 200, height: 130 },
  packing_area: { width: 180, height: 120 },
  shipping_area: { width: 220, height: 120 },
};

const TYPE_NAMES: Record<ComponentType, string> = {
  aisle: 'Aisle',
  rack: 'Rack',
  bay: 'Bay',
  storage_location: 'Storage Location',
  loading_dock: 'Loading / Unloading Dock',
  storage_area: 'Storage Area',
  order_picking_area: 'Order Picking Area',
  packing_area: 'Packing Area',
  shipping_area: 'Shipping / Dispatch Area',
};

// Safe initial load from multi-canvas storage (with automatic legacy migration)
const storageResult = loadAllCanvases();
let initialCanvases: CanvasRecord[] = [];
let initialActiveCanvasId = 'canvas-default';
let initialComponents: WarehouseComponent[] = [];
let initialPaths: WarehousePath[] = [];
let initialDividers: WarehouseDivider[] = [];
let initialSaveStatus: SaveStatus = 'saved';
let initialLastSavedAt: string | null = null;
let initialNotification: string | null = null;

if (storageResult.status === 'success') {
  initialCanvases = storageResult.data.canvases;
  initialActiveCanvasId = storageResult.data.activeCanvasId;
  const activeCanvas =
    initialCanvases.find((c) => c.id === initialActiveCanvasId) || initialCanvases[0];
  initialActiveCanvasId = activeCanvas.id;
  initialComponents = activeCanvas.components;
  initialPaths = activeCanvas.paths || [];
  initialDividers = activeCanvas.dividers || [];
  initialSaveStatus = 'saved';
  initialLastSavedAt = activeCanvas.lastSavedAt || activeCanvas.updatedAt;
} else if (storageResult.status === 'corrupt') {
  initialSaveStatus = 'error';
  initialNotification = `Warning: Saved layouts could not be loaded (${storageResult.error}). Original stored data was preserved.`;
  const defaultCanvas: CanvasRecord = {
    id: 'canvas-default',
    name: 'Main Layout',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    lastSavedAt: null,
    canvasSize: { width: 900, height: 600 },
    components: [],
    paths: [],
    dividers: [],
  };
  initialCanvases = [defaultCanvas];
  initialActiveCanvasId = 'canvas-default';
  initialComponents = [];
  initialPaths = [];
  initialDividers = [];
} else {
  // Empty storage - create default initial canvas
  const defaultCanvas: CanvasRecord = {
    id: 'canvas-default',
    name: 'Main Layout',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    lastSavedAt: null,
    canvasSize: { width: 900, height: 600 },
    components: [],
    paths: [],
    dividers: [],
  };
  initialCanvases = [defaultCanvas];
  initialActiveCanvasId = 'canvas-default';
  initialComponents = [];
  initialPaths = [];
  initialDividers = [];
  initialSaveStatus = 'saved';
}

const initialCounts = recalculateComponentCounters(initialComponents);

export const useWarehouseStore = create<WarehouseState>()(
  temporal(
    (set, get) => ({
      canvases: initialCanvases,
      activeCanvasId: initialActiveCanvasId,
      components: initialComponents,
      selectedId: null,
      paths: initialPaths,
      selectedPathId: null,
      dividers: initialDividers,
      selectedDividerId: null,
      counts: initialCounts,
      activeTool: 'select',
      canvasSize: { width: 900, height: 600 },
      notification: initialNotification,
      saveStatus: initialSaveStatus,
      lastSavedAt: initialLastSavedAt,

      // Scalable canvas navigation
      zoom: 1,
      panOffset: { x: 0, y: 0 },
      setZoom: (zoom) =>
        set({ zoom: Math.max(0.25, Math.min(3.0, Number(zoom.toFixed(2)))) }),
      setPanOffset: (panOffset) => set({ panOffset }),
      resetView: () => set({ zoom: 1, panOffset: { x: 0, y: 0 } }),
      fitToScreen: () => {
        const { components, canvasSize } = get();
        if (components.length === 0) {
          set({ zoom: 1, panOffset: { x: 0, y: 0 } });
          return;
        }

        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        for (const c of components) {
          minX = Math.min(minX, c.x);
          minY = Math.min(minY, c.y);
          maxX = Math.max(maxX, c.x + c.width);
          maxY = Math.max(maxY, c.y + c.height);
        }

        const width = Math.max(20, maxX - minX);
        const height = Math.max(20, maxY - minY);
        const padding = 40;

        const scaleX = (canvasSize.width - padding * 2) / width;
        const scaleY = (canvasSize.height - padding * 2) / height;
        const newZoom = Math.max(
          0.25,
          Math.min(2.0, Number(Math.min(scaleX, scaleY).toFixed(2)))
        );

        const panX = Math.round((canvasSize.width - width * newZoom) / 2 - minX * newZoom);
        const panY = Math.round((canvasSize.height - height * newZoom) / 2 - minY * newZoom);

        set({ zoom: newZoom, panOffset: { x: panX, y: panY } });
      },

      // Multi-canvas operations
      createCanvas: (name?: string) => {
        const { canvases, activeCanvasId, components, paths, dividers, canvasSize } = get();
        const now = new Date().toISOString();

        // 1. Preserve current canvas layout before creating/switching
        const updatedCanvases = canvases.map((c) =>
          c.id === activeCanvasId
            ? { ...c, components, paths, dividers, canvasSize, updatedAt: now }
            : c
        );

        // 2. Generate new canvas record
        const newId = `canvas-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
        const trimmedName = name?.trim();
        const finalName = trimmedName || `Layout ${canvases.length + 1}`;

        const newCanvas: CanvasRecord = {
          id: newId,
          name: finalName,
          createdAt: now,
          updatedAt: now,
          lastSavedAt: null,
          canvasSize: { width: 900, height: 600 },
          components: [],
          paths: [],
          dividers: [],
        };

        const allCanvases = [...updatedCanvases, newCanvas];

        set({
          canvases: allCanvases,
          activeCanvasId: newId,
          components: [],
          paths: [],
          dividers: [],
          selectedId: null,
          selectedPathId: null,
          selectedDividerId: null,
          counts: {
            aisle: 0,
            rack: 0,
            bay: 0,
            storage_location: 0,
            loading_dock: 0,
            storage_area: 0,
            order_picking_area: 0,
            packing_area: 0,
            shipping_area: 0,
          },
          activeTool: 'select',
          saveStatus: 'saved',
          lastSavedAt: null,
          notification: `Canvas "${finalName}" created.`,
          zoom: 1,
          panOffset: { x: 0, y: 0 },
        });

        // Clear temporal undo/redo history for clean isolation
        useWarehouseStore.temporal.getState().clear();

        // 4. Persist immediately
        saveAllCanvases({
          schemaVersion: 2,
          activeCanvasId: newId,
          canvases: allCanvases,
        });

        return newId;
      },

      switchCanvas: (targetId: string) => {
        const { canvases, activeCanvasId, components, paths, dividers, canvasSize } = get();
        if (targetId === activeCanvasId) return true;

        const target = canvases.find((c) => c.id === targetId);
        if (!target) return false;

        const now = new Date().toISOString();

        // 1. Preserve current layout
        const updatedCanvases = canvases.map((c) =>
          c.id === activeCanvasId
            ? { ...c, components, paths, dividers, canvasSize, updatedAt: now }
            : c
        );

        const targetCanvas = updatedCanvases.find((c) => c.id === targetId)!;

        // 2. Update store state
        set({
          canvases: updatedCanvases,
          activeCanvasId: targetId,
          components: targetCanvas.components,
          paths: targetCanvas.paths || [],
          dividers: targetCanvas.dividers || [],
          canvasSize: targetCanvas.canvasSize,
          selectedId: null,
          selectedPathId: null,
          selectedDividerId: null,
          counts: recalculateComponentCounters(targetCanvas.components),
          activeTool: 'select',
          saveStatus: 'saved',
          lastSavedAt: targetCanvas.lastSavedAt,
          notification: `Switched to "${targetCanvas.name}".`,
          zoom: 1,
          panOffset: { x: 0, y: 0 },
        });

        // Clear temporal undo/redo history for isolation
        useWarehouseStore.temporal.getState().clear();

        // 3. Persist active canvas switch
        saveAllCanvases({
          schemaVersion: 2,
          activeCanvasId: targetId,
          canvases: updatedCanvases,
        });

        return true;
      },

      renameCanvas: (id: string, name: string) => {
        const trimmed = name.trim();
        if (!trimmed) {
          set({ notification: 'Canvas name cannot be blank.' });
          return false;
        }

        const { canvases, activeCanvasId } = get();
        const now = new Date().toISOString();

        const updatedCanvases = canvases.map((c) =>
          c.id === id ? { ...c, name: trimmed, updatedAt: now } : c
        );

        set({
          canvases: updatedCanvases,
          notification:
            id === activeCanvasId
              ? `Canvas renamed to "${trimmed}".`
              : `Renamed to "${trimmed}".`,
        });

        saveAllCanvases({
          schemaVersion: 2,
          activeCanvasId,
          canvases: updatedCanvases,
        });

        return true;
      },

      deleteCanvas: (id: string) => {
        const { canvases, activeCanvasId } = get();
        const now = new Date().toISOString();

        // If trying to delete the only canvas, create a new blank one first
        let remainingCanvases = canvases.filter((c) => c.id !== id);
        let nextActiveId = activeCanvasId;

        if (remainingCanvases.length === 0) {
          const freshCanvas: CanvasRecord = {
            id: `canvas-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            name: 'Main Layout',
            createdAt: now,
            updatedAt: now,
            lastSavedAt: null,
            canvasSize: { width: 900, height: 600 },
            components: [],
            paths: [],
            dividers: [],
          };
          remainingCanvases = [freshCanvas];
          nextActiveId = freshCanvas.id;
        } else if (id === activeCanvasId) {
          nextActiveId = remainingCanvases[0].id;
        }

        const nextActiveCanvas = remainingCanvases.find((c) => c.id === nextActiveId)!;

        // Clear temporal undo/redo history if active canvas was deleted
        if (id === activeCanvasId) {
          set({
            canvases: remainingCanvases,
            activeCanvasId: nextActiveId,
            components: nextActiveCanvas.components,
            paths: nextActiveCanvas.paths || [],
            dividers: nextActiveCanvas.dividers || [],
            canvasSize: nextActiveCanvas.canvasSize,
            selectedId: null,
            selectedPathId: null,
            selectedDividerId: null,
            counts: recalculateComponentCounters(nextActiveCanvas.components),
            activeTool: 'select',
            saveStatus: 'saved',
            lastSavedAt: nextActiveCanvas.lastSavedAt,
            notification: `Canvas deleted. Switched to "${nextActiveCanvas.name}".`,
            zoom: 1,
            panOffset: { x: 0, y: 0 },
          });

          useWarehouseStore.temporal.getState().clear();
        } else {
          set({
            canvases: remainingCanvases,
            notification: 'Canvas deleted.',
          });
        }

        saveAllCanvases({
          schemaVersion: 2,
          activeCanvasId: nextActiveId,
          canvases: remainingCanvases,
        });

        return true;
      },

      setCanvasSize: (canvasSize) => set({ canvasSize }),

      setActiveTool: (tool) => {
        const { selectedId } = get();
        if (tool === 'delete' && !selectedId) {
          set({
            activeTool: 'delete',
            notification: 'Delete mode active: click a component or path to delete it.',
          });
        } else if (tool === 'pan') {
          set({
            activeTool: 'pan',
            notification: 'Pan mode active: drag canvas to navigate. Scroll to zoom.',
          });
        } else if (tool === 'path') {
          set({
            activeTool: 'path',
            selectedId: null,
            selectedPathId: null,
            notification:
              'Path mode active: click to start route • Click to add bends • Double-click or Enter to finish • Esc to cancel.',
          });
        } else {
          set({ activeTool: tool, notification: null });
        }
      },

      setNotification: (notification) => set({ notification }),

      addComponent: (type) => {
        const { counts, components, canvasSize, activeTool } = get();
        const nextCount = (counts[type] || 0) + 1;
        const dimensions = DEFAULT_DIMENSIONS[type];

        const stagger = ((components.length % 5) - 2) * 20;
        const padding = 20;

        const rawX = Math.round((canvasSize.width - dimensions.width) / 2) + stagger;
        const rawY = Math.round((canvasSize.height - dimensions.height) / 2) + stagger;

        const maxX = Math.max(padding, canvasSize.width - dimensions.width - padding);
        const maxY = Math.max(padding, canvasSize.height - dimensions.height - padding);

        const x = Math.max(padding, Math.min(maxX, rawX));
        const y = Math.max(padding, Math.min(maxY, rawY));

        const id = `${type}-${nextCount}-${Math.random().toString(36).substring(2, 7)}`;
        const name = `${TYPE_NAMES[type]} ${nextCount}`;

        const physicalWidth = Number((dimensions.width / PIXELS_PER_METER).toFixed(2));
        const physicalLength = Number((dimensions.height / PIXELS_PER_METER).toFixed(2));

        const newComponent: WarehouseComponent = {
          id,
          type,
          name,
          x,
          y,
          width: dimensions.width,
          height: dimensions.height,
          physicalWidth,
          physicalLength,
          parentId: null,
          isVerified: false,
        };

        set({
          components: [...components, newComponent],
          selectedId: id,
          selectedPathId: null,
          selectedDividerId: null,
          activeTool: activeTool === 'delete' ? 'select' : activeTool,
          notification: null,
          counts: {
            ...counts,
            [type]: nextCount,
          },
        });
      },

      selectComponent: (id) => {
        set({
          selectedId: id,
          selectedPathId: id ? null : get().selectedPathId,
          selectedDividerId: id ? null : get().selectedDividerId,
        });
      },

      updateComponentPosition: (id, x, y) => {
        set((state) => {
          const target = state.components.find((c) => c.id === id);
          if (!target) return state;

          const dx = x - target.x;
          const dy = y - target.y;

          if (dx === 0 && dy === 0) return state;

          // Find all descendant IDs recursively
          const descendantIds = new Set(getDescendants(id, state.components).map((c) => c.id));

          // Collect map of moved components and their new coordinates
          const movedMap = new Map<string, { newX: number; newY: number; dx: number; dy: number }>();
          movedMap.set(id, { newX: x, newY: y, dx, dy });
          for (const d of state.components) {
            if (descendantIds.has(d.id)) {
              movedMap.set(d.id, { newX: d.x + dx, newY: d.y + dy, dx, dy });
            }
          }

          const updatedComponents = state.components.map((comp) => {
            if (comp.id === id) {
              return { ...comp, x, y };
            }
            if (descendantIds.has(comp.id)) {
              return { ...comp, x: comp.x + dx, y: comp.y + dy };
            }
            return comp;
          });

          // Synchronize connected path endpoints
          const updatedPaths = state.paths.map((path) => {
            let pathModified = false;
            const newPoints = path.points.map((pt, idx) => {
              if (pt.attachment && movedMap.has(pt.attachment.componentId)) {
                const moved = movedMap.get(pt.attachment.componentId)!;
                pathModified = true;
                return {
                  ...pt,
                  x: moved.newX + pt.attachment.relX,
                  y: moved.newY + pt.attachment.relY,
                };
              }
              if (idx === 0 && !pt.attachment && path.startComponentId && movedMap.has(path.startComponentId)) {
                const moved = movedMap.get(path.startComponentId)!;
                pathModified = true;
                return { ...pt, x: pt.x + moved.dx, y: pt.y + moved.dy };
              }
              if (
                idx === path.points.length - 1 &&
                !pt.attachment &&
                path.endComponentId &&
                movedMap.has(path.endComponentId)
              ) {
                const moved = movedMap.get(path.endComponentId)!;
                pathModified = true;
                return { ...pt, x: pt.x + moved.dx, y: pt.y + moved.dy };
              }
              return pt;
            });
            return pathModified ? { ...path, points: newPoints } : path;
          });

          return {
            components: updatedComponents,
            paths: updatedPaths,
          };
        });
      },

      updateComponentDimensions: (id, updates) => {
        set((state) => {
          const compToUpdate = state.components.find((c) => c.id === id);
          if (!compToUpdate) return state;

          const updatedX = updates.x !== undefined ? updates.x : compToUpdate.x;
          const updatedY = updates.y !== undefined ? updates.y : compToUpdate.y;
          const updatedW = updates.width !== undefined ? updates.width : compToUpdate.width;
          const updatedH = updates.height !== undefined ? updates.height : compToUpdate.height;

          const updatedComponents = state.components.map((comp) =>
            comp.id === id
              ? {
                  ...comp,
                  ...updates,
                  x: updatedX,
                  y: updatedY,
                  width: updatedW,
                  height: updatedH,
                  physicalWidth: Number((updatedW / PIXELS_PER_METER).toFixed(2)),
                  physicalLength: Number((updatedH / PIXELS_PER_METER).toFixed(2)),
                  isVerified: false,
                }
              : comp
          );

          // Update path endpoints attached to the resized component
          const updatedPaths = state.paths.map((path) => {
            let pathModified = false;
            const newPoints = path.points.map((pt, idx) => {
              const attach =
                pt.attachment ||
                (idx === 0
                  ? path.startAttachment
                  : idx === path.points.length - 1
                  ? path.endAttachment
                  : undefined);
              if (attach && attach.componentId === id) {
                pathModified = true;
                const newRelX = Math.round(attach.relRatioX * updatedW);
                const newRelY = Math.round(attach.relRatioY * updatedH);
                return {
                  ...pt,
                  x: updatedX + newRelX,
                  y: updatedY + newRelY,
                  attachment: {
                    ...attach,
                    relX: newRelX,
                    relY: newRelY,
                  },
                };
              }
              return pt;
            });

            if (pathModified) {
              const startAtt =
                newPoints[0]?.attachment && newPoints[0].attachment.componentId === id
                  ? newPoints[0].attachment
                  : path.startAttachment;
              const endAtt =
                newPoints[newPoints.length - 1]?.attachment &&
                newPoints[newPoints.length - 1].attachment?.componentId === id
                  ? newPoints[newPoints.length - 1].attachment
                  : path.endAttachment;
              return {
                ...path,
                points: newPoints,
                startAttachment: startAtt,
                endAttachment: endAtt,
              };
            }
            return path;
          });

          return {
            components: updatedComponents,
            paths: updatedPaths,
          };
        });
      },

      updatePhysicalDimensions: (id, width_m, length_m) => {
        const { canvasSize, components } = get();
        const target = components.find((c) => c.id === id);
        if (!target) return;

        const pixelWidth = Math.max(
          20,
          Math.min(canvasSize.width - 20, Math.round(width_m * PIXELS_PER_METER))
        );
        const pixelHeight = Math.max(
          20,
          Math.min(canvasSize.height - 20, Math.round(length_m * PIXELS_PER_METER))
        );

        // Check containment if target has a parent
        if (target.parentId) {
          const parent = components.find((c) => c.id === target.parentId);
          if (parent) {
            if (pixelWidth > parent.width || pixelHeight > parent.height) {
              set({
                notification: `Cannot resize: dimensions exceed parent container ${parent.name} (${getPhysicalDimensions(parent).width}m × ${getPhysicalDimensions(parent).length}m).`,
              });
              return;
            }
          }
        }

        // Check containment if target has children: parent cannot be smaller than children
        const children = getChildren(id, components);
        if (children.length > 0) {
          for (const child of children) {
            const minRequiredWidth = child.x + child.width - target.x;
            const minRequiredHeight = child.y + child.height - target.y;
            if (pixelWidth < minRequiredWidth || pixelHeight < minRequiredHeight) {
              set({
                notification: `Cannot resize ${target.name}: dimensions must contain child component ${child.name}.`,
              });
              return;
            }
          }
        }

        set((state) => {
          let updatedFinalX = 0;
          let updatedFinalY = 0;
          const updatedComponents = state.components.map((comp) => {
            if (comp.id !== id) return comp;
            const maxX = Math.max(0, canvasSize.width - pixelWidth);
            const maxY = Math.max(0, canvasSize.height - pixelHeight);
            let clampedX = Math.min(comp.x, maxX);
            let clampedY = Math.min(comp.y, maxY);

            // If component has a parent, also clamp position within parent
            if (comp.parentId) {
              const p = state.components.find((c) => c.id === comp.parentId);
              if (p) {
                clampedX = Math.max(p.x, Math.min(p.x + p.width - pixelWidth, clampedX));
                clampedY = Math.max(p.y, Math.min(p.y + p.height - pixelHeight, clampedY));
              }
            }
            updatedFinalX = clampedX;
            updatedFinalY = clampedY;

            return {
              ...comp,
              x: clampedX,
              y: clampedY,
              width: pixelWidth,
              height: pixelHeight,
              physicalWidth: Number(width_m.toFixed(2)),
              physicalLength: Number(length_m.toFixed(2)),
              isVerified: true,
            };
          });

          const updatedPaths = state.paths.map((path) => {
            let pathModified = false;
            const newPoints = path.points.map((pt) => {
              if (pt.attachment && pt.attachment.componentId === id) {
                pathModified = true;
                const newRelX = Math.round(pt.attachment.relRatioX * pixelWidth);
                const newRelY = Math.round(pt.attachment.relRatioY * pixelHeight);
                return {
                  ...pt,
                  x: updatedFinalX + newRelX,
                  y: updatedFinalY + newRelY,
                  attachment: {
                    ...pt.attachment,
                    relX: newRelX,
                    relY: newRelY,
                  },
                };
              }
              return pt;
            });
            return pathModified ? { ...path, points: newPoints } : path;
          });

          return {
            components: updatedComponents,
            paths: updatedPaths,
          };
        });
      },

      verifyComponentDimensions: (id) => {
        set((state) => ({
          components: state.components.map((comp) =>
            comp.id === id ? { ...comp, isVerified: true } : comp
          ),
          notification: 'Component dimensions verified.',
        }));
      },

      setComponentParent: (id, parentId) => {
        if (!parentId) {
          set((state) => ({
            components: state.components.map((comp) =>
              comp.id === id ? { ...comp, parentId: null } : comp
            ),
            notification: null,
          }));
          return true;
        }

        const { components } = get();
        const child = components.find((c) => c.id === id);
        const parent = components.find((c) => c.id === parentId);

        if (!child || !parent) return false;

        if (!isContainedWithin(child, parent)) {
          const isTooBig = child.width > parent.width || child.height > parent.height;
          set({
            notification: isTooBig
              ? `Cannot assign parent: ${child.name} is larger than ${parent.name}.`
              : `Cannot assign parent: ${child.name} must be positioned inside ${parent.name}'s boundaries first.`,
          });
          return false;
        }

        set((state) => ({
          components: state.components.map((comp) =>
            comp.id === id ? { ...comp, parentId } : comp
          ),
          notification: null,
        }));
        return true;
      },

      renameComponent: (id, name) => {
        set((state) => ({
          components: state.components.map((comp) =>
            comp.id === id ? { ...comp, name } : comp
          ),
        }));
      },

      deleteComponent: (id) => {
        set((state) => {
          const updatedComponents = state.components
            .filter((comp) => comp.id !== id)
            .map((comp) => (comp.parentId === id ? { ...comp, parentId: null } : comp));

          // Safely detach path references without altering waypoints or deleting paths
          const updatedPaths = state.paths.map((path) => {
            let pathModified = false;
            let newStart = path.startComponentId;
            let newEnd = path.endComponentId;
            let newStartAtt = path.startAttachment;
            let newEndAtt = path.endAttachment;

            if (path.startComponentId === id || path.startAttachment?.componentId === id) {
              newStart = null;
              newStartAtt = null;
              pathModified = true;
            }
            if (path.endComponentId === id || path.endAttachment?.componentId === id) {
              newEnd = null;
              newEndAtt = null;
              pathModified = true;
            }
            const newPoints = path.points.map((pt) => {
              if (pt.attachment && pt.attachment.componentId === id) {
                pathModified = true;
                return { ...pt, attachment: null };
              }
              return pt;
            });
            return pathModified
              ? {
                  ...path,
                  startComponentId: newStart,
                  endComponentId: newEnd,
                  startAttachment: newStartAtt,
                  endAttachment: newEndAtt,
                  points: newPoints,
                }
              : path;
          });

          return {
            components: updatedComponents,
            paths: updatedPaths,
            selectedId: state.selectedId === id ? null : state.selectedId,
          };
        });
      },

      deleteSelectedComponent: () => {
        const { selectedId, selectedPathId, selectedDividerId } = get();
        if (selectedDividerId) {
          get().deleteDivider(selectedDividerId);
          return true;
        }
        if (selectedId) {
          get().deleteComponent(selectedId);
          return true;
        }
        if (selectedPathId) {
          get().deletePath(selectedPathId);
          return true;
        }
        set({ notification: 'No component, path, or divider selected to delete.' });
        return false;
      },

      saveCurrentLayout: (isManual = false) => {
        const { components, paths, dividers, canvasSize, canvases, activeCanvasId } = get();
        const validation = validateCurrentLayout(components, canvasSize);

        if (isManual && validation.hasErrors) {
          const firstErr = validation.errors[0];
          set({
            saveStatus: 'error',
            notification: `Cannot save: ${validation.errorCount} layout error${
              validation.errorCount === 1 ? '' : 's'
            } detected (${firstErr.message}). Review issues before saving.`,
          });
          return false;
        }

        // Transition to saving state
        set({ saveStatus: 'saving' });

        const now = new Date().toISOString();
        const updatedCanvases = canvases.map((c) =>
          c.id === activeCanvasId
            ? {
                ...c,
                components,
                paths,
                dividers,
                canvasSize,
                updatedAt: now,
                lastSavedAt: now,
              }
            : c
        );

        const success = saveAllCanvases({
          schemaVersion: 2,
          activeCanvasId,
          canvases: updatedCanvases,
        });

        if (success) {
          set({
            canvases: updatedCanvases,
            saveStatus: 'saved',
            lastSavedAt: now,
            notification: isManual
              ? validation.hasWarnings
                ? `Layout saved successfully (${validation.warningCount} unverified warning${
                    validation.warningCount === 1 ? '' : 's'
                  }).`
                : 'Layout saved successfully.'
              : null,
          });
          return true;
        } else {
          set({
            saveStatus: 'error',
            notification: 'Save error: Unable to save layout to browser storage.',
          });
          return false;
        }
      },

      importLayout: (data: LayoutExportData) => {
        skipNextAutoSave = true;
        const newCounts = recalculateComponentCounters(data.components);
        const { canvases, activeCanvasId } = get();
        const now = new Date().toISOString();
        const importedPaths = data.paths || [];
        const importedDividers = data.dividers || [];

        if (autoSaveTimer) {
          clearTimeout(autoSaveTimer);
          autoSaveTimer = null;
        }

        const updatedCanvases = canvases.map((c) =>
          c.id === activeCanvasId
            ? {
                ...c,
                components: data.components,
                paths: importedPaths,
                dividers: importedDividers,
                canvasSize: data.canvasSize || c.canvasSize,
                updatedAt: data.exportedAt || now,
                lastSavedAt: data.exportedAt || now,
              }
            : c
        );

        const activeCanvas = updatedCanvases.find((c) => c.id === activeCanvasId);
        const canvasName = activeCanvas?.name || 'current layout';

        // Set state in a single action so Zundo records it as one undoable step
        set({
          canvases: updatedCanvases,
          components: data.components,
          paths: importedPaths,
          dividers: importedDividers,
          canvasSize: data.canvasSize || get().canvasSize,
          selectedId: null,
          selectedPathId: null,
          selectedDividerId: null,
          counts: newCounts,
          saveStatus: 'saving',
        });

        const success = saveAllCanvases({
          schemaVersion: 2,
          activeCanvasId,
          canvases: updatedCanvases,
        });

        set({
          saveStatus: success ? 'saved' : 'error',
          lastSavedAt: success ? data.exportedAt || now : null,
          notification: success
            ? `Layout imported into "${canvasName}" (${data.components.length} components, ${importedPaths.length} routes, ${importedDividers.length} dividers).`
            : 'Layout imported, but could not be saved to browser storage.',
        });
      },

      exportLayoutAsJson: () => {
        const { components, paths, dividers, canvasSize, canvases, activeCanvasId } = get();
        const validation = validateCurrentLayout(components, canvasSize);

        if (validation.hasErrors) {
          const firstErr = validation.errors[0];
          set({
            notification: `Cannot export layout: ${validation.errorCount} layout error${
              validation.errorCount === 1 ? '' : 's'
            } detected (${firstErr.message}). Review and fix errors before exporting.`,
          });
          return;
        }

        const activeCanvas = canvases.find((c) => c.id === activeCanvasId);
        const exportData: LayoutExportData = {
          schemaVersion: 1,
          exportedAt: new Date().toISOString(),
          canvasSize,
          components,
          paths,
          dividers,
        };

        const jsonStr = JSON.stringify(exportData, null, 2);

        if (typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          const blob = new Blob([jsonStr], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          const dateStr = new Date().toISOString().slice(0, 10);
          const sanitizedName = (activeCanvas?.name || 'warehouse')
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, '-');
          a.href = url;
          a.download = `${sanitizedName}-layout-${dateStr}.json`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }

        set({
          notification: validation.hasWarnings
            ? `Layout exported to JSON file (${validation.warningCount} unverified warning${
                validation.warningCount === 1 ? '' : 's'
              }).`
            : 'Layout exported to JSON file.',
        });
      },

      // Path operations
      addPath: (pathData) => {
        const { paths } = get();
        const id =
          pathData.id || `path-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
        const count = paths.length + 1;
        const name = pathData.name || `Route ${count}`;
        const normalizedPoints = pathData.points.map((pt, idx) => {
          if (idx === 0 && !pt.attachment && pathData.startAttachment) {
            return { ...pt, attachment: pathData.startAttachment };
          }
          if (idx === pathData.points.length - 1 && !pt.attachment && pathData.endAttachment) {
            return { ...pt, attachment: pathData.endAttachment };
          }
          return pt;
        });
        const newPath: WarehousePath = {
          ...pathData,
          points: normalizedPoints,
          id,
          name,
          createdAt: new Date().toISOString(),
        };
        set({
          paths: [...paths, newPath],
          selectedPathId: id,
          selectedId: null,
          selectedDividerId: null,
          notification: `Added "${name}".`,
        });
        return id;
      },

      deletePath: (id) => {
        const { paths, selectedPathId } = get();
        const target = paths.find((p) => p.id === id);
        set({
          paths: paths.filter((p) => p.id !== id),
          selectedPathId: selectedPathId === id ? null : selectedPathId,
          notification: target ? `Deleted "${target.name}".` : 'Path deleted.',
        });
      },

      selectPath: (id) => {
        set({
          selectedPathId: id,
          selectedId: id ? null : get().selectedId,
          selectedDividerId: id ? null : get().selectedDividerId,
        });
      },

      renamePath: (id, name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        set((state) => ({
          paths: state.paths.map((p) => (p.id === id ? { ...p, name: trimmed } : p)),
        }));
      },

      // Divider operations
      addDivider: (dividerData) => {
        const { dividers } = get();
        const id =
          dividerData.id || `divider-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
        const count = dividers.length + 1;
        const name = dividerData.name || `Divider ${count}`;
        const newDivider: WarehouseDivider = {
          ...dividerData,
          id,
          name,
          createdAt: new Date().toISOString(),
        };
        set({
          dividers: [...dividers, newDivider],
          selectedDividerId: id,
          selectedId: null,
          selectedPathId: null,
          activeTool: 'select',
          notification: `Added "${name}".`,
        });
        return id;
      },

      updateDividerEndpoints: (id, x1, y1, x2, y2) => {
        set((state) => ({
          dividers: state.dividers.map((d) =>
            d.id === id
              ? {
                  ...d,
                  x1: Math.round(x1),
                  y1: Math.round(y1),
                  x2: Math.round(x2),
                  y2: Math.round(y2),
                }
              : d
          ),
        }));
      },

      updateDividerPosition: (id, dx, dy) => {
        if (dx === 0 && dy === 0) return;
        set((state) => ({
          dividers: state.dividers.map((d) =>
            d.id === id
              ? {
                  ...d,
                  x1: Math.round(d.x1 + dx),
                  y1: Math.round(d.y1 + dy),
                  x2: Math.round(d.x2 + dx),
                  y2: Math.round(d.y2 + dy),
                }
              : d
          ),
        }));
      },

      deleteDivider: (id) => {
        const { dividers, selectedDividerId } = get();
        const target = dividers.find((d) => d.id === id);
        set({
          dividers: dividers.filter((d) => d.id !== id),
          selectedDividerId: selectedDividerId === id ? null : selectedDividerId,
          notification: target ? `Deleted "${target.name}".` : 'Divider deleted.',
        });
      },

      selectDivider: (id) => {
        set({
          selectedDividerId: id,
          selectedId: id ? null : get().selectedId,
          selectedPathId: id ? null : get().selectedPathId,
        });
      },

      renameDivider: (id, name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        set((state) => ({
          dividers: state.dividers.map((d) => (d.id === id ? { ...d, name: trimmed } : d)),
        }));
      },
    }),
    {
      partialize: (state) => ({
        components: state.components,
        selectedId: state.selectedId,
        paths: state.paths,
        selectedPathId: state.selectedPathId,
        dividers: state.dividers,
        selectedDividerId: state.selectedDividerId,
      }),
      equality: (past, current) =>
        past.components === current.components &&
        past.paths === current.paths &&
        past.dividers === current.dividers,
    }
  )
);

// Auto-save setup with debouncing
let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
let skipNextAutoSave = false;

useWarehouseStore.subscribe((state, prevState) => {
  if (
    state.components !== prevState.components ||
    state.paths !== prevState.paths ||
    state.dividers !== prevState.dividers
  ) {
    if (skipNextAutoSave) {
      skipNextAutoSave = false;
      return;
    }

    if (state.saveStatus !== 'unsaved' && state.saveStatus !== 'saving') {
      useWarehouseStore.setState({ saveStatus: 'unsaved' });
    }

    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer);
    }

    autoSaveTimer = setTimeout(() => {
      const currentState = useWarehouseStore.getState();
      const hasCorruptData = currentState.components.some(
        (c) => c.width <= 0 || c.height <= 0 || !Number.isFinite(c.x) || !Number.isFinite(c.y)
      );
      if (hasCorruptData) {
        useWarehouseStore.setState({ saveStatus: 'error' });
        return;
      }
      currentState.saveCurrentLayout(false);
    }, 800);
  }
});

