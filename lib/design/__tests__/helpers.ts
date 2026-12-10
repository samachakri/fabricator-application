import { ParametricWindowDesign, DesignPanel } from '../types';

export function makePanel(
  overrides: Partial<DesignPanel> & { id: string }
): DesignPanel {
  return {
    name: overrides.id,
    panelType: 'fixed',
    openingDirection: 'fixed',
    xRatio: 0,
    widthRatio: 1,
    yRatio: 0,
    heightRatio: 1,
    glassId: `glass-${overrides.id}`,
    ...overrides,
  };
}

export function makeDesign(
  overrides: Partial<ParametricWindowDesign> = {}
): ParametricWindowDesign {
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
