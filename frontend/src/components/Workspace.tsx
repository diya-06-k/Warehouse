import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import { Stage, Layer, Rect, Text, Group, Transformer, Line, Arrow, Circle } from 'react-konva';
import type Konva from 'konva';
import { Minus, Plus, Maximize2, RotateCcw, Eye } from 'lucide-react';
import { useWarehouseStore, getPhysicalDimensions, AREA_TYPES } from '../store/warehouseStore';
import {
  validateCurrentLayout,
  getDescendants,
  getHierarchyDepth,
} from '../utils/layoutValidation';
import { getComponentColor } from '../utils/colors';
import type { WarehouseComponent, PathPoint, WarehousePath, WarehouseDivider } from '../types/warehouse';

const MIN_WIDTH = 40;
const MIN_HEIGHT = 30;

export const Workspace: React.FC = () => {
  const planeRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const groupRefs = useRef<Map<string, Konva.Group>>(new Map());

  const [size, setSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [isMouseDownOnStage, setIsMouseDownOnStage] = useState(false);

  const components = useWarehouseStore((state) => state.components);
  const selectedId = useWarehouseStore((state) => state.selectedId);
  const paths = useWarehouseStore((state) => state.paths);
  const selectedPathId = useWarehouseStore((state) => state.selectedPathId);
  const dividers = useWarehouseStore((state) => state.dividers);
  const selectedDividerId = useWarehouseStore((state) => state.selectedDividerId);
  const activeTool = useWarehouseStore((state) => state.activeTool);
  const notification = useWarehouseStore((state) => state.notification);
  const canvasSize = useWarehouseStore((state) => state.canvasSize);
  const zoom = useWarehouseStore((state) => state.zoom);
  const panOffset = useWarehouseStore((state) => state.panOffset);

  const selectComponent = useWarehouseStore((state) => state.selectComponent);
  const selectPath = useWarehouseStore((state) => state.selectPath);
  const selectDivider = useWarehouseStore((state) => state.selectDivider);
  const addPath = useWarehouseStore((state) => state.addPath);
  const deletePath = useWarehouseStore((state) => state.deletePath);
  const addDivider = useWarehouseStore((state) => state.addDivider);
  const deleteDivider = useWarehouseStore((state) => state.deleteDivider);
  const updateDividerEndpoints = useWarehouseStore((state) => state.updateDividerEndpoints);
  const setActiveTool = useWarehouseStore((state) => state.setActiveTool);
  const updateComponentPosition = useWarehouseStore((state) => state.updateComponentPosition);
  const updateComponentDimensions = useWarehouseStore((state) => state.updateComponentDimensions);
  const deleteComponent = useWarehouseStore((state) => state.deleteComponent);
  const setCanvasSize = useWarehouseStore((state) => state.setCanvasSize);
  const setNotification = useWarehouseStore((state) => state.setNotification);
  const setZoom = useWarehouseStore((state) => state.setZoom);
  const setPanOffset = useWarehouseStore((state) => state.setPanOffset);
  const resetView = useWarehouseStore((state) => state.resetView);

  // Boundaries visibility toggle (affects automatic boundaries overlay only)
  const [showBoundaries, setShowBoundaries] = useState(true);

  // Path drawing state
  const [drawingPoints, setDrawingPoints] = useState<PathPoint[]>([]);
  const [previewPos, setPreviewPos] = useState<{ x: number; y: number } | null>(null);
  const [startCompId, setStartCompId] = useState<string | null>(null);

  // Divider line drawing state
  const [drawingDivider, setDrawingDivider] = useState<{ x1: number; y1: number } | null>(null);
  const [dividerPreviewEnd, setDividerPreviewEnd] = useState<{ x: number; y: number } | null>(null);

  const validation = useMemo(
    () => validateCurrentLayout(components, canvasSize),
    [components, canvasSize]
  );

  const sortedComponents = useMemo(() => {
    return [...components].sort((a, b) => {
      const depthA = getHierarchyDepth(a, components);
      const depthB = getHierarchyDepth(b, components);
      return depthA - depthB;
    });
  }, [components]);

  const selectedComponent = useMemo(
    () => components.find((c) => c.id === selectedId),
    [components, selectedId]
  );
  const selectedParent = useMemo(
    () =>
      selectedComponent?.parentId
        ? components.find((c) => c.id === selectedComponent.parentId)
        : null,
    [components, selectedComponent]
  );
  const selectedChildren = useMemo(
    () => (selectedId ? components.filter((c) => c.parentId === selectedId) : []),
    [components, selectedId]
  );

  useEffect(() => {
    if (!planeRef.current) return;

    const updateSize = () => {
      if (planeRef.current) {
        const width = planeRef.current.clientWidth;
        const height = planeRef.current.clientHeight;
        if (width > 0 && height > 0) {
          setSize({ width, height });
          // Ensure canvasSize has sensible minimums
          if (canvasSize.width <= 0 || canvasSize.height <= 0) {
            setCanvasSize({ width, height });
          }
        }
      }
    };

    updateSize();

    const resizeObserver = new ResizeObserver(() => {
      updateSize();
    });

    resizeObserver.observe(planeRef.current);

    return () => {
      resizeObserver.disconnect();
    };
  }, [canvasSize, setCanvasSize]);

  // Scalable Canvas Zoom & Pan Helpers
  const zoomToCenter = useCallback(
    (newScale: number) => {
      if (newScale === zoom) return;
      const center = { x: size.width / 2, y: size.height / 2 };
      const centerPointTo = {
        x: (center.x - panOffset.x) / zoom,
        y: (center.y - panOffset.y) / zoom,
      };
      const newPos = {
        x: Math.round(center.x - centerPointTo.x * newScale),
        y: Math.round(center.y - centerPointTo.y * newScale),
      };
      setZoom(newScale);
      setPanOffset(newPos);
    },
    [panOffset.x, panOffset.y, setPanOffset, setZoom, size.height, size.width, zoom]
  );

  const handleZoomIn = useCallback(() => {
    const nextScale = Math.min(3.0, Number((zoom * 1.2).toFixed(2)));
    zoomToCenter(nextScale);
  }, [zoom, zoomToCenter]);

  const handleZoomOut = useCallback(() => {
    const nextScale = Math.max(0.25, Number((zoom / 1.2).toFixed(2)));
    zoomToCenter(nextScale);
  }, [zoom, zoomToCenter]);

  const handleResetView = useCallback(() => {
    resetView();
  }, [resetView]);

  const handleFitToScreen = useCallback(() => {
    if (components.length === 0) {
      resetView();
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

    const compWidth = Math.max(20, maxX - minX);
    const compHeight = Math.max(20, maxY - minY);
    const padding = 50;

    const scaleX = (size.width - padding * 2) / compWidth;
    const scaleY = (size.height - padding * 2) / compHeight;
    const fitScale = Math.max(
      0.25,
      Math.min(1.5, Number(Math.min(scaleX, scaleY).toFixed(2)))
    );

    const fitPanX = Math.round((size.width - compWidth * fitScale) / 2 - minX * fitScale);
    const fitPanY = Math.round((size.height - compHeight * fitScale) / 2 - minY * fitScale);

    setZoom(fitScale);
    setPanOffset({ x: fitPanX, y: fitPanY });
  }, [components, resetView, setPanOffset, setZoom, size.height, size.width]);

  // Reset drawing state when switching away from path tool
  const [prevActiveTool, setPrevActiveTool] = useState(activeTool);
  if (activeTool !== prevActiveTool) {
    setPrevActiveTool(activeTool);
    if (activeTool !== 'path') {
      setDrawingPoints([]);
      setPreviewPos(null);
      setStartCompId(null);
    }
  }

  const getCanvasPointFromStage = useCallback(
    (stage: Konva.Stage): { x: number; y: number } | null => {
      const pointer = stage.getPointerPosition();
      if (!pointer) return null;
      return {
        x: Math.round((pointer.x - panOffset.x) / zoom),
        y: Math.round((pointer.y - panOffset.y) / zoom),
      };
    },
    [panOffset.x, panOffset.y, zoom]
  );

  const handleFinishPath = useCallback(() => {
    if (drawingPoints.length >= 2) {
      const lastPt = drawingPoints[drawingPoints.length - 1];
      const routeName = `Route ${paths.length + 1}`;
      addPath({
        name: routeName,
        points: drawingPoints,
        startComponentId: startCompId,
        endComponentId: lastPt.attachment?.componentId || null,
      });
      setDrawingPoints([]);
      setPreviewPos(null);
      setStartCompId(null);
      setNotification(`Created "${routeName}".`);
    } else {
      setNotification('A route requires at least 2 points to complete.');
    }
  }, [addPath, drawingPoints, paths.length, setNotification, startCompId]);

  const handleCancelPath = useCallback(() => {
    setDrawingPoints([]);
    setPreviewPos(null);
    setStartCompId(null);
    setNotification('Draft route cancelled.');
  }, [setNotification]);

  const handleCancelDivider = useCallback(() => {
    setDrawingDivider(null);
    setDividerPreviewEnd(null);
    setActiveTool('select');
    setNotification('Draft divider line cancelled.');
  }, [setActiveTool, setNotification]);

  const handleAddPointToPath = useCallback(
    (point: { x: number; y: number }, comp?: WarehouseComponent) => {
      let newPt: PathPoint;
      if (comp) {
        const relX = Math.max(0, Math.min(comp.width, Math.round(point.x - comp.x)));
        const relY = Math.max(0, Math.min(comp.height, Math.round(point.y - comp.y)));
        const relRatioX = comp.width > 0 ? Number((relX / comp.width).toFixed(3)) : 0.5;
        const relRatioY = comp.height > 0 ? Number((relY / comp.height).toFixed(3)) : 0.5;
        newPt = {
          x: comp.x + relX,
          y: comp.y + relY,
          attachment: {
            componentId: comp.id,
            relX,
            relY,
            relRatioX,
            relRatioY,
          },
        };
      } else {
        newPt = {
          x: Math.round(point.x),
          y: Math.round(point.y),
          attachment: null,
        };
      }

      if (drawingPoints.length === 0) {
        setDrawingPoints([newPt]);
        setStartCompId(comp ? comp.id : null);
      } else {
        const isDestinationClick =
          comp &&
          drawingPoints.length >= 1 &&
          (comp.id !== startCompId || drawingPoints.length >= 2);

        if (isDestinationClick) {
          const finalPoints = [...drawingPoints, newPt];
          const routeName = `Route ${paths.length + 1}`;
          addPath({
            name: routeName,
            points: finalPoints,
            startComponentId: startCompId,
            endComponentId: comp.id,
          });
          setDrawingPoints([]);
          setPreviewPos(null);
          setStartCompId(null);
          setNotification(`Created "${routeName}" connected to ${comp.name}.`);
        } else {
          setDrawingPoints([...drawingPoints, newPt]);
        }
      }
    },
    [addPath, drawingPoints, paths.length, setNotification, startCompId]
  );

  // Attach Transformer only when in 'select' mode and a component is selected
  useEffect(() => {
    if (activeTool === 'select' && selectedId && trRef.current) {
      const node = groupRefs.current.get(selectedId);
      if (node) {
        trRef.current.nodes([node]);
        trRef.current.getLayer()?.batchDraw();
      } else {
        trRef.current.nodes([]);
      }
    } else if (trRef.current) {
      trRef.current.nodes([]);
      trRef.current.getLayer()?.batchDraw();
    }
  }, [selectedId, activeTool, components]);

  // Keyboard shortcut listener for Delete, Backspace, Space (Pan), Zoom (+/-), Esc, Enter
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isInput =
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        (activeEl instanceof HTMLElement && activeEl.isContentEditable);

      if (isInput) return;

      // Track Space key for pan mode
      if (e.code === 'Space') {
        e.preventDefault();
        setIsSpacePressed(true);
        return;
      }

      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const isUndo = (isMac ? e.metaKey : e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z';
      const isRedo =
        ((isMac ? e.metaKey : e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'z') ||
        (!isMac && e.ctrlKey && e.key.toLowerCase() === 'y');

      if (isUndo) {
        e.preventDefault();
        if (useWarehouseStore.temporal.getState().pastStates.length > 0) {
          useWarehouseStore.temporal.getState().undo();
        }
        return;
      }

      if (isRedo) {
        e.preventDefault();
        if (useWarehouseStore.temporal.getState().futureStates.length > 0) {
          useWarehouseStore.temporal.getState().redo();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (activeTool === 'divider') {
          e.preventDefault();
          handleCancelDivider();
          return;
        }
        if (activeTool === 'path') {
          e.preventDefault();
          handleCancelPath();
          return;
        }
      }

      if (e.key === 'Enter') {
        if (activeTool === 'path' && drawingPoints.length >= 2) {
          e.preventDefault();
          handleFinishPath();
          return;
        }
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedDividerId) {
          e.preventDefault();
          deleteDivider(selectedDividerId);
          return;
        }
        if (selectedPathId) {
          e.preventDefault();
          deletePath(selectedPathId);
          return;
        }
        if (selectedId) {
          e.preventDefault();
          deleteComponent(selectedId);
          return;
        }
        setNotification('No component, route, or divider selected to delete.');
        return;
      }

      // Quick zoom shortcuts
      if ((e.key === '+' || e.key === '=') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        handleZoomIn();
      } else if (e.key === '-' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        handleZoomOut();
      } else if (e.key === '0' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        resetView();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [
    selectedId,
    selectedPathId,
    selectedDividerId,
    activeTool,
    drawingPoints.length,
    deleteComponent,
    deletePath,
    deleteDivider,
    setNotification,
    resetView,
    handleZoomIn,
    handleZoomOut,
    handleCancelPath,
    handleCancelDivider,
    handleFinishPath,
  ]);

  // Auto-dismiss transient notifications
  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => {
      setNotification(null);
    }, 3500);
    return () => clearTimeout(timer);
  }, [notification, setNotification]);


  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = e.target.getStage();
    if (!stage) return;

    const oldScale = zoom;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    // Trackpad pinch gesture (e.evt.ctrlKey) or standard mouse scroll
    const isPinch = e.evt.ctrlKey;
    const zoomFactor = isPinch ? 1.05 : 1.1;
    const direction = e.evt.deltaY < 0 ? 1 : -1;

    const newScale = direction > 0 ? oldScale * zoomFactor : oldScale / zoomFactor;
    const clampedScale = Math.max(0.25, Math.min(3.0, Number(newScale.toFixed(2))));

    if (clampedScale === oldScale) return;

    const mousePointTo = {
      x: (pointer.x - panOffset.x) / oldScale,
      y: (pointer.y - panOffset.y) / oldScale,
    };

    const newPos = {
      x: Math.round(pointer.x - mousePointTo.x * clampedScale),
      y: Math.round(pointer.y - mousePointTo.y * clampedScale),
    };

    setZoom(clampedScale);
    setPanOffset(newPos);
  };

  const isPanActive = isSpacePressed || activeTool === 'pan';

  const handleStageMouseDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    setIsMouseDownOnStage(true);
    const stage = e.target.getStage();
    if (!stage) return;

    if (activeTool === 'path') {
      if (e.target === stage) {
        const pt = getCanvasPointFromStage(stage);
        if (pt) {
          handleAddPointToPath(pt);
        }
      }
      return;
    }

    if (activeTool === 'divider') {
      const pt = getCanvasPointFromStage(stage);
      if (pt) {
        if (!drawingDivider) {
          setDrawingDivider({ x1: pt.x, y1: pt.y });
          setDividerPreviewEnd({ x: pt.x, y: pt.y });
        } else {
          const dx = pt.x - drawingDivider.x1;
          const dy = pt.y - drawingDivider.y1;
          const dist = Math.hypot(dx, dy);
          if (dist < 20) {
            setNotification('Divider line must be at least 1 metre (20 px) long.');
            return;
          }
          const dividerName = `Divider ${dividers.length + 1}`;
          addDivider({
            name: dividerName,
            x1: Math.round(drawingDivider.x1),
            y1: Math.round(drawingDivider.y1),
            x2: Math.round(pt.x),
            y2: Math.round(pt.y),
          });
          setDrawingDivider(null);
          setDividerPreviewEnd(null);
          setActiveTool('select');
          setNotification(`Created "${dividerName}".`);
        }
      }
      return;
    }

    // If clicked directly on the stage background and not panning, deselect
    if (e.target === stage && !isPanActive) {
      selectComponent(null);
      selectPath(null);
      selectDivider(null);
    }
  };

  const handleStageMouseMove = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (activeTool === 'path' && drawingPoints.length > 0) {
      const stage = e.target.getStage();
      if (stage) {
        const pt = getCanvasPointFromStage(stage);
        if (pt) {
          setPreviewPos({ x: Math.round(pt.x), y: Math.round(pt.y) });
        }
      }
    } else if (activeTool === 'divider' && drawingDivider) {
      const stage = e.target.getStage();
      if (stage) {
        const pt = getCanvasPointFromStage(stage);
        if (pt) {
          setDividerPreviewEnd({ x: Math.round(pt.x), y: Math.round(pt.y) });
        }
      }
    }
  };

  const handleStageMouseUp = () => {
    setIsMouseDownOnStage(false);
  };

  const handleStageDblClick = () => {
    if (activeTool === 'path' && drawingPoints.length >= 2) {
      handleFinishPath();
    }
  };

  const handleStageDragEnd = (e: Konva.KonvaEventObject<DragEvent>) => {
    if (e.target === e.target.getStage()) {
      setPanOffset({
        x: Math.round(e.target.x()),
        y: Math.round(e.target.y()),
      });
    }
  };

  const handleComponentClick = (
    e: Konva.KonvaEventObject<MouseEvent | TouchEvent>,
    comp: WarehouseComponent
  ) => {
    e.cancelBubble = true;
    if (isPanActive) return;

    if (activeTool === 'divider') {
      const stage = e.target.getStage();
      const pt = stage ? getCanvasPointFromStage(stage) : null;
      if (!pt) return;
      if (!drawingDivider) {
        setDrawingDivider({ x1: pt.x, y1: pt.y });
        setDividerPreviewEnd({ x: pt.x, y: pt.y });
      } else {
        const dx = pt.x - drawingDivider.x1;
        const dy = pt.y - drawingDivider.y1;
        const dist = Math.hypot(dx, dy);
        if (dist < 20) {
          setNotification('Divider line must be at least 1 metre (20 px) long.');
          return;
        }
        const dividerName = `Divider ${dividers.length + 1}`;
        addDivider({
          name: dividerName,
          x1: Math.round(drawingDivider.x1),
          y1: Math.round(drawingDivider.y1),
          x2: Math.round(pt.x),
          y2: Math.round(pt.y),
        });
        setDrawingDivider(null);
        setDividerPreviewEnd(null);
        setActiveTool('select');
        setNotification(`Created "${dividerName}".`);
      }
      return;
    }

    if (activeTool === 'path') {
      const stage = e.target.getStage();
      const pt = stage ? getCanvasPointFromStage(stage) : null;
      const finalPoint = pt || {
        x: Math.round(comp.x + comp.width / 2),
        y: Math.round(comp.y + comp.height / 2),
      };
      handleAddPointToPath(finalPoint, comp);
      return;
    }

    if (activeTool === 'delete') {
      deleteComponent(comp.id);
    } else {
      selectComponent(comp.id);
      selectPath(null);
      selectDivider(null);
    }
  };

  const handlePathClick = (
    e: Konva.KonvaEventObject<MouseEvent | TouchEvent>,
    path: WarehousePath
  ) => {
    e.cancelBubble = true;
    if (isPanActive || activeTool === 'path' || activeTool === 'divider') return;

    if (activeTool === 'delete') {
      deletePath(path.id);
    } else {
      selectPath(path.id);
      selectComponent(null);
      selectDivider(null);
    }
  };

  const handleDividerClick = (
    e: Konva.KonvaEventObject<MouseEvent | TouchEvent>,
    divider: WarehouseDivider
  ) => {
    e.cancelBubble = true;
    if (isPanActive || activeTool === 'path' || activeTool === 'divider') return;

    if (activeTool === 'delete') {
      deleteDivider(divider.id);
    } else {
      selectDivider(divider.id);
      selectComponent(null);
      selectPath(null);
    }
  };

  const getComponentStyles = (comp: WarehouseComponent, isSelected: boolean) => {
    const pal = getComponentColor(comp.type);

    if (activeTool === 'delete') {
      return {
        fill: '#fef2f2',
        stroke: '#ef4444',
        strokeWidth: 1.5,
        textColor: '#b91c1c',
        shadowColor: undefined,
        shadowBlur: 0,
        shadowOpacity: 0,
        dash: undefined,
      };
    }

    const hasError = validation.errorComponentIds.has(comp.id);
    if (hasError) {
      return {
        fill: pal.fill,
        stroke: '#ef4444',
        strokeWidth: 2.5,
        textColor: '#b91c1c',
        shadowColor: '#ef4444',
        shadowBlur: 6,
        shadowOpacity: 0.25,
        dash: undefined,
      };
    }

    if (isSelected) {
      return {
        fill: pal.fill,
        stroke: '#2563eb',
        strokeWidth: 2.5,
        textColor: pal.text,
        shadowColor: '#2563eb',
        shadowBlur: 8,
        shadowOpacity: 0.35,
        dash: undefined,
      };
    }

    return {
      fill: pal.fill,
      stroke: pal.stroke,
      strokeWidth: 1.5,
      textColor: pal.text,
      shadowColor: undefined,
      shadowBlur: 0,
      shadowOpacity: 0,
      dash: comp.type === 'aisle' ? [6, 4] : undefined,
    };
  };

  const getCanvasCursor = () => {
    if (isPanActive) {
      return isMouseDownOnStage ? 'grabbing' : 'grab';
    }
    if (activeTool === 'divider') return 'crosshair';
    if (activeTool === 'path') return 'crosshair';
    if (activeTool === 'delete') return 'crosshair';
    if (activeTool === 'move') return 'default';
    return 'default';
  };

  const getComponentCursor = () => {
    if (isPanActive) return 'grab';
    if (activeTool === 'divider') return 'crosshair';
    if (activeTool === 'path') return 'crosshair';
    if (activeTool === 'delete') return 'pointer';
    if (activeTool === 'move') return 'grab';
    return 'pointer';
  };

  return (
    <main className="app-workspace" aria-label="Warehouse design workspace">
      <div className="canvas-wrapper">
        <div
          ref={planeRef}
          className="canvas-plane"
          role="region"
          aria-label="Warehouse layout canvas"
          style={{ cursor: getCanvasCursor() }}
        >
          {/* Active Mode Banner */}
          {activeTool === 'move' && (
            <div className="workspace-banner mode-move">
              <span>Move Mode: Click and drag components to reposition</span>
            </div>
          )}

          {activeTool === 'pan' && (
            <div className="workspace-banner mode-pan">
              <span>Pan Mode: Drag canvas to navigate • Scroll wheel to zoom</span>
            </div>
          )}

          {activeTool === 'path' && (
            <div className="workspace-banner mode-path">
              <span>
                {drawingPoints.length === 0
                  ? 'Path Mode: Click on a component or floor point to start route • Esc to cancel'
                  : `Path Mode: Placed ${drawingPoints.length} point${
                      drawingPoints.length === 1 ? '' : 's'
                    } • Click to add bends • Click destination or press Enter to finish • Esc to cancel`}
              </span>
            </div>
          )}

          {activeTool === 'divider' && (
            <div className="workspace-banner mode-divider">
              <span>
                {!drawingDivider
                  ? 'Divider Mode: Click anywhere on floor to start divider line • Esc to cancel'
                  : 'Divider Mode: Click end point (min 1m / 20px) to finish • Esc to cancel'}
              </span>
            </div>
          )}

          {activeTool === 'delete' && (
            <div className="workspace-banner mode-delete">
              <span>Delete Mode: Click any component, route, or divider to delete it</span>
            </div>
          )}

          {/* User notification toast */}
          {notification && (
            <div className="workspace-notification" role="status">
              <span>{notification}</span>
              <button
                type="button"
                className="notification-dismiss"
                onClick={() => setNotification(null)}
                aria-label="Dismiss message"
              >
                ×
              </button>
            </div>
          )}

          {components.length === 0 && (
            <div className="empty-state">
              <p className="empty-state-text">Your warehouse layout will appear here.</p>
            </div>
          )}

          {size.width > 0 && size.height > 0 && (
            <Stage
              ref={stageRef}
              width={size.width}
              height={size.height}
              scaleX={zoom}
              scaleY={zoom}
              x={panOffset.x}
              y={panOffset.y}
              draggable={isPanActive}
              onWheel={handleWheel}
              onMouseDown={handleStageMouseDown}
              onMouseUp={handleStageMouseUp}
              onMouseMove={handleStageMouseMove}
              onTouchMove={handleStageMouseMove}
              onDblClick={handleStageDblClick}
              onTouchStart={handleStageMouseDown}
              onTouchEnd={handleStageMouseUp}
              onDragEnd={handleStageDragEnd}
            >
              <Layer>
                {/* Visual Warehouse Boundary / Floor */}
                <Rect
                  x={0}
                  y={0}
                  width={canvasSize.width}
                  height={canvasSize.height}
                  fill="#ffffff"
                  stroke="#cbd5e1"
                  strokeWidth={1.5}
                  dash={[6, 6]}
                  cornerRadius={4}
                  shadowColor="rgba(0, 0, 0, 0.04)"
                  shadowBlur={10}
                  shadowOffset={{ x: 0, y: 2 }}
                  shadowOpacity={0.6}
                  listening={false}
                />

                {/* Automatic Dotted Boundaries Overlay (Aisle corridors & Operational Section perimeters) */}
                {showBoundaries && (
                  <Group listening={false}>
                    {/* Top-level Operational Areas Boundary Outlines */}
                    {components
                      .filter((c) => AREA_TYPES.includes(c.type) && !c.parentId)
                      .map((area) => (
                        <Rect
                          key={`auto-boundary-${area.id}`}
                          x={area.x - 2}
                          y={area.y - 2}
                          width={area.width + 4}
                          height={area.height + 4}
                          stroke="#64748b"
                          strokeWidth={1.5}
                          dash={[4, 4]}
                          cornerRadius={4}
                          opacity={0.65}
                          listening={false}
                        />
                      ))}

                    {/* Aisle Corridor Transit Walkway Boundary Guides */}
                    {components
                      .filter((c) => c.type === 'aisle')
                      .map((aisle) => {
                        const isHorizontal = aisle.width >= aisle.height;
                        return isHorizontal ? (
                          <Group key={`aisle-corridor-${aisle.id}`} listening={false}>
                            <Line
                              points={[aisle.x, aisle.y, aisle.x + aisle.width, aisle.y]}
                              stroke="#0284c7"
                              strokeWidth={2}
                              dash={[2, 4]}
                              opacity={0.75}
                            />
                            <Line
                              points={[
                                aisle.x,
                                aisle.y + aisle.height,
                                aisle.x + aisle.width,
                                aisle.y + aisle.height,
                              ]}
                              stroke="#0284c7"
                              strokeWidth={2}
                              dash={[2, 4]}
                              opacity={0.75}
                            />
                          </Group>
                        ) : (
                          <Group key={`aisle-corridor-${aisle.id}`} listening={false}>
                            <Line
                              points={[aisle.x, aisle.y, aisle.x, aisle.y + aisle.height]}
                              stroke="#0284c7"
                              strokeWidth={2}
                              dash={[2, 4]}
                              opacity={0.75}
                            />
                            <Line
                              points={[
                                aisle.x + aisle.width,
                                aisle.y,
                                aisle.x + aisle.width,
                                aisle.y + aisle.height,
                              ]}
                              stroke="#0284c7"
                              strokeWidth={2}
                              dash={[2, 4]}
                              opacity={0.75}
                            />
                          </Group>
                        );
                      })}
                  </Group>
                )}

                {/* Completed Warehouse Paths */}
                {paths.map((p) => {
                  const isSelectedPath = p.id === selectedPathId;
                  const flatPoints = p.points.flatMap((pt) => [pt.x, pt.y]);
                  if (flatPoints.length < 4) return null;

                  return (
                    <Group
                      key={p.id}
                      onClick={(e) => handlePathClick(e, p)}
                      onTap={(e) => handlePathClick(e, p)}
                      onMouseEnter={(e) => {
                        const stage = e.target.getStage();
                        if (stage) stage.container().style.cursor = 'pointer';
                      }}
                      onMouseLeave={(e) => {
                        const stage = e.target.getStage();
                        if (stage) stage.container().style.cursor = getCanvasCursor();
                      }}
                    >
                      {/* Invisible wider hit region for reliable selection */}
                      <Line
                        points={flatPoints}
                        stroke="transparent"
                        strokeWidth={16}
                        lineCap="round"
                        lineJoin="round"
                      />
                      {/* Visual Route Arrow */}
                      <Arrow
                        points={flatPoints}
                        stroke={isSelectedPath ? '#1d4ed8' : '#2563eb'}
                        strokeWidth={isSelectedPath ? 3.5 : 2.5}
                        fill={isSelectedPath ? '#1d4ed8' : '#2563eb'}
                        pointerLength={10}
                        pointerWidth={8}
                        lineCap="round"
                        lineJoin="round"
                        shadowColor={isSelectedPath ? '#2563eb' : undefined}
                        shadowBlur={isSelectedPath ? 6 : 0}
                        shadowOpacity={isSelectedPath ? 0.35 : 0}
                      />
                      {/* Waypoint Markers */}
                      {p.points.map((pt, idx) => (
                        <Circle
                          key={`wpt-${p.id}-${idx}`}
                          x={pt.x}
                          y={pt.y}
                          radius={idx === 0 || idx === p.points.length - 1 ? 4.5 : 3.5}
                          fill={isSelectedPath ? '#1d4ed8' : '#2563eb'}
                          stroke="#ffffff"
                          strokeWidth={1.5}
                        />
                      ))}
                    </Group>
                  );
                })}

                {/* Draft In-Progress Path Preview */}
                {activeTool === 'path' && drawingPoints.length > 0 && (
                  <Group listening={false}>
                    {/* Placed segments */}
                    {drawingPoints.length >= 2 && (
                      <Line
                        points={drawingPoints.flatMap((pt) => [pt.x, pt.y])}
                        stroke="#2563eb"
                        strokeWidth={2.5}
                        lineCap="round"
                        lineJoin="round"
                        dash={[6, 4]}
                      />
                    )}
                    {/* Dynamic segment following mouse cursor */}
                    {previewPos && (
                      <Line
                        points={[
                          drawingPoints[drawingPoints.length - 1].x,
                          drawingPoints[drawingPoints.length - 1].y,
                          previewPos.x,
                          previewPos.y,
                        ]}
                        stroke="#3b82f6"
                        strokeWidth={2}
                        dash={[4, 4]}
                        lineCap="round"
                      />
                    )}
                    {/* Markers for placed points */}
                    {drawingPoints.map((pt, idx) => (
                      <Circle
                        key={`draft-pt-${idx}`}
                        x={pt.x}
                        y={pt.y}
                        radius={4.5}
                        fill="#2563eb"
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                    ))}
                  </Group>
                )}

                {/* Completed Manual Divider Lines */}
                {dividers.map((d) => {
                  const isSelected = d.id === selectedDividerId;
                  return (
                    <Group key={d.id}>
                      {/* Invisible wider hit region for reliable clicking */}
                      <Line
                        points={[d.x1, d.y1, d.x2, d.y2]}
                        stroke="transparent"
                        strokeWidth={16}
                        lineCap="round"
                        onClick={(e) => handleDividerClick(e, d)}
                        onTap={(e) => handleDividerClick(e, d)}
                        onMouseEnter={(e) => {
                          const stage = e.target.getStage();
                          if (stage) stage.container().style.cursor = 'pointer';
                        }}
                        onMouseLeave={(e) => {
                          const stage = e.target.getStage();
                          if (stage) stage.container().style.cursor = getCanvasCursor();
                        }}
                      />

                      {/* Visible dotted divider line */}
                      <Line
                        points={[d.x1, d.y1, d.x2, d.y2]}
                        stroke={isSelected ? '#2563eb' : '#475569'}
                        strokeWidth={isSelected ? 3 : 2}
                        dash={[6, 6]}
                        lineCap="round"
                        shadowColor={isSelected ? '#2563eb' : undefined}
                        shadowBlur={isSelected ? 6 : 0}
                        shadowOpacity={isSelected ? 0.35 : 0}
                        listening={false}
                      />

                      {/* Line End Markers */}
                      <Circle
                        x={d.x1}
                        y={d.y1}
                        radius={isSelected ? 4.5 : 3.5}
                        fill={isSelected ? '#2563eb' : '#475569'}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                        listening={false}
                      />
                      <Circle
                        x={d.x2}
                        y={d.y2}
                        radius={isSelected ? 4.5 : 3.5}
                        fill={isSelected ? '#2563eb' : '#475569'}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                        listening={false}
                      />

                      {/* Draggable Endpoint Adjustment Handles when Selected */}
                      {isSelected && (
                        <>
                          <Circle
                            x={d.x1}
                            y={d.y1}
                            radius={7}
                            fill="#ffffff"
                            stroke="#2563eb"
                            strokeWidth={2.5}
                            draggable={activeTool === 'select'}
                            onMouseEnter={(e) => {
                              const stage = e.target.getStage();
                              if (stage) stage.container().style.cursor = 'crosshair';
                            }}
                            onMouseLeave={(e) => {
                              const stage = e.target.getStage();
                              if (stage) stage.container().style.cursor = getCanvasCursor();
                            }}
                            onDragStart={(e) => {
                              e.cancelBubble = true;
                              useWarehouseStore.temporal.getState().pause();
                            }}
                            onDragEnd={(e) => {
                              e.cancelBubble = true;
                              useWarehouseStore.temporal.getState().resume();
                              const newX = Math.round(e.target.x());
                              const newY = Math.round(e.target.y());
                              const dist = Math.hypot(newX - d.x2, newY - d.y2);
                              if (dist >= 20) {
                                updateDividerEndpoints(d.id, newX, newY, d.x2, d.y2);
                              } else {
                                e.target.position({ x: d.x1, y: d.y1 });
                                setNotification('Divider line must be at least 1 metre (20 px) long.');
                              }
                            }}
                          />
                          <Circle
                            x={d.x2}
                            y={d.y2}
                            radius={7}
                            fill="#ffffff"
                            stroke="#2563eb"
                            strokeWidth={2.5}
                            draggable={activeTool === 'select'}
                            onMouseEnter={(e) => {
                              const stage = e.target.getStage();
                              if (stage) stage.container().style.cursor = 'crosshair';
                            }}
                            onMouseLeave={(e) => {
                              const stage = e.target.getStage();
                              if (stage) stage.container().style.cursor = getCanvasCursor();
                            }}
                            onDragStart={(e) => {
                              e.cancelBubble = true;
                              useWarehouseStore.temporal.getState().pause();
                            }}
                            onDragEnd={(e) => {
                              e.cancelBubble = true;
                              useWarehouseStore.temporal.getState().resume();
                              const newX = Math.round(e.target.x());
                              const newY = Math.round(e.target.y());
                              const dist = Math.hypot(newX - d.x1, newY - d.y1);
                              if (dist >= 20) {
                                updateDividerEndpoints(d.id, d.x1, d.y1, newX, newY);
                              } else {
                                e.target.position({ x: d.x2, y: d.y2 });
                                setNotification('Divider line must be at least 1 metre (20 px) long.');
                              }
                            }}
                          />
                        </>
                      )}
                    </Group>
                  );
                })}

                {/* Draft In-Progress Divider Preview */}
                {activeTool === 'divider' && drawingDivider && dividerPreviewEnd && (
                  <Group listening={false}>
                    <Line
                      points={[
                        drawingDivider.x1,
                        drawingDivider.y1,
                        dividerPreviewEnd.x,
                        dividerPreviewEnd.y,
                      ]}
                      stroke="#475569"
                      strokeWidth={2}
                      dash={[4, 4]}
                      lineCap="round"
                    />
                    <Circle
                      x={drawingDivider.x1}
                      y={drawingDivider.y1}
                      radius={4.5}
                      fill="#475569"
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                    <Circle
                      x={dividerPreviewEnd.x}
                      y={dividerPreviewEnd.y}
                      radius={4.5}
                      fill="#475569"
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                  </Group>
                )}

                {/* Visual Parent Container Guide */}
                {selectedParent && (
                  <>
                    <Rect
                      x={selectedParent.x - 3}
                      y={selectedParent.y - 3}
                      width={selectedParent.width + 6}
                      height={selectedParent.height + 6}
                      stroke="#2563eb"
                      strokeWidth={1.5}
                      dash={[6, 4]}
                      cornerRadius={6}
                      listening={false}
                    />
                    <Text
                      x={selectedParent.x + 4}
                      y={Math.max(4, selectedParent.y - 15)}
                      text={`Parent: ${selectedParent.name}`}
                      fontSize={11}
                      fontFamily="system-ui, -apple-system, sans-serif"
                      fontStyle="bold"
                      fill="#2563eb"
                      listening={false}
                    />
                  </>
                )}

                {/* Visual Contained Children Guides */}
                {selectedChildren.map((ch) => (
                  <Rect
                    key={`child-guide-${ch.id}`}
                    x={ch.x - 2}
                    y={ch.y - 2}
                    width={ch.width + 4}
                    height={ch.height + 4}
                    stroke="#3b82f6"
                    strokeWidth={1.5}
                    dash={[4, 4]}
                    cornerRadius={4}
                    listening={false}
                  />
                ))}

                {sortedComponents.map((comp) => {
                  const isSelected = comp.id === selectedId;
                  const style = getComponentStyles(comp, isSelected);
                  const isDraggable = activeTool === 'move' && !isPanActive;
                  const descendants = getDescendants(comp.id, components);
                  const compParent = comp.parentId
                    ? components.find((c) => c.id === comp.parentId)
                    : null;

                  const hasError = validation.errorComponentIds.has(comp.id);
                  const hasWarning = validation.warningComponentIds.has(comp.id);
                  const statusEmoji = hasError ? ' ⚠️' : hasWarning ? ' ℹ️' : '';

                  return (
                    <Group
                      key={comp.id}
                      ref={(node) => {
                        if (node) {
                          groupRefs.current.set(comp.id, node);
                        } else {
                          groupRefs.current.delete(comp.id);
                        }
                      }}
                      x={comp.x}
                      y={comp.y}
                      draggable={isDraggable}
                      dragBoundFunc={(pos) => {
                        let minRelX = 0;
                        let minRelY = 0;
                        let maxRelX = comp.width;
                        let maxRelY = comp.height;

                        for (const d of descendants) {
                          minRelX = Math.min(minRelX, d.x - comp.x);
                          minRelY = Math.min(minRelY, d.y - comp.y);
                          maxRelX = Math.max(maxRelX, d.x - comp.x + d.width);
                          maxRelY = Math.max(maxRelY, d.y - comp.y + d.height);
                        }

                        let allowedMinX = -minRelX;
                        let allowedMaxX = Math.max(0, canvasSize.width - maxRelX);
                        let allowedMinY = -minRelY;
                        let allowedMaxY = Math.max(0, canvasSize.height - maxRelY);

                        if (compParent) {
                          allowedMinX = Math.max(allowedMinX, compParent.x - minRelX);
                          allowedMaxX = Math.min(
                            allowedMaxX,
                            compParent.x + compParent.width - maxRelX
                          );
                          allowedMinY = Math.max(allowedMinY, compParent.y - minRelY);
                          allowedMaxY = Math.min(
                            allowedMaxY,
                            compParent.y + compParent.height - maxRelY
                          );
                        }

                        if (allowedMinX > allowedMaxX) allowedMaxX = allowedMinX;
                        if (allowedMinY > allowedMaxY) allowedMaxY = allowedMinY;

                        // Convert screen pos to local layer coordinates
                        const localX = (pos.x - panOffset.x) / zoom;
                        const localY = (pos.y - panOffset.y) / zoom;

                        const clampedLocalX = Math.max(allowedMinX, Math.min(allowedMaxX, localX));
                        const clampedLocalY = Math.max(allowedMinY, Math.min(allowedMaxY, localY));

                        // Convert back to absolute screen coordinates for Konva
                        return {
                          x: clampedLocalX * zoom + panOffset.x,
                          y: clampedLocalY * zoom + panOffset.y,
                        };
                      }}
                      onDragStart={(e) => {
                        e.cancelBubble = true;
                        selectComponent(comp.id);
                        const stage = e.target.getStage();
                        if (stage) stage.container().style.cursor = 'grabbing';
                      }}
                      onDragMove={(e) => {
                        if (descendants.length > 0) {
                          const dx = e.target.x() - comp.x;
                          const dy = e.target.y() - comp.y;
                          for (const d of descendants) {
                            const node = groupRefs.current.get(d.id);
                            if (node) {
                              node.position({ x: d.x + dx, y: d.y + dy });
                            }
                          }
                          e.target.getLayer()?.batchDraw();
                        }
                      }}
                      onDragEnd={(e) => {
                        const stage = e.target.getStage();
                        if (stage) stage.container().style.cursor = 'grab';
                        const newX = Math.round(e.target.x());
                        const newY = Math.round(e.target.y());
                        updateComponentPosition(comp.id, newX, newY);
                      }}
                      onTransformEnd={(e) => {
                        const node = e.target;
                        const scaleX = node.scaleX();
                        const scaleY = node.scaleY();

                        node.scaleX(1);
                        node.scaleY(1);

                        const newWidth = Math.max(MIN_WIDTH, Math.round(comp.width * scaleX));
                        const newHeight = Math.max(MIN_HEIGHT, Math.round(comp.height * scaleY));

                        const maxX = Math.max(0, canvasSize.width - newWidth);
                        const maxY = Math.max(0, canvasSize.height - newHeight);
                        const newX = Math.max(0, Math.min(maxX, Math.round(node.x())));
                        const newY = Math.max(0, Math.min(maxY, Math.round(node.y())));

                        node.position({ x: newX, y: newY });

                        updateComponentDimensions(comp.id, {
                          x: newX,
                          y: newY,
                          width: newWidth,
                          height: newHeight,
                        });
                      }}
                      onClick={(e) => handleComponentClick(e, comp)}
                      onTap={(e) => handleComponentClick(e, comp)}
                      onMouseEnter={(e) => {
                        const stage = e.target.getStage();
                        if (stage) stage.container().style.cursor = getComponentCursor();
                      }}
                      onMouseLeave={(e) => {
                        const stage = e.target.getStage();
                        if (stage) stage.container().style.cursor = getCanvasCursor();
                      }}
                    >
                      <Rect
                        width={comp.width}
                        height={comp.height}
                        fill={style.fill}
                        stroke={style.stroke}
                        strokeWidth={style.strokeWidth}
                        cornerRadius={4}
                        dash={style.dash}
                        shadowColor={style.shadowColor}
                        shadowBlur={style.shadowBlur}
                        shadowOpacity={style.shadowOpacity}
                      />
                      <Text
                        text={
                          comp.height >= 55 && comp.width >= 80
                            ? `${comp.name}${statusEmoji}${
                                compParent ? `\n↳ ${compParent.name}` : ''
                              }\n${getPhysicalDimensions(comp).width}m × ${
                                getPhysicalDimensions(comp).length
                              }m`
                            : comp.height >= 40 && comp.width >= 50 && compParent
                            ? `${comp.name}${statusEmoji}\n↳ ${compParent.name}`
                            : `${comp.name}${statusEmoji}`
                        }
                        width={comp.width}
                        height={comp.height}
                        align="center"
                        verticalAlign="middle"
                        fontSize={comp.type === 'storage_location' ? 11 : 12}
                        fontFamily="system-ui, -apple-system, sans-serif"
                        fontStyle="bold"
                        fill={style.textColor}
                        listening={false}
                        padding={4}
                        wrap="char"
                        lineHeight={1.2}
                      />
                    </Group>
                  );
                })}

                {/* Show Transformer handles only in 'select' mode for the selected component */}
                {activeTool === 'select' && !isPanActive && selectedId && (
                  <Transformer
                    ref={trRef}
                    rotateEnabled={false}
                    keepRatio={false}
                    enabledAnchors={[
                      'top-left',
                      'top-center',
                      'top-right',
                      'middle-right',
                      'bottom-right',
                      'bottom-center',
                      'bottom-left',
                      'middle-left',
                    ]}
                    borderStroke="#2563eb"
                    borderStrokeWidth={1.5}
                    anchorStroke="#2563eb"
                    anchorFill="#ffffff"
                    anchorSize={8}
                    anchorCornerRadius={2}
                    boundBoxFunc={(oldBox, newBox) => {
                      if (newBox.width < MIN_WIDTH || newBox.height < MIN_HEIGHT) {
                        return oldBox;
                      }

                      if (
                        newBox.x < 0 ||
                        newBox.y < 0 ||
                        newBox.x + newBox.width > canvasSize.width ||
                        newBox.y + newBox.height > canvasSize.height
                      ) {
                        return oldBox;
                      }

                      const selComp = components.find((c) => c.id === selectedId);
                      if (!selComp) return newBox;

                      // 1. If child has a parent: cannot resize outside parent
                      if (selComp.parentId) {
                        const p = components.find((c) => c.id === selComp.parentId);
                        if (p) {
                          if (
                            newBox.x < p.x ||
                            newBox.y < p.y ||
                            newBox.x + newBox.width > p.x + p.width ||
                            newBox.y + newBox.height > p.y + p.height
                          ) {
                            return oldBox;
                          }
                        }
                      }

                      // 2. If parent has children: cannot resize smaller than contained children
                      const children = components.filter((c) => c.parentId === selComp.id);
                      for (const child of children) {
                        if (
                          newBox.x > child.x ||
                          newBox.y > child.y ||
                          newBox.x + newBox.width < child.x + child.width ||
                          newBox.y + newBox.height < child.y + child.height
                        ) {
                          return oldBox;
                        }
                      }

                      return newBox;
                    }}
                  />
                )}
              </Layer>
            </Stage>
          )}
        </div>

        {/* Canvas footer: validation status and scalable navigation toolbar */}
        <div className="canvas-footer-bar">
          {components.length > 0 && (
            <button
              type="button"
              className={`canvas-validation-badge ${
                validation.hasErrors
                  ? 'is-error'
                  : validation.hasWarnings
                  ? 'is-warning'
                  : 'is-healthy'
              }`}
              onClick={() => selectComponent(null)}
              title={
                validation.hasErrors
                  ? `${validation.errorCount} error(s), ${validation.warningCount} warning(s) - click to view details`
                  : validation.hasWarnings
                  ? `${validation.warningCount} warning(s) - click to view details`
                  : 'All components valid - click to view details'
              }
            >
              <span>
                {validation.hasErrors
                  ? `❌ ${validation.errorCount} Error${validation.errorCount === 1 ? '' : 's'}${
                      validation.warningCount > 0 ? `, ${validation.warningCount} Warn` : ''
                    }`
                  : validation.hasWarnings
                  ? `⚠️ ${validation.warningCount} Warning${validation.warningCount === 1 ? '' : 's'}`
                  : '✓ Valid Layout'}
              </span>
            </button>
          )}

          {/* Floating Canvas Navigation Toolbar */}
          <div
            className="canvas-nav-toolbar"
            role="toolbar"
            aria-label="Canvas zoom and pan navigation controls"
          >
            <button
              type="button"
              className="canvas-nav-btn"
              onClick={handleZoomOut}
              disabled={zoom <= 0.25}
              title="Zoom Out (Scroll down or Ctrl -)"
              aria-label="Zoom out"
            >
              <Minus size={14} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="canvas-nav-value-btn"
              onClick={handleResetView}
              title="Click to reset zoom to 100%"
              aria-label="Reset zoom to 100%"
            >
              {Math.round(zoom * 100)}%
            </button>

            <button
              type="button"
              className="canvas-nav-btn"
              onClick={handleZoomIn}
              disabled={zoom >= 3.0}
              title="Zoom In (Scroll up or Ctrl +)"
              aria-label="Zoom in"
            >
              <Plus size={14} aria-hidden="true" />
            </button>

            <div className="canvas-nav-divider" aria-hidden="true" />

            <button
              type="button"
              className="canvas-nav-text-btn"
              onClick={handleFitToScreen}
              title="Fit layout to screen"
              aria-label="Fit layout to screen"
            >
              <Maximize2 size={13} aria-hidden="true" />
              <span>Fit</span>
            </button>

            <button
              type="button"
              className="canvas-nav-text-btn"
              onClick={handleResetView}
              title="Reset view (100% at origin)"
              aria-label="Reset view"
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Reset</span>
            </button>

            <div className="canvas-nav-divider" aria-hidden="true" />

            <button
              type="button"
              className={`canvas-nav-text-btn ${showBoundaries ? 'is-active' : ''}`}
              onClick={() => setShowBoundaries((prev) => !prev)}
              title="Toggle automatic boundary overlays"
              aria-label="Toggle automatic boundaries"
              aria-pressed={showBoundaries}
            >
              <Eye size={13} aria-hidden="true" />
              <span>Boundaries</span>
            </button>
          </div>
        </div>
      </div>
    </main>
  );
};
