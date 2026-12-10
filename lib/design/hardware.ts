import {
  ParametricWindowDesign,
  DesignPanel,
  DesignValidationIssue,
  HardwareEdge,
  HardwareItem,
  HardwareItemType,
} from './types';

// ===========================================================================
// SEMANTIC HARDWARE LIBRARY & PLACEMENT ENGINE (CAD PRD Features E / F)
//
// Every hardware item is an intelligent component, not a decoration:
//  - it must belong to a compatible panel (a handle cannot sit on fixed glass),
//  - it must mount on an approved edge (a hinge only on the hinge side),
//  - its position along the edge is a ratio, so it survives resizing,
//  - placements that break the rules are rejected with a human reason.
//
// The visual icon is a drawing symbol only. Machining coordinates are NOT
// derived from it; they require verified supplier specs (PRD §7 note).
// ===========================================================================

export interface HardwareDef {
  type: HardwareItemType;
  label: string;
  category: 'window' | 'door' | 'accessory';
  rate: number; // ₹ per unit
  quantity: number; // units added per placement (hinges ship in pairs)
  colors: string[];
  rotatable: boolean;
  defaultPositionRatio: number;
  /**
   * Edges this hardware may mount on for the given panel.
   * An empty array means the hardware is incompatible with the panel —
   * the UI shows that panel as a red (invalid) drop zone.
   */
  allowedEdges: (panel: DesignPanel) => HardwareEdge[];
  /** Human explanation shown when a drop is rejected. */
  placementHint: string;
}

const OPERABLE_WINDOW = (p: DesignPanel) =>
  !p.isMeshShutter && (p.panelType === 'sliding' || p.panelType === 'casement');

const IS_DOOR = (p: DesignPanel) => !p.isMeshShutter && p.panelType === 'door';

const IS_CASEMENT_FAMILY = (p: DesignPanel) =>
  !p.isMeshShutter && (p.panelType === 'casement' || p.panelType === 'door');

/** Hinge side of a side-hung sash or door leaf, derived from its opening. */
export function hingeEdgeOf(panel: DesignPanel): HardwareEdge | null {
  switch (panel.openingDirection) {
    case 'casement_left':
      return 'left';
    case 'casement_right':
      return 'right';
    case 'top_hung':
      return 'top';
    case 'tilt_turn':
      return 'left'; // default turn hinge side
    default:
      return null;
  }
}

/** Handle side = opposite the hinge for hinged sashes; meeting stile for sliders. */
export function handleEdgeOf(panel: DesignPanel): HardwareEdge[] {
  const hinge = hingeEdgeOf(panel);
  if (hinge === 'left') return ['right'];
  if (hinge === 'right') return ['left'];
  if (hinge === 'top') return ['bottom'];
  if (panel.panelType === 'sliding') {
    if (panel.openingDirection === 'sliding_up' || panel.openingDirection === 'sliding_down') {
      return [panel.openingDirection === 'sliding_up' ? 'bottom' : 'top'];
    }
    return ['left', 'right']; // meeting stile side depends on layout; both legal
  }
  return [];
}

const HARDWARE_CATALOG: HardwareDef[] = [
  // --------------------------------------------------------------- window --
  {
    type: 'handle',
    label: 'Window Handle',
    category: 'window',
    rate: 320,
    quantity: 1,
    colors: ['White', 'Black', 'Silver'],
    rotatable: true,
    defaultPositionRatio: 0.5,
    allowedEdges: (p) => (OPERABLE_WINDOW(p) ? handleEdgeOf(p) : []),
    placementHint: 'Handles mount on the lock stile of an operable sash (opposite the hinge).',
  },
  {
    type: 'espag_handle',
    label: 'Espagnolette Handle',
    category: 'window',
    rate: 480,
    quantity: 1,
    colors: ['White', 'Black', 'Silver'],
    rotatable: true,
    defaultPositionRatio: 0.5,
    allowedEdges: (p) =>
      !p.isMeshShutter && p.panelType === 'casement' ? handleEdgeOf(p) : [],
    placementHint: 'Espag handles fit casement / top-hung sashes on the side opposite the hinge.',
  },
  {
    type: 'tilt_turn_handle',
    label: 'Tilt & Turn Handle',
    category: 'window',
    rate: 760,
    quantity: 1,
    colors: ['White', 'Black', 'Silver'],
    rotatable: true,
    defaultPositionRatio: 0.5,
    allowedEdges: (p) =>
      !p.isMeshShutter && p.openingDirection === 'tilt_turn' ? ['right'] : [],
    placementHint: 'Tilt & turn gearboxes only fit tilt-turn sashes (lock-stile side).',
  },
  {
    type: 'hinge',
    label: 'Window Hinge',
    category: 'window',
    rate: 140,
    quantity: 2,
    colors: ['Silver', 'White', 'Black'],
    rotatable: false,
    defaultPositionRatio: 0.15,
    allowedEdges: (p) => {
      if (p.isMeshShutter || p.panelType !== 'casement') return [];
      const hinge = hingeEdgeOf(p);
      return hinge && hinge !== 'top' ? [hinge] : [];
    },
    placementHint: 'Hinges mount on the hinge side of a side-hung casement (set the opening first).',
  },
  {
    type: 'friction_stay',
    label: 'Friction Stay',
    category: 'window',
    rate: 420,
    quantity: 2,
    colors: ['Silver'],
    rotatable: false,
    defaultPositionRatio: 0.5,
    allowedEdges: (p) =>
      !p.isMeshShutter && (p.openingDirection === 'top_hung' || p.panelType === 'casement')
        ? ['top']
        : [],
    placementHint: 'Friction stays fit the top edge of top-hung or casement sashes.',
  },
  {
    type: 'restrictor',
    label: 'Opening Restrictor',
    category: 'window',
    rate: 180,
    quantity: 1,
    colors: ['Silver', 'White'],
    rotatable: false,
    defaultPositionRatio: 0.5,
    allowedEdges: (p) =>
      !p.isMeshShutter && (p.panelType === 'casement' || p.openingDirection === 'top_hung')
        ? ['top', 'bottom']
        : [],
    placementHint: 'Restrictors fit the top or bottom rail of hinged sashes.',
  },
  {
    type: 'locking_point',
    label: 'Locking Point',
    category: 'window',
    rate: 95,
    quantity: 1,
    colors: ['Silver'],
    rotatable: false,
    defaultPositionRatio: 0.25,
    allowedEdges: (p) => (OPERABLE_WINDOW(p) ? handleEdgeOf(p) : []),
    placementHint: 'Locking points run along the lock stile (same edge as the handle).',
  },
  {
    type: 'security_striker',
    label: 'Security Striker',
    category: 'window',
    rate: 85,
    quantity: 1,
    colors: ['Silver'],
    rotatable: false,
    defaultPositionRatio: 0.75,
    allowedEdges: (p) => (OPERABLE_WINDOW(p) ? handleEdgeOf(p) : []),
    placementHint: 'Strikers sit on the frame side of the lock stile of an operable sash.',
  },
  // ----------------------------------------------------------------- door --
  {
    type: 'door_handle',
    label: 'Lever Door Handle',
    category: 'door',
    rate: 850,
    quantity: 1,
    colors: ['Silver', 'Black', 'White'],
    rotatable: true,
    defaultPositionRatio: 0.5,
    allowedEdges: (p) => (IS_DOOR(p) ? handleEdgeOf(p) : []),
    placementHint: 'Door handles mount on a door leaf, on the side opposite the hinges.',
  },
  {
    type: 'pull_handle',
    label: 'Pull Handle',
    category: 'door',
    rate: 1200,
    quantity: 1,
    colors: ['Silver', 'Black'],
    rotatable: false,
    defaultPositionRatio: 0.5,
    allowedEdges: (p) =>
      IS_DOOR(p) || (p.panelType === 'sliding' && !p.isMeshShutter)
        ? handleEdgeOf(p).length
          ? handleEdgeOf(p)
          : ['left', 'right']
        : [],
    placementHint: 'Pull handles fit door leaves and sliding patio sashes.',
  },
  {
    type: 'multipoint_lock',
    label: 'Multipoint Lock',
    category: 'door',
    rate: 1450,
    quantity: 1,
    colors: ['Silver'],
    rotatable: false,
    defaultPositionRatio: 0.5,
    allowedEdges: (p) => (IS_DOOR(p) && p.doorLeaf !== 'slave' ? handleEdgeOf(p) : []),
    placementHint: 'Multipoint locks fit the master door leaf, on the lock stile.',
  },
  {
    type: 'euro_cylinder',
    label: 'Euro Cylinder',
    category: 'door',
    rate: 520,
    quantity: 1,
    colors: ['Silver', 'Brass'],
    rotatable: false,
    defaultPositionRatio: 0.44,
    allowedEdges: (p) => (IS_DOOR(p) && p.doorLeaf !== 'slave' ? handleEdgeOf(p) : []),
    placementHint: 'Euro cylinders fit the master door leaf, just below the handle.',
  },
  {
    type: 'door_hinge',
    label: 'Door Hinge (3D Adjustable)',
    category: 'door',
    rate: 380,
    quantity: 3,
    colors: ['Silver', 'White', 'Black'],
    rotatable: false,
    defaultPositionRatio: 0.12,
    allowedEdges: (p) => {
      if (!IS_DOOR(p)) return [];
      const hinge = hingeEdgeOf(p);
      return hinge && hinge !== 'top' ? [hinge] : ['left'];
    },
    placementHint: 'Door hinges mount along the hinge stile of a door leaf.',
  },
  {
    type: 'door_closer',
    label: 'Door Closer',
    category: 'door',
    rate: 1650,
    quantity: 1,
    colors: ['Silver', 'Black'],
    rotatable: false,
    defaultPositionRatio: 0.5,
    allowedEdges: (p) => (IS_DOOR(p) ? ['top'] : []),
    placementHint: 'Door closers mount across the top rail of a door leaf.',
  },
  {
    type: 'flush_bolt',
    label: 'Flush / Shoot Bolt',
    category: 'door',
    rate: 220,
    quantity: 2,
    colors: ['Silver', 'White'],
    rotatable: false,
    defaultPositionRatio: 0.06,
    allowedEdges: (p) => (IS_DOOR(p) ? ['top', 'bottom'] : []),
    placementHint: 'Flush bolts secure the slave leaf into the frame at top and bottom.',
  },
  {
    type: 'door_stopper',
    label: 'Door Stopper',
    category: 'door',
    rate: 160,
    quantity: 1,
    colors: ['Silver', 'Black', 'White'],
    rotatable: false,
    defaultPositionRatio: 0.1,
    allowedEdges: (p) => (IS_DOOR(p) ? ['bottom'] : []),
    placementHint: 'Door stoppers fit the bottom rail of a door leaf.',
  },
  // ------------------------------------------------------------ accessory --
  {
    type: 'trickle_vent',
    label: 'Trickle Ventilator',
    category: 'accessory',
    rate: 340,
    quantity: 1,
    colors: ['White', 'Black'],
    rotatable: false,
    defaultPositionRatio: 0.5,
    allowedEdges: (p) => (!p.isMeshShutter ? ['top'] : []),
    placementHint: 'Trickle vents fit the top rail of any glazed panel.',
  },
  {
    type: 'drainage_cover',
    label: 'Drainage Cover',
    category: 'accessory',
    rate: 25,
    quantity: 2,
    colors: ['White', 'Black', 'Grey'],
    rotatable: false,
    defaultPositionRatio: 0.2,
    allowedEdges: (p) => (!p.isMeshShutter ? ['bottom'] : []),
    placementHint: 'Drainage covers clip over weep slots on the bottom rail.',
  },
];

const CATALOG_BY_TYPE = new Map(HARDWARE_CATALOG.map((d) => [d.type, d]));

export function getHardwareCatalog(): HardwareDef[] {
  return HARDWARE_CATALOG;
}

export function getHardwareDef(type: HardwareItemType): HardwareDef | undefined {
  return CATALOG_BY_TYPE.get(type);
}

/** Palette item ids are `hw_<type>`; returns the type or null. */
export function hardwareTypeFromItemId(itemId: string): HardwareItemType | null {
  if (!itemId.startsWith('hw_')) return null;
  const t = itemId.slice(3) as HardwareItemType;
  return CATALOG_BY_TYPE.has(t) ? t : null;
}

export function allowedEdgesFor(panel: DesignPanel, type: HardwareItemType): HardwareEdge[] {
  const def = CATALOG_BY_TYPE.get(type);
  if (!def) return [];
  return def.allowedEdges(panel);
}

/** All panels of the design that can legally accept this hardware type. */
export function hardwarePlacementTargets(
  design: ParametricWindowDesign,
  type: HardwareItemType
): { panelId: string; edges: HardwareEdge[] }[] {
  return (design.panels || [])
    .map((p) => ({ panelId: p.id, edges: allowedEdgesFor(p, type) }))
    .filter((t) => t.edges.length > 0);
}

let hwUid = 0;
function nextHwId(): string {
  hwUid += 1;
  return `hw-${Date.now().toString(36)}-${hwUid}`;
}

export type PlaceHardwareResult =
  | { ok: true; design: ParametricWindowDesign; itemId: string }
  | { ok: false; reason: string };

/**
 * Place a hardware item on a panel. Enforces compatibility + edge rules and
 * NEVER silently redirects to a different component: an invalid target returns
 * a reason instead (CAD PRD §5 drag-and-drop redirection rules).
 */
export function placeHardware(
  design: ParametricWindowDesign,
  type: HardwareItemType,
  panelId: string | null | undefined,
  edge?: HardwareEdge,
  positionRatio?: number
): PlaceHardwareResult {
  const def = CATALOG_BY_TYPE.get(type);
  if (!def) return { ok: false, reason: `Unknown hardware type "${type}".` };

  let panel = (design.panels || []).find((p) => p.id === panelId) || null;

  // No explicit target: allow a drop on the canvas only when exactly one
  // panel is compatible, so the association is still unambiguous.
  if (!panel) {
    const targets = hardwarePlacementTargets(design, type);
    if (targets.length === 1) {
      panel = design.panels.find((p) => p.id === targets[0].panelId) || null;
    } else if (targets.length === 0) {
      return { ok: false, reason: `No compatible component: ${def.placementHint}` };
    } else {
      return {
        ok: false,
        reason: `Drop "${def.label}" onto a specific sash — ${targets.length} panels can take it.`,
      };
    }
  }
  if (!panel) return { ok: false, reason: 'Target panel not found.' };

  const edges = def.allowedEdges(panel);
  if (edges.length === 0) {
    return {
      ok: false,
      reason: `"${def.label}" cannot mount on ${panel.name || panel.id} (${panel.panelType}). ${def.placementHint}`,
    };
  }
  const finalEdge = edge && edges.includes(edge) ? edge : edges[0];
  if (edge && !edges.includes(edge)) {
    return {
      ok: false,
      reason: `"${def.label}" cannot mount on the ${edge} edge of ${panel.name || panel.id}. Allowed: ${edges.join(', ')}.`,
    };
  }

  const items: HardwareItem[] = [];
  const baseRatio = clampRatio(positionRatio ?? def.defaultPositionRatio);
  const mk = (ratio: number): HardwareItem => ({
    id: nextHwId(),
    type,
    name: def.label,
    panelId: panel!.id,
    edge: finalEdge,
    positionRatio: clampRatio(ratio),
    color: def.colors[0],
    rotation: 0,
    rate: def.rate,
    quantity: 1,
  });

  // Hinges and flush bolts are physically paired along the edge.
  if (type === 'hinge' || type === 'door_hinge') {
    items.push(mk(0.12), mk(0.88));
    if (type === 'door_hinge') items.push(mk(0.5));
  } else if (type === 'flush_bolt') {
    items.push({ ...mk(0.06), edge: 'top' as HardwareEdge });
    items.push({ ...mk(0.06), edge: 'bottom' as HardwareEdge });
  } else if (type === 'friction_stay') {
    const stay = mk(baseRatio);
    stay.quantity = 2; // sold and fitted as a pair
    items.push(stay);
  } else {
    items.push(mk(baseRatio));
  }

  return {
    ok: true,
    design: { ...design, hardware: [...(design.hardware || []), ...items] },
    itemId: items[0].id,
  };
}

function clampRatio(r: number): number {
  return Math.max(0.02, Math.min(0.98, r));
}

export function updateHardwareItem(
  design: ParametricWindowDesign,
  itemId: string,
  patch: Partial<HardwareItem>
): ParametricWindowDesign {
  return {
    ...design,
    hardware: (design.hardware || []).map((h) =>
      h.id === itemId ? { ...h, ...patch, id: h.id, panelId: patch.panelId ?? h.panelId } : h
    ),
  };
}

export function removeHardwareItem(
  design: ParametricWindowDesign,
  itemId: string
): ParametricWindowDesign {
  return { ...design, hardware: (design.hardware || []).filter((h) => h.id !== itemId) };
}

export function duplicateHardwareItem(
  design: ParametricWindowDesign,
  itemId: string
): { design: ParametricWindowDesign; newId: string } | null {
  const src = (design.hardware || []).find((h) => h.id === itemId);
  if (!src) return null;
  const copy: HardwareItem = {
    ...src,
    id: nextHwId(),
    positionRatio: clampRatio(src.positionRatio + 0.12),
  };
  return { design: { ...design, hardware: [...(design.hardware || []), copy] }, newId: copy.id };
}

/** Nudge a hardware item along its mounting edge by a mm offset. */
export function nudgeHardwareItem(
  design: ParametricWindowDesign,
  itemId: string,
  deltaMm: number,
  edgeLengthMm: number
): ParametricWindowDesign {
  if (edgeLengthMm <= 0) return design;
  return {
    ...design,
    hardware: (design.hardware || []).map((h) =>
      h.id === itemId
        ? { ...h, positionRatio: clampRatio(h.positionRatio + deltaMm / edgeLengthMm) }
        : h
    ),
  };
}

/** Sum of manually-placed hardware (added on top of the automatic hardware sets). */
export function hardwareItemsCost(design: ParametricWindowDesign): number {
  return (design.hardware || []).reduce(
    (sum, h) => sum + (h.rate || 0) * Math.max(1, h.quantity || 1),
    0
  );
}

/** Rule sweep for placed hardware — feeds the design-wide validation panel. */
export function validateHardware(design: ParametricWindowDesign): DesignValidationIssue[] {
  const issues: DesignValidationIssue[] = [];
  const panels = design.panels || [];
  const byPanelHandleCount = new Map<string, number>();

  (design.hardware || []).forEach((h) => {
    const def = CATALOG_BY_TYPE.get(h.type);
    const panel = panels.find((p) => p.id === h.panelId);
    if (!panel) {
      issues.push({
        code: 'HARDWARE_ORPHANED',
        severity: 'error',
        message: `${h.name}: its parent panel no longer exists — delete or re-place it`,
        hardwareId: h.id,
      });
      return;
    }
    if (!def) return;
    const edges = def.allowedEdges(panel);
    if (edges.length === 0) {
      issues.push({
        code: 'HARDWARE_INCOMPATIBLE',
        severity: 'error',
        message: `${h.name} on ${panel.name || panel.id}: ${def.placementHint}`,
        panelId: panel.id,
        hardwareId: h.id,
      });
    } else if (!edges.includes(h.edge)) {
      issues.push({
        code: 'HARDWARE_INVALID_EDGE',
        severity: 'error',
        message: `${h.name} on ${panel.name || panel.id}: mounted on ${h.edge} edge; allowed ${edges.join('/')}`,
        panelId: panel.id,
        hardwareId: h.id,
      });
    }
    if (h.type === 'handle' || h.type === 'espag_handle' || h.type === 'tilt_turn_handle' || h.type === 'door_handle') {
      const n = (byPanelHandleCount.get(panel.id) || 0) + 1;
      byPanelHandleCount.set(panel.id, n);
      if (n === 2) {
        issues.push({
          code: 'HARDWARE_DUPLICATE',
          severity: 'warning',
          message: `${panel.name || panel.id}: more than one handle on the same sash`,
          panelId: panel.id,
        });
      }
    }
  });

  return issues;
}
