import {
  ParametricWindowDesign,
  WindowPriceEstimate,
  DesignComponentSummary,
  DesignPanel,
  DesignValidationIssue,
  GeorgianBarConfig,
  GlassCutout,
} from './types';
import { hardwareItemsCost, validateHardware } from './hardware';

// ===========================================================================
// FABRICATION CONSTANTS (PRD §6)
// ===========================================================================
export const FRAME_FACE_MM = 60; // outer frame profile face per side
export const FRAME_DEDUCTION_MM = FRAME_FACE_MM * 2; // 120 total
export const FIXED_GLASS_DEDUCTION_MM = 20; // 10mm bead overlap each side
export const SASH_GLASS_DEDUCTION_MM = 90; // 45mm sash overlap each side
export const DEFAULT_INTERLOCK_MM = 26; // meeting stile overlap per sash pair
export const DEFAULT_TRACK_CLEARANCE_MM = 45; // top+bottom roller clearance
export const COUPLER_EXPANSION_MM = 3; // expansion allowance per coupling joint
export const CORNER_SILICONE_GAP_MM = 6; // structural silicone joint
export const GEORGIAN_ENDCAP_DEDUCTION_MM = 4; // snap-in end cap per bar (2mm each end)
export const GEORGIAN_BAR_RATE_PER_M = 85; // ₹ per running meter
export const GEORGIAN_CONNECTOR_RATE = 12; // ₹ per cruciform clip
export const CUTOUT_PROCESSING_FEE = 350; // ₹ per CNC waterjet hole
export const GLASS_DENSITY_KG_PER_M2_PER_MM = 2.5; // float glass weight

// Convert mm2 to sq.ft (1 sq.ft = 92903.04 mm2)
export function mm2ToSqFt(sqMm: number): number {
  return sqMm / 92903.04;
}

// Convert mm to running feet (1 ft = 304.8 mm)
export function mmToRunningFt(mm: number): number {
  return mm / 304.8;
}

// Convert inches to mm
export function inchToMm(inch: number): number {
  return Math.round(inch * 25.4);
}

// Convert mm to inches
export function mmToInch(mm: number): number {
  return parseFloat((mm / 25.4).toFixed(2));
}

export function isBlankDesign(design: ParametricWindowDesign): boolean {
  return (
    (!design.width || design.width <= 0) &&
    (!design.height || design.height <= 0) &&
    (design.panels || []).length === 0 &&
    !design.hasArch
  );
}

// 1. Calculate Frame Outer & Inner Dimensions
export function calculateFrameDimensions(design: ParametricWindowDesign): {
  width: number;
  height: number;
  perimeterMm: number;
  runningFt: number;
  areaSqFt: number;
  innerWidth: number;
  innerHeight: number;
} {
  const width = Math.max(300, design.width || 1800);
  const height = Math.max(300, design.height || 1500);
  const perimeterMm = 2 * (width + height);
  const runningFt = mmToRunningFt(perimeterMm);
  const areaSqFt = parseFloat(mm2ToSqFt(width * height).toFixed(2));
  const innerWidth = Math.max(200, width - FRAME_DEDUCTION_MM);
  const innerHeight = Math.max(200, height - FRAME_DEDUCTION_MM);
  return { width, height, perimeterMm, runningFt, areaSqFt, innerWidth, innerHeight };
}

// 2. Calculate Panel Dimensions based on ratio
export function calculatePanelDimensions(
  design: ParametricWindowDesign,
  panelIndex: number
): { width: number; height: number; x: number; y: number; areaSqFt: number } {
  const panel = design.panels[panelIndex];
  if (!panel) {
    return { width: 0, height: 0, x: 0, y: 0, areaSqFt: 0 };
  }
  const innerWidth = Math.max(200, (design.width || 1800) - FRAME_DEDUCTION_MM);
  const innerHeight = Math.max(200, (design.height || 1500) - FRAME_DEDUCTION_MM);

  const width = Math.round(innerWidth * (panel.widthRatio || 1));
  const height = Math.round(innerHeight * (panel.heightRatio || 1));
  const x = Math.round(innerWidth * (panel.xRatio || 0));
  const y = Math.round(innerHeight * (panel.yRatio || 0));
  const areaSqFt = parseFloat(mm2ToSqFt(width * height).toFixed(2));

  return { width, height, x, y, areaSqFt };
}

// Operable test (anything with a sash sub-frame)
export function isOperablePanel(panel: DesignPanel): boolean {
  return panel.panelType !== 'fixed' && panel.panelType !== 'louver';
}

// 3. Calculate Daylight Glass Dimensions inside Sash/Opening
export function calculateGlassDimensions(
  design: ParametricWindowDesign,
  panelIndex: number
): {
  glassId: string;
  width: number;
  height: number;
  areaSqFt: number;
  glassType: string;
  thickness: number;
  ratePerSqFt: number;
  totalCost: number;
} {
  const panelDims = calculatePanelDimensions(design, panelIndex);
  const panel = design.panels[panelIndex];
  if (!panel) {
    return {
      glassId: '',
      width: 0,
      height: 0,
      areaSqFt: 0,
      glassType: 'Toughened',
      thickness: 5,
      ratePerSqFt: 180,
      totalCost: 0,
    };
  }

  const isFixed = panel.panelType === 'fixed';
  const d = isFixed ? FIXED_GLASS_DEDUCTION_MM : SASH_GLASS_DEDUCTION_MM;
  const width = Math.max(50, panelDims.width - d);
  const height = Math.max(50, panelDims.height - d);
  const areaSqFt = parseFloat(mm2ToSqFt(width * height).toFixed(2));

  const cfg = design.glassConfigs[panel.glassId] || design.defaultGlass;
  const rate = cfg?.ratePerSqFt || 180;
  const totalCost = Math.round(areaSqFt * rate);

  return {
    glassId: panel.glassId,
    width,
    height,
    areaSqFt,
    glassType: cfg?.glassType || 'Toughened',
    thickness: cfg?.thickness || 5,
    ratePerSqFt: rate,
    totalCost,
  };
}

// 3b. Sliding / casement sash outer frame cut dimensions (PRD Video 03)
// Sliding: sash width gains half the interlock overlap; height loses track clearance.
// Casement/top-hung/door: sash occupies the full bay opening (inset 60mm from outer frame).
export function calculateSashDimensions(
  design: ParametricWindowDesign,
  panelIndex: number
): { width: number; height: number } {
  const panel = design.panels[panelIndex];
  if (!panel || !isOperablePanel(panel)) return { width: 0, height: 0 };
  const dims = calculatePanelDimensions(design, panelIndex);

  if (panel.panelType === 'sliding' || panel.isMeshShutter) {
    const interlock = design.interlockMm ?? DEFAULT_INTERLOCK_MM;
    const clearance = design.trackClearanceMm ?? DEFAULT_TRACK_CLEARANCE_MM;
    const slidingCount = design.panels.filter(
      (p) => p.panelType === 'sliding' || p.isMeshShutter
    ).length;
    const vertical =
      panel.openingDirection === 'sliding_up' || panel.openingDirection === 'sliding_down';
    if (vertical) {
      return {
        width: Math.round(dims.width - clearance),
        height: Math.round(dims.height + (slidingCount > 1 ? interlock / 2 : 0)),
      };
    }
    return {
      width: Math.round(dims.width + (slidingCount > 1 ? interlock / 2 : 0)),
      height: Math.round(dims.height - clearance),
    };
  }

  // Casement family: sash = bay opening
  return { width: dims.width, height: dims.height };
}

// 4. Calculate Glass Area directly
export function calculateGlassArea(widthMm: number, heightMm: number): { sqMm: number; sqFt: number } {
  const sqMm = Math.max(0, widthMm) * Math.max(0, heightMm);
  const sqFt = parseFloat(mm2ToSqFt(sqMm).toFixed(2));
  return { sqMm, sqFt };
}

// 5. Calculate Total Profile Lengths
export function calculateProfileLength(design: ParametricWindowDesign): {
  frameRunningFt: number;
  sashRunningFt: number;
  mullionRunningFt: number;
  transomRunningFt: number;
  archRunningFt: number;
  totalRunningFt: number;
} {
  if (isBlankDesign(design)) {
    return {
      frameRunningFt: 0,
      sashRunningFt: 0,
      mullionRunningFt: 0,
      transomRunningFt: 0,
      archRunningFt: 0,
      totalRunningFt: 0,
    };
  }
  const W = Math.max(300, design.width || 1800);
  const H = Math.max(300, design.height || 1500);
  const innerW = Math.max(200, W - FRAME_DEDUCTION_MM);
  const innerH = Math.max(200, H - FRAME_DEDUCTION_MM);

  const frameRunningFt = mmToRunningFt(2 * (W + H));

  let mullionRunningFt = 0;
  if (design.mullions && design.mullions.length > 0) {
    mullionRunningFt = mmToRunningFt(design.mullions.length * innerH);
  }

  let transomRunningFt = 0;
  if (design.transoms && design.transoms.length > 0) {
    transomRunningFt = mmToRunningFt(design.transoms.length * innerW);
  }

  let sashRunningFt = 0;
  (design.panels || []).forEach((panel, idx) => {
    if (isOperablePanel(panel)) {
      const s = calculateSashDimensions(design, idx);
      sashRunningFt += mmToRunningFt(2 * (s.width + s.height));
    }
  });

  let archRunningFt = 0;
  if (design.hasArch) {
    const arch = calculateArchProfile(W, design.archHeight || 500);
    archRunningFt = mmToRunningFt(arch.totalProfileMm);
  }

  const totalRunningFt = parseFloat(
    (frameRunningFt + sashRunningFt + mullionRunningFt + transomRunningFt + archRunningFt).toFixed(2)
  );

  return {
    frameRunningFt: parseFloat(frameRunningFt.toFixed(2)),
    sashRunningFt: parseFloat(sashRunningFt.toFixed(2)),
    mullionRunningFt: parseFloat(mullionRunningFt.toFixed(2)),
    transomRunningFt: parseFloat(transomRunningFt.toFixed(2)),
    archRunningFt: parseFloat(archRunningFt.toFixed(2)),
    totalRunningFt,
  };
}

// 6. Calculate Mesh Area
export function calculateMeshArea(design: ParametricWindowDesign): {
  totalMeshAreaSqFt: number;
  meshCost: number;
} {
  let totalMeshAreaSqFt = 0;
  const innerW = Math.max(200, (design.width || 1800) - FRAME_DEDUCTION_MM);
  const innerH = Math.max(200, (design.height || 1500) - FRAME_DEDUCTION_MM);

  (design.panels || []).forEach((panel) => {
    if (panel.meshId || panel.isMeshShutter) {
      const pW = innerW * (panel.widthRatio || 1);
      const pH = innerH * (panel.heightRatio || 1);
      const daylightW = Math.max(50, pW - SASH_GLASS_DEDUCTION_MM);
      const daylightH = Math.max(50, pH - SASH_GLASS_DEDUCTION_MM);
      totalMeshAreaSqFt += mm2ToSqFt(daylightW * daylightH);
    }
  });

  const rate = design.defaultMesh?.ratePerSqFt || 60;
  const meshCost = Math.round(totalMeshAreaSqFt * rate);
  return {
    totalMeshAreaSqFt: parseFloat(totalMeshAreaSqFt.toFixed(2)),
    meshCost,
  };
}

// 7. Calculate Hardware Quantity
export function calculateHardwareQuantity(design: ParametricWindowDesign): {
  handlesCount: number;
  rollersCount: number;
  locksCount: number;
  frictionStaysCount: number;
  interlocksCount: number;
  balancesCount: number;
  shootBoltsCount: number;
} {
  let handlesCount = 0;
  let rollersCount = 0;
  let locksCount = 0;
  let frictionStaysCount = 0;
  let balancesCount = 0;
  let shootBoltsCount = 0;

  const slidingPanels = (design.panels || []).filter((p) => p.panelType === 'sliding');
  const interlocksCount = slidingPanels.length >= 2 ? Math.max(1, slidingPanels.length - 1) : 0;

  (design.panels || []).forEach((panel) => {
    const vertical =
      panel.openingDirection === 'sliding_up' || panel.openingDirection === 'sliding_down';
    if (panel.panelType === 'sliding') {
      handlesCount += 1;
      if (vertical) {
        balancesCount += 2; // spiral/spring balance each side
      } else {
        rollersCount += 2; // tandem rollers
      }
      locksCount += 1;
    } else if (panel.panelType === 'casement') {
      handlesCount += 1;
      frictionStaysCount += 2;
      locksCount += 1;
    } else if (panel.panelType === 'door') {
      handlesCount += 1;
      locksCount += 1;
      if (panel.doorLeaf === 'slave') {
        shootBoltsCount += 2; // top + bottom shoot bolts
        handlesCount -= 1; // slave leaf has no external handle
      }
    }
  });

  return {
    handlesCount,
    rollersCount,
    locksCount,
    frictionStaysCount,
    interlocksCount,
    balancesCount,
    shootBoltsCount,
  };
}

// ===========================================================================
// WORKFLOW-SPECIFIC FABRICATION MATH
// ===========================================================================

// Arch arc length — Ramanujan-style elliptical approximation (PRD §6.3)
export function calculateArchProfile(
  widthMm: number,
  archRiseMm: number
): { arcLengthMm: number; totalProfileMm: number; glassAreaSqMm: number } {
  const a = widthMm / 2;
  const b = archRiseMm;
  const arcLengthMm = Math.PI * Math.sqrt((a * a + b * b) / 2);
  return {
    arcLengthMm,
    totalProfileMm: arcLengthMm + widthMm,
    glassAreaSqMm: (Math.PI * a * b) / 2,
  };
}

// Georgian bar cut list + DGU spacer verification (PRD Videos 02 / 10 / 11)
export function calculateGeorgianBars(
  config: GeorgianBarConfig,
  daylightWidthMm: number,
  daylightHeightMm: number,
  dguSpacerMm?: number
): {
  horizontalBars: { lengthMm: number; qty: number };
  verticalBars: { lengthMm: number; qty: number };
  totalRunningM: number;
  connectors: number;
  cost: number;
  spacerOk: boolean;
} {
  if (!config.enabled || (config.rows <= 0 && config.cols <= 0)) {
    return {
      horizontalBars: { lengthMm: 0, qty: 0 },
      verticalBars: { lengthMm: 0, qty: 0 },
      totalRunningM: 0,
      connectors: 0,
      cost: 0,
      spacerOk: true,
    };
  }
  const hLen = Math.max(0, daylightWidthMm - GEORGIAN_ENDCAP_DEDUCTION_MM);
  const vLen = Math.max(0, daylightHeightMm - GEORGIAN_ENDCAP_DEDUCTION_MM);
  const totalMm = hLen * config.rows + vLen * config.cols;
  const totalRunningM = totalMm / 1000;
  const connectors = config.rows * config.cols;
  const cost = Math.round(totalRunningM * GEORGIAN_BAR_RATE_PER_M + connectors * GEORGIAN_CONNECTOR_RATE);
  // 8mm crossbars need >= 12mm spacer so bars do not rattle against the panes
  const spacerOk = config.type !== 'internal_dgu' || (dguSpacerMm ?? 12) >= 12;
  return {
    horizontalBars: { lengthMm: Math.round(hLen), qty: config.rows },
    verticalBars: { lengthMm: Math.round(vLen), qty: config.cols },
    totalRunningM: parseFloat(totalRunningM.toFixed(3)),
    connectors,
    cost,
    spacerOk,
  };
}

// Glass-to-glass 90° butt-glazed corner panes (PRD Videos 07 / 08)
// Pane 1 runs past the corner; Pane 2 butts against it, offset by glass
// thickness + the structural silicone gap.
export function calculateCornerGlassWidths(
  bay1DaylightWidthMm: number,
  bay2DaylightWidthMm: number,
  glassThicknessMm: number,
  siliconeGapMm: number = CORNER_SILICONE_GAP_MM
): { passPaneWidthMm: number; buttPaneWidthMm: number } {
  return {
    passPaneWidthMm: Math.round(bay1DaylightWidthMm - siliconeGapMm),
    buttPaneWidthMm: Math.round(bay2DaylightWidthMm - glassThicknessMm - siliconeGapMm),
  };
}

// Bay window facet trigonometry (PRD Videos 11 / 12)
// For a coupling angle θ (90° box bay, 135° splayed bay), each wing facet
// projects `projection` mm from the wall. Wing length = projection / sin(wall
// angle); its horizontal run = projection / tan(wall angle).
export function calculateBayFacets(
  overallWidthMm: number,
  projectionMm: number,
  angleDeg: number
): { wingFacetMm: number; centerFacetMm: number; wallAngleDeg: number } {
  const wallAngleDeg = 180 - angleDeg; // 90° coupler -> 90° wall angle; 135° -> 45°
  const rad = (wallAngleDeg * Math.PI) / 180;
  const sin = Math.sin(rad);
  const tan = Math.tan(rad);
  const wingFacetMm = sin > 0.0001 ? projectionMm / sin : projectionMm;
  const horizontalRun = Math.abs(tan) > 0.0001 ? projectionMm / tan : 0;
  const centerFacetMm = Math.max(0, overallWidthMm - 2 * horizontalRun);
  return {
    wingFacetMm: Math.round(wingFacetMm),
    centerFacetMm: Math.round(centerFacetMm),
    wallAngleDeg,
  };
}

// CNC glass cutout edge-clearance validation (PRD Video 12)
// Toughened glass requires every hole edge to stay >= 1.5 x glass thickness
// from any pane edge (and realistically >= 1.5T from other holes).
export function validateGlassCutout(
  cutout: GlassCutout,
  glassWidthMm: number,
  glassHeightMm: number,
  glassThicknessMm: number
): { ok: boolean; minEdgeDistanceMm: number; requiredMm: number } {
  const required = 1.5 * glassThicknessMm;
  const halfW = cutout.shape === 'circle' ? (cutout.diameterMm || 0) / 2 : (cutout.widthMm || 0) / 2;
  const halfH = cutout.shape === 'circle' ? (cutout.diameterMm || 0) / 2 : (cutout.heightMm || 0) / 2;
  const left = cutout.xMm - halfW;
  const right = glassWidthMm - (cutout.xMm + halfW);
  const bottom = cutout.yMm - halfH;
  const top = glassHeightMm - (cutout.yMm + halfH);
  const minEdge = Math.min(left, right, bottom, top);
  return {
    ok: minEdge >= required,
    minEdgeDistanceMm: parseFloat(minEdge.toFixed(1)),
    requiredMm: required,
  };
}

// Friction stay sizing by sash height (PRD Video 01 / 14)
export function selectFrictionStay(sashHeightMm: number): {
  sizeInch: 8 | 10 | 12 | 16;
  valid: boolean;
  maxSashWeightKg: number;
} {
  const valid = sashHeightMm >= 350 && sashHeightMm <= 1200;
  if (sashHeightMm < 500) return { sizeInch: 8, valid, maxSashWeightKg: 15 };
  if (sashHeightMm < 750) return { sizeInch: 10, valid, maxSashWeightKg: 20 };
  if (sashHeightMm < 1000) return { sizeInch: 12, valid, maxSashWeightKg: 28 };
  return { sizeInch: 16, valid, maxSashWeightKg: 35 };
}

// Vertical sliding (hung) sash weight & spiral balance selection (PRD Video 10)
export function calculateSashWeight(
  glassWidthMm: number,
  glassHeightMm: number,
  glassThicknessMm: number
): number {
  const areaM2 = (glassWidthMm * glassHeightMm) / 1_000_000;
  const glassKg = areaM2 * glassThicknessMm * GLASS_DENSITY_KG_PER_M2_PER_MM;
  const profileKg = (2 * (glassWidthMm + glassHeightMm)) / 1000 * 0.9; // ~0.9kg/m sash extrusion
  return parseFloat((glassKg + profileKg).toFixed(2));
}

export function selectSpiralBalance(sashWeightKg: number): {
  rating: 'Light (≤8kg)' | 'Medium (≤15kg)' | 'Heavy (≤28kg)' | 'Overload';
  perSideTensionKg: number;
  valid: boolean;
} {
  const perSide = parseFloat((sashWeightKg / 2).toFixed(2));
  if (sashWeightKg <= 8) return { rating: 'Light (≤8kg)', perSideTensionKg: perSide, valid: true };
  if (sashWeightKg <= 15) return { rating: 'Medium (≤15kg)', perSideTensionKg: perSide, valid: true };
  if (sashWeightKg <= 28) return { rating: 'Heavy (≤28kg)', perSideTensionKg: perSide, valid: true };
  return { rating: 'Overload', perSideTensionKg: perSide, valid: false };
}

// Dual-color foil lamination surcharge (PRD Videos 08 / 09)
const DARK_FOILS = ['ANTHRACITE GREY', 'JET BLACK', 'MAHOGANY', 'BRONZE'];
export function foilSurchargePct(color: string): number {
  const c = (color || '').toUpperCase();
  if (!c || c === 'WHITE' || c === 'PURE WHITE' || c === 'CLEAR') return 0;
  if (DARK_FOILS.includes(c)) return 40;
  return 25; // woodgrain / standard foils
}

export function calculateColorSurchargePct(design: ParametricWindowDesign): {
  pct: number;
  needsSteelReinforcement: boolean;
} {
  const dual = design.dualColor;
  let pct: number;
  if (dual?.enabled) {
    pct = Math.max(foilSurchargePct(dual.interior), foilSurchargePct(dual.exterior));
    if (pct > 0) pct += 5; // dual lamination premium
  } else {
    pct = foilSurchargePct(design.profileColor);
  }
  const exterior = dual?.enabled ? dual.exterior : design.profileColor;
  const needsSteelReinforcement = DARK_FOILS.includes((exterior || '').toUpperCase());
  return { pct, needsSteelReinforcement };
}

// Validation sweep for the whole design (PRD §5 + workflow rules)
export function validateDesign(design: ParametricWindowDesign): DesignValidationIssue[] {
  const issues: DesignValidationIssue[] = [];
  const panels = design.panels || [];

  panels.forEach((panel, idx) => {
    const dims = calculatePanelDimensions(design, idx);
    const glass = calculateGlassDimensions(design, idx);

    // Rule 2.3 minimum panel widths
    if (dims.width > 0) {
      if (panel.panelType === 'fixed' && dims.width < 250) {
        issues.push({
          code: 'PANEL_TOO_NARROW',
          severity: 'error',
          message: `${panel.name || panel.id}: fixed bay ${dims.width}mm < 250mm minimum`,
          panelId: panel.id,
        });
      } else if (isOperablePanel(panel) && dims.width < 400) {
        issues.push({
          code: 'PANEL_TOO_NARROW',
          severity: 'error',
          message: `${panel.name || panel.id}: operable bay ${dims.width}mm < 400mm minimum`,
          panelId: panel.id,
        });
      }
    }

    // Top-hung friction stay limits
    if (panel.openingDirection === 'top_hung' && dims.height > 0) {
      const stay = selectFrictionStay(dims.height);
      if (!stay.valid) {
        issues.push({
          code: 'FRICTION_STAY_SASH_HEIGHT',
          severity: 'error',
          message: `${panel.name || panel.id}: top-hung sash height ${dims.height}mm outside 350–1200mm friction-stay range`,
          panelId: panel.id,
        });
      }
    }

    // Georgian DGU spacer
    if (panel.georgianGrid?.enabled && panel.georgianGrid.type === 'internal_dgu') {
      const cfg = design.glassConfigs[panel.glassId] || design.defaultGlass;
      const isDgu = cfg.glassType === 'DGU / IGU';
      if (!isDgu) {
        issues.push({
          code: 'DGU_SPACER_TOO_THIN',
          severity: 'warning',
          message: `${panel.name || panel.id}: internal Georgian bars need a DGU unit with ≥12mm spacer`,
          panelId: panel.id,
        });
      }
    }

    // Cutout clearances
    (panel.cutouts || []).forEach((cut) => {
      const cfg = design.glassConfigs[panel.glassId] || design.defaultGlass;
      const v = validateGlassCutout(cut, glass.width, glass.height, cfg.thickness || 5);
      if (!v.ok) {
        issues.push({
          code: 'CUTOUT_EDGE_CLEARANCE',
          severity: 'error',
          message: `${panel.name || panel.id}: hole edge ${v.minEdgeDistanceMm}mm from pane edge; needs ≥ ${v.requiredMm}mm (1.5 × glass thickness)`,
          panelId: panel.id,
        });
      }
    });

    // Vertical sliding balance overload
    if (panel.openingDirection === 'sliding_up' || panel.openingDirection === 'sliding_down') {
      const cfg = design.glassConfigs[panel.glassId] || design.defaultGlass;
      const w = calculateSashWeight(glass.width, glass.height, cfg.thickness || 5);
      const bal = selectSpiralBalance(w);
      if (!bal.valid) {
        issues.push({
          code: 'BALANCE_OVERLOAD',
          severity: 'error',
          message: `${panel.name || panel.id}: sash weight ${w}kg exceeds 28kg spiral balance limit`,
          panelId: panel.id,
        });
      }
    }
  });

  // Drag-and-drop hardware placement rules (CAD PRD Feature E/F)
  issues.push(...validateHardware(design));

  return issues;
}

// 8. Calculate Complete Material Requirements
export function calculateMaterialRequirement(design: ParametricWindowDesign): {
  profileLengths: ReturnType<typeof calculateProfileLength>;
  totalGlassAreaSqFt: number;
  meshArea: ReturnType<typeof calculateMeshArea>;
  hardware: ReturnType<typeof calculateHardwareQuantity>;
} {
  const profileLengths = calculateProfileLength(design);
  const meshArea = calculateMeshArea(design);
  const hardware = calculateHardwareQuantity(design);

  let totalGlassAreaSqFt = 0;
  (design.panels || []).forEach((panel, idx) => {
    if (panel.isMeshShutter) return; // mesh shutters carry no glass
    const g = calculateGlassDimensions(design, idx);
    totalGlassAreaSqFt += g.areaSqFt;
  });

  if (design.hasArch) {
    const W = Math.max(300, design.width || 1800);
    const arch = calculateArchProfile(W, design.archHeight || 500);
    totalGlassAreaSqFt += mm2ToSqFt(arch.glassAreaSqMm);
  }

  return {
    profileLengths,
    totalGlassAreaSqFt: parseFloat(totalGlassAreaSqFt.toFixed(2)),
    meshArea,
    hardware,
  };
}

// Main Calculation Engine for Real-Time Pricing
export function calculateWindowPrice(
  design: ParametricWindowDesign
): WindowPriceEstimate {
  // Rule 1.1: a truly blank canvas prices and measures at zero
  if (isBlankDesign(design)) {
    return {
      profileCost: 0,
      glassCost: 0,
      hardwareCost: 0,
      meshCost: 0,
      labourCost: 0,
      customSectionsCost: 0,
      georgianCost: 0,
      cutoutCost: 0,
      colorSurcharge: 0,
      totalCost: 0,
      totalAreaSqFt: 0,
      totalGlassAreaSqFt: 0,
      totalProfileLengthFt: 0,
      totalMeshAreaSqFt: 0,
    };
  }

  const W = Math.max(300, design.width || 1800);
  const H = Math.max(300, design.height || 1200);
  const qty = Math.max(1, design.quantity || 1);

  const totalAreaSqFt = parseFloat(mm2ToSqFt(W * H).toFixed(2));

  // 1. Outer Frame Profile Length (perimeter)
  const framePerimeterMm = 2 * (W + H);
  const frameRunningFt = mmToRunningFt(framePerimeterMm);
  const frameRate = design.frameRatePerFt || 250;
  let totalFrameCost = frameRunningFt * frameRate;

  // 3-track frames carry a heavier extrusion (+18%)
  if ((design.trackCount || 0) >= 3) {
    totalFrameCost *= 1.18;
  }

  // Mullions profile length (vertical division profiles)
  let mullionsRunningFt = 0;
  if (design.mullions && design.mullions.length > 0) {
    mullionsRunningFt = mmToRunningFt(design.mullions.length * (H - FRAME_DEDUCTION_MM));
    totalFrameCost += mullionsRunningFt * frameRate;
  }

  // Transoms profile length (horizontal division profiles)
  let transomsRunningFt = 0;
  if (design.transoms && design.transoms.length > 0) {
    transomsRunningFt = mmToRunningFt(design.transoms.length * (W - FRAME_DEDUCTION_MM));
    totalFrameCost += transomsRunningFt * frameRate;
  }

  // Structural H-coupler joints (multi-bay combinations)
  if (design.couplings && design.couplings > 0) {
    const couplerFt = mmToRunningFt(design.couplings * (H + COUPLER_EXPANSION_MM));
    totalFrameCost += couplerFt * frameRate * 1.3; // reinforced coupler profile
  }

  // Bay window pole couplers
  if (design.bayWindow?.enabled) {
    const poles = Math.max(0, design.bayWindow.facets - 1);
    totalFrameCost += poles * mmToRunningFt(H) * frameRate * 1.4; // reinforced bay poles
  }

  // 2. Variables for Glass, Sash, Mesh & Hardware
  let sashRunningFt = 0;
  let totalGlassAreaSqFt = 0;
  let totalGlassCost = 0;
  let totalMeshAreaSqFt = 0;
  let totalMeshCost = 0;
  let totalHardwareCost = 0;
  let georgianCost = 0;
  let cutoutCost = 0;

  // Arch Head Profile & Glass (Arch + Window Combination)
  if (design.hasArch) {
    const arch = calculateArchProfile(W, design.archHeight || 500);
    const archRunningFt = mmToRunningFt(arch.totalProfileMm);
    totalFrameCost += archRunningFt * (frameRate * 1.25);

    const archGlassAreaSqFt = mm2ToSqFt(arch.glassAreaSqMm);
    totalGlassAreaSqFt += archGlassAreaSqFt;
    totalGlassCost += archGlassAreaSqFt * (design.defaultGlass.ratePerSqFt || 180);
  }

  const innerW = Math.max(200, W - FRAME_DEDUCTION_MM);
  const innerH = Math.max(200, H - FRAME_DEDUCTION_MM);
  const glassThickness = design.defaultGlass?.thickness || 5;

  design.panels.forEach((panel, idx) => {
    const pW = innerW * (panel.widthRatio || 1);
    const pH = innerH * (panel.heightRatio || 1);

    const glassConfig = design.glassConfigs[panel.glassId] || design.defaultGlass;

    if (panel.isMeshShutter) {
      // Independent mesh shutter: no glass, mesh over full daylight + sash profile
      const daylightW = Math.max(50, pW - SASH_GLASS_DEDUCTION_MM);
      const daylightH = Math.max(50, pH - SASH_GLASS_DEDUCTION_MM);
      const meshAreaSqFt = mm2ToSqFt(daylightW * daylightH);
      totalMeshAreaSqFt += meshAreaSqFt;
      totalMeshCost += meshAreaSqFt * (design.defaultMesh.ratePerSqFt || 60);
      const s = calculateSashDimensions(design, idx);
      sashRunningFt += mmToRunningFt(2 * (s.width + s.height));
      if (panel.meshTransomRatio !== undefined) {
        sashRunningFt += mmToRunningFt(daylightW); // reinforcing stiffener
      }
      totalHardwareCost += design.defaultHardware.rate || 450;
      return;
    }

    // Glass calculation (fixed −20mm, operable −90mm)
    const d = panel.panelType === 'fixed' ? FIXED_GLASS_DEDUCTION_MM : SASH_GLASS_DEDUCTION_MM;
    let daylightW = Math.max(50, pW - d);
    const daylightH = Math.max(50, pH - d);

    // 90° butt-glazed corner: pane 2 loses glass thickness + silicone gap
    if (design.cornerJoint?.enabled && design.cornerJoint.jointType === 'butt_glazed') {
      const gap = design.cornerJoint.siliconeGapMm ?? CORNER_SILICONE_GAP_MM;
      if (idx === design.panels.length - 1) {
        daylightW = Math.max(50, daylightW - glassThickness - gap);
      } else if (idx === 0) {
        daylightW = Math.max(50, daylightW - gap);
      }
    }

    const glassAreaSqFt = mm2ToSqFt(daylightW * daylightH);
    totalGlassAreaSqFt += glassAreaSqFt;
    totalGlassCost += glassAreaSqFt * (glassConfig.ratePerSqFt || 180);

    // Georgian bars
    if (panel.georgianGrid?.enabled) {
      const g = calculateGeorgianBars(panel.georgianGrid, daylightW, daylightH);
      georgianCost += g.cost;
    }

    // CNC cutouts
    cutoutCost += (panel.cutouts?.length || 0) * CUTOUT_PROCESSING_FEE;

    // Sash profile perimeter if panel is operable
    if (isOperablePanel(panel)) {
      const s = calculateSashDimensions(design, idx);
      sashRunningFt += mmToRunningFt(2 * (s.width + s.height));
      if (panel.midRailRatio !== undefined) {
        sashRunningFt += mmToRunningFt(pW); // door mid-rail
      }

      const sashConfig = design.sashConfigs[panel.sashId || ''] || null;
      if (sashConfig) {
        if (sashConfig.hasMesh) {
          totalMeshAreaSqFt += glassAreaSqFt;
          totalMeshCost += glassAreaSqFt * (sashConfig.meshRatePerSqFt || design.defaultMesh.ratePerSqFt || 60);
        }
        totalHardwareCost += sashConfig.hardwareRate || design.defaultHardware.rate || 450;
      } else {
        totalHardwareCost += design.defaultHardware.rate || 450;
      }

      // Vertical sliding spiral balances
      if (panel.openingDirection === 'sliding_up' || panel.openingDirection === 'sliding_down') {
        totalHardwareCost += 2 * 380; // pair of spiral balances
      }
      // French door shoot bolts
      if (panel.doorLeaf === 'slave') {
        totalHardwareCost += 2 * 220;
      }
    }
  });

  const sashRate = design.sashRatePerFt || 220;
  const totalSashCost = sashRunningFt * sashRate;
  let totalProfileCost = Math.round(totalFrameCost + totalSashCost);

  // Foil lamination surcharge on all profiles
  const { pct: surchargePct } = calculateColorSurchargePct(design);
  const colorSurcharge = Math.round((totalProfileCost * surchargePct) / 100);
  totalProfileCost += colorSurcharge;

  const totalProfileLengthFt = parseFloat((frameRunningFt + mullionsRunningFt + transomsRunningFt + sashRunningFt).toFixed(2));

  // Round values or use manual overrides
  const profileCostRounded =
    design.manualProfileCost !== undefined ? design.manualProfileCost : totalProfileCost;
  const glassCostRounded =
    design.manualGlassCost !== undefined ? design.manualGlassCost : Math.round(totalGlassCost);
  // Manually placed drag-and-drop hardware adds on top of the automatic sets
  const placedHardwareCost = hardwareItemsCost(design);
  const hardwareCostRounded =
    design.manualHardwareCost !== undefined
      ? design.manualHardwareCost
      : Math.round(totalHardwareCost + placedHardwareCost);
  const meshCostRounded =
    design.manualMeshCost !== undefined ? design.manualMeshCost : Math.round(totalMeshCost);
  const labourCostRounded =
    design.manualLabourCost !== undefined
      ? design.manualLabourCost
      : Math.round(design.labourCostPerWindow || 1200);

  // Custom sections added manually by user
  const customSectionsCost = (design.customSections || []).reduce(
    (sum, item) => sum + (item.quantity * item.unitPrice),
    0
  );

  const singleWindowTotal =
    profileCostRounded +
    glassCostRounded +
    hardwareCostRounded +
    meshCostRounded +
    labourCostRounded +
    georgianCost +
    cutoutCost +
    customSectionsCost;

  const totalCost = singleWindowTotal * qty;

  return {
    profileCost: profileCostRounded * qty,
    glassCost: glassCostRounded * qty,
    hardwareCost: hardwareCostRounded * qty,
    meshCost: meshCostRounded * qty,
    labourCost: labourCostRounded * qty,
    customSectionsCost: customSectionsCost * qty,
    georgianCost: georgianCost * qty,
    cutoutCost: cutoutCost * qty,
    colorSurcharge: colorSurcharge * qty,
    totalCost,
    totalAreaSqFt: parseFloat((totalAreaSqFt * qty).toFixed(2)),
    totalGlassAreaSqFt: parseFloat((totalGlassAreaSqFt * qty).toFixed(2)),
    totalProfileLengthFt: parseFloat((totalProfileLengthFt * qty).toFixed(2)),
    totalMeshAreaSqFt: parseFloat((totalMeshAreaSqFt * qty).toFixed(2)),
  };
}

// Generate the structured component list for the inspector summary
export function getComponentSummaryList(
  design: ParametricWindowDesign,
  estimate: WindowPriceEstimate
): DesignComponentSummary[] {
  const defaultGlass = design.defaultGlass;
  const meshItem = design.defaultMesh;
  const hwItem = design.defaultHardware;

  return [
    {
      id: 'frame-overall',
      type: 'frame',
      name: 'Profiles',
      subtitle: `${design.profileBrand} Frame + Sash Extrusions`,
      rateDescription: `₹ ${design.frameRatePerFt} / ₹ ${design.sashRatePerFt} per running ft`,
      cost: estimate.profileCost,
    },
    {
      id: 'glass-overall',
      type: 'glass',
      name: 'Glass',
      subtitle: `${defaultGlass.thickness}mm ${defaultGlass.glassType}`,
      rateDescription: `₹ ${defaultGlass.ratePerSqFt} / sq.ft`,
      cost: estimate.glassCost,
    },
    {
      id: 'mesh-overall',
      type: 'mesh',
      name: 'Mesh',
      subtitle: `${meshItem.type} Mesh`,
      rateDescription: `₹ ${meshItem.ratePerSqFt} / sq.ft`,
      cost: estimate.meshCost,
    },
    {
      id: 'hardware-overall',
      type: 'hardware',
      name: 'Hardware',
      subtitle: `${hwItem.type}`,
      rateDescription: `₹ ${hwItem.rate} / set`,
      cost: estimate.hardwareCost,
    },
  ];
}

// =========================================================================
// WINDOORCRAFT NATIVE QUOTE & CUTTING LIST GENERATOR
// =========================================================================

export interface QuoteItemRow {
  name: string;
  category: 'profile' | 'glass' | 'hardware' | 'accessory';
  price: number;
  count: number;
  unit: string;
  amount: number;
}

export interface ProfileCutItem {
  code: string;
  name: string;
  lengthMm: number;
  cutAngle: string;
  qty: number;
  tag: string;
}

export interface GlassCutItem {
  tag: string;
  spec: string;
  widthMm: number;
  heightMm: number;
  areaSqM: number;
  qty: number;
  note?: string;
}

export function generateWindoorQuoteData(design: ParametricWindowDesign): {
  items: QuoteItemRow[];
  profiles: ProfileCutItem[];
  glassPanes: GlassCutItem[];
  subtotal: number;
} {
  if (isBlankDesign(design)) {
    return { items: [], profiles: [], glassPanes: [], subtotal: 0 };
  }

  const W = Math.max(400, design.width || 1800);
  const H = Math.max(300, design.height || 1200);
  const archH = design.hasArch ? (design.archHeight || 500) : 0;
  const innerW = Math.max(200, W - FRAME_DEDUCTION_MM);
  const innerH = Math.max(200, H - FRAME_DEDUCTION_MM);
  const interlock = design.interlockMm ?? DEFAULT_INTERLOCK_MM;
  const clearance = design.trackClearanceMm ?? DEFAULT_TRACK_CLEARANCE_MM;
  const glassThickness = design.defaultGlass?.thickness || 5;

  const hasSliding = design.panels.some((p) => p.panelType === 'sliding');
  const seriesName =
    design.seriesName ||
    (design.isMonorail
      ? 'MONORAIL_PREMIUM_SLIDING_SERIES'
      : hasSliding
      ? 'S_CRAFT_PREMIUM_SLIDING_SERIES'
      : 'C_CRAFT_PREMIUM_CASEMENT_SERIES');
  const frameProfileName = design.isMonorail
    ? 'MONORAIL OUTER FRAME-70X50'
    : (design.trackCount || 0) >= 3
    ? 'RSC-3T_OUTER FRAME-92X45'
    : seriesName.includes('SLIDING') || seriesName.includes('MONORAIL')
    ? 'RSC-42VF_OUTER FRAME-60X45'
    : 'SMALL CASEMENT FRAME-42X40';
  const sashProfileName =
    seriesName.includes('SLIDING') || seriesName.includes('MONORAIL')
      ? 'SLIDING SASH-84X40'
      : 'CASEMENT SASH-60X40';
  const beadName = 'CASEMENT BIG BEAD-35X20';

  const items: QuoteItemRow[] = [];
  const profiles: ProfileCutItem[] = [];
  const glassPanes: GlassCutItem[] = [];

  // 1. Outer Frame Cuts (Top, Bottom, Left, Right) — 45° mitered
  profiles.push(
    { code: 'FRM-01', name: frameProfileName, lengthMm: W, cutAngle: '45°-45°', qty: 1, tag: 'Frame Top' },
    { code: 'FRM-02', name: frameProfileName, lengthMm: W, cutAngle: '45°-45°', qty: 1, tag: 'Frame Bottom' },
    { code: 'FRM-03', name: frameProfileName, lengthMm: H, cutAngle: '45°-45°', qty: 1, tag: 'Frame Left' },
    { code: 'FRM-04', name: frameProfileName, lengthMm: H, cutAngle: '45°-45°', qty: 1, tag: 'Frame Right' }
  );

  const framePerimeterM = ((2 * (W + H)) / 1000);
  items.push({
    name: frameProfileName,
    category: 'profile',
    price: 165,
    count: parseFloat(framePerimeterM.toFixed(2)),
    unit: 'm',
    amount: parseFloat((framePerimeterM * 165).toFixed(2)),
  });

  // 2. Mullions / Transoms — 90° square cuts
  (design.mullions || []).forEach((m, idx) => {
    profiles.push({
      code: `MUL-0${idx + 1}`,
      name: design.isMonorail ? 'MONORAIL MEETING STILE-50X40' : 'MULLION PROFILE-60X50',
      lengthMm: innerH,
      cutAngle: '90°-90°',
      qty: 1,
      tag: `Mullion #${idx + 1}`,
    });
  });

  (design.transoms || []).forEach((t, idx) => {
    profiles.push({
      code: `TRN-0${idx + 1}`,
      name: 'TRANSOM PROFILE-60X50',
      lengthMm: innerW,
      cutAngle: '90°-90°',
      qty: 1,
      tag: `Transom #${idx + 1}`,
    });
  });

  // Structural couplers (multi-bay combination)
  if (design.couplings && design.couplings > 0) {
    for (let c = 0; c < design.couplings; c++) {
      profiles.push({
        code: `CPL-0${c + 1}`,
        name: 'H-COUPLER REINFORCED-60X60',
        lengthMm: H + COUPLER_EXPANSION_MM,
        cutAngle: '90°-90°',
        qty: 1,
        tag: `Coupler #${c + 1} (+${COUPLER_EXPANSION_MM}mm expansion)`,
      });
    }
    items.push({
      name: 'H-COUPLER REINFORCED-60X60',
      category: 'profile',
      price: 220,
      count: parseFloat(((design.couplings * (H + COUPLER_EXPANSION_MM)) / 1000).toFixed(2)),
      unit: 'm',
      amount: parseFloat((((design.couplings * (H + COUPLER_EXPANSION_MM)) / 1000) * 220).toFixed(2)),
    });
  }

  // Bay pole couplers
  if (design.bayWindow?.enabled) {
    const poles = Math.max(0, design.bayWindow.facets - 1);
    for (let b = 0; b < poles; b++) {
      profiles.push({
        code: `BAY-0${b + 1}`,
        name: `BAY POLE COUPLER ${design.bayWindow.angleDeg}°`,
        lengthMm: H,
        cutAngle: '90°-90°',
        qty: 1,
        tag: `Bay Pole #${b + 1}`,
      });
    }
    items.push(
      {
        name: `BAY POLE COUPLER ${design.bayWindow.angleDeg}° + STEEL CORE`,
        category: 'profile',
        price: 420,
        count: parseFloat(((poles * H) / 1000).toFixed(2)),
        unit: 'm',
        amount: parseFloat((((poles * H) / 1000) * 420).toFixed(2)),
      },
      { name: 'Bay pole cast adapter caps (top+bottom)', category: 'hardware', price: 160, count: poles * 2, unit: 'pcs', amount: poles * 2 * 160 },
      { name: 'Structural tie rod M10', category: 'hardware', price: 90, count: poles, unit: 'pcs', amount: poles * 90 }
    );
  }

  // 3. Panels, Sashes, Glass & Glazing Beads
  let totalBeadLengthM = 0;
  let totalSashLengthM = 0;
  let totalGeorgianM = 0;
  let totalGeorgianConnectors = 0;
  let totalCutouts = 0;
  let interlockCount = 0;

  const slidingPanels = design.panels.filter((p) => p.panelType === 'sliding' && !p.isMeshShutter);

  design.panels.forEach((p, idx) => {
    const pW = Math.round(innerW * (p.widthRatio || 1));
    const pH = Math.round(innerH * (p.heightRatio || 1));
    const isFixed = p.panelType === 'fixed';
    const vertical = p.openingDirection === 'sliding_up' || p.openingDirection === 'sliding_down';
    const tag = p.name || (isFixed ? `F${idx + 1}` : `S${idx + 1}`);

    // ---- Independent mesh shutter (3rd track) ----
    if (p.isMeshShutter) {
      const s = calculateSashDimensions(design, idx);
      profiles.push(
        { code: `MSH-${tag}-T`, name: 'MESH SHUTTER RAIL-60X25', lengthMm: s.width, cutAngle: '45°-45°', qty: 2, tag: `${tag} Mesh Rails` },
        { code: `MSH-${tag}-S`, name: 'MESH SHUTTER STILE-60X25', lengthMm: s.height, cutAngle: '45°-45°', qty: 2, tag: `${tag} Mesh Stiles` }
      );
      if (p.meshTransomRatio !== undefined) {
        profiles.push({
          code: `MSH-${tag}-R`,
          name: 'MESH REINFORCING TRANSOM-40X25',
          lengthMm: Math.max(50, s.width - 50),
          cutAngle: '90°-90°',
          qty: 1,
          tag: `${tag} Mesh Stiffener`,
        });
      }
      const meshW = Math.max(50, pW - SASH_GLASS_DEDUCTION_MM);
      const meshH = Math.max(50, pH - SASH_GLASS_DEDUCTION_MM);
      const meshM2 = parseFloat(((meshW * meshH) / 1_000_000).toFixed(3));
      const meshRatePerM2 = (design.defaultMesh.ratePerSqFt || 60) * 10.7639;
      items.push({
        name: `${design.defaultMesh.type === 'Stainless Steel' ? 'SS304' : design.defaultMesh.type} Insect Mesh-${tag}`,
        category: 'accessory',
        price: parseFloat(meshRatePerM2.toFixed(2)),
        count: meshM2,
        unit: 'm²',
        amount: parseFloat((meshM2 * meshRatePerM2).toFixed(2)),
      });
      return;
    }

    // ---- Glass cut size ----
    const d = isFixed ? FIXED_GLASS_DEDUCTION_MM : SASH_GLASS_DEDUCTION_MM;
    let gW = pW - d;
    const gH = pH - d;

    // Corner butt glazing offsets
    let cornerNote = '';
    if (design.cornerJoint?.enabled && design.cornerJoint.jointType === 'butt_glazed') {
      const gap = design.cornerJoint.siliconeGapMm ?? CORNER_SILICONE_GAP_MM;
      if (idx === 0) {
        gW -= gap;
        cornerNote = 'Corner PASS pane (runs past 90° joint)';
      } else if (idx === design.panels.length - 1) {
        gW -= glassThickness + gap;
        cornerNote = `Corner BUTT pane (−${glassThickness + gap}mm for glass T + silicone)`;
      }
    }

    const gAreaM2 = parseFloat(((gW * gH) / 1_000_000).toFixed(3));
    const spec = `${glassThickness}mm ${design.defaultGlass?.glassType || 'Clear Non T'}`;

    const cutoutNotes = (p.cutouts || [])
      .map((c) =>
        c.shape === 'circle'
          ? `CNC hole Ø${c.diameterMm}mm @ (${c.xMm}, ${c.yMm})`
          : `CNC cutout ${c.widthMm}×${c.heightMm}mm @ (${c.xMm}, ${c.yMm})`
      )
      .join('; ');
    totalCutouts += p.cutouts?.length || 0;

    glassPanes.push({
      tag,
      spec,
      widthMm: gW,
      heightMm: gH,
      areaSqM: gAreaM2,
      qty: 1,
      note:
        [cornerNote, cutoutNotes && `Pre-Toughening CNC Waterjet Cut Required: ${cutoutNotes}`]
          .filter(Boolean)
          .join(' | ') || undefined,
    });

    items.push({
      name: `${spec}-${tag}`,
      category: 'glass',
      price: 742.72,
      count: gAreaM2,
      unit: 'm²',
      amount: parseFloat((gAreaM2 * 742.72).toFixed(2)),
    });

    // Georgian bars for this pane
    if (p.georgianGrid?.enabled) {
      const g = calculateGeorgianBars(p.georgianGrid, gW, gH);
      totalGeorgianM += g.totalRunningM;
      totalGeorgianConnectors += g.connectors;
      if (g.horizontalBars.qty > 0) {
        profiles.push({
          code: `GEO-${tag}-H`,
          name: `GEORGIAN BAR ${p.georgianGrid.profileWidthMm}MM`,
          lengthMm: g.horizontalBars.lengthMm,
          cutAngle: '90°-90°',
          qty: g.horizontalBars.qty,
          tag: `${tag} Georgian Horizontal`,
        });
      }
      if (g.verticalBars.qty > 0) {
        profiles.push({
          code: `GEO-${tag}-V`,
          name: `GEORGIAN BAR ${p.georgianGrid.profileWidthMm}MM`,
          lengthMm: g.verticalBars.lengthMm,
          cutAngle: '90°-90°',
          qty: g.verticalBars.qty,
          tag: `${tag} Georgian Vertical`,
        });
      }
    }

    // Glazing bead perimeter
    const beadM = ((2 * (gW + gH)) / 1000);
    totalBeadLengthM += beadM;

    // ---- Sash Profile for operable panels ----
    if (!isFixed && p.panelType !== 'louver') {
      const s = calculateSashDimensions(design, idx);
      const sW = s.width;
      const sH = s.height;
      const sashM = ((2 * (sW + sH)) / 1000);
      totalSashLengthM += sashM;

      profiles.push(
        { code: `SSH-${tag}-T`, name: sashProfileName, lengthMm: sW, cutAngle: '45°-45°', qty: 1, tag: `${tag} Top Rail` },
        { code: `SSH-${tag}-B`, name: sashProfileName, lengthMm: sW, cutAngle: '45°-45°', qty: 1, tag: `${tag} Bottom Rail` },
        { code: `SSH-${tag}-L`, name: sashProfileName, lengthMm: sH, cutAngle: '45°-45°', qty: 1, tag: `${tag} Left Stile` },
        { code: `SSH-${tag}-R`, name: sashProfileName, lengthMm: sH, cutAngle: '45°-45°', qty: 1, tag: `${tag} Right Stile` }
      );

      // Door mid-rail
      if (p.midRailRatio !== undefined) {
        profiles.push({
          code: `MDR-${tag}`,
          name: 'DOOR MID-RAIL 120MM FACE',
          lengthMm: sW,
          cutAngle: '90°-90°',
          qty: 1,
          tag: `${tag} Mid-Rail @${Math.round((p.midRailRatio || 0.5) * pH)}mm`,
        });
      }

      // Vertical sliding spiral balances
      if (vertical) {
        items.push({
          name: `Spiral balance pair (${selectSpiralBalance(calculateSashWeight(gW, gH, glassThickness)).rating})`,
          category: 'hardware',
          price: 380,
          count: 2,
          unit: 'pcs',
          amount: 760,
        });
      }

      // Top-hung friction stays
      if (p.openingDirection === 'top_hung') {
        const stay = selectFrictionStay(pH);
        items.push({
          name: `Friction Stay ${stay.sizeInch}" Heavy-Duty SS304 (pair)`,
          category: 'hardware',
          price: 290,
          count: 2,
          unit: 'pcs',
          amount: 580,
        });
      }

      // French door hardware
      if (p.doorLeaf === 'master') {
        items.push({ name: 'Multi-point espagnolette lock + lever handle', category: 'hardware', price: 1450, count: 1, unit: 'set', amount: 1450 });
      } else if (p.doorLeaf === 'slave') {
        items.push({ name: 'Shoot bolt set (top + bottom)', category: 'hardware', price: 220, count: 2, unit: 'pcs', amount: 440 });
      }
    }
  });

  // Interlock meeting stiles (90° square cuts) between adjacent sliding sashes
  if (slidingPanels.length >= 2) {
    const horizontalSliders = slidingPanels.filter(
      (p) => p.openingDirection !== 'sliding_up' && p.openingDirection !== 'sliding_down'
    );
    if (horizontalSliders.length >= 2) {
      interlockCount = horizontalSliders.length - 1;
      const isOXXO = design.panels.length === 4 && design.panels[0].panelType === 'fixed' && design.panels[3].panelType === 'fixed';
      if (isOXXO) interlockCount = 2; // central male/female double interlock
      for (let i = 0; i < interlockCount; i++) {
        profiles.push({
          code: `ILK-0${i + 1}`,
          name: isOXXO ? 'CENTRAL MEETING INTERLOCK (M/F PAIR)' : `INTERLOCK PROFILE ${interlock}MM`,
          lengthMm: Math.max(50, innerH - clearance),
          cutAngle: '90°-90°',
          qty: 1,
          tag: isOXXO ? `Central Meeting Interlock #${i + 1}` : `Interlock #${i + 1}`,
        });
      }
      items.push({
        name: 'Interlock + anti-lift block + wool pile set',
        category: 'hardware',
        price: 140,
        count: interlockCount,
        unit: 'set',
        amount: interlockCount * 140,
      });
    }
  }

  if (totalBeadLengthM > 0) {
    items.push({
      name: beadName,
      category: 'profile',
      price: 165,
      count: parseFloat(totalBeadLengthM.toFixed(2)),
      unit: 'm',
      amount: parseFloat((totalBeadLengthM * 165).toFixed(2)),
    });
  }

  if (totalSashLengthM > 0) {
    items.push({
      name: sashProfileName,
      category: 'profile',
      price: 95,
      count: parseFloat(totalSashLengthM.toFixed(2)),
      unit: 'm',
      amount: parseFloat((totalSashLengthM * 95).toFixed(2)),
    });
  }

  if (totalGeorgianM > 0) {
    items.push(
      {
        name: 'GEORGIAN BAR PROFILE',
        category: 'profile',
        price: GEORGIAN_BAR_RATE_PER_M,
        count: parseFloat(totalGeorgianM.toFixed(2)),
        unit: 'm',
        amount: parseFloat((totalGeorgianM * GEORGIAN_BAR_RATE_PER_M).toFixed(2)),
      },
      {
        name: 'Cruciform star connector clips',
        category: 'hardware',
        price: GEORGIAN_CONNECTOR_RATE,
        count: totalGeorgianConnectors,
        unit: 'pcs',
        amount: totalGeorgianConnectors * GEORGIAN_CONNECTOR_RATE,
      }
    );
  }

  if (totalCutouts > 0) {
    items.push({
      name: 'CNC Waterjet hole processing (pre-toughening)',
      category: 'accessory',
      price: CUTOUT_PROCESSING_FEE,
      count: totalCutouts,
      unit: 'holes',
      amount: totalCutouts * CUTOUT_PROCESSING_FEE,
    });
  }

  // Manually placed drag-and-drop hardware components (CAD PRD Feature E/F) —
  // grouped by type + colour so the BOM stays readable.
  {
    const grouped = new Map<string, { name: string; rate: number; count: number }>();
    (design.hardware || []).forEach((h) => {
      const panel = design.panels.find((p) => p.id === h.panelId);
      const key = `${h.type}|${h.color}`;
      const prev = grouped.get(key);
      const qty = Math.max(1, h.quantity || 1);
      if (prev) {
        prev.count += qty;
      } else {
        grouped.set(key, {
          name: `${h.name} (${h.color})${panel ? ` — ${panel.name || panel.id}` : ''}`,
          rate: h.rate,
          count: qty,
        });
      }
    });
    grouped.forEach((g) => {
      items.push({
        name: g.name,
        category: 'hardware',
        price: g.rate,
        count: g.count,
        unit: 'pcs',
        amount: g.rate * g.count,
      });
    });
  }

  // Corner joint silicone
  if (design.cornerJoint?.enabled) {
    if (design.cornerJoint.jointType === 'butt_glazed') {
      items.push({
        name: 'Structural silicone 90° glass-to-glass joint',
        category: 'accessory',
        price: 120,
        count: parseFloat((innerH / 1000).toFixed(2)),
        unit: 'm',
        amount: parseFloat(((innerH / 1000) * 120).toFixed(2)),
      });
    } else {
      profiles.push({
        code: 'CRN-01',
        name: 'HEAVY ALUMINIUM 90° CORNER POST',
        lengthMm: H,
        cutAngle: '90°-90°',
        qty: 1,
        tag: 'Corner Post',
      });
      items.push({
        name: 'HEAVY ALUMINIUM 90° CORNER POST',
        category: 'profile',
        price: 380,
        count: parseFloat((H / 1000).toFixed(2)),
        unit: 'm',
        amount: parseFloat(((H / 1000) * 380).toFixed(2)),
      });
    }
  }

  // Foil lamination surcharge
  const { pct: foilPct } = calculateColorSurchargePct(design);
  if (foilPct > 0) {
    const profileAmount = items
      .filter((i) => i.category === 'profile')
      .reduce((s, i) => s + i.amount, 0);
    items.push({
      name: `Foil lamination surcharge (+${foilPct}%)`,
      category: 'accessory',
      price: foilPct,
      count: 1,
      unit: '%',
      amount: parseFloat(((profileAmount * foilPct) / 100).toFixed(2)),
    });
  }

  // 4. Arch Head Profile & Curved Glass (if arch present)
  if (design.hasArch && archH > 0) {
    const arch = calculateArchProfile(W, archH);
    const archArcM = parseFloat((arch.arcLengthMm / 1000).toFixed(2));
    const archGlassM2 = parseFloat((arch.glassAreaSqMm / 1_000_000).toFixed(3));
    const archSpec = `${glassThickness}mm ${design.archType === 'gothic' ? 'Gothic Arch Glass' : 'Round Arch Glass'}`;

    profiles.push({
      code: 'ARC-TOP',
      name: 'ARCHED PROFILE-BENT',
      lengthMm: Math.round(archArcM * 1000),
      cutAngle: 'Custom Radial',
      qty: 1,
      tag: 'Arch Head Curve',
    });

    glassPanes.push({
      tag: 'ARCH-F0',
      spec: archSpec,
      widthMm: W - FRAME_DEDUCTION_MM,
      heightMm: Math.max(50, archH - FRAME_FACE_MM),
      areaSqM: archGlassM2,
      qty: 1,
      note: 'CNC curved arch pane',
    });

    items.push(
      {
        name: 'ARCHED PROFILE-BENT-42X40',
        category: 'profile',
        price: 280,
        count: archArcM,
        unit: 'm',
        amount: parseFloat((archArcM * 280).toFixed(2)),
      },
      {
        name: `${archSpec}-ARCH-F0`,
        category: 'glass',
        price: 950,
        count: archGlassM2,
        unit: 'm²',
        amount: parseFloat((archGlassM2 * 950).toFixed(2)),
      }
    );
  }

  // 5. Standard Accessories Matching WindoorCraft Table
  items.push(
    { name: 'Crew 3.0X19mm', category: 'hardware', price: 2, count: 16, unit: 'pcs', amount: 32 },
    { name: 'Fastener 8X80', category: 'hardware', price: 5, count: 16, unit: 'pcs', amount: 80 },
    { name: 'Fastener Hole cap', category: 'accessory', price: 1, count: 16, unit: 'pcs', amount: 16 },
    { name: 'Window packer 3mm', category: 'accessory', price: 2, count: 16, unit: 'pcs', amount: 32 },
    { name: 'Window packer 2mm', category: 'accessory', price: 2, count: 16, unit: 'pcs', amount: 32 },
    { name: 'Drainage cap', category: 'accessory', price: 10, count: 4.8, unit: 'pcs', amount: 48 }
  );

  const subtotal = items.reduce((sum, item) => sum + item.amount, 0);

  return {
    items,
    profiles,
    glassPanes,
    subtotal: parseFloat(subtotal.toFixed(2)),
  };
}
