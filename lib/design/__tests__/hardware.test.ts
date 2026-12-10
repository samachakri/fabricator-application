import { describe, it, expect } from 'vitest';
import {
  placeHardware,
  allowedEdgesFor,
  hardwarePlacementTargets,
  validateHardware,
  hardwareItemsCost,
  nudgeHardwareItem,
  hardwareTypeFromItemId,
  duplicateHardwareItem,
  removeHardwareItem,
} from '../hardware';
import { calculateWindowPrice, validateDesign } from '../calculations';
import { syncDividersFromPanels } from '../templates';
import { makeDesign, makePanel } from './helpers';
import type { HardwareItem } from '../types';

const casementLeft = () =>
  makePanel({
    id: 'p1',
    panelType: 'casement',
    openingDirection: 'casement_left',
    xRatio: 0,
    widthRatio: 1,
  });

const fixedPanel = () => makePanel({ id: 'pf', panelType: 'fixed' });

describe('Hardware compatibility rules', () => {
  it('a handle mounts opposite the hinge of a casement', () => {
    expect(allowedEdgesFor(casementLeft(), 'handle')).toEqual(['right']);
    expect(
      allowedEdgesFor(
        makePanel({ id: 'p2', panelType: 'casement', openingDirection: 'casement_right' }),
        'handle'
      )
    ).toEqual(['left']);
    expect(
      allowedEdgesFor(
        makePanel({ id: 'p3', panelType: 'casement', openingDirection: 'top_hung' }),
        'handle'
      )
    ).toEqual(['bottom']);
  });

  it('handles are rejected on fixed glass and mesh shutters', () => {
    expect(allowedEdgesFor(fixedPanel(), 'handle')).toEqual([]);
    expect(
      allowedEdgesFor(makePanel({ id: 'm1', panelType: 'sliding', isMeshShutter: true }), 'handle')
    ).toEqual([]);
  });

  it('door-only hardware is rejected on windows', () => {
    const slider = makePanel({ id: 's1', panelType: 'sliding', openingDirection: 'sliding_left' });
    expect(allowedEdgesFor(slider, 'euro_cylinder')).toEqual([]);
    expect(allowedEdgesFor(slider, 'multipoint_lock')).toEqual([]);
    const master = makePanel({
      id: 'd1',
      panelType: 'door',
      openingDirection: 'casement_right',
      doorLeaf: 'master',
    });
    expect(allowedEdgesFor(master, 'euro_cylinder')).toEqual(['left']);
  });

  it('cylinders and multipoint locks are refused on the slave leaf', () => {
    const slave = makePanel({
      id: 'd2',
      panelType: 'door',
      openingDirection: 'casement_left',
      doorLeaf: 'slave',
    });
    expect(allowedEdgesFor(slave, 'euro_cylinder')).toEqual([]);
    expect(allowedEdgesFor(slave, 'flush_bolt')).toEqual(['top', 'bottom']);
  });

  it('friction stays fit top-hung sashes on the top edge only', () => {
    const topHung = makePanel({ id: 't1', panelType: 'casement', openingDirection: 'top_hung' });
    expect(allowedEdgesFor(topHung, 'friction_stay')).toEqual(['top']);
    expect(allowedEdgesFor(fixedPanel(), 'friction_stay')).toEqual([]);
  });
});

describe('placeHardware', () => {
  it('places a handle on a compatible sash at mid-height', () => {
    const d = makeDesign({ panels: [casementLeft()] });
    const r = placeHardware(d, 'handle', 'p1');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const hw = r.design.hardware![0];
    expect(hw.panelId).toBe('p1');
    expect(hw.edge).toBe('right');
    expect(hw.positionRatio).toBe(0.5);
  });

  it('rejects a handle on fixed glass with a reason (no silent redirect)', () => {
    const d = makeDesign({ panels: [fixedPanel()] });
    const r = placeHardware(d, 'handle', 'pf');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toMatch(/cannot mount/i);
    expect(d.hardware).toBeUndefined(); // original design untouched
  });

  it('auto-targets when exactly one panel is compatible, refuses when ambiguous', () => {
    const single = makeDesign({ panels: [fixedPanel(), casementLeft()] });
    const r1 = placeHardware(single, 'handle', null);
    expect(r1.ok).toBe(true);
    if (r1.ok) expect(r1.design.hardware![0].panelId).toBe('p1');

    const double = makeDesign({
      panels: [
        casementLeft(),
        makePanel({ id: 'p2', panelType: 'casement', openingDirection: 'casement_right', xRatio: 0.5, widthRatio: 0.5 }),
      ],
    });
    const r2 = placeHardware(double, 'handle', null);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.reason).toMatch(/2 panels/);
  });

  it('rejects an explicit edge outside the allowed set', () => {
    const d = makeDesign({ panels: [casementLeft()] });
    const r = placeHardware(d, 'handle', 'p1', 'left');
    expect(r.ok).toBe(false);
  });

  it('window hinges are placed as a pair on the hinge side', () => {
    const d = makeDesign({ panels: [casementLeft()] });
    const r = placeHardware(d, 'hinge', 'p1');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const hinges = r.design.hardware!;
    expect(hinges.length).toBe(2);
    expect(hinges.every((h) => h.edge === 'left')).toBe(true);
    expect(hinges.map((h) => h.positionRatio).sort()).toEqual([0.12, 0.88]);
  });

  it('flush bolts land on top AND bottom of the slave leaf', () => {
    const d = makeDesign({
      panels: [
        makePanel({ id: 'd2', panelType: 'door', openingDirection: 'casement_left', doorLeaf: 'slave' }),
      ],
    });
    const r = placeHardware(d, 'flush_bolt', 'd2');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.design.hardware!.map((h) => h.edge).sort()).toEqual(['bottom', 'top']);
  });

  it('maps palette item ids to hardware types', () => {
    expect(hardwareTypeFromItemId('hw_handle')).toBe('handle');
    expect(hardwareTypeFromItemId('hw_euro_cylinder')).toBe('euro_cylinder');
    expect(hardwareTypeFromItemId('shape_rect_2')).toBeNull();
    expect(hardwareTypeFromItemId('hw_not_real')).toBeNull();
  });

  it('lists every compatible target', () => {
    const d = makeDesign({
      panels: [fixedPanel(), casementLeft()],
    });
    expect(hardwarePlacementTargets(d, 'handle')).toEqual([{ panelId: 'p1', edges: ['right'] }]);
    expect(hardwarePlacementTargets(d, 'trickle_vent').length).toBe(2);
  });
});

describe('Hardware validation, pricing and lifecycle', () => {
  const designWithHandle = () => {
    const d = makeDesign({ panels: [casementLeft()] });
    const r = placeHardware(d, 'handle', 'p1');
    if (!r.ok) throw new Error('placement failed');
    return r.design;
  };

  it('orphaned hardware is flagged and pruned by syncDividersFromPanels', () => {
    const d = designWithHandle();
    const orphaned = { ...d, panels: [] };
    const issues = validateHardware(orphaned);
    expect(issues.some((i) => i.code === 'HARDWARE_ORPHANED')).toBe(true);
    const synced = syncDividersFromPanels(orphaned);
    expect(synced.hardware).toEqual([]);
  });

  it('wrong edge and incompatible panel are flagged through validateDesign', () => {
    const d = designWithHandle();
    const wrongEdge = {
      ...d,
      hardware: d.hardware!.map((h) => ({ ...h, edge: 'left' as const })),
    };
    expect(validateDesign(wrongEdge).some((i) => i.code === 'HARDWARE_INVALID_EDGE')).toBe(true);

    const nowFixed = {
      ...d,
      panels: d.panels.map((p) => ({ ...p, panelType: 'fixed' as const, openingDirection: 'fixed' as const })),
    };
    expect(validateDesign(nowFixed).some((i) => i.code === 'HARDWARE_INCOMPATIBLE')).toBe(true);
  });

  it('two handles on one sash raises a duplicate warning', () => {
    const d = designWithHandle();
    const dup = duplicateHardwareItem(d, d.hardware![0].id)!;
    const issues = validateHardware(dup.design);
    expect(issues.some((i) => i.code === 'HARDWARE_DUPLICATE')).toBe(true);
  });

  it('placed hardware feeds the price estimate', () => {
    const base = makeDesign({ panels: [casementLeft()] });
    const withHw = designWithHandle();
    expect(hardwareItemsCost(withHw)).toBe(320);
    const delta =
      calculateWindowPrice(withHw).hardwareCost - calculateWindowPrice(base).hardwareCost;
    expect(delta).toBe(320);
  });

  it('nudge moves by exact mm along the edge and clamps at the ends', () => {
    const d = designWithHandle();
    const id = d.hardware![0].id;
    const edgeLen = 1380; // full-height casement inside a 1500mm frame
    const up = nudgeHardwareItem(d, id, 138, edgeLen);
    expect(up.hardware![0].positionRatio).toBeCloseTo(0.6, 10);
    const slammed = nudgeHardwareItem(d, id, 99999, edgeLen);
    expect(slammed.hardware![0].positionRatio).toBe(0.98);
  });

  it('remove deletes exactly one item', () => {
    const d = designWithHandle();
    const removed = removeHardwareItem(d, d.hardware![0].id);
    expect(removed.hardware).toEqual([]);
  });
});
