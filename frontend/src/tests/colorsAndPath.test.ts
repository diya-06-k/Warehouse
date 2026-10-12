import {
  getComponentColor,
  ALL_COMPONENT_TYPES,
} from '../utils/colors';
import {
  useWarehouseStore,
  calculatePathLengthMeters,
} from '../store/warehouseStore';
import {
  saveAllCanvases,
  loadAllCanvases,
} from '../utils/storage';
import { validateLayoutData } from '../utils/layoutValidation';
import type { WarehouseComponent, WarehousePath, PathPoint } from '../types/warehouse';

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

console.log('--- STARTING COMPONENT COLOURS & PATH TOOL TESTS ---');

function resetStore() {
  storageMap.clear();
  useWarehouseStore.temporal.getState().clear();
  useWarehouseStore.setState({
    components: [],
    paths: [],
    selectedId: null,
    selectedPathId: null,
    activeTool: 'select',
    canvases: [
      {
        id: 'canvas-default',
        name: 'Main Floor',
        components: [],
        paths: [],
        canvasSize: { width: 1600, height: 1000 },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastSavedAt: null,
      },
    ],
    activeCanvasId: 'canvas-default',
  });
}

function runTests() {
  // TEST 1: Palette configuration & color consistency
  console.log('Test 1: Component colour palette completeness');
  assert.strictEqual(ALL_COMPONENT_TYPES.length, 9, 'Should have 9 component types defined');
  for (const type of ALL_COMPONENT_TYPES) {
    const pal = getComponentColor(type);
    assert.ok(pal.fill.startsWith('#') || pal.fill.startsWith('rgb'), `Valid fill for ${type}`);
    assert.ok(pal.stroke.startsWith('#') || pal.stroke.startsWith('rgb'), `Valid stroke for ${type}`);
    assert.ok(pal.text.startsWith('#'), `Valid text color for ${type}`);
    assert.ok(pal.label.length > 0, `Valid label for ${type}`);
  }
  console.log('  ✓ All 9 component types have valid palette entries');

  // TEST 2: Physical conversion & path distance calculation
  console.log('Test 2: Physical scale & path length calculation (20px = 1m)');
  const straightLine: PathPoint[] = [
    { x: 0, y: 0 },
    { x: 100, y: 0 }, // 100px / 20 = 5.0m
  ];
  assert.strictEqual(calculatePathLengthMeters(straightLine), 5.0, '100px straight line is 5.0m');

  const rightAngle: PathPoint[] = [
    { x: 0, y: 0 },
    { x: 60, y: 0 },  // 60px / 20 = 3m
    { x: 60, y: 80 }, // 80px / 20 = 4m; total = 7m
  ];
  assert.strictEqual(calculatePathLengthMeters(rightAngle), 7.0, '3m + 4m right angle is 7.0m');

  const diagonal: PathPoint[] = [
    { x: 0, y: 0 },
    { x: 60, y: 80 }, // sqrt(60^2 + 80^2) = 100px / 20 = 5.0m
  ];
  assert.strictEqual(calculatePathLengthMeters(diagonal), 5.0, '100px diagonal is 5.0m');
  console.log('  ✓ Distance conversion accurately reports metres');

  // TEST 3: Path Creation and Selection
  console.log('Test 3: Path creation and mutual selection exclusivity');
  resetStore();
  const samplePath: Omit<WarehousePath, 'id' | 'createdAt'> = {
    name: 'Route 1',
    points: [
      { x: 50, y: 50 },
      { x: 150, y: 50 },
      { x: 150, y: 200 },
    ],
    startComponentId: null,
    endComponentId: null,
  };
  useWarehouseStore.getState().addPath(samplePath);

  let state = useWarehouseStore.getState();
  assert.strictEqual(state.paths.length, 1, 'Path added to store');
  const pathId = state.paths[0].id;
  assert.strictEqual(state.selectedPathId, pathId, 'Newly added path is selected');
  assert.strictEqual(state.selectedId, null, 'Component selection cleared when path selected');
  assert.strictEqual(state.activeTool, 'select', 'Tool resets to select after path creation');

  // Selecting a component clears path selection
  const comp1: WarehouseComponent = {
    id: 'rack-1',
    type: 'rack',
    name: 'Rack 1',
    x: 200,
    y: 200,
    width: 100,
    height: 60,
  };
  useWarehouseStore.setState({ components: [comp1] });
  useWarehouseStore.getState().selectComponent(comp1.id);
  state = useWarehouseStore.getState();
  assert.strictEqual(state.selectedId, comp1.id, 'Component is selected');
  assert.strictEqual(state.selectedPathId, null, 'Path selection is cleared');

  // Selecting path clears component selection
  useWarehouseStore.getState().selectPath(pathId);
  state = useWarehouseStore.getState();
  assert.strictEqual(state.selectedPathId, pathId, 'Path is selected');
  assert.strictEqual(state.selectedId, null, 'Component selection is cleared');
  console.log('  ✓ Path creation and mutual selection exclusivity verified');

  // TEST 4: Attached endpoints follow component movement
  console.log('Test 4: Attached path endpoint updates when component moves');
  resetStore();
  const dockComp: WarehouseComponent = {
    id: 'dock-1',
    type: 'loading_dock',
    name: 'Dock 1',
    x: 100,
    y: 100,
    width: 80,
    height: 60,
  };
  useWarehouseStore.setState({ components: [dockComp] });

  // Path starts attached to dock-1 at relative offset (40, 60) [bottom edge]
  const connectedPath: Omit<WarehousePath, 'id' | 'createdAt'> = {
    name: 'Dock to Floor Route',
    points: [
      { x: 140, y: 160 }, // on dock-1 (x:100+40, y:100+60)
      { x: 250, y: 160 }, // intermediate bend
      { x: 250, y: 300 }, // free floor destination
    ],
    startComponentId: 'dock-1',
    startAttachment: {
      componentId: 'dock-1',
      relX: 40,
      relY: 60,
      relRatioX: 0.5,
      relRatioY: 1.0,
    },
    endComponentId: null,
  };
  useWarehouseStore.getState().addPath(connectedPath);

  // Move dock-1 from (100, 100) to (180, 140)
  useWarehouseStore.getState().updateComponentPosition('dock-1', 180, 140);

  state = useWarehouseStore.getState();
  const updatedPath = state.paths[0];
  // Start point should move with dock: new x = 180 + 40 = 220, new y = 140 + 60 = 200
  assert.strictEqual(updatedPath.points[0].x, 220, 'Start point X updated with component');
  assert.strictEqual(updatedPath.points[0].y, 200, 'Start point Y updated with component');
  // Intermediate waypoint (250, 160) must NOT move
  assert.strictEqual(updatedPath.points[1].x, 250, 'Intermediate waypoint X preserved');
  assert.strictEqual(updatedPath.points[1].y, 160, 'Intermediate waypoint Y preserved');
  // End point (250, 300) must NOT move
  assert.strictEqual(updatedPath.points[2].x, 250, 'End point X preserved');
  assert.strictEqual(updatedPath.points[2].y, 300, 'End point Y preserved');
  console.log('  ✓ Connected path endpoint followed component movement; intermediate waypoints remained intact');

  // TEST 5: Attached endpoints follow component resizing
  console.log('Test 5: Attached path endpoint updates when component resizes');
  useWarehouseStore.getState().updateComponentDimensions('dock-1', {
    x: 180,
    y: 140,
    width: 120,
    height: 90,
  });
  state = useWarehouseStore.getState();
  const resizedPath = state.paths[0];
  // relRatioX = 0.5, relRatioY = 1.0 => new relX = 60, new relY = 90
  // Dock is at (180, 140) => start point = (180 + 60, 140 + 90) = (240, 230)
  assert.strictEqual(resizedPath.points[0].x, 240, 'Start point X updated proportionally on resize');
  assert.strictEqual(resizedPath.points[0].y, 230, 'Start point Y updated proportionally on resize');
  // Waypoints still preserved
  assert.strictEqual(resizedPath.points[1].x, 250, 'Intermediate waypoint X preserved on resize');
  assert.strictEqual(resizedPath.points[1].y, 160, 'Intermediate waypoint Y preserved on resize');
  console.log('  ✓ Connected path endpoint followed component resize proportionally');

  // TEST 6: Component deletion safely detaches reference without deleting or corrupting path
  console.log('Test 6: Component deletion safely detaches path reference');
  useWarehouseStore.getState().deleteComponent('dock-1');
  state = useWarehouseStore.getState();
  assert.strictEqual(state.components.length, 0, 'Component was deleted');
  assert.strictEqual(state.paths.length, 1, 'Path was NOT deleted when connected component deleted');

  const detachedPath = state.paths[0];
  assert.strictEqual(detachedPath.startComponentId, null, 'startComponentId safely set to null');
  assert.strictEqual(detachedPath.startAttachment, null, 'startAttachment safely set to null');
  // Points geometry remains intact
  assert.strictEqual(detachedPath.points[0].x, 240, 'Path geometry retained after component deletion');
  assert.strictEqual(detachedPath.points[0].y, 230, 'Path geometry retained after component deletion');
  console.log('  ✓ Component deletion detached path cleanly without deleting or altering path geometry');

  // TEST 7: Path deletion and Undo/Redo integration
  console.log('Test 7: Path deletion and Undo/Redo');
  const pathToDeleteId = state.paths[0].id;
  useWarehouseStore.getState().deletePath(pathToDeleteId);
  state = useWarehouseStore.getState();
  assert.strictEqual(state.paths.length, 0, 'Path was deleted');
  assert.strictEqual(state.selectedPathId, null, 'selectedPathId reset to null');

  // Undo restores the path
  useWarehouseStore.temporal.getState().undo();
  state = useWarehouseStore.getState();
  assert.strictEqual(state.paths.length, 1, 'Undo restored the deleted path');
  assert.strictEqual(state.paths[0].id, pathToDeleteId, 'Restored path has matching ID');

  // Redo removes it again
  useWarehouseStore.temporal.getState().redo();
  state = useWarehouseStore.getState();
  assert.strictEqual(state.paths.length, 0, 'Redo re-deleted the path');
  console.log('  ✓ Path deletion and Undo/Redo verified');

  // TEST 8: Multi-canvas path isolation and persistence
  console.log('Test 8: Multi-canvas path isolation');
  resetStore();
  const pathOnMain: Omit<WarehousePath, 'id' | 'createdAt'> = {
    name: 'Main Route',
    points: [{ x: 10, y: 10 }, { x: 50, y: 50 }],
  };
  useWarehouseStore.getState().addPath(pathOnMain);

  // Create and switch to new canvas 'Mezzanine'
  useWarehouseStore.getState().createCanvas('Mezzanine');
  state = useWarehouseStore.getState();
  assert.strictEqual(state.activeCanvasId !== 'canvas-default', true, 'Switched to Mezzanine');
  assert.strictEqual(state.paths.length, 0, 'New canvas starts with empty paths');

  // Add path on Mezzanine
  useWarehouseStore.getState().addPath({
    name: 'Mezzanine Route',
    points: [{ x: 100, y: 100 }, { x: 200, y: 200 }],
  });
  state = useWarehouseStore.getState();
  assert.strictEqual(state.paths.length, 1, 'Mezzanine has 1 path');
  assert.strictEqual(state.paths[0].name, 'Mezzanine Route', 'Mezzanine path named correctly');

  // Switch back to Main Floor
  useWarehouseStore.getState().switchCanvas('canvas-default');
  state = useWarehouseStore.getState();
  assert.strictEqual(state.paths.length, 1, 'Main floor has 1 path');
  assert.strictEqual(state.paths[0].name, 'Main Route', 'Main floor path restored');

  // Persistence check: Save all canvases to storage and load back
  saveAllCanvases({
    schemaVersion: 2,
    activeCanvasId: 'canvas-default',
    canvases: state.canvases,
  });
  const loadResult = loadAllCanvases();
  assert.strictEqual(loadResult.status, 'success', 'Loaded canvases successfully');
  if (loadResult.status === 'success') {
    const mainRecord = loadResult.data.canvases.find((c) => c.id === 'canvas-default');
    assert.ok(mainRecord?.paths && mainRecord.paths.length === 1, 'Main canvas paths persisted');
    assert.strictEqual(mainRecord?.paths?.[0].name, 'Main Route', 'Persisted path data matches');
  }
  console.log('  ✓ Multi-canvas path isolation and storage persistence verified');

  // TEST 9: Layout Import/Export and Backward Compatibility
  console.log('Test 9: Layout JSON validation and backward compatibility');
  // Export format with paths
  const exportPayload = {
    version: 2,
    timestamp: new Date().toISOString(),
    canvasSize: { width: 1600, height: 1000 },
    components: [],
    paths: [
      {
        id: 'p-1',
        name: 'Exported Route',
        points: [{ x: 10, y: 10 }, { x: 40, y: 40 }],
      },
    ],
  };
  const valResult = validateLayoutData(exportPayload);
  assert.strictEqual(valResult.isValid, true, 'Valid layout with paths passes validation');
  assert.ok(valResult.data?.paths && valResult.data.paths.length === 1, 'Paths preserved in validated data');

  // Older legacy export without paths
  const legacyPayload = {
    version: 1,
    timestamp: new Date().toISOString(),
    canvasSize: { width: 1600, height: 1000 },
    components: [
      {
        id: 'aisle-1',
        type: 'aisle',
        name: 'Aisle 1',
        x: 100,
        y: 100,
        width: 200,
        height: 60,
      },
    ],
  };
  const legacyVal = validateLayoutData(legacyPayload);
  assert.strictEqual(legacyVal.isValid, true, 'Legacy layout without paths passes validation');
  assert.ok(Array.isArray(legacyVal.data?.paths), 'Paths initialized as array for legacy data');
  assert.strictEqual(legacyVal.data?.paths?.length, 0, 'Paths initialized as empty array');
  console.log('  ✓ Layout validation and legacy backward compatibility verified');

  console.log('\n--- ALL 9 TEST SUITES PASSED SUCCESSFULLY ---');
}

runTests();
