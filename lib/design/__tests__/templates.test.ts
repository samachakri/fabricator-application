import { describe, it, expect } from 'vitest';
import {
  resizeColumn,
  resizeRow,
  distributeColumnsEqually,
  distributeRowsEqually,
  mirrorDesignForView,
} from '../templates';
import { FRAME_DEDUCTION_MM } from '../calculations';
import { makeDesign, makePanel } from './helpers';
import type { HardwareItem } from '../types';

const innerW = 1800 - FRAME_DEDUCTION_MM; // 1680
const innerH = 1500 - FRAME_DEDUCTION_MM; // 1380

const threeCols = (locked?: 'p3') =>
  makeDesign({
    panels: [
      makePanel({ id: 'p1', xRatio: 0, widthRatio: 1 / 3 }),
      makePanel({
        id: 'p2',
        panelType: 'sliding',
        openingDirection: 'sliding_left',
        xRatio: 1 / 3,
        widthRatio: 1 / 3,
      }),
      makePanel({
        id: 'p3',
        xRatio: 2 / 3,
        widthRatio: 1 / 3,
        widthLocked: locked === 'p3',
      }),
    ],
  });

describe('Dimension locks in column/row resizing', () => {
  it('without locks, all other columns absorb the change proportionally', () => {
    const d = threeCols();
    const next = resizeColumn(d, 0, 1 / 3, 700, innerW);
    const widths = next.panels.map((p) => Math.round(innerW * p.widthRatio));
    expect(widths[0]).toBe(700);
    expect(widths[1]).toBe(widths[2]); // equal share of the remainder
    expect(widths[0] + widths[1] + widths[2]).toBe(innerW);
  });

  it('a locked column keeps its exact mm when a neighbour is resized', () => {
    const d = threeCols('p3');
    const lockedBefore = Math.round(innerW * d.panels[2].widthRatio); // 560
    const next = resizeColumn(d, 0, 1 / 3, 700, innerW);
    const widths = next.panels.map((p) => Math.round(innerW * p.widthRatio));
    expect(widths[0]).toBe(700);
    expect(widths[2]).toBe(lockedBefore); // untouched
    expect(widths[1]).toBe(innerW - 700 - lockedBefore); // absorbs everything
    const sum = next.panels.reduce((s, p) => s + p.widthRatio, 0);
    expect(sum).toBeCloseTo(1, 10);
  });

  it('refuses a resize that would crush the unlocked remainder', () => {
    const d = makeDesign({
      panels: [
        makePanel({ id: 'a', xRatio: 0, widthRatio: 0.5 }),
        makePanel({ id: 'b', xRatio: 0.5, widthRatio: 0.5, widthLocked: true }),
      ],
    });
    // target 0.9 of inner width + locked 0.5 > 1 -> impossible
    const next = resizeColumn(d, 0, 0.5, innerW * 0.9, innerW);
    expect(next).toBe(d);
  });

  it('resizeRow honours height locks', () => {
    const d = makeDesign({
      panels: [
        makePanel({ id: 'top', yRatio: 0, heightRatio: 0.4 }),
        makePanel({ id: 'mid', yRatio: 0.4, heightRatio: 0.3, heightLocked: true }),
        makePanel({ id: 'bot', yRatio: 0.7, heightRatio: 0.3 }),
      ],
    });
    const lockedBefore = Math.round(innerH * 0.3);
    const next = resizeRow(d, 0, 0.4, 700, innerH);
    const heights = next.panels.map((p) => Math.round(innerH * (p.heightRatio || 0)));
    expect(heights[0]).toBe(700);
    expect(heights[1]).toBe(lockedBefore);
    expect(heights[0] + heights[1] + heights[2]).toBe(innerH);
  });
});

describe('Equal distribution', () => {
  it('distributeColumnsEqually evens out uneven columns', () => {
    const d = makeDesign({
      panels: [
        makePanel({ id: 'a', xRatio: 0, widthRatio: 0.2 }),
        makePanel({ id: 'b', xRatio: 0.2, widthRatio: 0.5 }),
        makePanel({ id: 'c', xRatio: 0.7, widthRatio: 0.3 }),
      ],
    });
    const next = distributeColumnsEqually(d);
    next.panels.forEach((p) => expect(p.widthRatio).toBeCloseTo(1 / 3, 6));
    const sum = next.panels.reduce((s, p) => s + p.widthRatio, 0);
    expect(sum).toBeCloseTo(1, 6);
  });

  it('distributeRowsEqually evens out a 2-row stack and is a no-op for one row', () => {
    const stacked = makeDesign({
      panels: [
        makePanel({ id: 'top', yRatio: 0, heightRatio: 0.72 }),
        makePanel({ id: 'bot', yRatio: 0.72, heightRatio: 0.28 }),
      ],
    });
    const next = distributeRowsEqually(stacked);
    next.panels.forEach((p) => expect(p.heightRatio).toBeCloseTo(0.5, 6));

    const single = makeDesign({ panels: [makePanel({ id: 'solo' })] });
    expect(distributeColumnsEqually(single)).toBe(single);
  });
});

describe('Inside/outside view mirroring', () => {
  const base = () => {
    const hw: HardwareItem = {
      id: 'hw-1',
      type: 'handle',
      name: 'Window Handle',
      panelId: 'p2',
      edge: 'right',
      positionRatio: 0.5,
      color: 'White',
      rate: 320,
      quantity: 1,
    };
    return makeDesign({
      panels: [
        makePanel({ id: 'p1', xRatio: 0, widthRatio: 0.4 }),
        makePanel({
          id: 'p2',
          panelType: 'casement',
          openingDirection: 'casement_left',
          xRatio: 0.4,
          widthRatio: 0.6,
        }),
      ],
      mullions: [{ id: 'mullion-01', positionRatio: 0.4, width: 60 }],
      hardware: [hw],
    });
  };

  it('mirrors geometry, swaps hinge sides and hardware edges, keeps ids', () => {
    const m = mirrorDesignForView(base());
    const p1 = m.panels.find((p) => p.id === 'p1')!;
    const p2 = m.panels.find((p) => p.id === 'p2')!;
    expect(p1.xRatio).toBeCloseTo(0.6, 6); // was [0, 0.4] -> [0.6, 1]
    expect(p2.xRatio).toBeCloseTo(0, 6);
    expect(p2.openingDirection).toBe('casement_right');
    expect(m.mullions[0].positionRatio).toBeCloseTo(0.6, 6);
    expect(m.hardware![0].edge).toBe('left');
    expect(m.hardware![0].id).toBe('hw-1');
  });

  it('horizontal-edge hardware flips its position ratio', () => {
    const d = base();
    d.hardware = [{ ...d.hardware![0], edge: 'top', positionRatio: 0.2 }];
    const m = mirrorDesignForView(d);
    expect(m.hardware![0].positionRatio).toBeCloseTo(0.8, 6);
    expect(m.hardware![0].edge).toBe('top');
  });

  it('mirroring twice restores the original drawing', () => {
    const d = base();
    const twice = mirrorDesignForView(mirrorDesignForView(d));
    d.panels.forEach((p, i) => {
      expect(twice.panels[i].xRatio).toBeCloseTo(p.xRatio, 4);
      expect(twice.panels[i].openingDirection).toBe(p.openingDirection);
    });
    expect(twice.hardware![0].edge).toBe('right');
  });
});
