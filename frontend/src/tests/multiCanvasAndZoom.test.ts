import {
  MULTI_CANVAS_STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  loadAllCanvases,
  saveAllCanvases,
  saveLayoutToStorage,
} from '../utils/storage';
import { useWarehouseStore } from '../store/warehouseStore';
import type { MultiCanvasStorageData } from '../types/warehouse';

const assert = {
  ok: (val: unknown, msg?: string) => {
    if (!val) throw new Error(`Assertion failed: ${msg || ''}`);
  },
  strictEqual: (actual: unknown, expected: unknown, msg?: string) => {
    if (actual !== expected)
      throw new Error(`Assertion failed: ${msg || ''} (expected ${String(expected)}, got ${String(actual)})`);
  },
  notStrictEqual: (actual: unknown, expected: unknown, msg?: string) => {
    if (actual === expected)
      throw new Error(`Assertion failed: ${msg || ''} (values should not be equal)`);
  },
  deepStrictEqual: (actual: unknown, expected: unknown, msg?: string) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error(`Assertion failed: ${msg || ''} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
    }
  },
};

// Mock localStorage for Node test runner
const storageMap = new Map<string, string>();
const mockLocalStorage = {
  getItem: (key: string) => storageMap.get(key) || null,
  setItem: (key: string, value: string) => storageMap.set(key, value),
  removeItem: (key: string) => storageMap.delete(key),
  clear: () => storageMap.clear(),
};

(globalThis as unknown as { localStorage: typeof mockLocalStorage }).localStorage = mockLocalStorage;
(globalThis as unknown as { window: { localStorage: typeof mockLocalStorage } }).window = {
  localStorage: mockLocalStorage,
};

console.log('--- STARTING MULTI-CANVAS AND SCALABLE NAVIGATION TESTS ---');

function resetTestState() {
  storageMap.clear();
  useWarehouseStore.temporal.getState().clear();
  useWarehouseStore.setState({
    components: [],
    selectedId: null,
    canvases: [
      {
        id: 'canvas-default',
        name: 'Main Layout',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastSavedAt: null,
        canvasSize: { width: 900, height: 600 },
        components: [],
      },
    ],
    activeCanvasId: 'canvas-default',
    zoom: 1,
    panOffset: { x: 0, y: 0 },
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
  });
}

// ==========================================
// Test 1: Scalable Canvas Navigation Controls
// ==========================================
console.log('1. Testing Zoom, Pan, Fit to Screen, and Reset View...');
resetTestState();
const store = useWarehouseStore.getState();

// Initial zoom & pan
assert.strictEqual(store.zoom, 1, 'Initial zoom should be 100%');
assert.deepStrictEqual(store.panOffset, { x: 0, y: 0 }, 'Initial pan should be (0, 0)');

// Zoom clamping (min 0.25, max 3.0)
store.setZoom(0.1);
assert.strictEqual(useWarehouseStore.getState().zoom, 0.25, 'Zoom should be clamped to MIN 0.25');

store.setZoom(5.0);
assert.strictEqual(useWarehouseStore.getState().zoom, 3.0, 'Zoom should be clamped to MAX 3.0');

store.setZoom(1.5);
store.setPanOffset({ x: 120, y: -80 });
assert.strictEqual(useWarehouseStore.getState().zoom, 1.5);
assert.deepStrictEqual(useWarehouseStore.getState().panOffset, { x: 120, y: -80 });

// Reset view
store.resetView();
assert.strictEqual(useWarehouseStore.getState().zoom, 1, 'Reset view should restore 100% zoom');
assert.deepStrictEqual(useWarehouseStore.getState().panOffset, { x: 0, y: 0 }, 'Reset view should restore (0, 0) pan');

// Fit to screen with components
store.addComponent('rack');
const rackComp = useWarehouseStore.getState().components[0];
assert.ok(rackComp, 'Rack should be added');
store.fitToScreen();
const fitZoom = useWarehouseStore.getState().zoom;
assert.ok(fitZoom >= 0.25 && fitZoom <= 2.0, `Fit zoom (${fitZoom}) should be within reasonable bounds`);
console.log('✓ Scalable navigation operations and limits verified');

// ==========================================
// Test 2: Coordinate & Measurement Independence Under Zoom
// ==========================================
console.log('2. Verifying zooming does not mutate component model coordinates or dimensions...');
const beforeX = rackComp.x;
const beforeY = rackComp.y;
const beforeWidth = rackComp.width;
const beforeHeight = rackComp.height;
const beforePhysicalW = rackComp.physicalWidth;

store.setZoom(2.5);
store.setPanOffset({ x: 400, y: 250 });

const rackAfterZoom = useWarehouseStore.getState().components.find((c) => c.id === rackComp.id)!;
assert.strictEqual(rackAfterZoom.x, beforeX, 'X coordinate in model must not change with zoom');
assert.strictEqual(rackAfterZoom.y, beforeY, 'Y coordinate in model must not change with zoom');
assert.strictEqual(rackAfterZoom.width, beforeWidth, 'Pixel width in model must not change with zoom');
assert.strictEqual(rackAfterZoom.height, beforeHeight, 'Pixel height in model must not change with zoom');
assert.strictEqual(rackAfterZoom.physicalWidth, beforePhysicalW, 'Physical dimensions must not change with zoom');
console.log('✓ Component model coordinates and physical dimensions remain completely independent of zoom');

// ==========================================
// Test 3: Creating Multiple Canvases
// ==========================================
console.log('3. Testing creation of multiple independent canvases...');
resetTestState();

// Initialize canvas 1
const canvas1Id = useWarehouseStore.getState().activeCanvasId;
useWarehouseStore.getState().renameCanvas(canvas1Id, 'Warehouse Zone A');
useWarehouseStore.getState().addComponent('storage_area');
useWarehouseStore.getState().addComponent('rack');

assert.strictEqual(useWarehouseStore.getState().components.length, 2, 'Zone A should have 2 components');

// Create canvas 2
const canvas2Id = useWarehouseStore.getState().createCanvas('Warehouse Zone B');
assert.notStrictEqual(canvas1Id, canvas2Id, 'New canvas should have unique ID');
assert.strictEqual(useWarehouseStore.getState().activeCanvasId, canvas2Id);
assert.strictEqual(useWarehouseStore.getState().components.length, 0, 'New canvas should start blank');
assert.strictEqual(useWarehouseStore.getState().canvases.length, 2, 'Total canvases count should be 2');

// Add component to canvas 2
useWarehouseStore.getState().addComponent('loading_dock');
assert.strictEqual(useWarehouseStore.getState().components.length, 1, 'Zone B should have 1 component');
console.log('✓ Multiple independent canvases created successfully');

// ==========================================
// Test 4: Switching Between Canvases Without Mixing Data
// ==========================================
console.log('4. Testing switching between canvases with data isolation...');
// Switch back to canvas 1
const switchedToA = useWarehouseStore.getState().switchCanvas(canvas1Id);
assert.ok(switchedToA, 'Switching to canvas 1 should succeed');
assert.strictEqual(useWarehouseStore.getState().activeCanvasId, canvas1Id);
assert.strictEqual(useWarehouseStore.getState().components.length, 2, 'Zone A must retain its 2 components');
assert.strictEqual(useWarehouseStore.getState().components[0].type, 'storage_area');
assert.strictEqual(useWarehouseStore.getState().components[1].type, 'rack');

// Switch to canvas 2
const switchedToB = useWarehouseStore.getState().switchCanvas(canvas2Id);
assert.ok(switchedToB, 'Switching to canvas 2 should succeed');
assert.strictEqual(useWarehouseStore.getState().activeCanvasId, canvas2Id);
assert.strictEqual(useWarehouseStore.getState().components.length, 1, 'Zone B must retain its 1 loading_dock');
assert.strictEqual(useWarehouseStore.getState().components[0].type, 'loading_dock');
console.log('✓ Switching between canvases cleanly preserves separate components and layouts');

// ==========================================
// Test 5: Renaming Canvases
// ==========================================
console.log('5. Testing canvas rename behaviour and validation...');
// Blank name rejection
const blankRenamed = useWarehouseStore.getState().renameCanvas(canvas2Id, '   ');
assert.strictEqual(blankRenamed, false, 'Blank canvas name must be rejected');
assert.strictEqual(useWarehouseStore.getState().canvases.find((c) => c.id === canvas2Id)?.name, 'Warehouse Zone B');

// Valid rename
const validRenamed = useWarehouseStore.getState().renameCanvas(canvas2Id, 'Inbound Receiving');
assert.strictEqual(validRenamed, true, 'Valid canvas rename must succeed');
assert.strictEqual(useWarehouseStore.getState().canvases.find((c) => c.id === canvas2Id)?.name, 'Inbound Receiving');
assert.strictEqual(canvas2Id, useWarehouseStore.getState().activeCanvasId, 'Canvas ID must remain unchanged when renaming');
console.log('✓ Canvas renaming validated and persisted without altering IDs');

// ==========================================
// Test 6: Deleting Canvases Safely
// ==========================================
console.log('6. Testing deleting canvases safely, including active canvas deletion...');
// Create a third canvas
const canvas3Id = useWarehouseStore.getState().createCanvas('Zone C');
assert.strictEqual(useWarehouseStore.getState().canvases.length, 3);

// Delete canvas 3 (currently active)
useWarehouseStore.getState().deleteCanvas(canvas3Id);
assert.strictEqual(useWarehouseStore.getState().canvases.length, 2, 'Canvases count should decrease to 2');
assert.ok(useWarehouseStore.getState().activeCanvasId !== canvas3Id, 'Active canvas should automatically switch away from deleted canvas');
assert.ok(useWarehouseStore.getState().canvases.some((c) => c.id === useWarehouseStore.getState().activeCanvasId), 'Active canvas must be one of the remaining canvases');

// Test deleting down to zero canvases: system must recreate a fresh valid canvas
const remaining1 = useWarehouseStore.getState().canvases[0].id;
useWarehouseStore.getState().deleteCanvas(remaining1);
const remaining2 = useWarehouseStore.getState().canvases[0].id;
useWarehouseStore.getState().deleteCanvas(remaining2);

assert.strictEqual(useWarehouseStore.getState().canvases.length, 1, 'Deleting all canvases must create a fresh default canvas');
assert.ok(Boolean(useWarehouseStore.getState().activeCanvasId), 'System must never be left without an active canvas ID');
assert.strictEqual(useWarehouseStore.getState().components.length, 0, 'Fresh canvas starts empty');
console.log('✓ Deleting canvases handled safely with automatic fallback');

// ==========================================
// Test 7: Persistence and Reload of Multi-Canvas Storage
// ==========================================
console.log('7. Testing multi-canvas persistence and reload in v2 storage...');
resetTestState();

const testCanvases: MultiCanvasStorageData = {
  schemaVersion: 2,
  activeCanvasId: 'canvas-dock',
  canvases: [
    {
      id: 'canvas-main',
      name: 'Main Distribution Center',
      createdAt: '2026-10-10T10:00:00Z',
      updatedAt: '2026-10-10T10:30:00Z',
      lastSavedAt: '2026-10-10T10:30:00Z',
      canvasSize: { width: 1000, height: 700 },
      components: [
        {
          id: 'comp-1',
          type: 'aisle',
          name: 'Aisle 1',
          x: 100,
          y: 100,
          width: 260,
          height: 70,
          physicalWidth: 13,
          physicalLength: 3.5,
          isVerified: true,
        },
      ],
    },
    {
      id: 'canvas-dock',
      name: 'Crossdock Facility',
      createdAt: '2026-10-11T09:00:00Z',
      updatedAt: '2026-10-11T09:15:00Z',
      lastSavedAt: '2026-10-11T09:15:00Z',
      canvasSize: { width: 800, height: 500 },
      components: [
        {
          id: 'comp-2',
          type: 'loading_dock',
          name: 'Dock Bay A',
          x: 40,
          y: 40,
          width: 220,
          height: 120,
          physicalWidth: 11,
          physicalLength: 6,
          isVerified: true,
        },
      ],
    },
  ],
};

saveAllCanvases(testCanvases);
const loadResult = loadAllCanvases();
assert.strictEqual(loadResult.status, 'success');
if (loadResult.status === 'success') {
  assert.strictEqual(loadResult.data.schemaVersion, 2);
  assert.strictEqual(loadResult.data.activeCanvasId, 'canvas-dock');
  assert.strictEqual(loadResult.data.canvases.length, 2);
  assert.strictEqual(loadResult.data.canvases[0].name, 'Main Distribution Center');
  assert.strictEqual(loadResult.data.canvases[1].name, 'Crossdock Facility');
}
console.log('✓ Multi-canvas v2 storage persists and reloads correctly');

// ==========================================
// Test 8: Transparent Migration from Legacy v1 Format
// ==========================================
console.log('8. Testing migration from legacy v1 single-layout format...');
resetTestState();

// Simulate legacy v1 data existing in localStorage
const legacyLayout = {
  schemaVersion: 1,
  exportedAt: '2026-10-09T14:20:00Z',
  canvasSize: { width: 950, height: 650 },
  components: [
    {
      id: 'legacy-rack-1',
      type: 'rack' as const,
      name: 'Storage Rack 101',
      x: 120,
      y: 150,
      width: 160,
      height: 70,
      physicalWidth: 8,
      physicalLength: 3.5,
      isVerified: true,
    },
  ],
};

saveLayoutToStorage(legacyLayout);
// Verify v2 is absent
assert.strictEqual(mockLocalStorage.getItem(MULTI_CANVAS_STORAGE_KEY), null);
// Verify v1 is present
assert.ok(mockLocalStorage.getItem(LEGACY_STORAGE_KEY) !== null);

// Load all canvases: should detect v1 and migrate to v2 seamlessly
const migrationResult = loadAllCanvases();
assert.strictEqual(migrationResult.status, 'success', 'Migration must succeed');
if (migrationResult.status === 'success') {
  assert.strictEqual(migrationResult.data.schemaVersion, 2);
  assert.strictEqual(migrationResult.data.canvases.length, 1);
  const migrated = migrationResult.data.canvases[0];
  assert.strictEqual(migrated.name, 'Main Layout');
  assert.strictEqual(migrated.components.length, 1);
  assert.strictEqual(migrated.components[0].id, 'legacy-rack-1');
  assert.strictEqual(migrated.components[0].name, 'Storage Rack 101');
}

// Verify v2 was persisted
assert.ok(mockLocalStorage.getItem(MULTI_CANVAS_STORAGE_KEY) !== null, 'Migrated v2 storage must be written');
console.log('✓ Legacy v1 storage successfully migrated to v2 without data loss');

// ==========================================
// Test 9: Active Canvas Isolation on JSON Import
// ==========================================
console.log('9. Testing JSON import affects active canvas only...');
resetTestState();

const baseId = useWarehouseStore.getState().activeCanvasId;
useWarehouseStore.getState().renameCanvas(baseId, 'Existing Layout');
useWarehouseStore.getState().addComponent('aisle');

const otherId = useWarehouseStore.getState().createCanvas('Other Layout');
useWarehouseStore.getState().addComponent('loading_dock');

// Switch back to baseId
useWarehouseStore.getState().switchCanvas(baseId);

// Import into baseId
const importPayload = {
  schemaVersion: 1,
  exportedAt: new Date().toISOString(),
  canvasSize: { width: 900, height: 600 },
  components: [
    {
      id: 'imported-rack-99',
      type: 'rack' as const,
      name: 'Imported Rack 99',
      x: 200,
      y: 200,
      width: 160,
      height: 70,
      physicalWidth: 8,
      physicalLength: 3.5,
      isVerified: true,
    },
  ],
};

useWarehouseStore.getState().importLayout(importPayload);

// Verify active canvas has imported component
assert.strictEqual(useWarehouseStore.getState().components.length, 1);
assert.strictEqual(useWarehouseStore.getState().components[0].id, 'imported-rack-99');

// Switch to otherId and verify it was NOT affected by the import
useWarehouseStore.getState().switchCanvas(otherId);
assert.strictEqual(useWarehouseStore.getState().components.length, 1);
assert.strictEqual(useWarehouseStore.getState().components[0].type, 'loading_dock', 'Other canvas components must remain intact');
console.log('✓ JSON import applies strictly to active canvas without polluting other canvases');

// ==========================================
// Test 10: Undo/Redo Isolation Between Canvases
// ==========================================
console.log('10. Testing undo/redo isolation between canvases...');
resetTestState();

const c1 = useWarehouseStore.getState().activeCanvasId;
useWarehouseStore.getState().addComponent('rack');
assert.strictEqual(useWarehouseStore.getState().components.length, 1);

// Switch to new canvas C2
useWarehouseStore.getState().createCanvas('Canvas 2');
assert.strictEqual(useWarehouseStore.getState().components.length, 0);

// Undo on Canvas 2 should NOT undo actions from Canvas 1!
const canUndoC2 = useWarehouseStore.temporal.getState().pastStates.length > 0;
assert.strictEqual(canUndoC2, false, 'Undo history must be cleared upon switching/creating canvases');

useWarehouseStore.getState().addComponent('bay');
assert.strictEqual(useWarehouseStore.getState().components.length, 1);
useWarehouseStore.temporal.getState().undo();
assert.strictEqual(useWarehouseStore.getState().components.length, 0, 'Undo on C2 only undoes C2 actions');

// Switch back to C1
useWarehouseStore.getState().switchCanvas(c1);
assert.strictEqual(useWarehouseStore.getState().components.length, 1, 'C1 component must remain intact');
console.log('✓ Undo/redo history is completely isolated between canvases');

// ==========================================
// Test 11: Validation Preservation in Multi-Canvas
// ==========================================
console.log('11. Testing validation and parent-child containment across multiple canvases...');
resetTestState();

// In Canvas 1, add area and rack
useWarehouseStore.getState().addComponent('storage_area');
const area = useWarehouseStore.getState().components[0];
useWarehouseStore.getState().addComponent('rack');
const rack = useWarehouseStore.getState().components[1];

// Move rack inside area and set parent
useWarehouseStore.getState().updateComponentPosition(rack.id, area.x + 10, area.y + 10);
const assigned = useWarehouseStore.getState().setComponentParent(rack.id, area.id);
assert.strictEqual(assigned, true, 'Parent assignment inside boundary must succeed');

// Switch away to Canvas 2
useWarehouseStore.getState().createCanvas('Temp Canvas');
useWarehouseStore.getState().addComponent('loading_dock');

// Switch back to Canvas 1
useWarehouseStore.getState().switchCanvas(useWarehouseStore.getState().canvases[0].id);
const reloadedArea = useWarehouseStore.getState().components.find((c) => c.type === 'storage_area')!;
const reloadedRack = useWarehouseStore.getState().components.find((c) => c.type === 'rack')!;
assert.strictEqual(reloadedRack.parentId, reloadedArea.id, 'Parent relationship must survive canvas switching');
console.log('✓ Validation and parent-child hierarchy properly preserved across canvas switching');

console.log('--- ALL MULTI-CANVAS AND SCALABLE NAVIGATION TESTS PASSED SUCCESSFULLY! ---');
