import { useWarehouseStore } from '../store/warehouseStore';
import {
  validateCurrentLayout,
  validateLayoutData,
} from '../utils/layoutValidation';
import type { WarehouseComponent } from '../types/warehouse';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

// Mock localStorage for Node test runner
const storageMap = new Map<string, string>();
const mockLocalStorage = {
  getItem: (k: string) => storageMap.get(k) ?? null,
  setItem: (k: string, v: string) => storageMap.set(k, String(v)),
  removeItem: (k: string) => storageMap.delete(k),
  clear: () => storageMap.clear(),
};
(globalThis as unknown as { window: unknown }).window = { localStorage: mockLocalStorage };
(globalThis as unknown as { localStorage: unknown }).localStorage = mockLocalStorage;

console.log('--- STARTING COMPREHENSIVE LAYOUT VALIDATION TESTS ---');

// 1. Valid Layout: Zero false-positives
console.log('1. Testing clean, fully verified layout...');
const validLayout: WarehouseComponent[] = [
  {
    id: 'area-1',
    type: 'storage_area',
    name: 'Storage Area 1',
    x: 50,
    y: 50,
    width: 300,
    height: 200,
    physicalWidth: 15,
    physicalLength: 10,
    parentId: null,
    isVerified: true,
  },
  {
    id: 'rack-1',
    type: 'rack',
    name: 'Rack 1',
    x: 70,
    y: 70,
    width: 140,
    height: 60,
    physicalWidth: 7,
    physicalLength: 3,
    parentId: 'area-1',
    isVerified: true,
  },
];

const cleanSummary = validateCurrentLayout(validLayout, { width: 900, height: 600 });
assert(cleanSummary.hasIssues === false, 'Clean layout must have no issues');
assert(cleanSummary.hasErrors === false, 'Clean layout must have no errors');
assert(cleanSummary.hasWarnings === false, 'Clean layout must have no warnings');
assert(cleanSummary.errorCount === 0, 'Clean layout errorCount must be 0');
assert(cleanSummary.warningCount === 0, 'Clean layout warningCount must be 0');
console.log('✓ Valid layout has zero false-positive errors or warnings');

// 2. Condition 1 & 2: Duplicate IDs, Duplicate Names, and Blank Names
console.log('2. Testing naming and ID validation...');
const namingLayout: WarehouseComponent[] = [
  {
    id: 'comp-1',
    type: 'aisle',
    name: '', // blank name
    x: 10,
    y: 10,
    width: 100,
    height: 50,
    physicalWidth: 5,
    physicalLength: 2.5,
    isVerified: true,
  },
  {
    id: 'comp-2',
    type: 'rack',
    name: 'Rack A',
    x: 150,
    y: 10,
    width: 100,
    height: 50,
    physicalWidth: 5,
    physicalLength: 2.5,
    isVerified: true,
  },
  {
    id: 'comp-3',
    type: 'rack',
    name: 'rack a', // duplicate name (case-insensitive)
    x: 300,
    y: 10,
    width: 100,
    height: 50,
    physicalWidth: 5,
    physicalLength: 2.5,
    isVerified: true,
  },
  {
    id: 'comp-dup',
    type: 'bay',
    name: 'Bay 1',
    x: 450,
    y: 10,
    width: 50,
    height: 50,
    physicalWidth: 2.5,
    physicalLength: 2.5,
    isVerified: true,
  },
  {
    id: 'comp-dup', // duplicate ID
    type: 'bay',
    name: 'Bay 2',
    x: 550,
    y: 10,
    width: 50,
    height: 50,
    physicalWidth: 2.5,
    physicalLength: 2.5,
    isVerified: true,
  },
];

const namingSummary = validateCurrentLayout(namingLayout, { width: 900, height: 600 });
assert(namingSummary.hasErrors === true, 'Naming layout must flag errors');
const blankNameErr = namingSummary.errors.find((e) => e.id.startsWith('blank-name:'));
assert(!!blankNameErr, 'Should flag blank name error');
const dupNameErr = namingSummary.errors.filter((e) => e.id.startsWith('dup-name:'));
assert(dupNameErr.length >= 2, 'Should flag duplicate name error on both duplicate components');
const dupIdErr = namingSummary.errors.filter((e) => e.id.startsWith('dup-id:'));
assert(dupIdErr.length >= 2, 'Should flag duplicate ID error on both duplicate components');
console.log('✓ Duplicate IDs, duplicate names, and blank names correctly flagged');

// 3. Condition 3: Invalid, zero, negative, or non-finite physical dimensions
console.log('3. Testing dimension validity...');
const invalidDimLayout: WarehouseComponent[] = [
  {
    id: 'dim-1',
    type: 'bay',
    name: 'Bay Zero',
    x: 10,
    y: 10,
    width: 0,
    height: 50,
    isVerified: true,
  },
  {
    id: 'dim-2',
    type: 'bay',
    name: 'Bay Neg Physical',
    x: 100,
    y: 10,
    width: 60,
    height: 60,
    physicalWidth: -2,
    physicalLength: 3,
    isVerified: true,
  },
];
const dimSummary = validateCurrentLayout(invalidDimLayout, { width: 900, height: 600 });
assert(dimSummary.errors.some((e) => e.id === 'invalid-dim:dim-1'), 'Should flag 0 width error');
assert(dimSummary.errors.some((e) => e.id === 'invalid-dim:dim-2'), 'Should flag negative physical dimension error');
console.log('✓ Non-positive and invalid dimensions flagged as errors');

// 4. Condition 4: Outside Canvas Boundaries
console.log('4. Testing boundary validation...');
const oobLayout: WarehouseComponent[] = [
  {
    id: 'oob-1',
    type: 'storage_area',
    name: 'Out Area Left',
    x: -10,
    y: 20,
    width: 100,
    height: 100,
    isVerified: true,
  },
  {
    id: 'oob-2',
    type: 'storage_area',
    name: 'Out Area Right',
    x: 850,
    y: 20,
    width: 100, // extends to 950 > 900
    height: 100,
    isVerified: true,
  },
];
const oobSummary = validateCurrentLayout(oobLayout, { width: 900, height: 600 });
assert(oobSummary.errors.some((e) => e.id === 'out-of-bounds:oob-1'), 'Should flag negative coordinate boundary violation');
assert(oobSummary.errors.some((e) => e.id === 'out-of-bounds:oob-2'), 'Should flag boundary exceedance on right side');
console.log('✓ Outside canvas boundary components flagged as errors');

// 5. Condition 5: Overlaps
console.log('5. Testing overlap validation...');
const overlapLayout: WarehouseComponent[] = [
  {
    id: 'ov-1',
    type: 'rack',
    name: 'Rack 1',
    x: 100,
    y: 100,
    width: 100,
    height: 50,
    isVerified: true,
  },
  {
    id: 'ov-2',
    type: 'rack',
    name: 'Rack 2',
    x: 150,
    y: 120,
    width: 100,
    height: 50,
    isVerified: true,
  },
];
const ovSummary = validateCurrentLayout(overlapLayout, { width: 900, height: 600 });
assert(ovSummary.overlapCount === 1, 'Should detect 1 overlap');
assert(ovSummary.overlappingComponentIds.has('ov-1') && ovSummary.overlappingComponentIds.has('ov-2'), 'Both overlapping components flagged');
console.log('✓ Overlapping unrelated components flagged');

// 6. Condition 6: Relationship errors (self-parent, nonexistent, invalid hierarchy, circular)
console.log('6. Testing parent relationship errors...');
const relLayout: WarehouseComponent[] = [
  {
    id: 'self-p',
    type: 'rack',
    name: 'Self Parent',
    x: 10,
    y: 10,
    width: 100,
    height: 50,
    parentId: 'self-p',
    isVerified: true,
  },
  {
    id: 'ghost-p',
    type: 'rack',
    name: 'Ghost Parent',
    x: 120,
    y: 10,
    width: 100,
    height: 50,
    parentId: 'nonexistent-id',
    isVerified: true,
  },
  {
    id: 'circ-a',
    type: 'storage_area',
    name: 'Area Circ',
    x: 230,
    y: 10,
    width: 200,
    height: 100,
    parentId: 'circ-b',
    isVerified: true,
  },
  {
    id: 'circ-b',
    type: 'storage_area',
    name: 'Area Circ 2',
    x: 240,
    y: 20,
    width: 100,
    height: 50,
    parentId: 'circ-a',
    isVerified: true,
  },
];
const relSummary = validateCurrentLayout(relLayout, { width: 900, height: 600 });
assert(relSummary.errors.some((e) => e.id === 'self-parent:self-p'), 'Flags self-parent');
assert(relSummary.errors.some((e) => e.id === 'missing-parent:ghost-p'), 'Flags nonexistent parent');
assert(relSummary.errors.some((e) => e.id === 'circular-parent:circ-a' || e.id === 'circular-parent:circ-b'), 'Flags circular parent');
console.log('✓ Self-parent, missing parent, and circular parent relationships flagged');

// 7 & 8. Condition 7 & 8: Containment and Parent Capacity without duplicates
console.log('7 & 8. Testing containment and parent capacity...');
const containLayout: WarehouseComponent[] = [
  {
    id: 'p-area',
    type: 'storage_area',
    name: 'Parent Area',
    x: 100,
    y: 100,
    width: 200,
    height: 150,
    isVerified: true,
  },
  {
    id: 'c-oversized',
    type: 'rack',
    name: 'Oversized Rack',
    x: 110,
    y: 110,
    width: 250, // larger than parent!
    height: 80,
    parentId: 'p-area',
    isVerified: true,
  },
  {
    id: 'c-misplaced',
    type: 'rack',
    name: 'Misplaced Rack',
    x: 50, // outside parent x!
    y: 110,
    width: 80,
    height: 60,
    parentId: 'p-area',
    isVerified: true,
  },
];
const containSummary = validateCurrentLayout(containLayout, { width: 900, height: 600 });
// Check oversized child
const capacityErr = containSummary.errors.find((e) => e.id === 'parent-capacity:c-oversized');
assert(!!capacityErr, 'Should flag parent capacity error when child is larger than parent');
const posErrDuplicate = containSummary.errors.find((e) => e.id === 'containment-pos:c-oversized');
assert(!posErrDuplicate, 'Must NOT create duplicate containment-pos error when parent-capacity is reported');

// Check misplaced child
const posErr = containSummary.errors.find((e) => e.id === 'containment-pos:c-misplaced');
assert(!!posErr, 'Should flag containment position error when child is outside parent');
console.log('✓ Containment and capacity errors flagged without duplicates');

// 9 & 10. Condition 9 & 10: Missing vs Inferred Measurements as Warnings
console.log('9 & 10. Testing missing vs unverified measurements as warnings...');
const warnLayout: WarehouseComponent[] = [
  {
    id: 'warn-missing',
    type: 'rack',
    name: 'Missing Phys Rack',
    x: 10,
    y: 10,
    width: 100,
    height: 50,
    // physicalWidth & physicalLength are undefined
  },
  {
    id: 'warn-unverified',
    type: 'rack',
    name: 'Unverified Rack',
    x: 120,
    y: 10,
    width: 100,
    height: 50,
    physicalWidth: 5,
    physicalLength: 2.5,
    isVerified: false, // inferred from defaults
  },
];
const warnSummary = validateCurrentLayout(warnLayout, { width: 900, height: 600 });
assert(warnSummary.hasErrors === false, 'Warnings must not be treated as errors');
assert(warnSummary.hasWarnings === true, 'Should have warnings');
assert(warnSummary.warnings.some((w) => w.id === 'missing-meas:warn-missing'), 'Missing physical dims reported as warning');
assert(warnSummary.warnings.some((w) => w.id === 'unverified-meas:warn-unverified'), 'Unverified dims reported as warning');
assert(!warnSummary.warnings.some((w) => w.id === 'unverified-meas:warn-missing'), 'No duplicate unverified warning for missing dims');
console.log('✓ Missing and inferred measurements reported as warnings without duplicates');

// 11. Pre-Save and Pre-Export Validation
console.log('11. Testing Save and Export validation guards...');
useWarehouseStore.setState({
  components: overlapLayout, // has overlap error
  canvasSize: { width: 900, height: 600 },
  saveStatus: 'saved',
  notification: null,
});

const saveResult = useWarehouseStore.getState().saveCurrentLayout(true);
assert(saveResult === false, 'Manual save should be blocked when layout has errors');
assert(Boolean(useWarehouseStore.getState().notification?.includes('Cannot save')), 'Should explain why save was blocked');
assert(useWarehouseStore.getState().components.length === 2, 'Never discard components on blocked save');

useWarehouseStore.getState().exportLayoutAsJson();
assert(Boolean(useWarehouseStore.getState().notification?.includes('Cannot export')), 'Should explain why export was blocked');
assert(useWarehouseStore.getState().components.length === 2, 'Never discard components on blocked export');
console.log('✓ Manual save and export safely explain errors and preserve components without modification');

// 12. Warnings do not block saving
console.log('12. Testing that warnings do not block saving...');
useWarehouseStore.setState({
  components: warnLayout, // has only warnings
  canvasSize: { width: 900, height: 600 },
  saveStatus: 'unsaved',
  notification: null,
});
const warnSaveResult = useWarehouseStore.getState().saveCurrentLayout(true);
assert(warnSaveResult === true, 'Manual save must succeed when only warnings exist');
assert(useWarehouseStore.getState().saveStatus === 'saved', 'Save status becomes saved');
console.log('✓ Warnings do not block saving');

// 13. Import Validation
console.log('13. Testing import validation safety...');
const badImport = {
  schemaVersion: 1,
  exportedAt: new Date().toISOString(),
  components: [
    { id: 'bad-1', type: 'invalid_type', name: 'Bad', x: 0, y: 0, width: 10, height: 10 },
  ],
};
const importRes = validateLayoutData(badImport);
assert(importRes.isValid === false, 'Invalid import data must be rejected');
console.log('✓ Import validation safely rejects corrupt structure');

console.log('--- ALL COMPREHENSIVE VALIDATION TESTS PASSED! ---');
