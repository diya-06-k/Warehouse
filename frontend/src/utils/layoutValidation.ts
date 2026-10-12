import {
  PIXELS_PER_METER,
  type ComponentType,
  type LayoutExportData,
  type WarehouseComponent,
  type WarehousePath,
  type WarehouseDivider,
} from '../types/warehouse';

export const VALID_COMPONENT_TYPES: readonly ComponentType[] = [
  'aisle',
  'rack',
  'bay',
  'storage_location',
  'loading_dock',
  'storage_area',
  'order_picking_area',
  'packing_area',
  'shipping_area',
];

export const AREA_TYPES: readonly ComponentType[] = [
  'loading_dock',
  'storage_area',
  'order_picking_area',
  'packing_area',
  'shipping_area',
];

export const TYPE_DEFAULT_NAMES: Record<ComponentType, string> = {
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

export interface ValidationResult {
  isValid: boolean;
  error?: string;
  data?: LayoutExportData;
}

export function isDescendantOf(
  candidateId: string,
  targetId: string,
  components: WarehouseComponent[]
): boolean {
  let curr = components.find((c) => c.id === candidateId);
  const visited = new Set<string>();
  while (curr && curr.parentId) {
    if (curr.parentId === targetId) return true;
    if (visited.has(curr.parentId)) break;
    visited.add(curr.parentId);
    curr = components.find((c) => c.id === curr!.parentId);
  }
  return false;
}

export function getDescendants(
  parentId: string,
  components: WarehouseComponent[]
): WarehouseComponent[] {
  const descendants: WarehouseComponent[] = [];
  for (const c of components) {
    if (isDescendantOf(c.id, parentId, components)) {
      descendants.push(c);
    }
  }
  return descendants;
}

export function getChildren(
  parentId: string,
  components: WarehouseComponent[]
): WarehouseComponent[] {
  return components.filter((c) => c.parentId === parentId);
}

export function getHierarchyDepth(
  comp: WarehouseComponent,
  components: WarehouseComponent[]
): number {
  let depth = 0;
  let curr = comp;
  const visited = new Set<string>();
  while (curr && curr.parentId && !visited.has(curr.parentId)) {
    visited.add(curr.parentId);
    const parent = components.find((c) => c.id === curr.parentId);
    if (!parent) break;
    depth++;
    curr = parent;
  }
  return depth;
}

export function isContainedWithin(
  child: { x: number; y: number; width: number; height: number },
  parent: { x: number; y: number; width: number; height: number }
): boolean {
  return (
    child.x >= parent.x &&
    child.y >= parent.y &&
    child.x + child.width <= parent.x + parent.width &&
    child.y + child.height <= parent.y + parent.height
  );
}

export function doRectanglesIntersect(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export type ValidationSeverity = 'error' | 'warning';

export type ValidationCategory =
  | 'overlap'
  | 'dimension'
  | 'boundary'
  | 'relationship'
  | 'containment'
  | 'naming'
  | 'unverified';

export interface LayoutIssue {
  id: string; // unique issue key
  severity: ValidationSeverity;
  category: ValidationCategory;
  componentId: string;
  componentName: string;
  relatedComponentId?: string;
  relatedComponentName?: string;
  message: string;
}

export interface OverlapIssue {
  id: string; // key "idA:idB"
  componentA: WarehouseComponent;
  componentB: WarehouseComponent;
  message: string;
}

export interface DimensionIssue {
  component: WarehouseComponent;
  message: string;
}

export interface RelationshipIssue {
  component: WarehouseComponent;
  message: string;
}

export interface LayoutValidationSummary {
  hasIssues: boolean;
  hasErrors: boolean;
  hasWarnings: boolean;
  errorCount: number;
  warningCount: number;
  totalIssuesCount: number;

  errors: LayoutIssue[];
  warnings: LayoutIssue[];

  errorComponentIds: Set<string>;
  warningComponentIds: Set<string>;

  overlapCount: number;
  overlaps: OverlapIssue[];
  overlappingComponentIds: Set<string>;
  dimensionIssues: DimensionIssue[];
  relationshipIssues: RelationshipIssue[];
}

export function validateCurrentLayout(
  components: WarehouseComponent[],
  canvasSize: { width: number; height: number } = { width: 900, height: 600 }
): LayoutValidationSummary {
  const errors: LayoutIssue[] = [];
  const warnings: LayoutIssue[] = [];

  const errorComponentIds = new Set<string>();
  const warningComponentIds = new Set<string>();

  const overlaps: OverlapIssue[] = [];
  const overlappingComponentIds = new Set<string>();
  const dimensionIssues: DimensionIssue[] = [];
  const relationshipIssues: RelationshipIssue[] = [];

  const compMap = new Map<string, WarehouseComponent>();
  for (const comp of components) {
    compMap.set(comp.id, comp);
  }

  // 1. Check for Duplicate IDs
  const idCounts = new Map<string, number>();
  for (const comp of components) {
    idCounts.set(comp.id, (idCounts.get(comp.id) || 0) + 1);
  }
  for (const comp of components) {
    if ((idCounts.get(comp.id) || 0) > 1) {
      errors.push({
        id: `dup-id:${comp.id}`,
        severity: 'error',
        category: 'naming',
        componentId: comp.id,
        componentName: comp.name || comp.id,
        message: `Duplicate component ID "${comp.id}" detected`,
      });
      errorComponentIds.add(comp.id);
    }
  }

  // 2. Check for Blank Names and Duplicate Names
  const nameCounts = new Map<string, number>();
  for (const comp of components) {
    const trimmed = (comp.name || '').trim();
    if (!trimmed) {
      errors.push({
        id: `blank-name:${comp.id}`,
        severity: 'error',
        category: 'naming',
        componentId: comp.id,
        componentName: `[Unnamed ${comp.type}]`,
        message: 'Component name cannot be empty',
      });
      errorComponentIds.add(comp.id);
    } else {
      const lower = trimmed.toLowerCase();
      nameCounts.set(lower, (nameCounts.get(lower) || 0) + 1);
    }
  }

  for (const comp of components) {
    const trimmed = (comp.name || '').trim();
    if (trimmed) {
      const lower = trimmed.toLowerCase();
      if ((nameCounts.get(lower) || 0) > 1) {
        errors.push({
          id: `dup-name:${comp.id}`,
          severity: 'error',
          category: 'naming',
          componentId: comp.id,
          componentName: comp.name,
          message: `Duplicate component name "${comp.name}" (names must be unique)`,
        });
        errorComponentIds.add(comp.id);
      }
    }
  }

  // 3. Detect Invalid Physical & Pixel Dimensions
  for (const comp of components) {
    const hasInvalidPixel =
      comp.width <= 0 ||
      comp.height <= 0 ||
      !Number.isFinite(comp.width) ||
      !Number.isFinite(comp.height);
    const hasInvalidPhysical =
      (comp.physicalWidth !== undefined &&
        (comp.physicalWidth <= 0 || !Number.isFinite(comp.physicalWidth))) ||
      (comp.physicalLength !== undefined &&
        (comp.physicalLength <= 0 || !Number.isFinite(comp.physicalLength)));

    if (hasInvalidPixel || hasInvalidPhysical) {
      const msg = `${comp.name} has invalid non-positive or non-finite dimensions`;
      dimensionIssues.push({
        component: comp,
        message: msg,
      });
      errors.push({
        id: `invalid-dim:${comp.id}`,
        severity: 'error',
        category: 'dimension',
        componentId: comp.id,
        componentName: comp.name,
        message: msg,
      });
      errorComponentIds.add(comp.id);
    }
  }

  // 4. Detect Components Outside Canvas Boundaries
  for (const comp of components) {
    if (
      comp.x < 0 ||
      comp.y < 0 ||
      comp.x + comp.width > canvasSize.width ||
      comp.y + comp.height > canvasSize.height
    ) {
      errors.push({
        id: `out-of-bounds:${comp.id}`,
        severity: 'error',
        category: 'boundary',
        componentId: comp.id,
        componentName: comp.name,
        message: `${comp.name} extends outside canvas boundaries (${comp.width}×${comp.height}px at x:${comp.x}, y:${comp.y})`,
      });
      errorComponentIds.add(comp.id);
    }
  }

  // 5. Detect Overlaps between Unrelated Components
  for (let i = 0; i < components.length; i++) {
    const compA = components[i];

    for (let j = i + 1; j < components.length; j++) {
      const compB = components[j];

      if (!doRectanglesIntersect(compA, compB)) {
        continue;
      }

      // Avoid warnings for intentional parent-child / ancestor-descendant relationships
      const isAAncestorOfB = isDescendantOf(compB.id, compA.id, components);
      const isBAncestorOfA = isDescendantOf(compA.id, compB.id, components);
      if (isAAncestorOfB || isBAncestorOfA) {
        continue;
      }

      const pairKey = [compA.id, compB.id].sort().join(':');
      const msg = `${compA.name} and ${compB.name} overlap`;
      overlaps.push({
        id: pairKey,
        componentA: compA,
        componentB: compB,
        message: msg,
      });
      overlappingComponentIds.add(compA.id);
      overlappingComponentIds.add(compB.id);

      errors.push({
        id: `overlap:${pairKey}`,
        severity: 'error',
        category: 'overlap',
        componentId: compA.id,
        componentName: compA.name,
        relatedComponentId: compB.id,
        relatedComponentName: compB.name,
        message: `${compA.name} and ${compB.name} have overlapping footprints`,
      });
      errorComponentIds.add(compA.id);
      errorComponentIds.add(compB.id);
    }
  }

  // 6. Detect Missing, Invalid, or Circular Parent Relationships
  for (const comp of components) {
    if (!comp.parentId) continue;

    if (comp.parentId === comp.id) {
      const msg = `${comp.name} cannot be its own parent`;
      relationshipIssues.push({
        component: comp,
        message: msg,
      });
      errors.push({
        id: `self-parent:${comp.id}`,
        severity: 'error',
        category: 'relationship',
        componentId: comp.id,
        componentName: comp.name,
        message: msg,
      });
      errorComponentIds.add(comp.id);
      continue;
    }

    const parent = compMap.get(comp.parentId);
    if (!parent) {
      const msg = `${comp.name} references non-existent parent (${comp.parentId})`;
      relationshipIssues.push({
        component: comp,
        message: msg,
      });
      errors.push({
        id: `missing-parent:${comp.id}`,
        severity: 'error',
        category: 'relationship',
        componentId: comp.id,
        componentName: comp.name,
        message: msg,
      });
      errorComponentIds.add(comp.id);
      continue;
    }

    if (!isValidHierarchy(comp.type, parent.type)) {
      const msg = `${comp.name} (${comp.type}) cannot be inside ${parent.name} (${parent.type})`;
      relationshipIssues.push({
        component: comp,
        message: msg,
      });
      errors.push({
        id: `invalid-hierarchy:${comp.id}`,
        severity: 'error',
        category: 'relationship',
        componentId: comp.id,
        componentName: comp.name,
        relatedComponentId: parent.id,
        relatedComponentName: parent.name,
        message: msg,
      });
      errorComponentIds.add(comp.id);
      continue;
    }

    if (isDescendantOf(parent.id, comp.id, components)) {
      const msg = `${comp.name} has a circular parent relationship with ${parent.name}`;
      relationshipIssues.push({
        component: comp,
        message: msg,
      });
      errors.push({
        id: `circular-parent:${comp.id}`,
        severity: 'error',
        category: 'relationship',
        componentId: comp.id,
        componentName: comp.name,
        relatedComponentId: parent.id,
        relatedComponentName: parent.name,
        message: msg,
      });
      errorComponentIds.add(comp.id);
    }
  }

  // 7 & 8. Physical Containment & Parent Capacity Validation
  for (const comp of components) {
    if (!comp.parentId) continue;
    const parent = compMap.get(comp.parentId);
    if (!parent) continue; // already reported in section 6

    // 8. Parent cannot contain child because child dimensions are larger than parent
    const isTooBig = comp.width > parent.width || comp.height > parent.height;
    if (isTooBig) {
      errors.push({
        id: `parent-capacity:${comp.id}`,
        severity: 'error',
        category: 'containment',
        componentId: comp.id,
        componentName: comp.name,
        relatedComponentId: parent.id,
        relatedComponentName: parent.name,
        message: `Parent ${parent.name} cannot contain ${comp.name} (${comp.name} is larger than parent)`,
      });
      errorComponentIds.add(comp.id);
      errorComponentIds.add(parent.id);
      continue; // Skip position check to avoid duplicate error for the same underlying issue
    }

    // 7. Child fits inside parent dimensions, but is positioned outside parent footprint
    const isOutside =
      comp.x < parent.x ||
      comp.y < parent.y ||
      comp.x + comp.width > parent.x + parent.width ||
      comp.y + comp.height > parent.y + parent.height;

    if (isOutside) {
      errors.push({
        id: `containment-pos:${comp.id}`,
        severity: 'error',
        category: 'containment',
        componentId: comp.id,
        componentName: comp.name,
        relatedComponentId: parent.id,
        relatedComponentName: parent.name,
        message: `${comp.name} is positioned outside parent ${parent.name}'s boundaries`,
      });
      errorComponentIds.add(comp.id);
    }
  }

  // 9. Missing Physical Measurements / Incomplete Geometry
  for (const comp of components) {
    const isMissingPhysical =
      comp.physicalWidth === undefined ||
      comp.physicalWidth === null ||
      comp.physicalLength === undefined ||
      comp.physicalLength === null;

    if (isMissingPhysical) {
      warnings.push({
        id: `missing-meas:${comp.id}`,
        severity: 'warning',
        category: 'dimension',
        componentId: comp.id,
        componentName: comp.name,
        message: `${comp.name} is missing explicit physical metric dimensions (using default canvas scale)`,
      });
      warningComponentIds.add(comp.id);
    }
  }

  // 10. Inferred or Unverified Physical Dimensions
  for (const comp of components) {
    const isMissingPhysical =
      comp.physicalWidth === undefined ||
      comp.physicalWidth === null ||
      comp.physicalLength === undefined ||
      comp.physicalLength === null;

    if (!isMissingPhysical && !comp.isVerified) {
      warnings.push({
        id: `unverified-meas:${comp.id}`,
        severity: 'warning',
        category: 'unverified',
        componentId: comp.id,
        componentName: comp.name,
        message: `${comp.name} physical dimensions (${comp.physicalWidth}m × ${comp.physicalLength}m) are inferred and unverified`,
      });
      warningComponentIds.add(comp.id);
    }
  }

  const totalIssuesCount = errors.length + warnings.length;

  return {
    hasIssues: totalIssuesCount > 0,
    hasErrors: errors.length > 0,
    hasWarnings: warnings.length > 0,
    errorCount: errors.length,
    warningCount: warnings.length,
    totalIssuesCount,

    errors,
    warnings,

    errorComponentIds,
    warningComponentIds,

    overlapCount: overlaps.length,
    overlaps,
    overlappingComponentIds,
    dimensionIssues,
    relationshipIssues,
  };
}

export function isValidHierarchy(
  childType: ComponentType,
  parentType: ComponentType
): boolean {
  const isParentArea = AREA_TYPES.includes(parentType);

  switch (childType) {
    case 'loading_dock':
    case 'storage_area':
    case 'order_picking_area':
    case 'packing_area':
    case 'shipping_area':
      return isParentArea;

    case 'aisle':
      return isParentArea;

    case 'rack':
      return isParentArea || parentType === 'aisle';

    case 'bay':
      return parentType === 'rack' || isParentArea;

    case 'storage_location':
      return parentType === 'bay' || parentType === 'rack' || isParentArea;

    default:
      return false;
  }
}

export function validateLayoutData(raw: unknown): ValidationResult {
  if (typeof raw !== 'object' || raw === null) {
    return { isValid: false, error: 'Layout data must be a valid JSON object.' };
  }

  const obj = raw as Record<string, unknown>;

  // Check schema version if present
  if ('schemaVersion' in obj && typeof obj.schemaVersion !== 'number') {
    return { isValid: false, error: 'Invalid schemaVersion: expected a number.' };
  }

  const schemaVersion = typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 1;

  if (!Array.isArray(obj.components)) {
    return { isValid: false, error: 'Layout must contain a "components" array.' };
  }

  const rawComponents = obj.components;
  const seenIds = new Set<string>();
  const validatedComponents: WarehouseComponent[] = [];

  // 1. Pass 1: Validate individual component attributes
  for (let i = 0; i < rawComponents.length; i++) {
    const item = rawComponents[i];
    if (typeof item !== 'object' || item === null) {
      return { isValid: false, error: `Component at index ${i} is not a valid object.` };
    }

    const c = item as Record<string, unknown>;

    // ID validation
    if (typeof c.id !== 'string' || !c.id.trim()) {
      return { isValid: false, error: `Component at index ${i} has an invalid or empty ID.` };
    }
    const id = c.id.trim();
    if (seenIds.has(id)) {
      return { isValid: false, error: `Duplicate component ID detected: "${id}".` };
    }
    seenIds.add(id);

    // Type validation
    if (
      typeof c.type !== 'string' ||
      !VALID_COMPONENT_TYPES.includes(c.type as ComponentType)
    ) {
      return {
        isValid: false,
        error: `Component "${id}" has unsupported type: "${String(c.type)}".`,
      };
    }
    const type = c.type as ComponentType;

    // Name validation
    if (typeof c.name !== 'string' || !c.name.trim()) {
      return { isValid: false, error: `Component "${id}" has an empty name.` };
    }
    const name = c.name.trim();

    // Coordinates validation (finite numbers, coordinates beyond viewport are valid)
    if (typeof c.x !== 'number' || !Number.isFinite(c.x)) {
      return { isValid: false, error: `Component "${id}" has an invalid X coordinate.` };
    }
    if (typeof c.y !== 'number' || !Number.isFinite(c.y)) {
      return { isValid: false, error: `Component "${id}" has an invalid Y coordinate.` };
    }
    const x = Math.round(c.x);
    const y = Math.round(c.y);

    // Pixel dimensions validation (must be positive finite numbers)
    if (typeof c.width !== 'number' || !Number.isFinite(c.width) || c.width <= 0) {
      return { isValid: false, error: `Component "${id}" has non-positive width.` };
    }
    if (typeof c.height !== 'number' || !Number.isFinite(c.height) || c.height <= 0) {
      return { isValid: false, error: `Component "${id}" has non-positive height.` };
    }
    const width = Math.round(c.width);
    const height = Math.round(c.height);

    // Physical dimensions validation
    let physicalWidth: number;
    let physicalLength: number;

    if (c.physicalWidth !== undefined) {
      if (
        typeof c.physicalWidth !== 'number' ||
        !Number.isFinite(c.physicalWidth) ||
        c.physicalWidth <= 0
      ) {
        return { isValid: false, error: `Component "${id}" has invalid physicalWidth.` };
      }
      physicalWidth = Number(c.physicalWidth.toFixed(2));
    } else {
      physicalWidth = Number((width / PIXELS_PER_METER).toFixed(2));
    }

    if (c.physicalLength !== undefined) {
      if (
        typeof c.physicalLength !== 'number' ||
        !Number.isFinite(c.physicalLength) ||
        c.physicalLength <= 0
      ) {
        return { isValid: false, error: `Component "${id}" has invalid physicalLength.` };
      }
      physicalLength = Number(c.physicalLength.toFixed(2));
    } else {
      physicalLength = Number((height / PIXELS_PER_METER).toFixed(2));
    }

    // Parent reference validation format
    let parentId: string | null = null;
    if (c.parentId !== undefined && c.parentId !== null) {
      if (typeof c.parentId !== 'string') {
        return { isValid: false, error: `Component "${id}" has non-string parentId.` };
      }
      const trimmedParentId = c.parentId.trim();
      parentId = trimmedParentId === '' ? null : trimmedParentId;
    }

    const isVerified = typeof c.isVerified === 'boolean' ? c.isVerified : false;

    validatedComponents.push({
      id,
      type,
      name,
      x,
      y,
      width,
      height,
      physicalWidth,
      physicalLength,
      parentId,
      isVerified,
    });
  }

  // 2. Pass 2: Validate parent relationships and circular dependencies
  const compMap = new Map<string, WarehouseComponent>();
  for (const comp of validatedComponents) {
    compMap.set(comp.id, comp);
  }

  for (const comp of validatedComponents) {
    if (!comp.parentId) continue;

    if (comp.parentId === comp.id) {
      return {
        isValid: false,
        error: `Component "${comp.id}" cannot be its own parent.`,
      };
    }

    const parent = compMap.get(comp.parentId);
    if (!parent) {
      return {
        isValid: false,
        error: `Component "${comp.id}" references non-existent parent "${comp.parentId}".`,
      };
    }

    // Hierarchy rule check
    if (!isValidHierarchy(comp.type, parent.type)) {
      return {
        isValid: false,
        error: `Invalid hierarchy: "${comp.type}" cannot be a child of "${parent.type}" (component "${comp.id}").`,
      };
    }

    // Circular relationship check
    let curr: WarehouseComponent | undefined = parent;
    const visited = new Set<string>([comp.id]);
    while (curr && curr.parentId) {
      if (visited.has(curr.parentId)) {
        return {
          isValid: false,
          error: `Circular parent relationship detected involving component "${curr.id}".`,
        };
      }
      visited.add(curr.parentId);
      curr = compMap.get(curr.parentId);
    }
  }

  const exportedAt =
    typeof obj.exportedAt === 'string' && obj.exportedAt.trim()
      ? obj.exportedAt
      : new Date().toISOString();

  let canvasSize: { width: number; height: number } | undefined;
  if (
    typeof obj.canvasSize === 'object' &&
    obj.canvasSize !== null &&
    'width' in obj.canvasSize &&
    'height' in obj.canvasSize &&
    typeof (obj.canvasSize as Record<string, unknown>).width === 'number' &&
    typeof (obj.canvasSize as Record<string, unknown>).height === 'number'
  ) {
    const cs = obj.canvasSize as { width: number; height: number };
    if (cs.width > 0 && cs.height > 0) {
      canvasSize = { width: cs.width, height: cs.height };
    }
  }

  const validatedPaths: WarehousePath[] = [];
  if (Array.isArray(obj.paths)) {
    for (const p of obj.paths) {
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
  if (Array.isArray(obj.dividers)) {
    for (const d of obj.dividers) {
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
    isValid: true,
    data: {
      schemaVersion,
      exportedAt,
      canvasSize,
      components: validatedComponents,
      paths: validatedPaths,
      dividers: validatedDividers,
    },
  };
}

/**
 * Recalculate component sequential counters to prevent name and ID collisions
 * when new components are added after restoring or importing a layout.
 */
export function recalculateComponentCounters(
  components: WarehouseComponent[]
): Record<ComponentType, number> {
  const initialCounts: Record<ComponentType, number> = {
    aisle: 0,
    rack: 0,
    bay: 0,
    storage_location: 0,
    loading_dock: 0,
    storage_area: 0,
    order_picking_area: 0,
    packing_area: 0,
    shipping_area: 0,
  };

  for (const comp of components) {
    const countForType = initialCounts[comp.type] || 0;

    // Check ID pattern: e.g. rack-3-xyz or loading_dock-2-xyz
    const idMatch = comp.id.match(/-(\d+)-/);
    const idNum = idMatch ? parseInt(idMatch[1], 10) : 0;

    // Check Name pattern: e.g. "Rack 3" or "Loading / Unloading Dock 2"
    const nameMatch = comp.name.match(/\b(\d+)\b$/);
    const nameNum = nameMatch ? parseInt(nameMatch[1], 10) : 0;

    const maxFound = Math.max(countForType, idNum, nameNum, 1);
    initialCounts[comp.type] = maxFound;
  }

  // Also make sure it's at least the count of existing components of that type
  for (const type of VALID_COMPONENT_TYPES) {
    const count = components.filter((c) => c.type === type).length;
    if (count > initialCounts[type]) {
      initialCounts[type] = count;
    }
  }

  return initialCounts;
}
