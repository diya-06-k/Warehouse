import type {
  CanvasRecord,
  LayoutExportData,
  MultiCanvasStorageData,
  WarehousePath,
  WarehouseDivider,
} from '../types/warehouse';
import { validateLayoutData } from './layoutValidation';

export const MULTI_CANVAS_STORAGE_KEY = 'warehouse_canvases_v2';
export const LEGACY_STORAGE_KEY = 'warehouse_layout_v1';
export const STORAGE_KEY = LEGACY_STORAGE_KEY; // backwards compatibility

export type StorageLoadResult =
  | { status: 'empty' }
  | { status: 'success'; data: LayoutExportData }
  | { status: 'corrupt'; error: string };

export type MultiCanvasLoadResult =
  | { status: 'empty' }
  | { status: 'success'; data: MultiCanvasStorageData }
  | { status: 'corrupt'; error: string };

/**
 * Loads and validates saved layout data from browser localStorage (legacy v1 single layout).
 */
export function loadSavedLayout(): StorageLoadResult {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { status: 'empty' };
    }

    const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      return { status: 'empty' };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      return {
        status: 'corrupt',
        error: `Invalid JSON syntax in storage: ${e instanceof Error ? e.message : 'Parse error'}`,
      };
    }

    const validation = validateLayoutData(parsed);
    if (!validation.isValid || !validation.data) {
      return {
        status: 'corrupt',
        error: validation.error || 'Corrupted layout structure in storage.',
      };
    }

    return { status: 'success', data: validation.data };
  } catch (e) {
    return {
      status: 'corrupt',
      error: `Could not access localStorage: ${e instanceof Error ? e.message : 'Storage access error'}`,
    };
  }
}

/**
 * Safely persists legacy single layout data to browser localStorage.
 */
export function saveLayoutToStorage(data: LayoutExportData): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    const serialized = JSON.stringify(data, null, 2);
    window.localStorage.setItem(LEGACY_STORAGE_KEY, serialized);
    return true;
  } catch (e) {
    console.error('Failed to save warehouse layout to localStorage:', e);
    return false;
  }
}

/**
 * Validates a single canvas record structure.
 */
function validateCanvasRecord(item: unknown): CanvasRecord | null {
  if (!item || typeof item !== 'object') return null;
  const c = item as Partial<CanvasRecord>;
  if (typeof c.id !== 'string' || !c.id.trim()) return null;
  if (typeof c.name !== 'string' || !c.name.trim()) return null;
  if (!Array.isArray(c.components)) return null;

  const layoutValidation = validateLayoutData({
    schemaVersion: 1,
    exportedAt: typeof c.updatedAt === 'string' ? c.updatedAt : new Date().toISOString(),
    canvasSize: c.canvasSize,
    components: c.components,
  });

  if (!layoutValidation.isValid || !layoutValidation.data) {
    return null;
  }

  const validatedPaths: WarehousePath[] = [];
  if (Array.isArray(c.paths)) {
    for (const p of c.paths) {
      if (p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.points)) {
        const validPoints = p.points.filter(
          (pt: unknown) =>
            pt &&
            typeof (pt as { x: unknown }).x === 'number' &&
            Number.isFinite((pt as { x: number }).x) &&
            typeof (pt as { y: unknown }).y === 'number' &&
            Number.isFinite((pt as { y: number }).y)
        );
        if (validPoints.length >= 2) {
          validatedPaths.push({
            id: p.id,
            name: p.name,
            points: validPoints,
            startComponentId: typeof p.startComponentId === 'string' ? p.startComponentId : null,
            endComponentId: typeof p.endComponentId === 'string' ? p.endComponentId : null,
            createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date().toISOString(),
          });
        }
      }
    }
  }

  const validatedDividers: WarehouseDivider[] = [];
  if (Array.isArray(c.dividers)) {
    for (const d of c.dividers) {
      if (
        d &&
        typeof d.id === 'string' &&
        typeof d.x1 === 'number' &&
        Number.isFinite(d.x1) &&
        typeof d.y1 === 'number' &&
        Number.isFinite(d.y1) &&
        typeof d.x2 === 'number' &&
        Number.isFinite(d.x2) &&
        typeof d.y2 === 'number' &&
        Number.isFinite(d.y2)
      ) {
        validatedDividers.push({
          id: d.id,
          name: typeof d.name === 'string' && d.name.trim() ? d.name.trim() : 'Divider',
          x1: d.x1,
          y1: d.y1,
          x2: d.x2,
          y2: d.y2,
          createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
        });
      }
    }
  }

  return {
    id: c.id.trim(),
    name: c.name.trim(),
    createdAt: typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
    updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : new Date().toISOString(),
    lastSavedAt: typeof c.lastSavedAt === 'string' ? c.lastSavedAt : null,
    canvasSize: layoutValidation.data.canvasSize || { width: 900, height: 600 },
    components: layoutValidation.data.components,
    paths: validatedPaths,
    dividers: validatedDividers,
  };
}

/**
 * Loads all canvases from v2 storage, migrating transparently from legacy v1 if present.
 */
export function loadAllCanvases(): MultiCanvasLoadResult {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { status: 'empty' };
    }

    // 1. Try loading v2 multi-canvas storage
    const rawV2 = window.localStorage.getItem(MULTI_CANVAS_STORAGE_KEY);
    if (rawV2) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawV2);
      } catch (e) {
        return {
          status: 'corrupt',
          error: `Invalid JSON syntax in multi-canvas storage: ${e instanceof Error ? e.message : 'Parse error'}`,
        };
      }

      if (!parsed || typeof parsed !== 'object') {
        return { status: 'corrupt', error: 'Storage root must be an object.' };
      }

      const rawObj = parsed as Partial<MultiCanvasStorageData>;
      if (!Array.isArray(rawObj.canvases) || rawObj.canvases.length === 0) {
        return { status: 'corrupt', error: 'Multi-canvas storage must contain a valid canvases array.' };
      }

      const validCanvases: CanvasRecord[] = [];
      for (let i = 0; i < rawObj.canvases.length; i++) {
        const validated = validateCanvasRecord(rawObj.canvases[i]);
        if (!validated) {
          return {
            status: 'corrupt',
            error: `Canvas at index ${i} has invalid data or corrupted component geometry.`,
          };
        }
        validCanvases.push(validated);
      }

      const activeCanvasId =
        typeof rawObj.activeCanvasId === 'string' &&
        validCanvases.some((c) => c.id === rawObj.activeCanvasId)
          ? rawObj.activeCanvasId
          : validCanvases[0].id;

      return {
        status: 'success',
        data: {
          schemaVersion: 2,
          activeCanvasId,
          canvases: validCanvases,
        },
      };
    }

    // 2. No v2 found. Check for legacy v1 layout to migrate
    const legacyResult = loadSavedLayout();
    if (legacyResult.status === 'success') {
      const migratedCanvas: CanvasRecord = {
        id: 'canvas-default',
        name: 'Main Layout',
        createdAt: legacyResult.data.exportedAt || new Date().toISOString(),
        updatedAt: legacyResult.data.exportedAt || new Date().toISOString(),
        lastSavedAt: legacyResult.data.exportedAt || null,
        canvasSize: legacyResult.data.canvasSize || { width: 900, height: 600 },
        components: legacyResult.data.components,
        paths: [],
      };

      const migratedData: MultiCanvasStorageData = {
        schemaVersion: 2,
        activeCanvasId: 'canvas-default',
        canvases: [migratedCanvas],
      };

      // Persist migrated format to v2 immediately
      saveAllCanvases(migratedData);
      return { status: 'success', data: migratedData };
    }

    if (legacyResult.status === 'corrupt') {
      return { status: 'corrupt', error: legacyResult.error };
    }

    return { status: 'empty' };
  } catch (e) {
    return {
      status: 'corrupt',
      error: `Could not access localStorage: ${e instanceof Error ? e.message : 'Storage access error'}`,
    };
  }
}

/**
 * Safely persists multi-canvas storage data to browser localStorage.
 */
export function saveAllCanvases(data: MultiCanvasStorageData): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }

    const serialized = JSON.stringify(data, null, 2);
    window.localStorage.setItem(MULTI_CANVAS_STORAGE_KEY, serialized);

    // Also sync the active canvas to legacy v1 storage for backwards compatibility
    const activeCanvas = data.canvases.find((c) => c.id === data.activeCanvasId);
    if (activeCanvas) {
      const legacyData: LayoutExportData = {
        schemaVersion: 1,
        exportedAt: activeCanvas.updatedAt,
        canvasSize: activeCanvas.canvasSize,
        components: activeCanvas.components,
        paths: activeCanvas.paths || [],
        dividers: activeCanvas.dividers || [],
      };
      window.localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(legacyData, null, 2));
    }

    return true;
  } catch (e) {
    console.error('Failed to save multi-canvas layout data to localStorage:', e);
    return false;
  }
}

