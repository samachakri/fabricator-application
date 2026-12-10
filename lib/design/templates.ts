import {
  ParametricWindowDesign,
  DesignPanel,
  DesignMullion,
  DesignTransom,
  OpeningDirectionType,
  GeorgianBarConfig,
} from './types';
import { calculateBayFacets } from './calculations';

// ===========================================================================
// SINGLE SOURCE OF TRUTH FOR PALETTE TEMPLATES & STRUCTURAL MUTATIONS
// Shared by ParametricDesignCanvas, ContextualConfigPanel and the palette so
// drawing, cut lists and pricing can never drift apart (PRD §3 / §5).
// ===========================================================================

let uid = 0;
function nextId(prefix: string): string {
  uid += 1;
  return `${prefix}-${Date.now().toString(36)}-${uid}`;
}

function makePanel(p: Partial<DesignPanel> & { xRatio: number; widthRatio: number }): DesignPanel {
  const id = p.id || nextId('panel');
  return {
    name: 'A1',
    panelType: 'fixed',
    openingDirection: 'fixed',
    yRatio: 0,
    heightRatio: 1,
    glassId: `glass-${id}`,
    ...p,
    id,
  };
}

// Recompute mullions/transoms from the actual panel boundaries so the BOM and
// the drawing always agree (fixes divider drift).
export function syncDividersFromPanels(design: ParametricWindowDesign): ParametricWindowDesign {
  const panels = (design.panels || []).filter((p) => !p.isMeshShutter);
  const xSet = new Set<number>();
  const ySet = new Set<number>();
  panels.forEach((p) => {
    const x0 = Number((p.xRatio || 0).toFixed(4));
    const x1 = Number(((p.xRatio || 0) + (p.widthRatio || 1)).toFixed(4));
    const y0 = Number((p.yRatio || 0).toFixed(4));
    const y1 = Number(((p.yRatio || 0) + (p.heightRatio || 1)).toFixed(4));
    if (x0 > 0.02 && x0 < 0.98) xSet.add(x0);
    if (x1 > 0.02 && x1 < 0.98) xSet.add(x1);
    if (y0 > 0.02 && y0 < 0.98) ySet.add(y0);
    if (y1 > 0.02 && y1 < 0.98) ySet.add(y1);
  });
  const mullions: DesignMullion[] = Array.from(xSet)
    .sort((a, b) => a - b)
    .map((r, i) => ({ id: `mullion-0${i + 1}`, positionRatio: r, width: 60 }));
  const transoms: DesignTransom[] = Array.from(ySet)
    .sort((a, b) => a - b)
    .map((r, i) => ({ id: `transom-0${i + 1}`, positionRatio: r, height: 60 }));

  // Hardware is owned by panels: drop items whose parent no longer exists so a
  // deleted sash can never leave a floating handle behind.
  const panelIds = new Set((design.panels || []).map((p) => p.id));
  const hardware = (design.hardware || []).filter((h) => panelIds.has(h.panelId));

  return { ...design, mullions, transoms, hardware };
}

function renumberPanels(panels: DesignPanel[]): DesignPanel[] {
  let a = 0;
  let f = 0;
  let m = 0;
  return panels.map((p) => {
    if (p.isMeshShutter) {
      m += 1;
      return { ...p, name: `M${m}` };
    }
    if (p.panelType === 'fixed') {
      f += 1;
      return { ...p, name: `F${f}` };
    }
    a += 1;
    return { ...p, name: `A${a}` };
  });
}

function withPanels(
  design: ParametricWindowDesign,
  panels: DesignPanel[],
  patch: Partial<ParametricWindowDesign> = {}
): ParametricWindowDesign {
  return syncDividersFromPanels({
    ...design,
    ...patch,
    panels: renumberPanels(panels),
  });
}

function defaultsForFrame(design: ParametricWindowDesign, w = 1800, h = 1500) {
  return {
    width: design.width || w,
    height: design.hasArch && (!design.height || design.height === 0) ? 1200 : design.height || h,
    windowType: design.hasArch ? ('Combination Window' as const) : undefined,
  };
}

const DEFAULT_GEORGIAN: GeorgianBarConfig = {
  enabled: true,
  profileWidthMm: 18,
  rows: 1,
  cols: 2,
  color: 'White',
  type: 'internal_dgu',
};

// Legacy / hyphenated palette ids -> canonical template ids
const ALIASES: Record<string, string> = {
  'shape-rect': 'shape_rect_1',
  'shape-arch': 'shape_arch_round',
  'shape-u': 'shape_arch_round',
  'shape-u-mullion': 'shape_arch_round',
  'shape-multi-arch': 'shape_arch_round',
  'shape-grid-4': 'shape_grid_4',
  'shape-circle': 'shape_circle',
  'shape-d-left': 'shape_rect_1',
  'shape-d-right': 'shape_rect_1',
  'shape-pentagon': 'shape_rect_1',
  'shape-hexagon': 'shape_rect_1',
  'shape-quarter-circle': 'shape_arch_round',
  'shape-triangle': 'shape_rect_1',
  'shape-diamond': 'shape_rect_1',
  'shape-trapezoid': 'shape_rect_1',
  'casement-single': 'casement_single_left',
  'casement-double': 'casement_double',
  'casement-arch-double': 'casement_arch_double',
  'casement-gothic': 'shape_arch_gothic',
  'casement-corner': 'specialty_corner_butt',
  'casement-grid': 'casement_georgian',
  'sliding-2': 'sliding_2track',
  'sliding-3': 'sliding_3panel',
  'filling-hatch': 'filling_frosted',
  'filling-mesh': 'mesh_bug',
  'filling-diamond': 'grid_georgian_2x2',
};

export function resolveTemplateId(itemId: string): string {
  return ALIASES[itemId] || itemId;
}

export interface TemplateResult {
  design: ParametricWindowDesign;
  selectId?: string | null;
}

// Apply a cell-level operation used by several templates
function setPanelOperation(
  design: ParametricWindowDesign,
  cellId: string,
  type: DesignPanel['panelType'],
  dir: OpeningDirectionType
): ParametricWindowDesign {
  const panels = design.panels.map((p) =>
    p.id === cellId
      ? {
          ...p,
          panelType: type,
          openingDirection: dir,
          sashId: type === 'fixed' || type === 'louver' ? undefined : p.sashId || `sash-${p.id}`,
        }
      : p
  );
  return { ...design, panels: renumberPanels(panels) };
}

// ===========================================================================
// MAIN TEMPLATE / ELEMENT APPLICATION
// ===========================================================================
export function applyTemplate(
  base: ParametricWindowDesign,
  rawItemId: string,
  targetCellId?: string | null
): TemplateResult | null {
  const itemId = resolveTemplateId(rawItemId);
  const design: ParametricWindowDesign = { ...base };
  const panels = design.panels || [];

  // -------------------------------------------------------------------
  // 1. ARCH HEADS (standalone, replacement, or combination — PRD §5.3)
  // -------------------------------------------------------------------
  if (itemId === 'shape_arch_round' || itemId === 'shape_arch_gothic' || itemId === 'shape_circle') {
    const hasPanels = panels.length > 0;
    design.hasArch = true;
    design.archType = itemId === 'shape_arch_gothic' ? 'gothic' : 'round';
    design.archHeight = design.archHeight || 600;
    if (!hasPanels) {
      design.height = 0;
      design.panels = [];
      design.windowType = 'Arch Window';
    } else {
      design.height = design.height || 1200;
      design.windowType = 'Combination Window';
    }
    return { design, selectId: 'arch-head' };
  }

  // -------------------------------------------------------------------
  // 2. BASE RECTANGULAR LAYOUTS
  // -------------------------------------------------------------------
  if (itemId === 'shape_rect_1') {
    const d = defaultsForFrame(design);
    return {
      design: withPanels(
        design,
        [makePanel({ xRatio: 0, widthRatio: 1 })],
        { ...d, windowType: d.windowType || 'Fixed Window' }
      ),
    };
  }

  if (itemId === 'shape_rect_2' || itemId === 'sliding_2track') {
    const d = defaultsForFrame(design);
    const p1 = makePanel({ xRatio: 0, widthRatio: 0.5, panelType: 'sliding', openingDirection: 'sliding_right' });
    const p2 = makePanel({ xRatio: 0.5, widthRatio: 0.5, panelType: 'sliding', openingDirection: 'sliding_left' });
    p1.sashId = `sash-${p1.id}`;
    p2.sashId = `sash-${p2.id}`;
    return {
      design: withPanels(design, [p1, p2], {
        ...d,
        windowType: d.windowType || 'Sliding Window',
        trackCount: 2,
        isMonorail: false,
        seriesName: 'S_CRAFT_PREMIUM_SLIDING_SERIES',
      }),
    };
  }

  if (itemId === 'shape_rect_3' || itemId === 'sliding_3panel') {
    const d = defaultsForFrame(design, 2400, 1500);
    const ps = [0, 1, 2].map((i) => {
      const p = makePanel({
        xRatio: i / 3,
        widthRatio: 1 / 3,
        panelType: 'sliding',
        openingDirection: i === 0 ? 'sliding_right' : 'sliding_left',
      });
      p.sashId = `sash-${p.id}`;
      return p;
    });
    return {
      design: withPanels(design, ps, {
        ...d,
        windowType: d.windowType || 'Sliding Window',
        trackCount: 2,
        isMonorail: false,
        seriesName: 'S_CRAFT_PREMIUM_SLIDING_SERIES',
      }),
    };
  }

  if (itemId === 'shape_rect_4') {
    const d = defaultsForFrame(design, 2800, 1500);
    const ps = [0, 1, 2, 3].map((i) => {
      const p = makePanel({
        xRatio: i / 4,
        widthRatio: 0.25,
        panelType: 'sliding',
        openingDirection: i < 2 ? 'sliding_right' : 'sliding_left',
      });
      p.sashId = `sash-${p.id}`;
      return p;
    });
    return {
      design: withPanels(design, ps, {
        ...d,
        windowType: d.windowType || 'Sliding Window',
        trackCount: 2,
        isMonorail: false,
      }),
    };
  }

  if (itemId === 'shape_grid_4') {
    const d = defaultsForFrame(design, 1800, 1800);
    const ps = [
      makePanel({ xRatio: 0, widthRatio: 0.5, yRatio: 0, heightRatio: 0.5 }),
      makePanel({ xRatio: 0.5, widthRatio: 0.5, yRatio: 0, heightRatio: 0.5 }),
      makePanel({ xRatio: 0, widthRatio: 0.5, yRatio: 0.5, heightRatio: 0.5 }),
      makePanel({ xRatio: 0.5, widthRatio: 0.5, yRatio: 0.5, heightRatio: 0.5 }),
    ];
    return {
      design: withPanels(design, ps, { ...d, windowType: d.windowType || 'Fixed Window' }),
    };
  }

  // -------------------------------------------------------------------
  // 3. CASEMENT FAMILY (PRD Videos 01 / 14)
  // -------------------------------------------------------------------
  if (itemId === 'casement_single_left' || itemId === 'casement_single_right' || itemId === 'casement_top_hung' || itemId === 'casement_tilt_turn') {
    const d = defaultsForFrame(design, 900, 1200);
    const dir: OpeningDirectionType =
      itemId === 'casement_single_right'
        ? 'casement_right'
        : itemId === 'casement_top_hung'
        ? 'top_hung'
        : itemId === 'casement_tilt_turn'
        ? 'tilt_turn'
        : 'casement_left';
    const p = makePanel({ xRatio: 0, widthRatio: 1, panelType: 'casement', openingDirection: dir });
    p.sashId = `sash-${p.id}`;
    return {
      design: withPanels(design, [p], {
        ...d,
        windowType: d.windowType || 'Casement Window',
        seriesName: 'C_CRAFT_PREMIUM_CASEMENT_SERIES',
      }),
    };
  }

  if (itemId === 'casement_double' || itemId === 'casement_arch_double' || itemId === 'casement_georgian') {
    const d = defaultsForFrame(design, 1200, 1400);
    const p1 = makePanel({ xRatio: 0, widthRatio: 0.5, panelType: 'casement', openingDirection: 'casement_left' });
    const p2 = makePanel({ xRatio: 0.5, widthRatio: 0.5, panelType: 'casement', openingDirection: 'casement_right' });
    p1.sashId = `sash-${p1.id}`;
    p2.sashId = `sash-${p2.id}`;
    if (itemId === 'casement_georgian') {
      p1.georgianGrid = { ...DEFAULT_GEORGIAN };
      p2.georgianGrid = { ...DEFAULT_GEORGIAN };
    }
    let next = withPanels(design, [p1, p2], {
      ...d,
      windowType: d.windowType || 'Casement Window',
      seriesName: 'C_CRAFT_PREMIUM_CASEMENT_SERIES',
    });
    if (itemId === 'casement_arch_double') {
      next = { ...next, hasArch: true, archType: 'round', archHeight: next.archHeight || 500, windowType: 'Combination Window' };
    }
    return { design: next };
  }

  // -------------------------------------------------------------------
  // 4. SLIDING SYSTEMS (PRD Videos 02 / 03 / 04 / 05 / 09 / 15)
  // -------------------------------------------------------------------
  if (itemId === 'sliding_monorail') {
    const d = defaultsForFrame(design);
    const fixed = makePanel({ xRatio: 0, widthRatio: 0.5, panelType: 'fixed', openingDirection: 'fixed' });
    const sash = makePanel({ xRatio: 0.5, widthRatio: 0.5, panelType: 'sliding', openingDirection: 'sliding_left' });
    sash.sashId = `sash-${sash.id}`;
    return {
      design: withPanels(design, [fixed, sash], {
        ...d,
        windowType: d.windowType || 'Sliding Window',
        isMonorail: true,
        trackCount: 1,
        seriesName: 'MONORAIL_PREMIUM_SLIDING_SERIES',
      }),
    };
  }

  if (itemId === 'sliding_3track_mesh') {
    const d = defaultsForFrame(design, 2100, 1500);
    const g1 = makePanel({ xRatio: 0, widthRatio: 0.5, panelType: 'sliding', openingDirection: 'sliding_right', trackIndex: 1 });
    const g2 = makePanel({ xRatio: 0.5, widthRatio: 0.5, panelType: 'sliding', openingDirection: 'sliding_left', trackIndex: 2 });
    g1.sashId = `sash-${g1.id}`;
    g2.sashId = `sash-${g2.id}`;
    const mesh = makePanel({
      xRatio: 0,
      widthRatio: 0.5,
      panelType: 'sliding',
      openingDirection: 'sliding_right',
      isMeshShutter: true,
      trackIndex: 3,
    });
    mesh.sashId = `sash-${mesh.id}`;
    return {
      design: withPanels(design, [g1, g2, mesh], {
        ...d,
        windowType: d.windowType || 'Sliding Window',
        trackCount: 3,
        isMonorail: false,
        seriesName: 'S_CRAFT_3TRACK_MESH_SERIES',
        defaultMesh: design.defaultMesh?.type === 'None'
          ? { type: 'Stainless Steel', ratePerSqFt: 160 }
          : design.defaultMesh,
      }),
    };
  }

  if (itemId === 'sliding_with_fixed') {
    const d = defaultsForFrame(design, 1800, 1800);
    const s1 = makePanel({ xRatio: 0, widthRatio: 0.5, yRatio: 0, heightRatio: 0.7, panelType: 'sliding', openingDirection: 'sliding_right' });
    const s2 = makePanel({ xRatio: 0.5, widthRatio: 0.5, yRatio: 0, heightRatio: 0.7, panelType: 'sliding', openingDirection: 'sliding_left' });
    const f1 = makePanel({ xRatio: 0, widthRatio: 1, yRatio: 0.7, heightRatio: 0.3, panelType: 'fixed', openingDirection: 'fixed' });
    s1.sashId = `sash-${s1.id}`;
    s2.sashId = `sash-${s2.id}`;
    return {
      design: withPanels(design, [s1, s2, f1], {
        ...d,
        windowType: d.windowType || 'Combination Window',
        trackCount: 2,
      }),
    };
  }

  if (itemId === 'sliding_vertical') {
    const d = defaultsForFrame(design, 900, 1500);
    const top = makePanel({ xRatio: 0, widthRatio: 1, yRatio: 0, heightRatio: 0.5, panelType: 'sliding', openingDirection: 'sliding_down' });
    const bottom = makePanel({ xRatio: 0, widthRatio: 1, yRatio: 0.5, heightRatio: 0.5, panelType: 'sliding', openingDirection: 'sliding_up' });
    top.sashId = `sash-${top.id}`;
    bottom.sashId = `sash-${bottom.id}`;
    return {
      design: withPanels(design, [top, bottom], {
        ...d,
        windowType: 'Vertical Sliding Window',
        trackCount: 2,
        seriesName: 'V_CRAFT_HUNG_SASH_SERIES',
      }),
    };
  }

  if (itemId === 'sliding_4panel_oxxo') {
    const d = defaultsForFrame(design, 3600, 2100);
    const o1 = makePanel({ xRatio: 0, widthRatio: 0.25, panelType: 'fixed', openingDirection: 'fixed' });
    const x1 = makePanel({ xRatio: 0.25, widthRatio: 0.25, panelType: 'sliding', openingDirection: 'sliding_left' });
    const x2 = makePanel({ xRatio: 0.5, widthRatio: 0.25, panelType: 'sliding', openingDirection: 'sliding_right' });
    const o2 = makePanel({ xRatio: 0.75, widthRatio: 0.25, panelType: 'fixed', openingDirection: 'fixed' });
    x1.sashId = `sash-${x1.id}`;
    x2.sashId = `sash-${x2.id}`;
    return {
      design: withPanels(design, [o1, x1, x2, o2], {
        ...d,
        windowType: d.windowType || 'Sliding Window',
        trackCount: 2,
        seriesName: 'S_CRAFT_4PANEL_OXXO_SERIES',
      }),
    };
  }

  // -------------------------------------------------------------------
  // 5. FRENCH DOORS (PRD Videos 13 / 14)
  // -------------------------------------------------------------------
  if (itemId === 'door_french' || itemId === 'door_french_georgian') {
    const master = makePanel({
      xRatio: 0.5,
      widthRatio: 0.5,
      panelType: 'door',
      openingDirection: 'casement_right',
      doorLeaf: 'master',
      midRailRatio: 0.57,
    });
    const slave = makePanel({
      xRatio: 0,
      widthRatio: 0.5,
      panelType: 'door',
      openingDirection: 'casement_left',
      doorLeaf: 'slave',
      midRailRatio: 0.57,
    });
    master.sashId = `sash-${master.id}`;
    slave.sashId = `sash-${slave.id}`;
    if (itemId === 'door_french_georgian') {
      master.georgianGrid = { ...DEFAULT_GEORGIAN };
      slave.georgianGrid = { ...DEFAULT_GEORGIAN };
    }
    return {
      design: withPanels(design, [slave, master], {
        width: design.width || 1500,
        height: design.height || 2100,
        windowType: 'French Door',
        seriesName: 'D_CRAFT_FRENCH_DOOR_SERIES',
      }),
    };
  }

  // -------------------------------------------------------------------
  // 6. BAY WINDOWS (PRD Videos 11 / 12)
  // -------------------------------------------------------------------
  if (itemId === 'bay_l_90' || itemId === 'bay_u_135' || itemId === 'bay_bow_5') {
    const layout = itemId === 'bay_l_90' ? 'l_type_90' : itemId === 'bay_u_135' ? 'u_type_135' : 'bow_5';
    const facets = itemId === 'bay_l_90' ? 2 : itemId === 'bay_u_135' ? 3 : 5;
    const angleDeg = itemId === 'bay_l_90' ? 90 : itemId === 'bay_u_135' ? 135 : 150;
    const width = design.width || 3000;
    const projection = Math.round(width * 0.2);
    const bay = { enabled: true, layout: layout as any, facets, angleDeg, projectionMm: projection };

    let ratios: number[];
    if (facets === 2) {
      ratios = [0.5, 0.5];
    } else if (facets === 3) {
      const f = calculateBayFacets(width, projection, angleDeg);
      const total = 2 * f.wingFacetMm + f.centerFacetMm;
      ratios = [f.wingFacetMm / total, f.centerFacetMm / total, f.wingFacetMm / total];
    } else {
      ratios = Array.from({ length: 5 }, () => 0.2);
    }

    let x = 0;
    const ps = ratios.map((r, i) => {
      const isWing = facets > 2 && (i === 0 || i === ratios.length - 1);
      const p = makePanel({
        xRatio: x,
        widthRatio: r,
        panelType: isWing ? 'casement' : 'fixed',
        openingDirection: isWing ? (i === 0 ? 'casement_left' : 'casement_right') : 'fixed',
      });
      if (isWing) p.sashId = `sash-${p.id}`;
      x += r;
      return p;
    });

    return {
      design: withPanels(design, ps, {
        width,
        height: design.height || 1500,
        windowType: 'Bay Window',
        bayWindow: bay,
        seriesName: 'B_CRAFT_BAY_WINDOW_SERIES',
      }),
    };
  }

  // -------------------------------------------------------------------
  // 7. 90° CORNER WINDOWS (PRD Videos 07 / 08)
  // -------------------------------------------------------------------
  if (itemId === 'specialty_corner_butt' || itemId === 'specialty_corner_post') {
    const jointType = itemId === 'specialty_corner_post' ? 'corner_post' : 'butt_glazed';
    const width = design.width || 2400;
    const p1 = makePanel({ xRatio: 0, widthRatio: 0.5, panelType: 'fixed', openingDirection: 'fixed' });
    const p2 = makePanel({ xRatio: 0.5, widthRatio: 0.5, panelType: 'fixed', openingDirection: 'fixed' });
    return {
      design: withPanels(design, [p1, p2], {
        width,
        height: design.height || 1500,
        windowType: 'Corner Window',
        cornerJoint: { enabled: true, jointType, returnWidthMm: Math.round(width / 2), siliconeGapMm: 6 },
        seriesName: 'X_CRAFT_CORNER_GLAZED_SERIES',
      }),
    };
  }

  // -------------------------------------------------------------------
  // 8. GEORGIAN GRID FILLINGS (PRD Videos 02 / 10 / 11)
  // -------------------------------------------------------------------
  if (itemId.startsWith('grid_georgian')) {
    const preset = itemId === 'grid_georgian_2x2' ? { rows: 1, cols: 1 } : itemId === 'grid_georgian_3x3' ? { rows: 2, cols: 2 } : { rows: 1, cols: 2 };
    const targets = targetCellId ? panels.filter((p) => p.id === targetCellId) : panels.filter((p) => !p.isMeshShutter);
    if (targets.length === 0) return null;
    const ids = new Set(targets.map((t) => t.id));
    const nextPanels = panels.map((p) =>
      ids.has(p.id)
        ? { ...p, georgianGrid: { ...DEFAULT_GEORGIAN, ...preset, enabled: true } }
        : p
    );
    return { design: { ...design, panels: nextPanels }, selectId: targetCellId || null };
  }

  // -------------------------------------------------------------------
  // 9. GLASS CUTOUTS (PRD Video 12)
  // -------------------------------------------------------------------
  if (itemId === 'glass_hole_circle' || itemId === 'glass_hole_rect') {
    const target = targetCellId
      ? panels.find((p) => p.id === targetCellId)
      : panels.find((p) => !p.isMeshShutter);
    if (!target) return null;
    const cut =
      itemId === 'glass_hole_circle'
        ? { id: nextId('cut'), shape: 'circle' as const, diameterMm: 150, xMm: 200, yMm: 200 }
        : { id: nextId('cut'), shape: 'rect' as const, widthMm: 200, heightMm: 150, xMm: 220, yMm: 200 };
    const nextPanels = panels.map((p) =>
      p.id === target.id ? { ...p, cutouts: [...(p.cutouts || []), cut] } : p
    );
    return { design: { ...design, panels: nextPanels }, selectId: target.id };
  }

  // -------------------------------------------------------------------
  // 10. CELL-LEVEL OPERATIONS (sash assignment / mesh / fillings)
  // -------------------------------------------------------------------
  const activeTargetId = targetCellId || panels[0]?.id;

  const opMap: Record<string, { type: DesignPanel['panelType']; dir: OpeningDirectionType }> = {
    sash_sliding_left: { type: 'sliding', dir: 'sliding_left' },
    sash_sliding_right: { type: 'sliding', dir: 'sliding_right' },
    sash_sliding_up: { type: 'sliding', dir: 'sliding_up' },
    sash_sliding_down: { type: 'sliding', dir: 'sliding_down' },
    sash_casement_left: { type: 'casement', dir: 'casement_left' },
    sash_casement_right: { type: 'casement', dir: 'casement_right' },
    sash_top_hung: { type: 'casement', dir: 'top_hung' },
    sash_tilt_turn: { type: 'casement', dir: 'tilt_turn' },
    sash_fixed: { type: 'fixed', dir: 'fixed' },
    sash_louver: { type: 'louver', dir: 'fixed' },
  };
  if (opMap[itemId]) {
    if (!activeTargetId) return null;
    const { type, dir } = opMap[itemId];
    return { design: setPanelOperation(design, activeTargetId, type, dir), selectId: activeTargetId };
  }

  if (itemId === 'mesh_bug') {
    if (!activeTargetId) return null;
    const nextPanels = panels.map((p) =>
      p.id === activeTargetId ? { ...p, meshId: p.meshId ? undefined : `mesh-${p.id}` } : p
    );
    return { design: { ...design, panels: nextPanels }, selectId: activeTargetId };
  }

  if (itemId === 'filling_frosted') {
    const target = targetCellId ? panels.find((p) => p.id === targetCellId) : null;
    if (target) {
      const cfg = design.glassConfigs[target.glassId] || design.defaultGlass;
      const frosted = cfg.color !== 'Frosted';
      return {
        design: {
          ...design,
          glassConfigs: {
            ...design.glassConfigs,
            [target.glassId]: { ...cfg, color: frosted ? 'Frosted' : 'Clear' },
          },
        },
        selectId: target.id,
      };
    }
    const frosted = design.defaultGlass.color !== 'Frosted';
    return {
      design: {
        ...design,
        defaultGlass: { ...design.defaultGlass, color: frosted ? 'Frosted' : 'Clear' },
      },
    };
  }

  // -------------------------------------------------------------------
  // 11. STRUCTURAL DIVIDERS
  // -------------------------------------------------------------------
  if (itemId === 'mullion_vertical') {
    const targetId = targetCellId || panels.filter((p) => !p.isMeshShutter).sort((a, b) => (b.widthRatio || 0) - (a.widthRatio || 0))[0]?.id;
    if (!targetId) return applyTemplate(base, 'shape_rect_2');
    return { design: splitPanelVertically(design, targetId), selectId: targetId };
  }

  if (itemId === 'transom_horizontal') {
    const targetId = targetCellId || panels.filter((p) => !p.isMeshShutter)[0]?.id;
    if (!targetId) return null;
    return { design: splitPanelHorizontally(design, targetId), selectId: targetId };
  }

  return null;
}

// ===========================================================================
// STRUCTURAL SPLIT / DELETE OPERATIONS (shared, divider-synced)
// ===========================================================================

export function splitPanelVertically(design: ParametricWindowDesign, cellId: string): ParametricWindowDesign {
  const panels = design.panels || [];
  const idx = panels.findIndex((p) => p.id === cellId);
  if (idx === -1) return design;
  const target = panels[idx];
  const halfW = (target.widthRatio || 1) / 2;

  const a = makePanel({
    ...target,
    id: nextId('cell'),
    widthRatio: halfW,
  });
  const b = makePanel({
    ...target,
    id: nextId('cell'),
    xRatio: (target.xRatio || 0) + halfW,
    widthRatio: halfW,
    openingDirection: target.openingDirection === 'sliding_right' ? 'sliding_left' : target.openingDirection,
    sashId: target.sashId ? nextId('sash') : undefined,
    glassId: nextId('glass'),
  });

  const next = [...panels];
  next.splice(idx, 1, a, b);
  return syncDividersFromPanels({ ...design, panels: renumberPanels(next) });
}

export function splitPanelHorizontally(design: ParametricWindowDesign, cellId: string): ParametricWindowDesign {
  const panels = design.panels || [];
  const idx = panels.findIndex((p) => p.id === cellId);
  if (idx === -1) return design;
  const target = panels[idx];
  const topH = 0.35 * (target.heightRatio || 1);
  const botH = 0.65 * (target.heightRatio || 1);

  const top = makePanel({
    ...target,
    id: nextId('cell'),
    panelType: 'casement',
    openingDirection: 'top_hung',
    yRatio: target.yRatio || 0,
    heightRatio: topH,
    sashId: nextId('sash'),
    glassId: nextId('glass'),
  });
  const bottom = makePanel({
    ...target,
    id: nextId('cell'),
    yRatio: (target.yRatio || 0) + topH,
    heightRatio: botH,
    sashId: target.sashId ? nextId('sash') : undefined,
    glassId: nextId('glass'),
  });

  const next = [...panels];
  next.splice(idx, 1, top, bottom);
  return syncDividersFromPanels({ ...design, panels: renumberPanels(next) });
}

export function deletePanel(design: ParametricWindowDesign, cellId: string): ParametricWindowDesign {
  const panels = design.panels || [];
  if (panels.length <= 1) return design;
  const target = panels.find((p) => p.id === cellId);
  if (!target) return design;
  const remaining = panels.filter((p) => p.id !== cellId);

  if (target.isMeshShutter) {
    return syncDividersFromPanels({ ...design, panels: renumberPanels(remaining) });
  }

  // Prefer merging with the horizontally adjacent neighbor in the same row
  const sameRow = remaining.filter(
    (p) =>
      !p.isMeshShutter &&
      Math.abs((p.yRatio || 0) - (target.yRatio || 0)) < 0.02 &&
      Math.abs((p.heightRatio || 1) - (target.heightRatio || 1)) < 0.02
  );
  const tX0 = target.xRatio || 0;
  const tX1 = tX0 + (target.widthRatio || 1);
  const neighbor =
    sameRow.find((p) => Math.abs(((p.xRatio || 0) + (p.widthRatio || 1)) - tX0) < 0.02) ||
    sameRow.find((p) => Math.abs((p.xRatio || 0) - tX1) < 0.02);

  if (neighbor) {
    const merged = remaining.map((p) =>
      p.id === neighbor.id
        ? {
            ...p,
            xRatio: Math.min(p.xRatio || 0, tX0),
            widthRatio: (p.widthRatio || 0) + (target.widthRatio || 0),
          }
        : p
    );
    return syncDividersFromPanels({ ...design, panels: renumberPanels(merged) });
  }

  // Otherwise rescale the row to fill the gap
  const factor = 1 / Math.max(0.05, 1 - (target.widthRatio || 0.5));
  let curX = 0;
  const rescaled = remaining.map((p) => {
    if (p.isMeshShutter) return p;
    const nw = (p.widthRatio || 0.5) * factor;
    const res = { ...p, xRatio: curX, widthRatio: nw };
    curX += nw;
    return res;
  });
  return syncDividersFromPanels({ ...design, panels: renumberPanels(rescaled) });
}

// Resize one column interval to an exact mm width, scaling the other columns
// proportionally so widthRatios always sum to 1 (fixes PRD Rule 2.1 violation).
// ---------------------------------------------------------------------------
// Boundary-based interval remapping shared by column/row resizing, dimension
// locks and equal distribution (CAD PRD Feature B/G).
// ---------------------------------------------------------------------------
const r4 = (n: number) => Number(n.toFixed(4));

interface AxisInterval {
  start: number;
  end: number;
  locked: boolean;
}

function extractIntervals(
  panels: DesignPanel[],
  axis: 'x' | 'y'
): { bounds: number[]; intervals: AxisInterval[] } {
  const set = new Set<number>([0, 1]);
  panels.forEach((p) => {
    const a0 = axis === 'x' ? p.xRatio || 0 : p.yRatio || 0;
    const a1 = a0 + (axis === 'x' ? p.widthRatio || 1 : p.heightRatio || 1);
    set.add(r4(a0));
    set.add(r4(a1));
  });
  const bounds = Array.from(set).sort((a, b) => a - b);
  const intervals: AxisInterval[] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const start = bounds[i];
    const end = bounds[i + 1];
    const locked = panels.some((p) => {
      const a0 = axis === 'x' ? p.xRatio || 0 : p.yRatio || 0;
      const a1 = a0 + (axis === 'x' ? p.widthRatio || 1 : p.heightRatio || 1);
      const lock = axis === 'x' ? p.widthLocked : p.heightLocked;
      return Boolean(lock) && Math.abs(a0 - start) < 0.005 && Math.abs(a1 - end) < 0.005;
    });
    intervals.push({ start, end, locked });
  }
  return { bounds, intervals };
}

function remapAxis(
  design: ParametricWindowDesign,
  axis: 'x' | 'y',
  newSpans: number[],
  bounds: number[],
  intervals: AxisInterval[]
): ParametricWindowDesign {
  // Cumulative new boundary positions, normalized to exactly [0, 1]
  const total = newSpans.reduce((s, v) => s + v, 0);
  if (total <= 0) return design;
  const newBounds: number[] = [0];
  let acc = 0;
  for (let i = 0; i < newSpans.length; i++) {
    acc += newSpans[i] / total;
    newBounds.push(Math.min(1, acc));
  }
  newBounds[newBounds.length - 1] = 1;

  const boundMap = new Map<number, number>();
  bounds.forEach((b, i) => boundMap.set(b, newBounds[i]));

  const mapV = (v: number): number => {
    const key = r4(v);
    const exact = boundMap.get(key);
    if (exact !== undefined) return exact;
    // Not on a boundary (shouldn't happen for panel edges) — interpolate
    for (let i = 0; i < intervals.length; i++) {
      const { start, end } = intervals[i];
      if (v >= start && v <= end) {
        const span = end - start;
        if (span <= 0) return newBounds[i];
        return newBounds[i] + ((v - start) / span) * (newBounds[i + 1] - newBounds[i]);
      }
    }
    return v;
  };

  const panels = (design.panels || []).map((p) => {
    if (p.isMeshShutter) return p;
    if (axis === 'x') {
      const x0 = p.xRatio || 0;
      const x1 = x0 + (p.widthRatio || 1);
      const nx0 = mapV(x0);
      const nx1 = mapV(x1);
      return { ...p, xRatio: nx0, widthRatio: Math.max(0.02, nx1 - nx0) };
    }
    const y0 = p.yRatio || 0;
    const y1 = y0 + (p.heightRatio || 1);
    const ny0 = mapV(y0);
    const ny1 = mapV(y1);
    return { ...p, yRatio: ny0, heightRatio: Math.max(0.02, ny1 - ny0) };
  });
  return syncDividersFromPanels({ ...design, panels });
}

function resizeAxisInterval(
  design: ParametricWindowDesign,
  axis: 'x' | 'y',
  intStart: number,
  intEnd: number,
  targetMm: number,
  innerMm: number
): ParametricWindowDesign {
  const targetSpan = targetMm / innerMm;
  if (targetSpan <= 0.05 || targetSpan >= 0.95) return design;
  const real = (design.panels || []).filter((p) => !p.isMeshShutter);
  if (real.length === 0) return design;

  const { bounds, intervals } = extractIntervals(real, axis);
  const eps = 0.005;
  const ti = intervals.findIndex(
    (c) => Math.abs(c.start - intStart) < eps && Math.abs(c.end - intEnd) < eps
  );
  if (ti === -1) return design;

  // Locked intervals keep their exact span; the change is absorbed only by the
  // unlocked remainder (PRD: "lock the left field so it does not change").
  let lockedOther = 0;
  let unlockedOther = 0;
  intervals.forEach((c, i) => {
    if (i === ti) return;
    const span = c.end - c.start;
    if (c.locked) lockedOther += span;
    else unlockedOther += span;
  });
  const remaining = 1 - targetSpan - lockedOther;
  if (intervals.length > 1 && (remaining <= 0.02 || unlockedOther <= 0.0001)) return design;
  const scale = unlockedOther > 0 ? remaining / unlockedOther : 1;

  const newSpans = intervals.map((c, i) => {
    const span = c.end - c.start;
    if (i === ti) return targetSpan;
    return c.locked ? span : span * scale;
  });

  return remapAxis(design, axis, newSpans, bounds, intervals);
}

export function resizeColumn(
  design: ParametricWindowDesign,
  colStart: number,
  colEnd: number,
  targetMm: number,
  innerWidthMm: number
): ParametricWindowDesign {
  return resizeAxisInterval(design, 'x', colStart, colEnd, targetMm, innerWidthMm);
}

// Distribute all columns (or rows) equally — explicit action, overrides locks.
export function distributeColumnsEqually(design: ParametricWindowDesign): ParametricWindowDesign {
  const real = (design.panels || []).filter((p) => !p.isMeshShutter);
  const { bounds, intervals } = extractIntervals(real, 'x');
  if (intervals.length < 2) return design;
  const newSpans = intervals.map(() => 1 / intervals.length);
  return remapAxis(design, 'x', newSpans, bounds, intervals);
}

export function distributeRowsEqually(design: ParametricWindowDesign): ParametricWindowDesign {
  const real = (design.panels || []).filter((p) => !p.isMeshShutter);
  const { bounds, intervals } = extractIntervals(real, 'y');
  if (intervals.length < 2) return design;
  const newSpans = intervals.map(() => 1 / intervals.length);
  return remapAxis(design, 'y', newSpans, bounds, intervals);
}

// ---------------------------------------------------------------------------
// Inside / outside viewing convention (CAD PRD Feature D).
// Returns a horizontally mirrored copy for DRAWING only: hinge sides, opening
// arrows and hardware swap sides, ids are preserved so selection still works.
// Applying it twice returns the original geometry.
// ---------------------------------------------------------------------------
export function mirrorDesignForView(design: ParametricWindowDesign): ParametricWindowDesign {
  const flipDir = (d: OpeningDirectionType): OpeningDirectionType => {
    switch (d) {
      case 'sliding_left':
        return 'sliding_right';
      case 'sliding_right':
        return 'sliding_left';
      case 'casement_left':
        return 'casement_right';
      case 'casement_right':
        return 'casement_left';
      default:
        return d;
    }
  };
  const panels = (design.panels || []).map((p) => ({
    ...p,
    xRatio: r4(1 - (p.xRatio || 0) - (p.widthRatio || 1)),
    openingDirection: flipDir(p.openingDirection),
  }));
  const mullions = (design.mullions || [])
    .map((m) => ({ ...m, positionRatio: r4(1 - m.positionRatio) }))
    .sort((a, b) => a.positionRatio - b.positionRatio);
  const hardware = (design.hardware || []).map((h) => ({
    ...h,
    edge: h.edge === 'left' ? ('right' as const) : h.edge === 'right' ? ('left' as const) : h.edge,
    positionRatio:
      h.edge === 'top' || h.edge === 'bottom' ? r4(1 - h.positionRatio) : h.positionRatio,
  }));
  return { ...design, panels, mullions, hardware };
}

// Resize one row interval to an exact mm height, scaling other unlocked rows
// proportionally (supports any number of rows and height locks).
export function resizeRow(
  design: ParametricWindowDesign,
  rowStart: number,
  rowEnd: number,
  targetMm: number,
  innerHeightMm: number
): ParametricWindowDesign {
  return resizeAxisInterval(design, 'y', rowStart, rowEnd, targetMm, innerHeightMm);
}
