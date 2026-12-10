export type WindowComponentType =
  | 'frame'
  | 'sash'
  | 'glass'
  | 'mesh'
  | 'mullion'
  | 'transom'
  | 'panel'
  | 'hardware'
  | 'arch';

export type ProfileBrandName = 'VEKA' | 'REHAU' | 'KOMMERLING' | 'ALUPLAST' | 'Other';
export type GlassTypeName = 'Clear' | 'Toughened' | 'Laminated' | 'Frosted' | 'Tinted' | 'DGU / IGU';
export type MeshTypeName = 'Fiberglass' | 'Stainless Steel' | 'Pleated' | 'None';
export type HardwareTypeName = 'Standard Sliding Set' | 'Touch Lock' | 'Tandem Roller' | 'Espag Handle' | 'Friction Stay' | 'Cylinder Lock';
export type OpeningDirectionType =
  | 'fixed'
  | 'sliding_left'
  | 'sliding_right'
  | 'sliding_up'
  | 'sliding_down'
  | 'casement_left'
  | 'casement_right'
  | 'tilt_turn'
  | 'top_hung'
  | 'louver';

export type WindowTypeName =
  | 'Sliding Window'
  | 'Casement Window'
  | 'Combination Window'
  | 'Fixed Window'
  | 'Arch Window'
  | 'Vertical Sliding Window'
  | 'French Door'
  | 'Bay Window'
  | 'Corner Window';

// ---------------------------------------------------------------------------
// Semantic drag-and-drop hardware components (CAD PRD Feature E / F)
// Every hardware item is an intelligent component: it belongs to a panel,
// mounts on a specific sash edge and carries its own placement rules.
// ---------------------------------------------------------------------------
export type HardwareItemType =
  // Window hardware
  | 'handle'
  | 'espag_handle'
  | 'tilt_turn_handle'
  | 'hinge'
  | 'friction_stay'
  | 'restrictor'
  | 'locking_point'
  | 'security_striker'
  // Door hardware
  | 'door_handle'
  | 'pull_handle'
  | 'multipoint_lock'
  | 'euro_cylinder'
  | 'door_hinge'
  | 'door_closer'
  | 'flush_bolt'
  | 'door_stopper'
  // Accessories
  | 'trickle_vent'
  | 'drainage_cover';

export type HardwareEdge = 'left' | 'right' | 'top' | 'bottom';

export interface HardwareItem {
  id: string; // e.g. "hw-01"
  type: HardwareItemType;
  name: string; // display name, e.g. "Espag Handle"
  panelId: string; // parent sash/panel association (semantic, never free-floating)
  edge: HardwareEdge; // mounting edge on the parent panel
  // Position along the edge, 0..1 (vertical edges: 0 = bottom; horizontal edges: 0 = left)
  positionRatio: number;
  color: string; // 'White' | 'Black' | 'Silver'
  rotation?: 0 | 90 | 180 | 270;
  rate: number; // unit cost in ₹
  quantity: number; // e.g. hinge pairs ship as qty 2
}

export interface GlassComponentConfig {
  glassType: GlassTypeName;
  thickness: number; // in mm, e.g. 5, 6, 8, 10
  color: string; // 'Clear', 'Frosted', 'Bronze Tinted', etc.
  ratePerSqFt: number;
}

export interface SashComponentConfig {
  openingDirection: OpeningDirectionType;
  hasMesh: boolean;
  meshType?: MeshTypeName;
  meshRatePerSqFt?: number;
  glassConfig: GlassComponentConfig;
  hardwareType: HardwareTypeName;
  hardwareRate: number;
}

// Georgian decorative grid bars inside/over the glass (PRD Video 02 / 03 / 10 / 11 / 13)
export interface GeorgianBarConfig {
  enabled: boolean;
  profileWidthMm: 18 | 24 | 26;
  rows: number; // number of horizontal bars
  cols: number; // number of vertical bars
  color: string; // 'White' | 'Golden Oak' | 'Brass'
  type: 'internal_dgu' | 'surface_astragal';
}

// CNC glass cutouts for exhaust fans / AC ducts (PRD Video 12 / 13)
export interface GlassCutout {
  id: string;
  shape: 'circle' | 'rect';
  diameterMm?: number; // for circles
  widthMm?: number; // for rectangles
  heightMm?: number; // for rectangles
  // Center coordinates measured in mm from the glass pane's bottom-left corner
  xMm: number;
  yMm: number;
}

// Dual-color lamination foils (PRD Video 08 / 09)
export interface DualColorConfig {
  enabled: boolean;
  interior: string; // e.g. 'GOLDEN OAK'
  exterior: string; // e.g. 'ANTHRACITE GREY'
}

// Glass-to-glass 90° butt-glazed corner (PRD Video 07 / 08)
export interface CornerJointConfig {
  enabled: boolean;
  jointType: 'butt_glazed' | 'corner_post';
  // Width (mm) of the return wing that turns the 90° corner
  returnWidthMm: number;
  siliconeGapMm: number; // structural silicone joint, default 6
}

// Bay / bow window facet coupling (PRD Video 11 / 12)
export interface BayWindowConfig {
  enabled: boolean;
  layout: 'l_type_90' | 'u_type_135' | 'bow_5';
  facets: number; // 2 for L-type, 3 for U-type, 5 for bow
  angleDeg: number; // coupling angle: 90 or 135 (150 for bow approximations)
  projectionMm: number; // outward projection depth from the wall plane
}

export interface DesignPanel {
  id: string; // e.g. "panel-01"
  name: string; // e.g. "Left Panel (Fixed)"
  panelType: 'fixed' | 'sliding' | 'casement' | 'louver' | 'door';
  openingDirection: OpeningDirectionType;
  xRatio: number; // 0 to 1 (left proportion)
  widthRatio: number; // 0 to 1 (width proportion)
  yRatio?: number; // 0 to 1 (for horizontal splits)
  heightRatio?: number;
  sashId?: string;
  glassId: string;
  meshId?: string;
  hardwareId?: string;

  // Workflow extensions
  georgianGrid?: GeorgianBarConfig; // internal colonial grid bars
  cutouts?: GlassCutout[]; // CNC glass holes
  isMeshShutter?: boolean; // independent mesh shutter riding the 3rd track
  meshTransomRatio?: number; // horizontal stiffener position (0-1) on a mesh shutter
  trackIndex?: number; // 1-based sliding track assignment (1 = innermost)
  doorLeaf?: 'master' | 'slave'; // French door active/passive leaf
  midRailRatio?: number; // horizontal mid-rail position (0-1) on door leaves

  // Dimension locks (CAD PRD Feature B/G): a locked bay keeps its exact mm
  // size when a neighbouring division is dragged or resized.
  widthLocked?: boolean;
  heightLocked?: boolean;
}

export interface DesignMullion {
  id: string; // e.g. "mullion-01"
  positionRatio: number; // 0 to 1
  width: number; // mm, typically 60-84mm
}

export interface DesignTransom {
  id: string; // e.g. "transom-01"
  positionRatio: number; // 0 to 1
  height: number; // mm
}

export interface DesignComponentSummary {
  id: string;
  type: WindowComponentType;
  name: string;
  subtitle: string;
  rateDescription: string;
  cost: number;
}

export interface ParametricWindowDesign {
  id: string; // e.g. "W01"
  name: string; // e.g. "Living Room"
  projectId: string;
  windowType: WindowTypeName;
  width: number; // overall width in mm
  height: number; // overall height in mm
  quantity: number;
  unit: 'MM' | 'INCH';

  // Profile system
  profileBrand: ProfileBrandName;
  profileSystem: string; // e.g. "60 mm", "70 mm", "88 mm"
  profileSeries: string; // e.g. "Sliding Series", "Casement Series"
  seriesName?: string; // WindoorCraft series name e.g. "A_60", "B_88"
  profileColor: string; // e.g. "Clear", "Pure White", "Anthracite Grey", "Golden Oak"

  // Rates
  frameRatePerFt: number;
  sashRatePerFt: number;
  labourCostPerWindow: number;

  // Structural divisions
  panels: DesignPanel[];
  mullions: DesignMullion[];
  transoms: DesignTransom[];

  // Component configs
  glassConfigs: Record<string, GlassComponentConfig>;
  sashConfigs: Record<string, SashComponentConfig>;

  // Global defaults
  defaultGlass: GlassComponentConfig;
  defaultMesh: {
    type: MeshTypeName;
    ratePerSqFt: number;
  };
  defaultHardware: {
    type: HardwareTypeName;
    rate: number;
  };

  // Arch head configuration (Arch + Window combination)
  hasArch?: boolean;
  archType?: 'round' | 'gothic' | 'segmental';
  archHeight?: number; // mm rise of arch on top of window
  archSpringHeight?: number; // mm height where arch starts curving
  archSpokes?: number; // number of radial mullion spokes

  // Sliding system configuration
  trackCount?: number; // 1 (monorail), 2, 3
  isMonorail?: boolean; // 1 raised track + 1 direct frame glazing
  interlockMm?: number; // meeting-stile overlap allowance per sash pair (default 26)
  trackClearanceMm?: number; // top+bottom roller clearance deduction (default 45)

  // Workflow extensions
  dualColor?: DualColorConfig;
  cornerJoint?: CornerJointConfig;
  bayWindow?: BayWindowConfig;
  couplings?: number; // number of structural H-coupler joints (3mm expansion each)

  // Drag-and-drop hardware components placed on sashes/doors (CAD PRD Feature E/F)
  hardware?: HardwareItem[];

  // Drawing convention: elevation viewed from inside (default) or outside.
  // Flips hinge sides, opening arrows and hardware positions in the drawing.
  viewFrom?: 'inside' | 'outside';

  // Additional sections / custom hardware added manually by user
  customSections?: CustomSectionItem[];

  // Fabricator order specifications (WindoorCraft compatible)
  connector?: string;
  cornerJoiner?: string;
  reinforcement?: string;
  screenType?: string;
  hingeType?: string;
  finishType?: string;
  notes?: string;

  // Optional manual price overrides
  manualProfileCost?: number;
  manualGlassCost?: number;
  manualHardwareCost?: number;
  manualMeshCost?: number;
  manualLabourCost?: number;
}

export interface CustomSectionItem {
  id: string;
  name: string;
  category?: string;
  quantity: number;
  unitPrice: number;
}

export interface WindowPriceEstimate {
  profileCost: number;
  glassCost: number;
  hardwareCost: number;
  meshCost: number;
  labourCost: number;
  customSectionsCost?: number;
  georgianCost?: number;
  cutoutCost?: number;
  colorSurcharge?: number;
  totalCost: number;
  totalAreaSqFt: number;
  totalGlassAreaSqFt: number;
  totalProfileLengthFt: number;
  totalMeshAreaSqFt: number;
}

// ---------------------------------------------------------------------------
// Validation results surfaced by the calculation engine (PRD §5)
// ---------------------------------------------------------------------------
export interface DesignValidationIssue {
  code:
    | 'FRICTION_STAY_SASH_HEIGHT'
    | 'DGU_SPACER_TOO_THIN'
    | 'CUTOUT_EDGE_CLEARANCE'
    | 'PANEL_TOO_NARROW'
    | 'BALANCE_OVERLOAD'
    | 'HARDWARE_ORPHANED'
    | 'HARDWARE_INCOMPATIBLE'
    | 'HARDWARE_INVALID_EDGE'
    | 'HARDWARE_DUPLICATE';
  severity: 'error' | 'warning';
  message: string;
  panelId?: string;
  hardwareId?: string;
}
