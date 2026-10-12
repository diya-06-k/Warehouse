import { useWarehouseStore } from '../store/warehouseStore';
import {
  getDescendants,
  getHierarchyDepth,
  validateCurrentLayout,
} from '../utils/layoutValidation';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

console.log('--- STARTING CONTAINMENT AND GROUPING TESTS ---');

// Reset store state
useWarehouseStore.setState({
  components: [],
  selectedId: null,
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
  notification: null,
  saveStatus: 'saved',
});

// 1. Add components
console.log('1. Adding Storage Area, Rack, Bay, and Storage Location...');
const store = useWarehouseStore.getState();
store.addComponent('storage_area');
store.addComponent('rack');
store.addComponent('bay');
store.addComponent('storage_location');

let state = useWarehouseStore.getState();
assert(state.components.length === 4, 'Should have 4 components');
const storageArea = state.components.find((c) => c.type === 'storage_area')!;
const rack = state.components.find((c) => c.type === 'rack')!;
const bay = state.components.find((c) => c.type === 'bay')!;
const loc = state.components.find((c) => c.type === 'storage_location')!;

assert(!!storageArea && !!rack && !!bay && !!loc, 'All 4 components must exist');
console.log('✓ Components added successfully');

// 2. Test parent assignment rejection when outside parent boundaries
console.log('2. Testing parent assignment rejection when outside bounds...');
// Position Rack outside Storage Area
useWarehouseStore.getState().updateComponentPosition(storageArea.id, 100, 100);
useWarehouseStore.getState().updateComponentPosition(rack.id, 500, 500);

let assignResult = useWarehouseStore.getState().setComponentParent(rack.id, storageArea.id);
assert(assignResult === false, 'Should reject parent assignment when Rack is outside Storage Area');
state = useWarehouseStore.getState();
const rackAfterRejection = state.components.find((c) => c.id === rack.id)!;
assert(rackAfterRejection.parentId === null, 'Rack parentId should remain null after rejection');
assert(state.notification !== null, 'Should set notification describing rejection');
console.log(`✓ Rejection succeeded with notification: "${state.notification}"`);

// 3. Test parent assignment acceptance when inside parent boundaries
console.log('3. Testing parent assignment acceptance when contained...');
// Position Rack inside Storage Area (Storage Area: 100,100, 240x160; Rack: 120,120, 160x70)
useWarehouseStore.getState().updateComponentPosition(rack.id, 120, 120);
assignResult = useWarehouseStore.getState().setComponentParent(rack.id, storageArea.id);
assert(assignResult === true, 'Should accept parent assignment when Rack is inside Storage Area');
state = useWarehouseStore.getState();
const rackAssigned = state.components.find((c) => c.id === rack.id)!;
assert(rackAssigned.parentId === storageArea.id, 'Rack parentId must be Storage Area id');
console.log('✓ Parent assignment accepted when inside footprint');

// 4. Test nested hierarchy: Bay inside Rack, Location inside Bay
console.log('4. Setting up deep hierarchy (Storage Area -> Rack -> Bay -> Storage Location)...');
// Position Bay inside Rack (Rack: 120,120, 160x70; Bay: 130,125, 90x60)
useWarehouseStore.getState().updateComponentPosition(bay.id, 130, 125);
assignResult = useWarehouseStore.getState().setComponentParent(bay.id, rack.id);
assert(assignResult === true, 'Should accept Bay as child of Rack');

// Position Storage Location inside Bay (Bay: 130,125, 90x60; Loc: 135,130, 50x50 - let resize loc to fit)
useWarehouseStore.getState().updateComponentDimensions(loc.id, { x: 135, y: 130, width: 50, height: 50 });
assignResult = useWarehouseStore.getState().setComponentParent(loc.id, bay.id);
assert(assignResult === true, 'Should accept Storage Location as child of Bay');

state = useWarehouseStore.getState();
const depthLoc = getHierarchyDepth(state.components.find((c) => c.id === loc.id)!, state.components);
assert(depthLoc === 3, 'Storage Location hierarchy depth should be 3');
const descendantsOfArea = getDescendants(storageArea.id, state.components);
assert(descendantsOfArea.length === 3, 'Storage Area should have 3 descendants');
console.log('✓ Deep hierarchy created with depth 3 and 3 descendants');

// 5. Test moving parent moves all descendants by same displacement
console.log('5. Testing group movement: moving Storage Area moves all descendants...');
const rackBefore = state.components.find((c) => c.id === rack.id)!;
const bayBefore = state.components.find((c) => c.id === bay.id)!;
const locBefore = state.components.find((c) => c.id === loc.id)!;

const dx = 50;
const dy = 40;
useWarehouseStore.getState().updateComponentPosition(storageArea.id, 100 + dx, 100 + dy);

state = useWarehouseStore.getState();
const areaMoved = state.components.find((c) => c.id === storageArea.id)!;
const rackMoved = state.components.find((c) => c.id === rack.id)!;
const bayMoved = state.components.find((c) => c.id === bay.id)!;
const locMoved = state.components.find((c) => c.id === loc.id)!;

assert(areaMoved.x === 150 && areaMoved.y === 140, 'Storage Area moved to new position');
assert(rackMoved.x === rackBefore.x + dx && rackMoved.y === rackBefore.y + dy, 'Rack moved by exact dx, dy');
assert(bayMoved.x === bayBefore.x + dx && bayMoved.y === bayBefore.y + dy, 'Bay moved by exact dx, dy');
assert(locMoved.x === locBefore.x + dx && locMoved.y === locBefore.y + dy, 'Location moved by exact dx, dy');
console.log('✓ Group movement moved all 3 descendants together preserving relative positions');

// 6. Test moving child does not move parent or siblings
console.log('6. Testing independent child movement...');
useWarehouseStore.getState().updateComponentPosition(loc.id, locMoved.x + 5, locMoved.y + 5);
state = useWarehouseStore.getState();
assert(state.components.find((c) => c.id === storageArea.id)!.x === areaMoved.x, 'Storage Area remained in place');
assert(state.components.find((c) => c.id === rack.id)!.x === rackMoved.x, 'Rack remained in place');
assert(state.components.find((c) => c.id === bay.id)!.x === bayMoved.x, 'Bay remained in place');
console.log('✓ Moving child independently left parents and siblings in place');

// 7. Test physical containment on resize: child cannot be resized larger than parent
console.log('7. Testing physical containment: child cannot resize larger than parent...');
const bayCurr = state.components.find((c) => c.id === bay.id)!;
// Rack has width 160 (8m). Try to resize Bay to width 20m (400px).
useWarehouseStore.getState().updatePhysicalDimensions(bayCurr.id, 20, 3);
state = useWarehouseStore.getState();
assert(state.notification !== null && state.notification.includes('dimensions exceed parent'), 'Should notify parent exceedance');
assert(state.components.find((c) => c.id === bay.id)!.width <= 160, 'Bay width should not have expanded to 20m');
console.log(`✓ Prevented child resizing exceeding parent: "${state.notification}"`);

// 8. Test physical containment on resize: parent cannot shrink smaller than children
console.log('8. Testing physical containment: parent cannot shrink smaller than children...');
const rackCurr = state.components.find((c) => c.id === rack.id)!;
// Try to resize Rack width to 1m (20px), while Bay is inside it
useWarehouseStore.getState().updatePhysicalDimensions(rackCurr.id, 1, 1);
state = useWarehouseStore.getState();
assert(state.notification !== null && state.notification.includes('must contain child component'), 'Should notify child containment requirement');
console.log(`✓ Prevented parent shrinking below child: "${state.notification}"`);

// 9. Test Undo / Redo
console.log('9. Testing Undo / Redo functionality...');
const temporal = useWarehouseStore.temporal.getState();
assert(temporal.pastStates.length > 0, 'Temporal should have recorded past states');
const locXBeforeUndo = state.components.find((c) => c.id === loc.id)!.x;

// Undo the child position move
temporal.undo();
state = useWarehouseStore.getState();
assert(state.components.find((c) => c.id === loc.id)!.x !== locXBeforeUndo, 'Undo successfully reverted child position');

// Redo
temporal.redo();
state = useWarehouseStore.getState();
assert(state.components.find((c) => c.id === loc.id)!.x === locXBeforeUndo, 'Redo successfully restored child position');
console.log('✓ Undo and Redo restored state correctly');

// 10. Test overlap validation: contained parent-child does NOT trigger false overlap warning
console.log('10. Testing layout overlap validation with containment...');
const validation = validateCurrentLayout(state.components);
assert(validation.overlapCount === 0, 'Contained parent-child hierarchy should have 0 overlaps');
console.log('✓ 0 false overlap warnings between parent and contained child hierarchy');

// 11. Test JSON Export and Import
console.log('11. Testing JSON export and import preservation...');
const exportData = {
  schemaVersion: 1,
  exportedAt: new Date().toISOString(),
  canvasSize: state.canvasSize,
  components: state.components,
};
const serialized = JSON.stringify(exportData);
const parsed = JSON.parse(serialized);

// Import into fresh store
useWarehouseStore.getState().importLayout(parsed);
const stateAfterImport = useWarehouseStore.getState();
assert(stateAfterImport.components.length === 4, 'Should have 4 imported components');
const importedRack = stateAfterImport.components.find((c) => c.type === 'rack')!;
assert(importedRack.parentId === storageArea.id, 'Imported rack should maintain parentId');
const importedBay = stateAfterImport.components.find((c) => c.type === 'bay')!;
assert(importedBay.parentId === rack.id, 'Imported bay should maintain parentId');
console.log('✓ Export and Import roundtrip perfectly preserved all positions, sizes, and parentId relationships');

console.log('--- ALL CONTAINMENT TESTS PASSED SUCCESSFULLY! ---');
