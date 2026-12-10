import { describe, it, expect } from 'vitest';
import {
  FRAME_DEDUCTION_MM,
  FIXED_GLASS_DEDUCTION_MM,
  SASH_GLASS_DEDUCTION_MM,
  DEFAULT_INTERLOCK_MM,
  DEFAULT_TRACK_CLEARANCE_MM,
  isBlankDesign,
  calculateFrameDimensions,
  calculatePanelDimensions,
  calculateGlassDimensions,
  calculateSashDimensions,
  calculateArchProfile,
  calculateGeorgianBars,
  calculateCornerGlassWidths,
  calculateBayFacets,
  validateGlassCutout,
  selectFrictionStay,
  calculateSashWeight,
  selectSpiralBalance,
  foilSurchargePct,
  calculateColorSurchargePct,
  calculateWindowPrice,
} from '../calculations';
import { resizeColumn, resizeRow, syncDividersFromPanels } from '../templates';
import type { ParametricWindowDesign, DesignPanel, GlassCutout } from '../types';

// ---------------------------------------------------------------------------
// Test factories
// ---------------------------------------------------------------------------

function makePanel(overrides: Partial<DesignPanel> = {}): DesignPanel {
  return {
    id: 'panel-01',
    name: 'Panel',
    panelType: 'fixed',
    openingDirection: 'none' as DesignPanel['openingDirection'],
    xRatio: 0,
    widthRatio: 1,
    yRatio: 0,
    heightRatio: 1,
    glassId: 'glass-01',
    ...overrides,
  };
}

function makeDesign(overrides: Partial<ParametricWindowDesign> = {}): ParametricWindowDesign {
  return {
    id: 'W01',
    name: 'Test Window',
    projectId: 'P01',
    windowType: 'Sliding Window',
    width: 1800,
    height: 1500,
    quantity: 1,
    unit: 'MM',
    profileBrand: 'VEKA',
    profileSystem: '60 mm',
    profileSeries: 'Sliding Series',
    profileColor: 'Pure White',
    frameRatePerFt: 250,
    sashRatePerFt: 220,
    labourCostPerWindow: 800,
    panels: [],
    mullions: [],
    transoms: [],
    glassConfigs: {},
    sashConfigs: {},
    defaultGlass: { glassType: 'Toughened', thickness: 6, color: 'Clear', ratePerSqFt: 180 },
    defaultMesh: { type: 'None', ratePerSqFt: 0 },
    defaultHardware: { type: 'Standard Sliding Set', rate: 950 },
    ...overrides,
  };
}

/** Monorail 1800x1500: left bay fixed (direct glaze), right bay sliding on the raised track. */
function makeMonorailDesign(): ParametricWindowDesign {
  return makeDesign({
    width: 1800,
    height: 1500,
    isMonorail: true,
    trackCount: 1,
    panels: [
      makePanel({ id: 'panel-01', panelType: 'fixed', xRatio: 0, widthRatio: 0.5 }),
      makePanel({
        id: 'panel-02',
        panelType: 'sliding',
        openingDirection: 'sliding_left',
        xRatio: 0.5,
        widthRatio: 0.5,
        trackIndex: 1,
      }),
    ],
  });
}

// ---------------------------------------------------------------------------
// 1. Monorail unequal glass sizing (PRD worked example)
// ---------------------------------------------------------------------------

describe('Monorail unequal glass sizing (1800x1500)', () => {
  const design = makeMonorailDesign();

  it('derives 840mm bays inside a 120mm frame deduction', () => {
    const frame = calculateFrameDimensions(design);
    expect(frame.innerWidth).toBe(1800 - FRAME_DEDUCTION_MM); // 1680
    expect(frame.innerHeight).toBe(1500 - FRAME_DEDUCTION_MM); // 1380
    expect(calculatePanelDimensions(design, 0).width).toBe(840);
    expect(calculatePanelDimensions(design, 1).width).toBe(840);
  });

  it('fixed bay glass = bay - 20mm -> 820 x 1360', () => {
    const g = calculateGlassDimensions(design, 0);
    expect(g.width).toBe(840 - FIXED_GLASS_DEDUCTION_MM); // 820
    expect(g.height).toBe(1380 - FIXED_GLASS_DEDUCTION_MM); // 1360
  });

  it('sliding bay glass = bay - 90mm -> 750 x 1290 (unequal panes)', () => {
    const g = calculateGlassDimensions(design, 1);
    expect(g.width).toBe(840 - SASH_GLASS_DEDUCTION_MM); // 750
    expect(g.height).toBe(1380 - SASH_GLASS_DEDUCTION_MM); // 1290
    // The two panes must NOT be equal even though the bays are
    expect(g.width).not.toBe(calculateGlassDimensions(design, 0).width);
  });

  it('single monorail slider gets no interlock allowance, loses 45mm track clearance', () => {
    const s = calculateSashDimensions(design, 1);
    expect(s.width).toBe(840); // no second slider -> no +interlock/2
    expect(s.height).toBe(1380 - DEFAULT_TRACK_CLEARANCE_MM); // 1335
  });

  it('2-track pair gains +interlock/2 on each sash width', () => {
    const twoTrack = makeDesign({
      trackCount: 2,
      panels: [
        makePanel({ id: 'p1', panelType: 'sliding', openingDirection: 'sliding_right', xRatio: 0, widthRatio: 0.5, trackIndex: 1 }),
        makePanel({ id: 'p2', panelType: 'sliding', openingDirection: 'sliding_left', xRatio: 0.5, widthRatio: 0.5, trackIndex: 2 }),
      ],
    });
    const s = calculateSashDimensions(twoTrack, 0);
    expect(s.width).toBe(840 + DEFAULT_INTERLOCK_MM / 2); // 853
    expect(s.height).toBe(1380 - DEFAULT_TRACK_CLEARANCE_MM);
  });
});

// ---------------------------------------------------------------------------
// 2. 90-degree corner glass deductions (butt glazing)
// ---------------------------------------------------------------------------

describe('90-degree corner butt-glazed deductions', () => {
  it('pass pane = bay - gap; butt pane = bay - thickness - gap', () => {
    const r = calculateCornerGlassWidths(900, 900, 12);
    expect(r.passPaneWidthMm).toBe(900 - 6); // 894
    expect(r.buttPaneWidthMm).toBe(900 - 12 - 6); // 882
  });

  it('honours a custom silicone gap', () => {
    const r = calculateCornerGlassWidths(1000, 800, 10, 8);
    expect(r.passPaneWidthMm).toBe(992);
    expect(r.buttPaneWidthMm).toBe(782);
  });

  it('thicker glass shrinks only the butt pane', () => {
    const thin = calculateCornerGlassWidths(900, 900, 6);
    const thick = calculateCornerGlassWidths(900, 900, 12);
    expect(thin.passPaneWidthMm).toBe(thick.passPaneWidthMm);
    expect(thick.buttPaneWidthMm).toBe(thin.buttPaneWidthMm - 6);
  });
});

// ---------------------------------------------------------------------------
// 3. Proportional resizing (hierarchical scaling)
// ---------------------------------------------------------------------------

describe('Proportional resizing', () => {
  const twoCol = makeDesign({
    panels: [
      makePanel({ id: 'p1', xRatio: 0, widthRatio: 0.5 }),
      makePanel({ id: 'p2', panelType: 'sliding', openingDirection: 'sliding_left', xRatio: 0.5, widthRatio: 0.5 }),
    ],
  });
  const innerW = 1800 - FRAME_DEDUCTION_MM; // 1680

  it('resizeColumn hits the target mm and keeps ratios summing to 1', () => {
    const resized = resizeColumn(twoCol, 0, 0.5, 1000, innerW);
    const widths = resized.panels.map((p) => Math.round(innerW * p.widthRatio));
    expect(widths[0]).toBe(1000);
    expect(widths[0] + widths[1]).toBe(innerW);
    const ratioSum = resized.panels.reduce((s, p) => s + p.widthRatio, 0);
    expect(ratioSum).toBeCloseTo(1, 10);
  });

  it('overall width change rescales every bay proportionally (ratios untouched)', () => {
    const grown = { ...twoCol, width: 2400 };
    const beforeLeft = calculatePanelDimensions(twoCol, 0).width;
    const afterLeft = calculatePanelDimensions(grown, 0).width;
    expect(beforeLeft).toBe(840);
    expect(afterLeft).toBe(Math.round((2400 - FRAME_DEDUCTION_MM) * 0.5)); // 1140
    // glass follows the bay automatically
    expect(calculateGlassDimensions(grown, 0).width).toBe(1140 - FIXED_GLASS_DEDUCTION_MM);
  });

  it('resizeRow remaps a 2-row stack and keeps total = 1', () => {
    const stacked = makeDesign({
      panels: [
        makePanel({ id: 'top', yRatio: 0, heightRatio: 0.7 }),
        makePanel({ id: 'bottom', yRatio: 0.7, heightRatio: 0.3 }),
      ],
    });
    const innerH = 1500 - FRAME_DEDUCTION_MM; // 1380
    const resized = resizeRow(stacked, 0, 0.7, 900, innerH);
    const heights = resized.panels.map((p) => Math.round(innerH * (p.heightRatio || 0)));
    expect(heights[0]).toBe(900);
    expect(heights[0] + heights[1]).toBe(innerH);
  });

  it('rejects degenerate targets (<5% or >95% of inner span)', () => {
    const unchanged = resizeColumn(twoCol, 0, 0.5, 20, innerW);
    expect(unchanged).toBe(twoCol);
  });

  it('syncDividersFromPanels derives exactly one mullion at the 50% boundary', () => {
    const synced = syncDividersFromPanels(twoCol);
    expect(synced.mullions.length).toBe(1);
    expect(synced.mullions[0].positionRatio).toBeCloseTo(0.5, 6);
    expect(synced.transoms.length).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// 4. Arch height expansion
// ---------------------------------------------------------------------------

describe('Arch height expansion', () => {
  it('computes the elliptical arc via the Ramanujan-style approximation', () => {
    const { arcLengthMm, totalProfileMm, glassAreaSqMm } = calculateArchProfile(1800, 500);
    // pi * sqrt((900^2 + 500^2)/2) = pi * sqrt(530000) ~ 2287.1
    expect(arcLengthMm).toBeCloseTo(Math.PI * Math.sqrt((900 * 900 + 500 * 500) / 2), 6);
    expect(arcLengthMm).toBeGreaterThan(2280);
    expect(arcLengthMm).toBeLessThan(2295);
    expect(totalProfileMm).toBeCloseTo(arcLengthMm + 1800, 6);
    expect(glassAreaSqMm).toBeCloseTo((Math.PI * 900 * 500) / 2, 6);
  });

  it('raising the arch strictly expands arc length, profile and glass area', () => {
    const low = calculateArchProfile(1800, 300);
    const high = calculateArchProfile(1800, 600);
    expect(high.arcLengthMm).toBeGreaterThan(low.arcLengthMm);
    expect(high.totalProfileMm).toBeGreaterThan(low.totalProfileMm);
    expect(high.glassAreaSqMm).toBeGreaterThan(low.glassAreaSqMm);
  });

  it('a semicircular arch (rise = half width) arc stays near pi*r', () => {
    const r = 900;
    const { arcLengthMm } = calculateArchProfile(1800, r);
    expect(arcLengthMm).toBeCloseTo(Math.PI * r, 0); // exact for a=b
  });
});

// ---------------------------------------------------------------------------
// 5. Glass-hole edge clearance validation (CNC cutouts)
// ---------------------------------------------------------------------------

describe('Glass-hole edge clearance validation', () => {
  const hole = (over: Partial<GlassCutout> = {}): GlassCutout => ({
    id: 'cut-01',
    shape: 'circle',
    diameterMm: 150,
    xMm: 200,
    yMm: 200,
    ...over,
  });

  it('accepts a hole with clearance >= 1.5 x thickness', () => {
    const r = validateGlassCutout(hole(), 820, 1360, 6);
    expect(r.requiredMm).toBe(9);
    expect(r.minEdgeDistanceMm).toBe(125); // 200 - 75
    expect(r.ok).toBe(true);
  });

  it('rejects a hole too close to the pane edge', () => {
    const r = validateGlassCutout(hole({ xMm: 80, yMm: 80 }), 820, 1360, 6);
    expect(r.minEdgeDistanceMm).toBe(5); // 80 - 75
    expect(r.ok).toBe(false);
  });

  it('thicker toughened glass demands more clearance for the same hole', () => {
    const nearEdge = hole({ xMm: 85, yMm: 300 }); // 10mm edge distance
    expect(validateGlassCutout(nearEdge, 820, 1360, 6).ok).toBe(true); // needs 9
    expect(validateGlassCutout(nearEdge, 820, 1360, 8).ok).toBe(false); // needs 12
  });

  it('validates rectangular cutouts against all four edges', () => {
    const rect = hole({ shape: 'rect', diameterMm: undefined, widthMm: 200, heightMm: 100, xMm: 410, yMm: 60 });
    const r = validateGlassCutout(rect, 820, 1360, 6);
    expect(r.minEdgeDistanceMm).toBe(10); // bottom: 60 - 50
    expect(r.ok).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Supporting workflow math
// ---------------------------------------------------------------------------

describe('Georgian bars + DGU spacer rule', () => {
  const cfg = { enabled: true, profileWidthMm: 18 as const, rows: 2, cols: 3, color: 'White', type: 'internal_dgu' as const };

  it('bar length = daylight - 4mm endcaps; connectors = rows x cols', () => {
    const r = calculateGeorgianBars(cfg, 800, 1200, 12);
    expect(r.horizontalBars).toEqual({ lengthMm: 796, qty: 2 });
    expect(r.verticalBars).toEqual({ lengthMm: 1196, qty: 3 });
    expect(r.connectors).toBe(6);
    expect(r.totalRunningM).toBeCloseTo((796 * 2 + 1196 * 3) / 1000, 3);
    expect(r.spacerOk).toBe(true);
  });

  it('flags a DGU spacer thinner than 12mm', () => {
    expect(calculateGeorgianBars(cfg, 800, 1200, 9).spacerOk).toBe(false);
    expect(calculateGeorgianBars({ ...cfg, type: 'surface_astragal' }, 800, 1200, 9).spacerOk).toBe(true);
  });
});

describe('Bay window facet trigonometry', () => {
  it('90-degree box bay: wings = projection, center = width - 0 run... (vertical wings)', () => {
    const r = calculateBayFacets(3000, 450, 90);
    expect(r.wallAngleDeg).toBe(90);
    expect(r.wingFacetMm).toBe(450); // projection / sin(90)
    expect(r.centerFacetMm).toBe(3000); // tan(90) -> no horizontal run
  });

  it('135-degree splayed bay: wing = proj/sin(45), run = proj/tan(45)', () => {
    const r = calculateBayFacets(3000, 450, 135);
    expect(r.wallAngleDeg).toBe(45);
    expect(r.wingFacetMm).toBe(Math.round(450 / Math.sin(Math.PI / 4))); // 636
    expect(r.centerFacetMm).toBe(3000 - 2 * 450); // run = 450 at 45deg
  });
});

describe('Hardware selection', () => {
  it('friction stay sizes track sash height bands and 350-1200mm validity', () => {
    expect(selectFrictionStay(420)).toMatchObject({ sizeInch: 8, valid: true });
    expect(selectFrictionStay(600)).toMatchObject({ sizeInch: 10, valid: true });
    expect(selectFrictionStay(900)).toMatchObject({ sizeInch: 12, valid: true });
    expect(selectFrictionStay(1100)).toMatchObject({ sizeInch: 16, valid: true });
    expect(selectFrictionStay(300).valid).toBe(false);
    expect(selectFrictionStay(1300).valid).toBe(false);
  });

  it('spiral balance rating follows sash weight (2.5 kg/m2/mm glass)', () => {
    const w = calculateSashWeight(600, 900, 6); // 0.54m2 * 6 * 2.5 + profile
    expect(w).toBeGreaterThan(8);
    expect(selectSpiralBalance(w).rating).toBe('Medium (≤15kg)');
    expect(selectSpiralBalance(30)).toMatchObject({ rating: 'Overload', valid: false });
    expect(selectSpiralBalance(30).perSideTensionKg).toBeCloseTo(15, 2);
  });
});

describe('Foil colour surcharges', () => {
  it('white = 0%, woodgrain = 25%, dark foils = 40%', () => {
    expect(foilSurchargePct('Pure White')).toBe(0);
    expect(foilSurchargePct('Golden Oak')).toBe(25);
    expect(foilSurchargePct('Anthracite Grey')).toBe(40);
    expect(foilSurchargePct('Jet Black')).toBe(40);
  });

  it('dual-colour adds +5 and dark exterior forces steel reinforcement', () => {
    const d = makeDesign({
      dualColor: { enabled: true, interior: 'Pure White', exterior: 'Anthracite Grey' },
    });
    const r = calculateColorSurchargePct(d);
    expect(r.pct).toBe(45); // max(0, 40) + 5
    expect(r.needsSteelReinforcement).toBe(true);

    const light = makeDesign({ profileColor: 'Golden Oak' });
    expect(calculateColorSurchargePct(light)).toEqual({ pct: 25, needsSteelReinforcement: false });
  });
});

describe('Blank canvas zero-state', () => {
  const blank = makeDesign({ width: 0, height: 0, panels: [] });

  it('is detected as blank', () => {
    expect(isBlankDesign(blank)).toBe(true);
    expect(isBlankDesign(makeMonorailDesign())).toBe(false);
  });

  it('prices at exactly zero across every bucket', () => {
    const p = calculateWindowPrice(blank);
    expect(p.totalCost).toBe(0);
    expect(p.profileCost).toBe(0);
    expect(p.glassCost).toBe(0);
    expect(p.hardwareCost).toBe(0);
    expect(p.totalAreaSqFt).toBe(0);
    expect(p.totalProfileLengthFt).toBe(0);
  });

  it('a populated design prices above zero', () => {
    expect(calculateWindowPrice(makeMonorailDesign()).totalCost).toBeGreaterThan(0);
  });
});
