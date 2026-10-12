import React, { useRef, useState, useEffect } from 'react';
import {
  Warehouse,
  Save,
  Undo2,
  Redo2,
  Download,
  Upload,
  AlertTriangle,
  Layers,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  ChevronDown,
} from 'lucide-react';
import { useStore } from 'zustand';
import { useWarehouseStore } from '../store/warehouseStore';
import { validateLayoutData } from '../utils/layoutValidation';
import {
  checkBackendHealth,
  type HealthStatus,
  type BackendConnectionState,
} from '../services/api';
import type { CanvasRecord, LayoutExportData } from '../types/warehouse';

export const Header: React.FC = () => {
  const canUndo = useStore(useWarehouseStore.temporal, (state) => state.pastStates.length > 0);
  const canRedo = useStore(useWarehouseStore.temporal, (state) => state.futureStates.length > 0);

  const saveStatus = useWarehouseStore((state) => state.saveStatus);
  const saveCurrentLayout = useWarehouseStore((state) => state.saveCurrentLayout);
  const importLayout = useWarehouseStore((state) => state.importLayout);
  const exportLayoutAsJson = useWarehouseStore((state) => state.exportLayoutAsJson);
  const setNotification = useWarehouseStore((state) => state.setNotification);
  const components = useWarehouseStore((state) => state.components);

  // Multi-canvas state
  const canvases = useWarehouseStore((state) => state.canvases);
  const activeCanvasId = useWarehouseStore((state) => state.activeCanvasId);
  const createCanvas = useWarehouseStore((state) => state.createCanvas);
  const switchCanvas = useWarehouseStore((state) => state.switchCanvas);
  const renameCanvas = useWarehouseStore((state) => state.renameCanvas);
  const deleteCanvas = useWarehouseStore((state) => state.deleteCanvas);

  const activeCanvas = canvases.find((c) => c.id === activeCanvasId) || canvases[0];

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [canvasToDelete, setCanvasToDelete] = useState<CanvasRecord | null>(null);
  const [pendingImport, setPendingImport] = useState<LayoutExportData | null>(null);

  // Backend health connection state
  const [backendState, setBackendState] = useState<BackendConnectionState>('checking');
  const [backendInfo, setBackendInfo] = useState<HealthStatus | null>(null);

  useEffect(() => {
    let isMounted = true;

    const verifyHealth = async () => {
      const result = await checkBackendHealth();
      if (!isMounted) return;
      if (result) {
        setBackendState('connected');
        setBackendInfo(result);
      } else {
        setBackendState('disconnected');
        setBackendInfo(null);
      }
    };

    verifyHealth();
    const interval = setInterval(verifyHealth, 15000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
        setRenamingId(null);
      }
    };

    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isDropdownOpen]);

  // Focus rename input when renaming starts
  useEffect(() => {
    if (renamingId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [renamingId]);

  const handleUndo = () => {
    useWarehouseStore.temporal.getState().undo();
  };

  const handleRedo = () => {
    useWarehouseStore.temporal.getState().redo();
  };

  const handleSaveClick = () => {
    saveCurrentLayout(true);
  };

  const handleExportClick = () => {
    exportLayoutAsJson();
  };

  const handleImportClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content !== 'string') {
        setNotification('Could not read the selected file.');
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(content);
      } catch (err) {
        setNotification(
          `Invalid JSON file format: ${err instanceof Error ? err.message : 'Parse error'}.`
        );
        return;
      }

      const validation = validateLayoutData(parsed);
      if (!validation.isValid || !validation.data) {
        setNotification(`Import rejected: ${validation.error || 'Invalid layout structure.'}`);
        return;
      }

      // If current layout has components, confirm replacement
      if (components.length > 0) {
        setPendingImport(validation.data);
      } else {
        importLayout(validation.data);
      }
    };

    reader.onerror = () => {
      setNotification('Failed to read the selected file.');
    };

    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    if (pendingImport) {
      importLayout(pendingImport);
      setPendingImport(null);
    }
  };

  const handleCancelImport = () => {
    setPendingImport(null);
  };

  // Canvas Manager handlers
  const handleCreateCanvas = () => {
    createCanvas();
    setIsDropdownOpen(false);
  };

  const handleStartRename = (canvas: CanvasRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    setRenamingId(canvas.id);
    setRenameValue(canvas.name);
  };

  const handleConfirmRename = (id: string, e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!renameValue.trim()) {
      setNotification('Canvas name cannot be blank.');
      return;
    }
    renameCanvas(id, renameValue);
    setRenamingId(null);
  };

  const handleCancelRename = (e: React.MouseEvent) => {
    e.stopPropagation();
    setRenamingId(null);
  };

  const handleDeleteRequest = (canvas: CanvasRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    setCanvasToDelete(canvas);
  };

  const handleConfirmDelete = () => {
    if (canvasToDelete) {
      deleteCanvas(canvasToDelete.id);
      setCanvasToDelete(null);
    }
  };

  const handleCancelDelete = () => {
    setCanvasToDelete(null);
  };

  const getStatusDetails = () => {
    switch (saveStatus) {
      case 'saving':
        return { text: 'Saving...', className: 'status-saving' };
      case 'saved':
        return { text: 'Saved', className: 'status-saved' };
      case 'error':
        return { text: 'Save error', className: 'status-error' };
      case 'unsaved':
      default:
        return { text: 'Unsaved changes', className: 'status-unsaved' };
    }
  };

  const status = getStatusDetails();

  return (
    <>
      <header className="app-header">
        <div className="header-left">
          <div className="header-brand">
            <Warehouse className="header-icon" size={22} aria-hidden="true" />
            <h1 className="header-title">Warehouse Layout Designer</h1>
          </div>

          {/* Compact Multi-Canvas Switcher and Manager */}
          <div className="canvas-switcher-wrapper" ref={dropdownRef}>
            <button
              type="button"
              className={`canvas-switcher-btn ${isDropdownOpen ? 'is-open' : ''}`}
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              title="Switch or manage warehouse layouts"
              aria-expanded={isDropdownOpen}
              aria-haspopup="true"
            >
              <Layers size={15} className="canvas-switcher-icon" aria-hidden="true" />
              <span className="canvas-current-name">{activeCanvas?.name || 'Main Layout'}</span>
              <ChevronDown size={14} className="canvas-switcher-chevron" aria-hidden="true" />
            </button>

            {isDropdownOpen && (
              <div className="canvas-dropdown-menu" role="menu">
                <div className="canvas-dropdown-header">
                  <span className="canvas-dropdown-title">Saved Layouts</span>
                  <button
                    type="button"
                    className="canvas-new-btn"
                    onClick={handleCreateCanvas}
                    title="Create a new blank warehouse layout"
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>New Canvas</span>
                  </button>
                </div>

                <div className="canvas-dropdown-list">
                  {canvases.map((canvas) => {
                    const isActive = canvas.id === activeCanvasId;
                    const isRenaming = renamingId === canvas.id;

                    return (
                      <div
                        key={canvas.id}
                        className={`canvas-item-row ${isActive ? 'is-active' : ''}`}
                        onClick={() => {
                          if (!isRenaming) {
                            switchCanvas(canvas.id);
                            setIsDropdownOpen(false);
                          }
                        }}
                        role="menuitem"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !isRenaming) {
                            switchCanvas(canvas.id);
                            setIsDropdownOpen(false);
                          }
                        }}
                      >
                        {isRenaming ? (
                          <div
                            className="canvas-rename-form"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              ref={renameInputRef}
                              type="text"
                              className="canvas-rename-input"
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleConfirmRename(canvas.id);
                                if (e.key === 'Escape') setRenamingId(null);
                              }}
                              placeholder="Canvas name"
                            />
                            <button
                              type="button"
                              className="canvas-row-action-btn action-confirm"
                              onClick={(e) => handleConfirmRename(canvas.id, e)}
                              title="Save name"
                            >
                              <Check size={13} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="canvas-row-action-btn"
                              onClick={handleCancelRename}
                              title="Cancel rename"
                            >
                              <X size={13} aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="canvas-item-info">
                              <span className="canvas-item-title">{canvas.name}</span>
                              <span className="canvas-item-subtitle">
                                {canvas.components.length} component
                                {canvas.components.length === 1 ? '' : 's'}
                              </span>
                            </div>

                            <div
                              className="canvas-item-actions"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                className="canvas-row-action-btn"
                                onClick={(e) => handleStartRename(canvas, e)}
                                title={`Rename ${canvas.name}`}
                                aria-label={`Rename ${canvas.name}`}
                              >
                                <Pencil size={13} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="canvas-row-action-btn action-danger"
                                onClick={(e) => handleDeleteRequest(canvas, e)}
                                title={`Delete ${canvas.name}`}
                                aria-label={`Delete ${canvas.name}`}
                              >
                                <Trash2 size={13} aria-hidden="true" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="header-center">
          <div className="history-buttons" role="group" aria-label="Undo and redo actions">
            <button
              type="button"
              className="history-button"
              onClick={handleUndo}
              disabled={!canUndo}
              title="Undo"
              aria-label="Undo"
            >
              <Undo2 size={16} aria-hidden="true" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              className="history-button"
              onClick={handleRedo}
              disabled={!canRedo}
              title="Redo"
              aria-label="Redo"
            >
              <Redo2 size={16} aria-hidden="true" />
              <span>Redo</span>
            </button>
          </div>
        </div>

        <div className="header-right">
          <div
            className={`backend-status-badge backend-${backendState}`}
            data-testid="backend-status-badge"
            title={
              backendState === 'connected' && backendInfo
                ? `Backend: ${backendInfo.service} v${backendInfo.version} (Online)`
                : backendState === 'checking'
                ? 'Backend: Checking connection...'
                : 'Backend: Offline (all canvas tools and local features remain fully operational)'
            }
            aria-label={`Backend connection status: ${backendState}`}
          >
            <span className="backend-status-dot" aria-hidden="true"></span>
            <span>
              {backendState === 'connected'
                ? 'Backend: Online'
                : backendState === 'checking'
                ? 'Backend: Checking...'
                : 'Backend: Offline'}
            </span>
          </div>

          <div
            className={`status-label ${status.className}`}
            title={`Layout status: ${status.text}`}
          >
            <span className="status-dot" aria-hidden="true"></span>
            <span>{status.text}</span>
          </div>

          <div className="header-actions">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
              aria-hidden="true"
            />

            <button
              type="button"
              className="header-tool-btn"
              title="Import layout from JSON file into current canvas"
              aria-label="Import layout from JSON"
              onClick={handleImportClick}
            >
              <Upload size={15} aria-hidden="true" />
              <span>Import JSON</span>
            </button>

            <button
              type="button"
              className="header-tool-btn"
              title="Export current canvas layout to downloadable JSON file"
              aria-label="Export layout to JSON"
              onClick={handleExportClick}
            >
              <Download size={15} aria-hidden="true" />
              <span>Export JSON</span>
            </button>

            <button
              type="button"
              className="save-button"
              aria-label="Save layout"
              disabled={saveStatus === 'saving'}
              onClick={handleSaveClick}
              title="Save layout to browser storage"
            >
              <Save size={16} aria-hidden="true" />
              <span>Save</span>
            </button>
          </div>
        </div>
      </header>

      {/* Confirmation Modal for Layout Import Replacement */}
      {pendingImport && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-dialog-title"
        >
          <div className="modal-dialog">
            <div className="modal-header">
              <div className="modal-icon-badge">
                <AlertTriangle size={20} className="modal-warn-icon" aria-hidden="true" />
              </div>
              <div>
                <h2 id="import-dialog-title" className="modal-title">
                  Replace Current Layout?
                </h2>
                <p className="modal-description">
                  Importing will replace your current {components.length} component
                  {components.length === 1 ? '' : 's'} on &quot;{activeCanvas.name}&quot; with the
                  imported layout ({pendingImport.components.length} components). Other saved canvases
                  will remain unchanged.
                </p>
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="modal-btn modal-btn-secondary"
                onClick={handleCancelImport}
              >
                Cancel
              </button>
              <button
                type="button"
                className="modal-btn modal-btn-danger"
                onClick={handleConfirmImport}
              >
                Replace Layout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Canvas Deletion */}
      {canvasToDelete && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-canvas-title"
        >
          <div className="modal-dialog">
            <div className="modal-header">
              <div className="modal-icon-badge modal-icon-danger">
                <Trash2 size={20} className="modal-danger-icon" aria-hidden="true" />
              </div>
              <div>
                <h2 id="delete-canvas-title" className="modal-title">
                  Delete &quot;{canvasToDelete.name}&quot;?
                </h2>
                <p className="modal-description">
                  Are you sure you want to delete this warehouse layout? This will permanently
                  remove {canvasToDelete.components.length} component
                  {canvasToDelete.components.length === 1 ? '' : 's'}. This action cannot be
                  undone.
                </p>
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="modal-btn modal-btn-secondary"
                onClick={handleCancelDelete}
              >
                Cancel
              </button>
              <button
                type="button"
                className="modal-btn modal-btn-danger-solid"
                onClick={handleConfirmDelete}
              >
                Delete Layout
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
