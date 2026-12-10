'use client';

import React, { useState } from 'react';
import {
  ParametricWindowDesign,
  WindowPriceEstimate,
  WindowComponentType,
  GlassTypeName,
  ProfileBrandName,
  CustomSectionItem,
  OpeningDirectionType,
} from '@/lib/design/types';
import {
  calculateWindowPrice,
  calculatePanelDimensions,
  calculateGlassDimensions,
  calculateProfileLength,
  calculateMeshArea,
  calculateHardwareQuantity,
  calculateSashWeight,
  selectSpiralBalance,
  selectFrictionStay,
  calculateColorSurchargePct,
  mm2ToSqFt,
} from '@/lib/design/calculations';
import {
  splitPanelVertically,
  splitPanelHorizontally,
  deletePanel,
  syncDividersFromPanels,
} from '@/lib/design/templates';
import {
  getHardwareDef,
  allowedEdgesFor,
  updateHardwareItem,
  removeHardwareItem,
  duplicateHardwareItem,
} from '@/lib/design/hardware';
import { HardwareEdge } from '@/lib/design/types';
import {
  Sparkles,
  DollarSign,
  Plus,
  Trash2,
  Save,
  ArrowRight,
  Shield,
  Layers,
  Wrench,
  Check,
  FolderTree,
  Sliders,
  Box,
  ChevronRight,
  Grid,
  Circle,
  MoveHorizontal,
  MoveVertical,
  Maximize2,
  Lock,
  ClipboardList,
  Palette,
  Sun,
  Eye,
  FileText,
  SlidersHorizontal,
} from 'lucide-react';

interface ContextualConfigPanelProps {
  design: ParametricWindowDesign;
  selectedComponent: {
    type: WindowComponentType;
    id: string;
    subId?: string;
  } | null;
  onSelectComponent: (comp: {
    type: WindowComponentType;
    id: string;
    subId?: string;
  } | null) => void;
  onUpdateDesign: (updated: ParametricWindowDesign) => void;
  onSaveDesign: () => void;
  onContinueToQuotation: () => void;
  isSaving?: boolean;
  showDims?: boolean;
  onToggleDims?: (show: boolean) => void;
}

function OutlinedField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="relative border border-slate-300 rounded px-2.5 pt-4 pb-1.5 mb-2">
      <span className="absolute -top-2 left-2 bg-white px-1 text-[10px] text-slate-500 font-medium">
        {label}
      </span>
      {children}
    </div>
  );
}

export function ContextualConfigPanel({
  design,
  selectedComponent,
  onSelectComponent,
  onUpdateDesign,
  onSaveDesign,
  onContinueToQuotation,
  isSaving = false,
  showDims = true,
  onToggleDims,
}: ContextualConfigPanelProps) {
  const [activeTab, setActiveTab] = useState<'order' | 'color'>('order');

  // Dual color — persisted on the design itself (PRD Videos 08/09)
  const dualColor = design.dualColor?.enabled ?? false;
  const interiorColor = design.dualColor?.interior ?? design.profileColor ?? 'WHITE';
  const exteriorColor = design.dualColor?.exterior ?? design.profileColor ?? 'WHITE';
  const setDualColorState = (enabled: boolean, interior?: string, exterior?: string) => {
    onUpdateDesign({
      ...design,
      profileColor: interior ?? interiorColor,
      dualColor: {
        enabled,
        interior: interior ?? interiorColor,
        exterior: enabled ? exterior ?? exteriorColor : interior ?? interiorColor,
      },
    });
  };

  // Screenshot unit (local display preference only)
  const [screenshotUnit, setScreenshotUnit] = useState('Millimeters');

  const estimate = calculateWindowPrice(design);

  // Helper to update top-level design fields
  const updateField = <K extends keyof ParametricWindowDesign>(
    key: K,
    value: ParametricWindowDesign[K]
  ) => {
    onUpdateDesign({
      ...design,
      [key]: value,
    });
  };

  // Helper to update default glass config
  const updateDefaultGlass = (patch: Partial<typeof design.defaultGlass>) => {
    const updatedGlass = { ...design.defaultGlass, ...patch };
    const updatedGlassConfigs = { ...design.glassConfigs };
    Object.keys(updatedGlassConfigs).forEach((k) => {
      updatedGlassConfigs[k] = { ...updatedGlassConfigs[k], ...patch };
    });

    onUpdateDesign({
      ...design,
      defaultGlass: updatedGlass,
      glassConfigs: updatedGlassConfigs,
    });
  };

  // Calculate inner geometry
  const innerW = Math.max(200, (design.width || 1800) - 120);
  const innerH = Math.max(200, (design.height || 1500) - 120);
  const areaM2 = ((design.width * design.height) / 1_000_000).toFixed(2);

  // Find active selected items
  const selectedType = selectedComponent?.type;
  const selectedId = selectedComponent?.id;

  const selectedPanelIdx = (design.panels || []).findIndex(
    (p) => p.id === selectedId || p.sashId === selectedId || p.glassId === selectedId
  );
  const selectedPanel = selectedPanelIdx !== -1 ? design.panels[selectedPanelIdx] : null;
  const selectedGlassDetails = selectedPanelIdx !== -1 ? calculateGlassDimensions(design, selectedPanelIdx) : null;
  const selectedMullionIdx = (design.mullions || []).findIndex((m) => m.id === selectedId);
  const selectedMullion = selectedMullionIdx !== -1 ? design.mullions[selectedMullionIdx] : null;
  const selectedTransomIdx = (design.transoms || []).findIndex((t) => t.id === selectedId);
  const selectedTransom = selectedTransomIdx !== -1 ? design.transoms[selectedTransomIdx] : null;

  // Selected drag-and-drop hardware item (CAD PRD Feature E/F)
  const selectedHardware = (design.hardware || []).find((h) => h.id === selectedId) || null;
  const hwParentPanelIdx = selectedHardware
    ? (design.panels || []).findIndex((p) => p.id === selectedHardware.panelId)
    : -1;
  const hwParentPanel = hwParentPanelIdx !== -1 ? design.panels[hwParentPanelIdx] : null;
  const hwParentDims = hwParentPanelIdx !== -1 ? calculatePanelDimensions(design, hwParentPanelIdx) : null;
  const hwDef = selectedHardware ? getHardwareDef(selectedHardware.type) : undefined;
  const hwEdgeLenMm = (() => {
    if (!selectedHardware || !hwParentDims) return 0;
    const vertical = selectedHardware.edge === 'left' || selectedHardware.edge === 'right';
    return vertical ? hwParentDims.height : hwParentDims.width;
  })();

  // Split selected bay vertically (shared, divider-synced)
  const handleSplitSelectedBay = () => {
    if (!selectedPanel) return;
    const next = splitPanelVertically(design, selectedPanel.id);
    if (next !== design) {
      onUpdateDesign(next);
      onSelectComponent(null);
    }
  };

  // Split selected bay horizontally (Transom)
  const handleSplitSelectedBayHorizontally = () => {
    if (!selectedPanel) return;
    const next = splitPanelHorizontally(design, selectedPanel.id);
    if (next !== design) {
      onUpdateDesign(next);
      onSelectComponent(null);
    }
  };

  // Delete selected bay (shared, divider-synced)
  const handleDeleteSelectedBay = () => {
    if (!selectedPanel) return;
    const next = deletePanel(design, selectedPanel.id);
    if (next !== design) {
      onUpdateDesign(next);
      onSelectComponent(null);
    }
  };

  // Delete Mullion & Merge Adjacent Openings
  const handleDeleteMullion = (mullionId: string) => {
    const idx = (design.mullions || []).findIndex((m) => m.id === mullionId);
    if (idx === -1) return;

    const updatedMullions = design.mullions.filter((m) => m.id !== mullionId);
    if (design.panels.length >= 2) {
      const p1 = design.panels[idx];
      const p2 = design.panels[idx + 1];
      const mergedWidth = (p1.widthRatio || 0.5) + (p2.widthRatio || 0.5);

      const mergedPanel = {
        ...p1,
        widthRatio: mergedWidth,
      };

      const newPanels = [...design.panels];
      newPanels.splice(idx, 2, mergedPanel);
      const renumbered = newPanels.map((p, i) => ({ ...p, name: `A${i + 1}` }));

      onUpdateDesign({
        ...design,
        panels: renumbered,
        mullions: updatedMullions,
      });
    } else {
      onUpdateDesign({
        ...design,
        mullions: updatedMullions,
      });
    }
    onSelectComponent(null);
  };

  // Delete Arch
  const handleDeleteArch = () => {
    onUpdateDesign({
      ...design,
      hasArch: false,
      archHeight: 0,
      windowType: 'Sliding Window',
    });
    onSelectComponent(null);
  };

  // Helper for rendering color swatches
  const colorSwatches = [
    { name: 'WHITE', hex: '#FFFFFF' },
    { name: 'MAHOGANY', hex: '#4A1D1D' },
    { name: 'GOLDEN OAK', hex: '#C28945' },
    { name: 'ANTHRACITE GREY', hex: '#383E42' },
    { name: 'JET BLACK', hex: '#111111' },
    { name: 'BRONZE', hex: '#594A3D' },
  ];

  return (
    <div className="flex h-full bg-white border-l border-slate-200 overflow-hidden text-slate-800 text-xs font-sans w-[280px] shrink-0">
      
      {/* 2. MAIN SCROLLABLE CONTENT BODY */}
      <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0 bg-white">
        <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
          {activeTab === 'order' && (
            <div className="space-y-1">
              <OutlinedField label="width">
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    value={design.width || 0}
                    onChange={(e) => updateField('width', Number(e.target.value) || 0)}
                    className="flex-1 w-full text-xs font-medium focus:outline-none bg-transparent"
                  />
                  <span className="text-slate-500 font-medium">mm</span>
                  <button className="bg-slate-200 w-5 h-5 rounded flex items-center justify-center text-[9px] font-bold text-slate-700 hover:bg-slate-300">d</button>
                </div>
              </OutlinedField>

              <OutlinedField label="height">
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    value={design.height || 0}
                    onChange={(e) => updateField('height', Number(e.target.value) || 0)}
                    className="flex-1 w-full text-xs font-medium focus:outline-none bg-transparent"
                  />
                  <span className="text-slate-500 font-medium">mm</span>
                  <button className="bg-slate-200 w-5 h-5 rounded flex items-center justify-center text-[9px] font-bold text-slate-700 hover:bg-slate-300">d</button>
                </div>
              </OutlinedField>

              <OutlinedField label="area">
                <div className="w-full text-xs font-medium py-0.5 text-slate-600 bg-slate-50/50 rounded flex items-center">
                  {areaM2} m²
                </div>
              </OutlinedField>

              <OutlinedField label="win_no">
                <input
                  type="text"
                  value={design.id || ''}
                  readOnly
                  className="w-full text-xs font-medium focus:outline-none bg-transparent text-slate-600"
                  title="Window number is assigned by the project schedule"
                />
              </OutlinedField>

              <OutlinedField label="count">
                <input
                  type="number"
                  value={design.quantity || 1}
                  onChange={(e) => updateField('quantity', Number(e.target.value) || 1)}
                  className="w-full text-xs font-medium focus:outline-none bg-transparent"
                />
              </OutlinedField>

              <OutlinedField label="price">
                <div className="flex items-center gap-1">
                  <span className="text-slate-500">₹</span>
                  <input
                    type="number"
                    value={estimate.totalCost.toFixed(2)}
                    readOnly
                    className="flex-1 w-full text-xs font-medium focus:outline-none bg-transparent"
                  />
                </div>
              </OutlinedField>

              <OutlinedField label="frame">
                <select
                  value={design.profileSystem || ''}
                  onChange={(e) => updateField('profileSystem', e.target.value)}
                  className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                >
                  <option value="RSC-42VF OUTER FRAME">RSC-42VF OUTER FRAME</option>
                  <option value="60mm Casement">60mm Casement</option>
                  <option value="88mm Sliding">88mm Sliding</option>
                </select>
              </OutlinedField>

              <OutlinedField label="mullion">
                <select className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none">
                  <option value="SLIDING MULLION">SLIDING MULLION</option>
                  <option value="CASEMENT MULLION">CASEMENT MULLION</option>
                  <option value="None">None</option>
                </select>
              </OutlinedField>

              <OutlinedField label="sash">
                <select className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none">
                  <option value="SLIDING SASH-84X">SLIDING SASH-84X</option>
                  <option value="CASEMENT SASH-60X">CASEMENT SASH-60X</option>
                  <option value="None">None</option>
                </select>
              </OutlinedField>

              <OutlinedField label="glass">
                <select
                  value={
                    design.defaultGlass.glassType === 'DGU / IGU'
                      ? 'DGU 5-12-5'
                      : design.defaultGlass.color === 'Frosted'
                      ? '8mm Frosted'
                      : design.defaultGlass.glassType === 'Toughened'
                      ? '6mm Clear Toughened'
                      : '5mm Clear Non T'
                  }
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === '5mm Clear Non T') updateDefaultGlass({ glassType: 'Clear', thickness: 5, color: 'Clear', ratePerSqFt: 140 });
                    else if (v === '6mm Clear Toughened') updateDefaultGlass({ glassType: 'Toughened', thickness: 6, color: 'Clear', ratePerSqFt: 180 });
                    else if (v === '8mm Frosted') updateDefaultGlass({ glassType: 'Frosted', thickness: 8, color: 'Frosted', ratePerSqFt: 220 });
                    else if (v === 'DGU 5-12-5') updateDefaultGlass({ glassType: 'DGU / IGU', thickness: 22, color: 'Clear', ratePerSqFt: 290 });
                  }}
                  className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                >
                  <option value="5mm Clear Non T">5mm Clear Non T</option>
                  <option value="6mm Clear Toughened">6mm Clear Toughened</option>
                  <option value="8mm Frosted">8mm Frosted</option>
                  <option value="DGU 5-12-5">DGU 5-12-5 (12A spacer)</option>
                </select>
              </OutlinedField>

              <OutlinedField label="connector">
                <select
                  value={design.connector || 'H-COUPLER'}
                  onChange={(e) => updateField('connector', e.target.value)}
                  className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                >
                  <option value="H-COUPLER">H-COUPLER</option>
                  <option value="None">None</option>
                </select>
              </OutlinedField>

              <OutlinedField label="cornerJoiner">
                <select
                  value={design.cornerJoiner || 'BAYPOLE-60X60'}
                  onChange={(e) => updateField('cornerJoiner', e.target.value)}
                  className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                >
                  <option value="BAYPOLE-60X60">BAYPOLE-60X60</option>
                  <option value="90 DEGREE">90 DEGREE CORNER</option>
                  <option value="None">None</option>
                </select>
              </OutlinedField>

              <OutlinedField label="hardware">
                <select
                  value={design.defaultHardware.type}
                  onChange={(e) => updateField('defaultHardware', { ...design.defaultHardware, type: e.target.value as any })}
                  className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                >
                  <option value="Casement Window">Casement Window</option>
                  <option value="Sliding Window">Sliding Window</option>
                  <option value="Standard Sliding Set">Standard Sliding Set</option>
                  <option value="Touch Lock">Touch Lock</option>
                  <option value="Espag Handle">Espag Handle</option>
                </select>
              </OutlinedField>

              <OutlinedField label="internal">
                <select
                  value={interiorColor}
                  onChange={(e) => setDualColorState(dualColor, e.target.value, exteriorColor)}
                  className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                >
                  <option value="WHITE">WHITE</option>
                  <option value="MAHOGANY">MAHOGANY</option>
                  <option value="GOLDEN OAK">GOLDEN OAK</option>
                  <option value="ANTHRACITE GREY">ANTHRACITE GREY</option>
                  <option value="JET BLACK">JET BLACK</option>
                </select>
              </OutlinedField>

              <OutlinedField label="external">
                <select
                  value={exteriorColor}
                  onChange={(e) => setDualColorState(true, interiorColor, e.target.value)}
                  className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                >
                  <option value="WHITE">WHITE</option>
                  <option value="MAHOGANY">MAHOGANY</option>
                  <option value="GOLDEN OAK">GOLDEN OAK</option>
                  <option value="ANTHRACITE GREY">ANTHRACITE GREY</option>
                  <option value="JET BLACK">JET BLACK</option>
                </select>
              </OutlinedField>

              <OutlinedField label="position">
                <input
                  type="text"
                  value={design.name || ''}
                  onChange={(e) => updateField('name', e.target.value)}
                  className="w-full text-xs font-medium focus:outline-none bg-transparent"
                  placeholder="Room name"
                />
              </OutlinedField>

              <OutlinedField label="screen">
                <select
                  value={design.screenType || 'None'}
                  onChange={(e) => updateField('screenType', e.target.value)}
                  className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                >
                  <option value="None">None</option>
                  <option value="Fiber Mesh">Fiber Mesh</option>
                  <option value="SS304">SS304</option>
                </select>
              </OutlinedField>

              <OutlinedField label="hinge">
                <select
                  value={design.hingeType || 'None'}
                  onChange={(e) => updateField('hingeType', e.target.value)}
                  className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                >
                  <option value="None">None</option>
                  <option value="Butt Hinge">Butt Hinge</option>
                  <option value="Friction Stay">Friction Stay</option>
                </select>
              </OutlinedField>

              <OutlinedField label="brand">
                <select
                  value={design.profileBrand || 'VEKA'}
                  onChange={(e) => updateField('profileBrand', e.target.value as ProfileBrandName)}
                  className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                >
                  <option value="VEKA">VEKA</option>
                  <option value="REHAU">REHAU</option>
                  <option value="KOMMERLING">KOMMERLING</option>
                  <option value="ALUPLAST">ALUPLAST</option>
                  <option value="Other">Other</option>
                </select>
              </OutlinedField>

              <OutlinedField label="reinforcement">
                <select
                  value={design.reinforcement || '1.5mm GI Steel'}
                  onChange={(e) => updateField('reinforcement', e.target.value)}
                  className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                >
                  <option value="1.5mm GI Steel">1.5mm GI Steel</option>
                  <option value="1.2mm GI Steel">1.2mm GI Steel</option>
                  <option value="2.0mm GI Steel">2.0mm GI Steel</option>
                  <option value="None">None</option>
                </select>
              </OutlinedField>

              <OutlinedField label="note">
                <textarea
                  value={design.notes || ''}
                  onChange={(e) => updateField('notes', e.target.value)}
                  className="w-full text-xs font-medium focus:outline-none resize-none h-10 bg-transparent pt-1"
                />
              </OutlinedField>

              <div className="mt-4 pb-2">
                <div className="flex items-center gap-2 mb-3">
                  <span className="font-bold text-slate-800 uppercase text-[10px]">opening</span>
                  <button className="bg-blue-50 text-blue-600 px-2 py-0.5 rounded text-[10px] font-bold border border-blue-200">
                    edit
                  </button>
                </div>
                
                <div className="flex items-center gap-4 mb-3">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <div className="relative">
                      <input
                        type="checkbox"
                        checked={design.defaultGlass.color === 'Frosted'}
                        onChange={(e) => updateDefaultGlass({ color: e.target.checked ? 'Frosted' : 'Clear' })}
                        className="sr-only peer"
                      />
                      <div className="w-7 h-4 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-500"></div>
                    </div>
                    <span className="text-[10px] font-medium text-slate-700">frosted</span>
                  </label>

                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <div className="relative">
                      <input
                        type="checkbox"
                        checked={showDims}
                        onChange={(e) => onToggleDims && onToggleDims(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-7 h-4 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-500"></div>
                    </div>
                    <span className="text-[10px] font-medium text-slate-700">dim</span>
                  </label>
                </div>

                <div className="mt-2">
                  <OutlinedField label="screenshot unit">
                    <select
                      value={screenshotUnit}
                      onChange={(e) => setScreenshotUnit(e.target.value)}
                      className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                    >
                      <option value="Millimeters">Millimeters</option>
                      <option value="Inches">Inches</option>
                    </select>
                  </OutlinedField>
                </div>
              </div>

              {/* ===================================================== */}
              {/* HARDWARE PROPERTIES INSPECTOR (CAD PRD Feature E/F)   */}
              {/* ===================================================== */}
              {selectedHardware && hwDef && (
                <div className="mt-3 border-t border-slate-200 pt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 uppercase text-[10px] flex items-center gap-1">
                      <Wrench className="w-3 h-3" /> {selectedHardware.name}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      ₹{selectedHardware.rate} × {Math.max(1, selectedHardware.quantity)}
                    </span>
                  </div>

                  <OutlinedField label="associated sash">
                    <span className="text-xs font-semibold text-slate-700">
                      {hwParentPanel ? `${hwParentPanel.name || hwParentPanel.id} (${hwParentPanel.panelType})` : '⚠ missing panel'}
                    </span>
                  </OutlinedField>

                  <div className="grid grid-cols-2 gap-1.5">
                    <OutlinedField label="mounting edge">
                      <select
                        value={selectedHardware.edge}
                        onChange={(e) => {
                          onUpdateDesign(
                            updateHardwareItem(design, selectedHardware.id, {
                              edge: e.target.value as HardwareEdge,
                            })
                          );
                        }}
                        className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                      >
                        {(hwParentPanel
                          ? allowedEdgesFor(hwParentPanel, selectedHardware.type)
                          : [selectedHardware.edge]
                        ).map((edge) => (
                          <option key={edge} value={edge}>
                            {edge}
                          </option>
                        ))}
                      </select>
                    </OutlinedField>
                    <OutlinedField label={`offset mm (of ${hwEdgeLenMm || '—'})`}>
                      <input
                        type="number"
                        min={0}
                        max={hwEdgeLenMm || 9999}
                        value={Math.round(selectedHardware.positionRatio * (hwEdgeLenMm || 0))}
                        onChange={(e) => {
                          const mm = Number(e.target.value) || 0;
                          if (hwEdgeLenMm > 0) {
                            onUpdateDesign(
                              updateHardwareItem(design, selectedHardware.id, {
                                positionRatio: Math.max(0.02, Math.min(0.98, mm / hwEdgeLenMm)),
                              })
                            );
                          }
                        }}
                        className="w-full text-xs font-mono font-medium focus:outline-none bg-transparent"
                      />
                    </OutlinedField>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <OutlinedField label="colour">
                      <select
                        value={selectedHardware.color}
                        onChange={(e) =>
                          onUpdateDesign(
                            updateHardwareItem(design, selectedHardware.id, { color: e.target.value })
                          )
                        }
                        className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                      >
                        {hwDef.colors.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </OutlinedField>
                    {hwDef.rotatable ? (
                      <OutlinedField label="rotation">
                        <select
                          value={selectedHardware.rotation || 0}
                          onChange={(e) =>
                            onUpdateDesign(
                              updateHardwareItem(design, selectedHardware.id, {
                                rotation: Number(e.target.value) as 0 | 90 | 180 | 270,
                              })
                            )
                          }
                          className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                        >
                          {[0, 90, 180, 270].map((r) => (
                            <option key={r} value={r}>
                              {r}°
                            </option>
                          ))}
                        </select>
                      </OutlinedField>
                    ) : (
                      <OutlinedField label="qty">
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={Math.max(1, selectedHardware.quantity)}
                          onChange={(e) =>
                            onUpdateDesign(
                              updateHardwareItem(design, selectedHardware.id, {
                                quantity: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                              })
                            )
                          }
                          className="w-full text-xs font-mono font-medium focus:outline-none bg-transparent"
                        />
                      </OutlinedField>
                    )}
                  </div>

                  <p className="text-[10px] text-slate-400 leading-snug">
                    {hwDef.placementHint} Drawing symbol only — machining positions come from
                    verified supplier specs.
                  </p>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const dup = duplicateHardwareItem(design, selectedHardware.id);
                        if (dup) {
                          onUpdateDesign(dup.design);
                          onSelectComponent({ type: 'hardware', id: dup.newId });
                        }
                      }}
                      className="flex-1 px-2 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-bold transition-colors"
                    >
                      Duplicate (Ctrl+D)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateDesign(removeHardwareItem(design, selectedHardware.id));
                        onSelectComponent(null);
                      }}
                      className="px-2 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded text-[11px] font-bold transition-colors flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  </div>
                </div>
              )}

              {/* ===================================================== */}
              {/* CONTEXTUAL SELECTED-ELEMENT INSPECTOR                 */}
              {/* ===================================================== */}
              {selectedPanel && (
                <div className="mt-3 border-t border-slate-200 pt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 uppercase text-[10px]">
                      {selectedPanel.name || 'bay'} · {selectedPanel.isMeshShutter ? 'mesh shutter' : selectedPanel.panelType}
                    </span>
                    {selectedGlassDetails && !selectedPanel.isMeshShutter && (
                      <span className="text-[10px] font-mono text-slate-500">
                        glass {selectedGlassDetails.width}×{selectedGlassDetails.height}
                      </span>
                    )}
                  </div>

                  {/* Dimension locks (CAD PRD Feature B/G) */}
                  {!selectedPanel.isMeshShutter && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="flex items-center justify-between cursor-pointer border border-slate-200 rounded px-2 py-1.5">
                        <span className="text-[10px] font-medium text-slate-700 flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Lock width
                        </span>
                        <input
                          type="checkbox"
                          checked={selectedPanel.widthLocked ?? false}
                          onChange={(e) =>
                            onUpdateDesign({
                              ...design,
                              panels: design.panels.map((p) =>
                                p.id === selectedPanel.id ? { ...p, widthLocked: e.target.checked } : p
                              ),
                            })
                          }
                        />
                      </label>
                      <label className="flex items-center justify-between cursor-pointer border border-slate-200 rounded px-2 py-1.5">
                        <span className="text-[10px] font-medium text-slate-700 flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Lock height
                        </span>
                        <input
                          type="checkbox"
                          checked={selectedPanel.heightLocked ?? false}
                          onChange={(e) =>
                            onUpdateDesign({
                              ...design,
                              panels: design.panels.map((p) =>
                                p.id === selectedPanel.id ? { ...p, heightLocked: e.target.checked } : p
                              ),
                            })
                          }
                        />
                      </label>
                    </div>
                  )}

                  {/* Mesh shutter reinforcing transom */}
                  {selectedPanel.isMeshShutter && (
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-[10px] font-medium text-slate-700">Reinforcing mullion on mesh</span>
                      <input
                        type="checkbox"
                        checked={selectedPanel.meshTransomRatio !== undefined}
                        onChange={(e) => {
                          onUpdateDesign({
                            ...design,
                            panels: design.panels.map((p) =>
                              p.id === selectedPanel.id
                                ? { ...p, meshTransomRatio: e.target.checked ? 0.5 : undefined }
                                : p
                            ),
                          });
                        }}
                      />
                    </label>
                  )}

                  {/* Georgian bar configuration */}
                  {!selectedPanel.isMeshShutter && (
                    <div className="space-y-1.5">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-[10px] font-medium text-slate-700">Georgian bar grid</span>
                        <input
                          type="checkbox"
                          checked={selectedPanel.georgianGrid?.enabled ?? false}
                          onChange={(e) => {
                            onUpdateDesign({
                              ...design,
                              panels: design.panels.map((p) =>
                                p.id === selectedPanel.id
                                  ? {
                                      ...p,
                                      georgianGrid: e.target.checked
                                        ? {
                                            enabled: true,
                                            profileWidthMm: 18,
                                            rows: 1,
                                            cols: 2,
                                            color: 'White',
                                            type: 'internal_dgu',
                                          }
                                        : undefined,
                                    }
                                  : p
                              ),
                            });
                          }}
                        />
                      </label>
                      {selectedPanel.georgianGrid?.enabled && (
                        <div className="grid grid-cols-3 gap-1.5">
                          <OutlinedField label="h bars">
                            <input
                              type="number"
                              min={0}
                              max={6}
                              value={selectedPanel.georgianGrid.rows}
                              onChange={(e) => {
                                const rows = Math.max(0, Math.min(6, Number(e.target.value) || 0));
                                onUpdateDesign({
                                  ...design,
                                  panels: design.panels.map((p) =>
                                    p.id === selectedPanel.id
                                      ? { ...p, georgianGrid: { ...p.georgianGrid!, rows } }
                                      : p
                                  ),
                                });
                              }}
                              className="w-full text-xs font-medium focus:outline-none bg-transparent"
                            />
                          </OutlinedField>
                          <OutlinedField label="v bars">
                            <input
                              type="number"
                              min={0}
                              max={6}
                              value={selectedPanel.georgianGrid.cols}
                              onChange={(e) => {
                                const cols = Math.max(0, Math.min(6, Number(e.target.value) || 0));
                                onUpdateDesign({
                                  ...design,
                                  panels: design.panels.map((p) =>
                                    p.id === selectedPanel.id
                                      ? { ...p, georgianGrid: { ...p.georgianGrid!, cols } }
                                      : p
                                  ),
                                });
                              }}
                              className="w-full text-xs font-medium focus:outline-none bg-transparent"
                            />
                          </OutlinedField>
                          <OutlinedField label="bar mm">
                            <select
                              value={selectedPanel.georgianGrid.profileWidthMm}
                              onChange={(e) => {
                                const profileWidthMm = Number(e.target.value) as 18 | 24 | 26;
                                onUpdateDesign({
                                  ...design,
                                  panels: design.panels.map((p) =>
                                    p.id === selectedPanel.id
                                      ? { ...p, georgianGrid: { ...p.georgianGrid!, profileWidthMm } }
                                      : p
                                  ),
                                });
                              }}
                              className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                            >
                              <option value={18}>18</option>
                              <option value={24}>24</option>
                              <option value={26}>26</option>
                            </select>
                          </OutlinedField>
                        </div>
                      )}
                    </div>
                  )}

                  {/* CNC glass cutouts */}
                  {!selectedPanel.isMeshShutter && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-medium text-slate-700">Glass cutouts (CNC)</span>
                        <button
                          type="button"
                          onClick={() => {
                            const cut = {
                              id: `cut-${Date.now()}`,
                              shape: 'circle' as const,
                              diameterMm: 150,
                              xMm: 200,
                              yMm: 200,
                            };
                            onUpdateDesign({
                              ...design,
                              panels: design.panels.map((p) =>
                                p.id === selectedPanel.id
                                  ? { ...p, cutouts: [...(p.cutouts || []), cut] }
                                  : p
                              ),
                            });
                          }}
                          className="text-[10px] font-bold text-blue-600 bg-blue-50 border border-blue-200 rounded px-1.5 py-0.5 hover:bg-blue-100"
                        >
                          + hole
                        </button>
                      </div>
                      {(selectedPanel.cutouts || []).map((cut) => (
                        <div key={cut.id} className="flex items-center gap-1">
                          <OutlinedField label="Ø mm">
                            <input
                              type="number"
                              value={cut.diameterMm || 150}
                              onChange={(e) => {
                                const diameterMm = Number(e.target.value) || 150;
                                onUpdateDesign({
                                  ...design,
                                  panels: design.panels.map((p) =>
                                    p.id === selectedPanel.id
                                      ? {
                                          ...p,
                                          cutouts: (p.cutouts || []).map((c) =>
                                            c.id === cut.id ? { ...c, diameterMm } : c
                                          ),
                                        }
                                      : p
                                  ),
                                });
                              }}
                              className="w-full text-xs font-medium focus:outline-none bg-transparent"
                            />
                          </OutlinedField>
                          <OutlinedField label="x mm">
                            <input
                              type="number"
                              value={cut.xMm}
                              onChange={(e) => {
                                const xMm = Number(e.target.value) || 0;
                                onUpdateDesign({
                                  ...design,
                                  panels: design.panels.map((p) =>
                                    p.id === selectedPanel.id
                                      ? {
                                          ...p,
                                          cutouts: (p.cutouts || []).map((c) =>
                                            c.id === cut.id ? { ...c, xMm } : c
                                          ),
                                        }
                                      : p
                                  ),
                                });
                              }}
                              className="w-full text-xs font-medium focus:outline-none bg-transparent"
                            />
                          </OutlinedField>
                          <OutlinedField label="y mm">
                            <input
                              type="number"
                              value={cut.yMm}
                              onChange={(e) => {
                                const yMm = Number(e.target.value) || 0;
                                onUpdateDesign({
                                  ...design,
                                  panels: design.panels.map((p) =>
                                    p.id === selectedPanel.id
                                      ? {
                                          ...p,
                                          cutouts: (p.cutouts || []).map((c) =>
                                            c.id === cut.id ? { ...c, yMm } : c
                                          ),
                                        }
                                      : p
                                  ),
                                });
                              }}
                              className="w-full text-xs font-medium focus:outline-none bg-transparent"
                            />
                          </OutlinedField>
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateDesign({
                                ...design,
                                panels: design.panels.map((p) =>
                                  p.id === selectedPanel.id
                                    ? { ...p, cutouts: (p.cutouts || []).filter((c) => c.id !== cut.id) }
                                    : p
                                ),
                              });
                            }}
                            className="text-slate-400 hover:text-rose-500 mb-2"
                            title="Remove cutout"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Hardware engineering read-outs */}
                  {selectedPanel.openingDirection === 'top_hung' && selectedGlassDetails && (() => {
                    const dims = calculatePanelDimensions(design, selectedPanelIdx);
                    const stay = selectFrictionStay(dims.height);
                    return (
                      <div className={`text-[10px] rounded px-2 py-1.5 border ${stay.valid ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-rose-50 border-rose-300 text-rose-700'}`}>
                        Friction stay: <b>{stay.sizeInch}&quot; Heavy-Duty SS304</b> (sash {dims.height}mm{stay.valid ? '' : ' — outside 350–1200mm range'})
                      </div>
                    );
                  })()}

                  {(selectedPanel.openingDirection === 'sliding_up' || selectedPanel.openingDirection === 'sliding_down') && selectedGlassDetails && (() => {
                    const weight = calculateSashWeight(
                      selectedGlassDetails.width,
                      selectedGlassDetails.height,
                      selectedGlassDetails.thickness
                    );
                    const bal = selectSpiralBalance(weight);
                    return (
                      <div className={`text-[10px] rounded px-2 py-1.5 border ${bal.valid ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-rose-50 border-rose-300 text-rose-700'}`}>
                        Sash weight <b>{weight}kg</b> → spiral balance <b>{bal.rating}</b> ({bal.perSideTensionKg}kg per side)
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Bay window configuration */}
              {design.bayWindow?.enabled && (
                <div className="mt-3 border-t border-slate-200 pt-3 space-y-1.5">
                  <span className="font-bold text-slate-800 uppercase text-[10px]">bay window</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <OutlinedField label="angle">
                      <select
                        value={design.bayWindow.angleDeg}
                        onChange={(e) => {
                          const angleDeg = Number(e.target.value);
                          onUpdateDesign({
                            ...design,
                            bayWindow: { ...design.bayWindow!, angleDeg },
                          });
                        }}
                        className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                      >
                        <option value={90}>90° (box)</option>
                        <option value={135}>135° (splayed)</option>
                        <option value={150}>150° (bow)</option>
                      </select>
                    </OutlinedField>
                    <OutlinedField label="projection">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          value={design.bayWindow.projectionMm}
                          onChange={(e) => {
                            const projectionMm = Number(e.target.value) || 0;
                            onUpdateDesign({
                              ...design,
                              bayWindow: { ...design.bayWindow!, projectionMm },
                            });
                          }}
                          className="flex-1 w-full text-xs font-medium focus:outline-none bg-transparent"
                        />
                        <span className="text-slate-500 font-medium">mm</span>
                      </div>
                    </OutlinedField>
                  </div>
                </div>
              )}

              {/* Corner joint configuration */}
              {design.cornerJoint?.enabled && (
                <div className="mt-3 border-t border-slate-200 pt-3 space-y-1.5">
                  <span className="font-bold text-slate-800 uppercase text-[10px]">90° corner joint</span>
                  <OutlinedField label="joint type">
                    <select
                      value={design.cornerJoint.jointType}
                      onChange={(e) => {
                        onUpdateDesign({
                          ...design,
                          cornerJoint: {
                            ...design.cornerJoint!,
                            jointType: e.target.value as 'butt_glazed' | 'corner_post',
                          },
                        });
                      }}
                      className="w-full text-xs font-medium focus:outline-none bg-transparent appearance-none"
                    >
                      <option value="butt_glazed">Glass to Glass (Butt Glazed)</option>
                      <option value="corner_post">Heavy Aluminium 90° Corner Post</option>
                    </select>
                  </OutlinedField>
                  {design.cornerJoint.jointType === 'butt_glazed' && (
                    <p className="text-[10px] text-slate-500">
                      Butt pane auto-offset: −(glass {design.defaultGlass.thickness}mm + {design.cornerJoint.siliconeGapMm}mm silicone).
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'color' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Dual Color</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" checked={dualColor} onChange={(e) => setDualColorState(e.target.checked)} className="sr-only peer" />
                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {/* Live foil surcharge + reinforcement rule feedback */}
              {(() => {
                const s = calculateColorSurchargePct(design);
                return (
                  <div className="text-[10px] text-slate-500 space-y-1">
                    {s.pct > 0 ? (
                      <p>
                        Foil lamination surcharge: <span className="font-bold text-slate-700">+{s.pct}%</span> on profile rates.
                      </p>
                    ) : (
                      <p>Base white profile — no lamination surcharge.</p>
                    )}
                    {s.needsSteelReinforcement && (
                      <p className="text-amber-600 font-semibold">
                        ⚠ Dark exterior foil: 1.5mm galvanized steel reinforcement enforced (thermal expansion rule).
                      </p>
                    )}
                  </div>
                );
              })()}

              <div>
                <h4 className="text-[10px] font-bold text-slate-500 uppercase mb-2">Interior Profile Color</h4>
                <div className="grid grid-cols-2 gap-2">
                  {colorSwatches.map((swatch) => (
                    <button
                      key={`int-${swatch.name}`}
                      type="button"
                      onClick={() => setDualColorState(dualColor, swatch.name, exteriorColor)}
                      className={`flex flex-col items-center justify-center p-2 rounded border ${interiorColor === swatch.name ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'}`}
                    >
                      <div className="w-6 h-6 rounded-full border border-slate-300 mb-1" style={{ backgroundColor: swatch.hex }} />
                      <span className="text-[9px] font-semibold text-center leading-tight">{swatch.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {dualColor && (
                <div>
                  <h4 className="text-[10px] font-bold text-slate-500 uppercase mb-2 mt-4">Exterior Profile Color</h4>
                  <div className="grid grid-cols-2 gap-2">
                    {colorSwatches.map((swatch) => (
                      <button
                        key={`ext-${swatch.name}`}
                        type="button"
                        onClick={() => setDualColorState(true, interiorColor, swatch.name)}
                        className={`flex flex-col items-center justify-center p-2 rounded border ${exteriorColor === swatch.name ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'}`}
                      >
                        <div className="w-6 h-6 rounded-full border border-slate-300 mb-1" style={{ backgroundColor: swatch.hex }} />
                        <span className="text-[9px] font-semibold text-center leading-tight">{swatch.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 1. WINDOORCRAFT RIGHT VERTICAL TABS STRIP (~28px) */}
      <div className="w-7 bg-slate-100 border-l border-slate-300 flex flex-col items-center py-0 select-none shrink-0 z-10 shadow-[-1px_0_4px_rgba(0,0,0,0.05)]">
        {/* Order Tab */}
        <button
          type="button"
          onClick={() => setActiveTab('order')}
          className={`w-full py-6 flex items-center justify-center transition-all border-b border-slate-300 ${
            activeTab === 'order'
              ? 'bg-red-600 text-white'
              : 'text-slate-600 hover:bg-slate-200 bg-slate-100'
          }`}
          title="Order Specifications"
        >
          <span className="text-[11px] font-bold tracking-widest uppercase origin-center -rotate-90 whitespace-nowrap inline-block w-4 h-16">
            order
          </span>
        </button>

        {/* Color Tab */}
        <button
          type="button"
          onClick={() => setActiveTab('color')}
          className={`w-full py-6 flex items-center justify-center transition-all border-b border-slate-300 ${
            activeTab === 'color'
              ? 'bg-red-600 text-white'
              : 'text-slate-600 hover:bg-slate-200 bg-slate-100'
          }`}
          title="Profile Color"
        >
          <span className="text-[11px] font-bold tracking-widest uppercase origin-center -rotate-90 whitespace-nowrap inline-block w-4 h-16">
            color
          </span>
        </button>
      </div>

    </div>
  );
}
