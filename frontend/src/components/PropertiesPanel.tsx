import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  SlidersHorizontal,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Info,
  Route,
  Split,
} from 'lucide-react';
import {
  useWarehouseStore,
  canAssignParent,
  getPhysicalDimensions,
  calculatePathLengthMeters,
  calculateDividerLengthMeters,
} from '../store/warehouseStore';
import { validateCurrentLayout } from '../utils/layoutValidation';
import { COMPONENT_PALETTE } from '../utils/colors';
import type { ComponentType, WarehouseComponent, WarehousePath, WarehouseDivider } from '../types/warehouse';

const TYPE_LABELS: Record<ComponentType, string> = {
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

interface ComponentPropertiesFormProps {
  component: WarehouseComponent;
}

const ComponentPropertiesForm: React.FC<ComponentPropertiesFormProps> = ({ component }) => {
  const components = useWarehouseStore((state) => state.components);
  const canvasSize = useWarehouseStore((state) => state.canvasSize);
  const selectComponent = useWarehouseStore((state) => state.selectComponent);
  const renameComponent = useWarehouseStore((state) => state.renameComponent);
  const deleteComponent = useWarehouseStore((state) => state.deleteComponent);
  const updatePhysicalDimensions = useWarehouseStore((state) => state.updatePhysicalDimensions);
  const verifyComponentDimensions = useWarehouseStore((state) => state.verifyComponentDimensions);
  const setComponentParent = useWarehouseStore((state) => state.setComponentParent);

  // Layout validation issues specific to this component
  const validation = useMemo(
    () => validateCurrentLayout(components, canvasSize),
    [components, canvasSize]
  );

  const compErrors = useMemo(() => {
    return validation.errors.filter(
      (e) => e.componentId === component.id || e.relatedComponentId === component.id
    );
  }, [validation.errors, component.id]);

  const compWarnings = useMemo(() => {
    return validation.warnings.filter((w) => w.componentId === component.id);
  }, [validation.warnings, component.id]);

  // Physical dimensions state
  const phys = getPhysicalDimensions(component);
  const [nameInput, setNameInput] = useState(component.name);
  const [nameError, setNameError] = useState('');

  const [widthInput, setWidthInput] = useState(phys.width.toString());
  const [lengthInput, setLengthInput] = useState(phys.length.toString());
  const [dimError, setDimError] = useState('');

  const initialComponentsRef = useRef<WarehouseComponent[] | null>(null);

  useEffect(() => {
    return () => {
      // Ensure temporal tracking is active if form unmounts
      useWarehouseStore.temporal.getState().resume();
    };
  }, []);

  // Sync inputs if component properties change externally (e.g. via canvas resize or undo)
  const [prevWidth, setPrevWidth] = useState(phys.width);
  const [prevLength, setPrevLength] = useState(phys.length);
  const [prevName, setPrevName] = useState(component.name);

  if (phys.width !== prevWidth || phys.length !== prevLength || component.name !== prevName) {
    setPrevWidth(phys.width);
    setPrevLength(phys.length);
    setPrevName(component.name);
    setWidthInput(phys.width.toString());
    setLengthInput(phys.length.toString());
    setNameInput(component.name);
  }

  const handleInputFocus = () => {
    // Snapshot components before editing starts and pause tracking while user types
    initialComponentsRef.current = useWarehouseStore.getState().components;
    useWarehouseStore.temporal.getState().pause();
  };

  const commitHistoryEntryIfNeeded = () => {
    useWarehouseStore.temporal.getState().resume();
    if (initialComponentsRef.current) {
      const oldComp = initialComponentsRef.current.find((c) => c.id === component.id);
      const currentComp = useWarehouseStore.getState().components.find((c) => c.id === component.id);

      const hasChanged =
        oldComp &&
        currentComp &&
        (oldComp.name !== currentComp.name ||
          oldComp.width !== currentComp.width ||
          oldComp.height !== currentComp.height ||
          oldComp.physicalWidth !== currentComp.physicalWidth ||
          oldComp.physicalLength !== currentComp.physicalLength);

      if (hasChanged) {
        const temporalState = useWarehouseStore.temporal.getState();
        useWarehouseStore.temporal.setState({
          pastStates: [
            ...temporalState.pastStates,
            {
              components: initialComponentsRef.current,
              selectedId: component.id,
            },
          ],
          futureStates: [],
        });
      }
      initialComponentsRef.current = null;
    }
  };

  // Name handlers
  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!initialComponentsRef.current) {
      handleInputFocus();
    }

    const val = e.target.value;
    setNameInput(val);

    const trimmed = val.trim();
    if (!trimmed) {
      setNameError('Component name cannot be empty');
    } else {
      setNameError('');
      renameComponent(component.id, trimmed);
    }
  };

  const handleNameBlur = () => {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setNameInput(component.name);
      setNameError('');
    } else {
      setNameInput(trimmed);
      renameComponent(component.id, trimmed);
    }
    commitHistoryEntryIfNeeded();
  };

  // Physical Dimensions handlers
  const handleWidthChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!initialComponentsRef.current) {
      handleInputFocus();
    }

    const val = e.target.value;
    setWidthInput(val);

    const parsedW = parseFloat(val);
    const parsedL = parseFloat(lengthInput);

    if (isNaN(parsedW) || parsedW <= 0) {
      setDimError('Width must be greater than 0');
    } else {
      setDimError('');
      const validL = !isNaN(parsedL) && parsedL > 0 ? parsedL : phys.length;
      updatePhysicalDimensions(component.id, parsedW, validL);
    }
  };

  const handleLengthChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!initialComponentsRef.current) {
      handleInputFocus();
    }

    const val = e.target.value;
    setLengthInput(val);

    const parsedW = parseFloat(widthInput);
    const parsedL = parseFloat(val);

    if (isNaN(parsedL) || parsedL <= 0) {
      setDimError('Length must be greater than 0');
    } else {
      setDimError('');
      const validW = !isNaN(parsedW) && parsedW > 0 ? parsedW : phys.width;
      updatePhysicalDimensions(component.id, validW, parsedL);
    }
  };

  const handleDimensionBlur = () => {
    const parsedW = parseFloat(widthInput);
    const parsedL = parseFloat(lengthInput);

    const p = getPhysicalDimensions(component);
    const finalW = !isNaN(parsedW) && parsedW > 0 ? parsedW : p.width;
    const finalL = !isNaN(parsedL) && parsedL > 0 ? parsedL : p.length;

    setWidthInput(finalW.toString());
    setLengthInput(finalL.toString());
    setDimError('');
    updatePhysicalDimensions(component.id, finalW, finalL);

    commitHistoryEntryIfNeeded();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      (e.target as HTMLInputElement).blur();
    }
  };

  // Contained children
  const containedChildren = useMemo(() => {
    return components.filter((c) => c.parentId === component.id);
  }, [components, component.id]);

  // Parent relationship handler
  const handleParentChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    const success = setComponentParent(component.id, val ? val : null);
    if (!success) {
      e.target.value = component.parentId || '';
    }
  };

  // Valid parents according to logical hierarchy rules and cycle prevention
  const validParents = components.filter((c) => canAssignParent(component, c, components));
  const currentParent = components.find((c) => c.id === component.parentId);

  return (
    <div className="properties-content">
      {/* Component Errors & Warnings Banner */}
      {(compErrors.length > 0 || compWarnings.length > 0) && (
        <div className="property-validation-banner-container">
          {compErrors.length > 0 && (
            <div className="property-error-card">
              <div className="property-error-header">
                <AlertCircle size={15} className="property-error-icon" aria-hidden="true" />
                <span className="property-error-title">
                  {compErrors.length} Layout Error{compErrors.length === 1 ? '' : 's'}
                </span>
              </div>
              <ul className="property-issue-list">
                {compErrors.map((err) => (
                  <li key={err.id} className="property-issue-item">
                    <span>{err.message}</span>
                    {err.relatedComponentId && err.relatedComponentId !== component.id && (
                      <button
                        type="button"
                        className="conflict-name-link"
                        onClick={() => selectComponent(err.relatedComponentId!)}
                        title={`Select ${err.relatedComponentName}`}
                      >
                        (Select {err.relatedComponentName})
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {compWarnings.length > 0 && (
            <div className="property-warning-card">
              <div className="property-warning-header">
                <AlertTriangle size={15} className="property-warning-icon" aria-hidden="true" />
                <span className="property-warning-title">
                  Notice ({compWarnings.length})
                </span>
              </div>
              <ul className="property-issue-list">
                {compWarnings.map((warn) => (
                  <li key={warn.id} className="property-issue-item">
                    <span>{warn.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Component Type */}
      <div className="property-group">
        <span className="property-label">Type</span>
        <span
          className="property-value property-type-badge"
          style={{
            backgroundColor: COMPONENT_PALETTE[component.type]?.fill,
            borderColor: COMPONENT_PALETTE[component.type]?.stroke,
            color: COMPONENT_PALETTE[component.type]?.text,
          }}
        >
          <span
            className="property-color-dot"
            style={{ backgroundColor: COMPONENT_PALETTE[component.type]?.stroke }}
            aria-hidden="true"
          />
          {TYPE_LABELS[component.type]}
        </span>
      </div>

      {/* Component Name */}
      <div className="property-group">
        <label htmlFor="component-name-input" className="property-label">
          Name
        </label>
        <input
          id="component-name-input"
          type="text"
          className={`property-input ${nameError ? 'has-error' : ''}`}
          value={nameInput}
          onFocus={handleInputFocus}
          onChange={handleNameChange}
          onBlur={handleNameBlur}
          onKeyDown={handleKeyDown}
          placeholder="Component name"
        />
        {nameError && (
          <span className="property-error-message">{nameError}</span>
        )}
      </div>

      {/* Physical Dimensions (metres) */}
      <div className="property-group">
        <span className="property-label">Physical Dimensions</span>
        <div className="property-row-group">
          <div className="property-half">
            <label htmlFor="component-width-input" className="property-sublabel">
              Width (m)
            </label>
            <input
              id="component-width-input"
              type="number"
              step="0.5"
              min="0.5"
              className={`property-input ${dimError ? 'has-error' : ''}`}
              value={widthInput}
              onFocus={handleInputFocus}
              onChange={handleWidthChange}
              onBlur={handleDimensionBlur}
              onKeyDown={handleKeyDown}
            />
          </div>
          <div className="property-half">
            <label htmlFor="component-length-input" className="property-sublabel">
              Length (m)
            </label>
            <input
              id="component-length-input"
              type="number"
              step="0.5"
              min="0.5"
              className={`property-input ${dimError ? 'has-error' : ''}`}
              value={lengthInput}
              onFocus={handleInputFocus}
              onChange={handleLengthChange}
              onBlur={handleDimensionBlur}
              onKeyDown={handleKeyDown}
            />
          </div>
        </div>
        {dimError ? (
          <span className="property-error-message">{dimError}</span>
        ) : (
          <span className="property-dimensions-hint">
            Scale: {phys.width}m × {phys.length}m ({component.width}×{component.height}px)
          </span>
        )}

        <div className="property-verification-status">
          {component.isVerified ? (
            <span className="verification-badge is-verified">✓ Verified Dimensions</span>
          ) : (
            <div className="verification-badge-group">
              <span className="verification-badge is-unverified">⚠️ Inferred Scale</span>
              <button
                type="button"
                className="verify-action-btn"
                onClick={() => verifyComponentDimensions(component.id)}
                title="Mark these dimensions as verified"
              >
                Verify
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Parent Component */}
      <div className="property-group">
        <label htmlFor="component-parent-select" className="property-label">
          Parent Component
        </label>
        <select
          id="component-parent-select"
          className="property-select"
          value={component.parentId || ''}
          onChange={handleParentChange}
        >
          <option value="">None (Standalone)</option>
          {validParents.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({TYPE_LABELS[p.type]})
            </option>
          ))}
        </select>
        {currentParent && (
          <div className="property-parent-indicator">
            <span>Inside: <strong>{currentParent.name}</strong> ({TYPE_LABELS[currentParent.type]})</span>
          </div>
        )}
      </div>

      {/* Contained Components (Children) */}
      {containedChildren.length > 0 && (
        <div className="property-group">
          <span className="property-label">
            Contains ({containedChildren.length})
          </span>
          <div className="property-children-list">
            {containedChildren.map((child) => (
              <button
                key={child.id}
                type="button"
                className="child-component-chip"
                onClick={() => selectComponent(child.id)}
                title={`Select ${child.name}`}
              >
                {child.name} ({TYPE_LABELS[child.type]})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Component ID */}
      <div className="property-group">
        <span className="property-label">ID</span>
        <span className="property-value property-id-value">{component.id}</span>
      </div>

      {/* Delete Action */}
      <div className="property-actions">
        <button
          type="button"
          className="delete-component-btn"
          onClick={() => deleteComponent(component.id)}
          title="Delete component"
        >
          <Trash2 size={15} aria-hidden="true" />
          <span>Delete Component</span>
        </button>
      </div>
    </div>
  );
};

interface PathPropertiesFormProps {
  path: WarehousePath;
}

const PathPropertiesForm: React.FC<PathPropertiesFormProps> = ({ path }) => {
  const components = useWarehouseStore((state) => state.components);
  const deletePath = useWarehouseStore((state) => state.deletePath);
  const renamePath = useWarehouseStore((state) => state.renamePath);
  const [nameInput, setNameInput] = useState(path.name);
  const [prevPathId, setPrevPathId] = useState(path.id);
  const [prevPathName, setPrevPathName] = useState(path.name);

  if (path.id !== prevPathId || path.name !== prevPathName) {
    setPrevPathId(path.id);
    setPrevPathName(path.name);
    setNameInput(path.name);
  }

  const lengthMeters = calculatePathLengthMeters(path.points);
  const startComp = path.startComponentId
    ? components.find((c) => c.id === path.startComponentId)
    : null;
  const endComp = path.endComponentId
    ? components.find((c) => c.id === path.endComponentId)
    : null;

  return (
    <div className="properties-content">
      {/* Safety Notice */}
      <div className="path-disclaimer-card" role="note">
        <div className="path-disclaimer-header">
          <Info size={14} className="path-disclaimer-icon" aria-hidden="true" />
          <span className="path-disclaimer-title">Planned Route Notice</span>
        </div>
        <p className="path-disclaimer-text">
          Planned route only; clearance, obstacle, and vehicle safety checks are not performed.
        </p>
      </div>

      {/* Path Type */}
      <div className="property-group">
        <span className="property-label">Type</span>
        <span className="property-value property-type-badge path-type-badge">
          <Route size={13} aria-hidden="true" />
          <span>Warehouse Route</span>
        </span>
      </div>

      {/* Path Name */}
      <div className="property-group">
        <label htmlFor="path-name-input" className="property-label">
          Route Name
        </label>
        <input
          id="path-name-input"
          type="text"
          className="property-input"
          value={nameInput}
          onChange={(e) => {
            setNameInput(e.target.value);
            if (e.target.value.trim()) {
              renamePath(path.id, e.target.value.trim());
            }
          }}
          onBlur={() => {
            const trimmed = nameInput.trim();
            if (!trimmed) {
              setNameInput(path.name);
            } else {
              setNameInput(trimmed);
              renamePath(path.id, trimmed);
            }
          }}
        />
      </div>

      {/* Path Length in Metres */}
      <div className="property-group">
        <span className="property-label">Total Distance</span>
        <div className="property-value-highlight">
          <span className="distance-number">{lengthMeters}</span>
          <span className="distance-unit">metres</span>
        </div>
      </div>

      {/* Waypoints */}
      <div className="property-group">
        <span className="property-label">Waypoints</span>
        <span className="property-value">{path.points.length} points</span>
      </div>

      {/* Start Connection */}
      <div className="property-group">
        <span className="property-label">Start Point</span>
        <span className="property-value">
          {startComp ? (
            <span className="connected-comp-tag">
              <span
                className="property-color-dot"
                style={{ backgroundColor: COMPONENT_PALETTE[startComp.type]?.stroke }}
                aria-hidden="true"
              />
              {startComp.name}
            </span>
          ) : (
            'Free floor point'
          )}
        </span>
      </div>

      {/* End Connection */}
      <div className="property-group">
        <span className="property-label">Destination</span>
        <span className="property-value">
          {endComp ? (
            <span className="connected-comp-tag">
              <span
                className="property-color-dot"
                style={{ backgroundColor: COMPONENT_PALETTE[endComp.type]?.stroke }}
                aria-hidden="true"
              />
              {endComp.name}
            </span>
          ) : (
            'Free floor point'
          )}
        </span>
      </div>

      {/* Delete Action */}
      <div className="property-actions">
        <button
          type="button"
          className="delete-component-btn"
          onClick={() => deletePath(path.id)}
          title="Delete route"
        >
          <Trash2 size={15} aria-hidden="true" />
          <span>Delete Route</span>
        </button>
      </div>
    </div>
  );
};

interface DividerPropertiesFormProps {
  divider: WarehouseDivider;
}

const DividerPropertiesForm: React.FC<DividerPropertiesFormProps> = ({ divider }) => {
  const deleteDivider = useWarehouseStore((state) => state.deleteDivider);
  const renameDivider = useWarehouseStore((state) => state.renameDivider);
  const [nameInput, setNameInput] = useState(divider.name);
  const [prevDividerId, setPrevDividerId] = useState(divider.id);
  const [prevDividerName, setPrevDividerName] = useState(divider.name);

  if (divider.id !== prevDividerId || divider.name !== prevDividerName) {
    setPrevDividerId(divider.id);
    setPrevDividerName(divider.name);
    setNameInput(divider.name);
  }

  const lengthMeters = calculateDividerLengthMeters(divider);

  return (
    <div className="properties-content">
      {/* Visual Separation Notice */}
      <div className="path-disclaimer-card" role="note">
        <div className="path-disclaimer-header">
          <Info size={14} className="path-disclaimer-icon" aria-hidden="true" />
          <span className="path-disclaimer-title">Visual Divider Notice</span>
        </div>
        <p className="path-disclaimer-text">
          Visual layout separation only; physical walls or barriers must comply with facility structural standards.
        </p>
      </div>

      {/* Divider Type */}
      <div className="property-group">
        <span className="property-label">Type</span>
        <span className="property-value property-type-badge path-type-badge">
          <Split size={13} aria-hidden="true" />
          <span>Divider Line</span>
        </span>
      </div>

      {/* Divider Name */}
      <div className="property-group">
        <label htmlFor="divider-name-input" className="property-label">
          Divider Name
        </label>
        <input
          id="divider-name-input"
          type="text"
          className="property-input"
          value={nameInput}
          onChange={(e) => {
            setNameInput(e.target.value);
            if (e.target.value.trim()) {
              renameDivider(divider.id, e.target.value.trim());
            }
          }}
          onBlur={() => {
            const trimmed = nameInput.trim();
            if (!trimmed) {
              setNameInput(divider.name);
            } else {
              setNameInput(trimmed);
              renameDivider(divider.id, trimmed);
            }
          }}
        />
      </div>

      {/* Physical Length in Metres */}
      <div className="property-group">
        <span className="property-label">Physical Length</span>
        <div className="property-value-highlight">
          <span className="distance-number">{lengthMeters}</span>
          <span className="distance-unit">metres</span>
        </div>
      </div>

      {/* Coordinates */}
      <div className="property-group">
        <span className="property-label">Start Point</span>
        <span className="property-value">
          X: {divider.x1} px, Y: {divider.y1} px
        </span>
      </div>

      <div className="property-group">
        <span className="property-label">End Point</span>
        <span className="property-value">
          X: {divider.x2} px, Y: {divider.y2} px
        </span>
      </div>

      {/* Delete Action */}
      <div className="property-actions">
        <button
          type="button"
          className="delete-component-btn"
          onClick={() => deleteDivider(divider.id)}
          title="Delete divider line"
        >
          <Trash2 size={15} aria-hidden="true" />
          <span>Delete Divider</span>
        </button>
      </div>
    </div>
  );
};

export const PropertiesPanel: React.FC = () => {
  const components = useWarehouseStore((state) => state.components);
  const selectedId = useWarehouseStore((state) => state.selectedId);
  const paths = useWarehouseStore((state) => state.paths);
  const selectedPathId = useWarehouseStore((state) => state.selectedPathId);
  const dividers = useWarehouseStore((state) => state.dividers);
  const selectedDividerId = useWarehouseStore((state) => state.selectedDividerId);
  const selectComponent = useWarehouseStore((state) => state.selectComponent);
  const canvasSize = useWarehouseStore((state) => state.canvasSize);

  const selectedComponent = components.find((comp) => comp.id === selectedId);
  const selectedPath = paths.find((p) => p.id === selectedPathId);
  const selectedDivider = dividers.find((d) => d.id === selectedDividerId);
  const validation = useMemo(
    () => validateCurrentLayout(components, canvasSize),
    [components, canvasSize]
  );

  return (
    <aside className="app-properties-panel" aria-label="Component properties and layout validation">
      <div className="properties-header">
        <h2 className="properties-title">
          {selectedComponent
            ? 'Properties'
            : selectedPath
            ? 'Route Properties'
            : selectedDivider
            ? 'Divider Properties'
            : 'Layout Validation'}
        </h2>
      </div>

      <div className="properties-body">
        {selectedComponent ? (
          <ComponentPropertiesForm key={selectedComponent.id} component={selectedComponent} />
        ) : selectedPath ? (
          <PathPropertiesForm key={selectedPath.id} path={selectedPath} />
        ) : selectedDivider ? (
          <DividerPropertiesForm key={selectedDivider.id} divider={selectedDivider} />
        ) : (
          <div className="validation-panel-content">
            {/* Validation Overview Card */}
            <div
              className={`validation-summary-card ${
                validation.hasErrors
                  ? 'has-errors'
                  : validation.hasWarnings
                  ? 'has-warnings'
                  : 'is-healthy'
              }`}
            >
              <div className="validation-summary-header">
                {validation.hasErrors ? (
                  <AlertCircle size={18} className="validation-icon-error" aria-hidden="true" />
                ) : validation.hasWarnings ? (
                  <AlertTriangle size={18} className="validation-icon-warn" aria-hidden="true" />
                ) : (
                  <CheckCircle2 size={18} className="validation-icon-ok" aria-hidden="true" />
                )}
                <h3 className="validation-summary-title">
                  {components.length === 0
                    ? 'Canvas Empty'
                    : validation.hasErrors
                    ? `${validation.errorCount} Error${validation.errorCount === 1 ? '' : 's'}${
                        validation.warningCount > 0
                          ? `, ${validation.warningCount} Warning${validation.warningCount === 1 ? '' : 's'}`
                          : ''
                      }`
                    : validation.hasWarnings
                    ? `${validation.warningCount} Layout Warning${validation.warningCount === 1 ? '' : 's'}`
                    : 'Layout is Valid'}
                </h3>
              </div>

              {components.length === 0 ? (
                <p className="validation-note">
                  No components on the canvas yet. Add components from the left sidebar to start designing your warehouse.
                </p>
              ) : !validation.hasIssues ? (
                <p className="validation-note">
                  All {components.length} component{components.length === 1 ? '' : 's'} have verified dimensions, non-conflicting footprints, and valid parent containers.
                </p>
              ) : (
                <div className="validation-issues-container">
                  {/* Errors Section */}
                  {validation.hasErrors && (
                    <div className="validation-issue-section section-errors">
                      <div className="validation-section-heading heading-errors">
                        <span>Errors ({validation.errorCount})</span>
                      </div>
                      <ul className="validation-issue-list">
                        {validation.errors.map((item) => (
                          <li key={item.id} className="validation-issue-item item-error">
                            <button
                              type="button"
                              className="conflict-name-link"
                              onClick={() => selectComponent(item.componentId)}
                              title={`Select ${item.componentName}`}
                            >
                              {item.componentName}
                            </button>
                            <span className="issue-text">: {item.message}</span>
                            {item.relatedComponentId && (
                              <button
                                type="button"
                                className="conflict-name-link-subtle"
                                onClick={() => selectComponent(item.relatedComponentId!)}
                                title={`Select ${item.relatedComponentName}`}
                              >
                                ({item.relatedComponentName})
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Warnings Section */}
                  {validation.hasWarnings && (
                    <div className="validation-issue-section section-warnings">
                      <div className="validation-section-heading heading-warnings">
                        <span>Warnings & Unverified ({validation.warningCount})</span>
                      </div>
                      <ul className="validation-issue-list">
                        {validation.warnings.map((item) => (
                          <li key={item.id} className="validation-issue-item item-warning">
                            <button
                              type="button"
                              className="conflict-name-link"
                              onClick={() => selectComponent(item.componentId)}
                              title={`Select ${item.componentName}`}
                            >
                              {item.componentName}
                            </button>
                            <span className="issue-text-warn">: {item.message}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Prompt to select a component */}
            <div className="properties-empty-state">
              <SlidersHorizontal className="properties-empty-icon" size={20} aria-hidden="true" />
              <p className="properties-empty-text">
                Click any component on the canvas to view or edit its physical dimensions and parent container.
              </p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
