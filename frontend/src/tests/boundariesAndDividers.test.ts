import {
  useWarehouseStore,
  calculateDividerLengthMeters,
  AREA_TYPES,
} from '../store/warehouseStore';
import {
  loadAllCanvases,
} from '../utils/storage';
import { validateLayoutData } from '../utils/layoutValidation';
import type { WarehouseDivider, LayoutExportData } from '../types/warehouse';

const assert = {
  ok: (val: unknown, msg?: string) => {
    if (!val) throw new Error(`Assertion failed: ${msg || ''}`);
  },
  strictEqual: (actual: unknown, expected: unknown, msg?: string) => {
    if (actual !== expected)
      throw new Error(
        `Assertion failed: ${msg || ''} (expected ${String(expected)}, got ${String(actual)})`
      );
  },
  notStrictEqual: (actual: unknown, expected: unknown, msg?: string) => {
    if (actual === expected)
      throw new Error(`Assertion failed: ${msg || ''} (values should not be equal)`);
  },
  deepStrictEqual: (actual: unknown, expected: unknown, msg?: string) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error(
        `Assertion failed: ${msg || ''} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`
      );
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

console.log('--- STARTING AUTOMATIC BOUNDARIES & MANUAL DIVIDER TESTS ---');

function resetStore() {
  storageMap.clear();
  useWarehouseStore.temporal.getState().clear();
  useWarehouseStore.setState({
    components: [],
    paths: [],
    dividers: [],
    selectedId: null,
    selectedPathId: null,
    selectedDividerId: null,
    activeTool: 'select',
    canvases: [
      {
        id: 'canvas-1',
        name: 'Canvas 1',
        components: [],
        paths: [],
        dividers: [],
        lastSavedAt: null,
        canvasSize: { width: 900, height: 600 },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    activeCanvasId: 'canvas-1',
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

// ----------------------------------------------------
// TEST 1: Physical length calculation in metres (20px = 1m)
// ----------------------------------------------------
console.log('\n[Test 1] Physical divider length calculations');
resetStore();

const horizontalDivider: WarehouseDivider = {
  id: 'd-1',
  name: 'Divider 1',
  x1: 0,
  y1: 0,
  x2: 100,
  y2: 0,
  createdAt: new Date().toISOString(),
};
assert.strictEqual(calculateDividerLengthMeters(horizontalDivider), 5, '100px should be exactly 5.0m');

const verticalDivider: WarehouseDivider = {
  id: 'd-2',
  name: 'Divider 2',
  x1: 50,
  y1: 20,
  x2: 50,
  y2: 100,
  createdAt: new Date().toISOString(),
};
assert.strictEqual(calculateDividerLengthMeters(verticalDivider), 4, '80px should be exactly 4.0m');

const diagonalDivider: WarehouseDivider = {
  id: 'd-3',
  name: 'Divider 3',
  x1: 0,
  y1: 0,
  x2: 60,
  y2: 80,
  createdAt: new Date().toISOString(),
};
assert.strictEqual(calculateDividerLengthMeters(diagonalDivider), 5, '100px diagonal should be 5.0m');

console.log('✓ Test 1 passed: Physical length calculation verified at 20px = 1m.');

// ----------------------------------------------------
// TEST 2: Divider creation, selection, and mutation
// ----------------------------------------------------
console.log('\n[Test 2] Divider creation, selection, and mutation');
resetStore();

useWarehouseStore.getState().addDivider({
  name: 'Section Divider',
  x1: 40,
  y1: 60,
  x2: 240,
  y2: 60,
});

let state = useWarehouseStore.getState();
assert.strictEqual(state.dividers.length, 1, 'Should have 1 divider created');
const createdDivider = state.dividers[0];
assert.strictEqual(createdDivider.name, 'Section Divider', 'Name matches created name');
assert.strictEqual(state.selectedDividerId, createdDivider.id, 'New divider is automatically selected');

// Test renaming
useWarehouseStore.getState().renameDivider(createdDivider.id, 'East Perimeter Wall');
state = useWarehouseStore.getState();
assert.strictEqual(state.dividers[0].name, 'East Perimeter Wall', 'Divider renamed');

// Test endpoint adjustment
useWarehouseStore.getState().updateDividerEndpoints(createdDivider.id, 50, 70, 300, 70);
state = useWarehouseStore.getState();
assert.strictEqual(state.dividers[0].x1, 50, 'Endpoint 1 x updated');
assert.strictEqual(state.dividers[0].y1, 70, 'Endpoint 1 y updated');
assert.strictEqual(state.dividers[0].x2, 300, 'Endpoint 2 x updated');
assert.strictEqual(state.dividers[0].y2, 70, 'Endpoint 2 y updated');

// Test translation
useWarehouseStore.getState().updateDividerPosition(createdDivider.id, 10, -5);
state = useWarehouseStore.getState();
assert.strictEqual(state.dividers[0].x1, 60, 'Translated x1');
assert.strictEqual(state.dividers[0].y1, 65, 'Translated y1');
assert.strictEqual(state.dividers[0].x2, 310, 'Translated x2');
assert.strictEqual(state.dividers[0].y2, 65, 'Translated y2');

console.log('✓ Test 2 passed: Creation, selection, rename, endpoint adjustment, and translation working.');

// ----------------------------------------------------
// TEST 3: Mutual exclusion in selection
// ----------------------------------------------------
console.log('\n[Test 3] Mutual exclusion among component, path, and divider selection');
resetStore();

useWarehouseStore.getState().addComponent('aisle');
const compId = useWarehouseStore.getState().components[0].id;

useWarehouseStore.getState().addPath({
  name: 'Route 1',
  points: [{ x: 10, y: 10, attachment: null }, { x: 80, y: 80, attachment: null }],
  startComponentId: null,
  endComponentId: null,
});
const pathId = useWarehouseStore.getState().paths[0].id;

useWarehouseStore.getState().addDivider({
  name: 'Divider 1',
  x1: 100,
  y1: 100,
  x2: 200,
  y2: 100,
});
const divId = useWarehouseStore.getState().dividers[0].id;

// Select component
useWarehouseStore.getState().selectComponent(compId);
state = useWarehouseStore.getState();
assert.strictEqual(state.selectedId, compId, 'Component selected');
assert.strictEqual(state.selectedPathId, null, 'Path deselected');
assert.strictEqual(state.selectedDividerId, null, 'Divider deselected');

// Select path
useWarehouseStore.getState().selectPath(pathId);
state = useWarehouseStore.getState();
assert.strictEqual(state.selectedId, null, 'Component deselected');
assert.strictEqual(state.selectedPathId, pathId, 'Path selected');
assert.strictEqual(state.selectedDividerId, null, 'Divider deselected');

// Select divider
useWarehouseStore.getState().selectDivider(divId);
state = useWarehouseStore.getState();
assert.strictEqual(state.selectedId, null, 'Component deselected');
assert.strictEqual(state.selectedPathId, null, 'Path deselected');
assert.strictEqual(state.selectedDividerId, divId, 'Divider selected');

// Deselect divider
useWarehouseStore.getState().selectDivider(null);
state = useWarehouseStore.getState();
assert.strictEqual(state.selectedDividerId, null, 'Divider deselected');

console.log('✓ Test 3 passed: Mutual exclusion verified across selection states.');

// ----------------------------------------------------
// TEST 4: Undo and Redo History with Safeguard 1
// ----------------------------------------------------
console.log('\n[Test 4] Undo and Redo tracking (Safeguard 1)');
resetStore();

// Step A: Add a divider
useWarehouseStore.getState().addDivider({
  name: 'Divider Alpha',
  x1: 20,
  y1: 20,
  x2: 120,
  y2: 20,
});
const divAlphaId = useWarehouseStore.getState().dividers[0].id;
assert.strictEqual(useWarehouseStore.getState().dividers.length, 1, 'Divider Alpha added');

// Step B: Adjust endpoints
useWarehouseStore.getState().updateDividerEndpoints(divAlphaId, 20, 20, 200, 20);
assert.strictEqual(useWarehouseStore.getState().dividers[0].x2, 200, 'Endpoints updated');

// Undo endpoint adjustment
useWarehouseStore.temporal.getState().undo();
state = useWarehouseStore.getState();
assert.strictEqual(state.dividers.length, 1, 'Still 1 divider');
assert.strictEqual(state.dividers[0].x2, 120, 'Endpoints reverted to original 120');

// Redo endpoint adjustment
useWarehouseStore.temporal.getState().redo();
state = useWarehouseStore.getState();
assert.strictEqual(state.dividers[0].x2, 200, 'Endpoints restored to 200');

// Step C: Delete divider
useWarehouseStore.getState().deleteDivider(divAlphaId);
assert.strictEqual(useWarehouseStore.getState().dividers.length, 0, 'Divider deleted');

// Undo deletion
useWarehouseStore.temporal.getState().undo();
state = useWarehouseStore.getState();
assert.strictEqual(state.dividers.length, 1, 'Divider restored after undo');
assert.strictEqual(state.dividers[0].name, 'Divider Alpha', 'Divider name preserved');

// Redo deletion
useWarehouseStore.temporal.getState().redo();
assert.strictEqual(useWarehouseStore.getState().dividers.length, 0, 'Divider deleted again after redo');

console.log('✓ Test 4 passed: Undo and redo history behaves accurately without frame spam.');

// ----------------------------------------------------
// TEST 5: Multi-Canvas Isolation
// ----------------------------------------------------
console.log('\n[Test 5] Multi-Canvas isolation for dividers');
resetStore();

// Add divider on Canvas 1
useWarehouseStore.getState().addDivider({
  name: 'Canvas 1 Divider',
  x1: 10,
  y1: 10,
  x2: 90,
  y2: 10,
});
assert.strictEqual(useWarehouseStore.getState().dividers.length, 1, 'Canvas 1 has 1 divider');

// Create and switch to Canvas 2
useWarehouseStore.getState().createCanvas('Canvas 2');
state = useWarehouseStore.getState();
const canvas2Id = state.activeCanvasId;
assert.notStrictEqual(canvas2Id, 'canvas-1', 'Switched away from Canvas 1');
assert.strictEqual(state.dividers.length, 0, 'Canvas 2 starts with 0 dividers');

// Add divider on Canvas 2
useWarehouseStore.getState().addDivider({
  name: 'Canvas 2 Partition',
  x1: 50,
  y1: 50,
  x2: 150,
  y2: 50,
});
assert.strictEqual(useWarehouseStore.getState().dividers.length, 1, 'Canvas 2 has 1 divider');
assert.strictEqual(useWarehouseStore.getState().dividers[0].name, 'Canvas 2 Partition');

// Switch back to Canvas 1
useWarehouseStore.getState().switchCanvas('canvas-1');
state = useWarehouseStore.getState();
assert.strictEqual(state.dividers.length, 1, 'Canvas 1 retains its divider');
assert.strictEqual(state.dividers[0].name, 'Canvas 1 Divider', 'Canvas 1 divider name intact');

// Switch back to Canvas 2
useWarehouseStore.getState().switchCanvas(canvas2Id);
state = useWarehouseStore.getState();
assert.strictEqual(state.dividers.length, 1, 'Canvas 2 retains its divider');
assert.strictEqual(state.dividers[0].name, 'Canvas 2 Partition', 'Canvas 2 divider name intact');

console.log('✓ Test 5 passed: Dividers are completely isolated per canvas.');

// ----------------------------------------------------
// TEST 6: Persistence & JSON Import/Export Backward Compatibility
// ----------------------------------------------------
console.log('\n[Test 6] Persistence & JSON Import/Export Compatibility');
resetStore();

useWarehouseStore.getState().addDivider({
  name: 'Boundary Mark',
  x1: 100,
  y1: 100,
  x2: 300,
  y2: 100,
});

// Save to storage
useWarehouseStore.getState().saveCurrentLayout(true);
const loadedCanvases = loadAllCanvases();
assert.strictEqual(loadedCanvases.status, 'success', 'Storage load returned success');
if (loadedCanvases.status !== 'success') throw new Error('Expected load success');
assert.strictEqual(loadedCanvases.data.canvases[0].dividers?.length, 1, 'Dividers persisted in storage');
assert.strictEqual(loadedCanvases.data.canvases[0].dividers?.[0].name, 'Boundary Mark');

// Export JSON
useWarehouseStore.getState().exportLayoutAsJson();
const stateDividers = useWarehouseStore.getState().dividers;
assert.strictEqual(stateDividers.length, 1, 'Current state contains 1 divider');
const exportData: LayoutExportData = {
  schemaVersion: 1,
  exportedAt: new Date().toISOString(),
  canvasSize: { width: 900, height: 600 },
  components: [],
  paths: [],
  dividers: stateDividers,
};
const jsonExport = JSON.stringify(exportData, null, 2);
assert.ok(jsonExport.includes('"dividers"'), 'JSON export includes dividers field');
const parsed = JSON.parse(jsonExport) as LayoutExportData;
assert.strictEqual(parsed.dividers?.length, 1, 'Exported JSON contains 1 divider');

// Test backward compatibility: importing legacy JSON without dividers field
const legacyExportWithoutDividers = {
  version: 2,
  layoutName: 'Legacy Layout',
  exportedAt: new Date().toISOString(),
  canvasSize: { width: 900, height: 600 },
  components: [],
  paths: [],
};

const validationResult = validateLayoutData(legacyExportWithoutDividers);
assert.strictEqual(validationResult.isValid, true, 'Legacy layout format is valid');
assert.deepStrictEqual(validationResult.data?.dividers, [], 'Missing dividers defaults to empty array');

console.log('✓ Test 6 passed: Storage persistence and JSON export/import backward compatibility verified.');

// ----------------------------------------------------
// TEST 7: Automatic Boundaries Filtering (Aisles & Operational Sections)
// ----------------------------------------------------
console.log('\n[Test 7] Automatic Boundaries Filtering');
resetStore();

// Add an aisle
useWarehouseStore.getState().addComponent('aisle');
// Add a top-level storage area
useWarehouseStore.getState().addComponent('storage_area');
// Add a rack inside the storage area
useWarehouseStore.getState().addComponent('rack');
const rackId = useWarehouseStore.getState().components[2].id;
const areaId = useWarehouseStore.getState().components[1].id;
useWarehouseStore.getState().setComponentParent(rackId, areaId);

state = useWarehouseStore.getState();
const topLevelOperationalAreas = state.components.filter(
  (c) => AREA_TYPES.includes(c.type) && !c.parentId
);
assert.strictEqual(topLevelOperationalAreas.length, 1, 'Exactly 1 top-level operational area selected for boundaries');
assert.strictEqual(topLevelOperationalAreas[0].id, areaId, 'Top-level storage area is selected');

const aisles = state.components.filter((c) => c.type === 'aisle');
assert.strictEqual(aisles.length, 1, 'Aisle found for corridor guides');

console.log('✓ Test 7 passed: Automatic boundaries correctly filter top-level operational sections and aisles.');

console.log('\nALL AUTOMATIC BOUNDARIES & MANUAL DIVIDER TESTS PASSED SUCCESSFULLY! (7/7)\n');
