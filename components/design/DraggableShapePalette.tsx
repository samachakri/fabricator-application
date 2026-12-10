'use client';

import React, { useState } from 'react';
import {
  ChevronLeft,
  MousePointer2,
  Settings,
  MoreHorizontal
} from 'lucide-react';

export type DraggableItemType = 'shape' | 'filling' | 'hardware' | 'mullion' | 'transom';

export interface PaletteItem {
  id: string;
  type: DraggableItemType;
  label: string;
  icon?: React.ReactNode;
}

interface DraggableShapePaletteProps {
  onSelectItem: (item: PaletteItem) => void;
  onOpenQuote?: () => void;
  onOpen3D?: () => void;
  /** Fires with the item id on drag start and null on drag end, so the canvas
   *  can light up valid (green) and invalid (red) drop zones live. */
  onDragItem?: (itemId: string | null) => void;
}

// ---------------------------------------------------------------------------
// Tier-1 Category Icons
// ---------------------------------------------------------------------------
const CatIconShapes = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.5" fill="none">
    <rect x="4" y="4" width="16" height="16" />
  </svg>
);

const CatIconCasement = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.5" fill="none">
    <rect x="3" y="3" width="8" height="18" />
    <rect x="13" y="3" width="8" height="18" />
    <path d="M11 12h2" />
  </svg>
);

const CatIconSliding = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.5" fill="none">
    <rect x="3" y="4" width="18" height="16" />
    <line x1="12" y1="4" x2="12" y2="20" />
    <line x1="14" y1="10" x2="16" y2="10" />
    <line x1="8" y1="14" x2="10" y2="14" />
  </svg>
);

const CatIconSlideFold = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.5" fill="none">
    <rect x="2" y="4" width="6" height="16" />
    <rect x="9" y="4" width="6" height="16" />
    <rect x="16" y="4" width="6" height="16" />
    <path d="M5 12l2-2 2 2" />
  </svg>
);

const CatIconGrid = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.5" fill="none">
    <rect x="3" y="3" width="18" height="18" />
    <line x1="9" y1="3" x2="9" y2="21" />
    <line x1="15" y1="3" x2="15" y2="21" />
    <line x1="3" y1="9" x2="21" y2="9" />
    <line x1="3" y1="15" x2="21" y2="15" />
  </svg>
);

const CatIconBay = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.5" fill="none">
    <path d="M4 18L8 6h8l4 12z" />
    <line x1="8" y1="6" x2="8" y2="18" />
    <line x1="16" y1="6" x2="16" y2="18" />
  </svg>
);

const CatIconArch = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.5" fill="none">
    <path d="M4 20V12a8 8 0 0 1 16 0v8" />
    <line x1="4" y1="20" x2="20" y2="20" />
  </svg>
);

const CatIconCircle = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.5" fill="none">
    <circle cx="12" cy="12" r="9" />
  </svg>
);

const CatIconSpecialty = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.5" fill="none">
    <polygon points="12 2 22 8 22 18 12 24 2 18 2 8 12 2" />
  </svg>
);

const CatIconFillings = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.5" fill="none">
    <rect x="3" y="3" width="18" height="18" />
    <line x1="3" y1="21" x2="21" y2="3" />
    <line x1="3" y1="15" x2="15" y2="3" />
    <line x1="9" y1="21" x2="21" y2="9" />
  </svg>
);

// ---------------------------------------------------------------------------
// Tier-2 Technical Elevation Glyphs
// ---------------------------------------------------------------------------
const G = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 28 28" className="w-full h-full stroke-current fill-none stroke-[1.3]">
    {children}
  </svg>
);

const IconRect = () => <G><rect x="4" y="4" width="20" height="20" /></G>;

const IconRect2 = () => (
  <G>
    <rect x="3" y="4" width="22" height="20" />
    <line x1="14" y1="4" x2="14" y2="24" />
  </G>
);

const IconRect3 = () => (
  <G>
    <rect x="2" y="4" width="24" height="20" />
    <line x1="10" y1="4" x2="10" y2="24" />
    <line x1="18" y1="4" x2="18" y2="24" />
  </G>
);

const IconGrid4 = () => (
  <G>
    <rect x="4" y="4" width="20" height="20" />
    <line x1="14" y1="4" x2="14" y2="24" />
    <line x1="4" y1="14" x2="24" y2="14" />
  </G>
);

const IconArch = () => <G><path d="M4 24V14a10 10 0 0 1 20 0v10z" /></G>;

const IconGothic = () => <G><path d="M14 3C9 8 5 12 5 24h18C23 12 19 8 14 3z" /></G>;

const IconCircleShape = () => <G><circle cx="14" cy="14" r="10" /></G>;

// Monorail: left half direct-glazed (plain), right half operable sash (inner box)
const IconMonorail = () => (
  <G>
    <rect x="2" y="4" width="24" height="20" />
    <line x1="14" y1="4" x2="14" y2="24" />
    <rect x="15.5" y="6" width="9" height="16" />
    <path d="M18 14h4m0 0l-1.6-1.6M22 14l-1.6 1.6" strokeWidth="1" />
  </G>
);

// 2-Track: two sashes, both with inner boxes + arrows
const Icon2Track = () => (
  <G>
    <rect x="2" y="4" width="24" height="20" />
    <rect x="3.5" y="6" width="9.5" height="16" />
    <rect x="15" y="6" width="9.5" height="16" />
    <path d="M6 14h3.5M9.5 14l-1.4-1.4M9.5 14l-1.4 1.4" strokeWidth="1" />
    <path d="M22 14h-3.5m0 0l1.4-1.4m-1.4 1.4l1.4 1.4" strokeWidth="1" />
  </G>
);

// 3-Track + Mesh: left panel cross-hatched
const Icon3TrackMesh = () => (
  <G>
    <rect x="2" y="4" width="24" height="20" />
    <line x1="14" y1="4" x2="14" y2="24" />
    <path d="M4 22L12 6M4 17L10 6M4 12L7 6M8 22L12 14" strokeWidth="0.8" />
    <path d="M12 22L4 6M12 17L6 6M12 12L9 6" strokeWidth="0.8" />
    <rect x="15.5" y="6" width="9" height="16" />
  </G>
);

// Sliding + Fixed combination: upper sliding pair, bottom fixed
const IconSlidingFixed = () => (
  <G>
    <rect x="2" y="3" width="24" height="22" />
    <line x1="2" y1="18" x2="26" y2="18" />
    <line x1="14" y1="3" x2="14" y2="18" />
    <path d="M6 10h3M9 10l-1.2-1.2M9 10l-1.2 1.2" strokeWidth="0.9" />
    <path d="M22 10h-3m0 0l1.2-1.2m-1.2 1.2l1.2 1.2" strokeWidth="0.9" />
  </G>
);

// Vertical sliding hung sash
const IconVerticalSliding = () => (
  <G>
    <rect x="5" y="2" width="18" height="24" />
    <line x1="5" y1="14" x2="23" y2="14" />
    <path d="M14 5v4m0 0l-1.4-1.4M14 9l1.4-1.4" strokeWidth="1" />
    <path d="M14 23v-4m0 0l-1.4 1.4m1.4-1.4l1.4 1.4" strokeWidth="1" />
  </G>
);

// 4-panel OXXO
const IconOXXO = () => (
  <G>
    <rect x="1" y="5" width="26" height="18" />
    <line x1="7.5" y1="5" x2="7.5" y2="23" />
    <line x1="14" y1="5" x2="14" y2="23" />
    <line x1="20.5" y1="5" x2="20.5" y2="23" />
    <path d="M12.5 14h-3.5m0 0l1.3-1.3M9 14l1.3 1.3" strokeWidth="0.9" />
    <path d="M15.5 14h3.5m0 0l-1.3-1.3m1.3 1.3l-1.3 1.3" strokeWidth="0.9" />
  </G>
);

// Casement single (hinged left)
const IconCasementL = () => (
  <G>
    <rect x="4" y="3" width="20" height="22" />
    <path d="M6 5l16 9L6 23" strokeDasharray="2.5 1.5" strokeWidth="1" />
  </G>
);

const IconCasementR = () => (
  <G>
    <rect x="4" y="3" width="20" height="22" />
    <path d="M22 5L6 14l16 9" strokeDasharray="2.5 1.5" strokeWidth="1" />
  </G>
);

const IconCasementDouble = () => (
  <G>
    <rect x="2" y="4" width="11" height="20" />
    <rect x="15" y="4" width="11" height="20" />
    <path d="M3.5 6l8 8-8 8" strokeDasharray="2 1.5" strokeWidth="0.8" />
    <path d="M24.5 6l-8 8 8 8" strokeDasharray="2 1.5" strokeWidth="0.8" />
  </G>
);

// Top hung: dashed V from top corners to bottom-center
const IconTopHung = () => (
  <G>
    <rect x="4" y="4" width="20" height="20" />
    <path d="M6 6l8 16L22 6" strokeDasharray="2.5 1.5" strokeWidth="1" />
  </G>
);

const IconTiltTurn = () => (
  <G>
    <rect x="4" y="4" width="20" height="20" />
    <path d="M6 22l8-16 8 16" strokeDasharray="2 1.5" strokeWidth="0.9" />
    <path d="M6 6l16 8-16 8" strokeDasharray="1.5 1.5" strokeWidth="0.7" />
  </G>
);

const IconCasementArchDouble = () => (
  <G>
    <path d="M2 14v10h24V14A12 12 0 0 0 2 14z" />
    <line x1="14" y1="4" x2="14" y2="24" />
    <line x1="2" y1="14" x2="26" y2="14" />
  </G>
);

// French door: double leaves + mid rails + floor line
const IconFrenchDoor = () => (
  <G>
    <rect x="4" y="2" width="20" height="24" />
    <line x1="14" y1="2" x2="14" y2="26" />
    <line x1="4" y1="16" x2="24" y2="16" />
    <circle cx="12" cy="14" r="0.8" fill="currentColor" />
    <circle cx="16" cy="14" r="0.8" fill="currentColor" />
  </G>
);

const IconFrenchGeorgian = () => (
  <G>
    <rect x="4" y="2" width="20" height="24" />
    <line x1="14" y1="2" x2="14" y2="26" />
    <line x1="4" y1="16" x2="24" y2="16" />
    <line x1="9" y1="2" x2="9" y2="16" strokeWidth="0.7" />
    <line x1="19" y1="2" x2="19" y2="16" strokeWidth="0.7" />
    <line x1="4" y1="9" x2="24" y2="9" strokeWidth="0.7" />
  </G>
);

// Georgian grids
const IconGeorgian2x3 = () => (
  <G>
    <rect x="4" y="4" width="20" height="20" />
    <line x1="10.5" y1="4" x2="10.5" y2="24" strokeWidth="0.8" />
    <line x1="17.5" y1="4" x2="17.5" y2="24" strokeWidth="0.8" />
    <line x1="4" y1="14" x2="24" y2="14" strokeWidth="0.8" />
  </G>
);

const IconGeorgian2x2 = () => (
  <G>
    <rect x="4" y="4" width="20" height="20" />
    <line x1="14" y1="4" x2="14" y2="24" strokeWidth="0.8" />
    <line x1="4" y1="14" x2="24" y2="14" strokeWidth="0.8" />
  </G>
);

const IconGeorgian3x3 = () => (
  <G>
    <rect x="4" y="4" width="20" height="20" />
    <line x1="10.5" y1="4" x2="10.5" y2="24" strokeWidth="0.7" />
    <line x1="17.5" y1="4" x2="17.5" y2="24" strokeWidth="0.7" />
    <line x1="4" y1="10.5" x2="24" y2="10.5" strokeWidth="0.7" />
    <line x1="4" y1="17.5" x2="24" y2="17.5" strokeWidth="0.7" />
  </G>
);

// Bay windows (plan view)
const IconBayL = () => (
  <G>
    <path d="M4 24V10h14l6 6v8" />
    <line x1="18" y1="10" x2="18" y2="24" strokeWidth="0.8" />
  </G>
);

const IconBayU = () => (
  <G>
    <path d="M3 24l5-14h12l5 14" />
    <line x1="8" y1="10" x2="8" y2="24" strokeWidth="0.8" />
    <line x1="20" y1="10" x2="20" y2="24" strokeWidth="0.8" />
  </G>
);

const IconBow = () => (
  <G>
    <path d="M2 24l3-9 4-5h10l4 5 3 9" />
    <line x1="5" y1="15" x2="5" y2="24" strokeWidth="0.6" />
    <line x1="9" y1="10" x2="9" y2="24" strokeWidth="0.6" />
    <line x1="19" y1="10" x2="19" y2="24" strokeWidth="0.6" />
    <line x1="23" y1="15" x2="23" y2="24" strokeWidth="0.6" />
  </G>
);

// Corner windows
const IconCornerButt = () => (
  <G>
    <path d="M3 24V6h11v6l8 4v8z" />
    <line x1="14" y1="6" x2="14" y2="24" strokeDasharray="2 1.5" strokeWidth="0.9" />
  </G>
);

const IconCornerPost = () => (
  <G>
    <rect x="3" y="6" width="11" height="18" />
    <rect x="16" y="12" width="9" height="12" />
    <line x1="14" y1="6" x2="16" y2="12" strokeWidth="1.6" />
  </G>
);

// Fillings
const IconFillMesh = () => (
  <G>
    <rect x="4" y="4" width="20" height="20" />
    <line x1="4" y1="24" x2="24" y2="4" strokeWidth="0.7" />
    <line x1="4" y1="14" x2="14" y2="4" strokeWidth="0.7" />
    <line x1="14" y1="24" x2="24" y2="14" strokeWidth="0.7" />
    <line x1="4" y1="4" x2="24" y2="24" strokeWidth="0.7" />
    <line x1="4" y1="14" x2="14" y2="24" strokeWidth="0.7" />
    <line x1="14" y1="4" x2="24" y2="14" strokeWidth="0.7" />
  </G>
);

const IconFrosted = () => (
  <G>
    <rect x="4" y="4" width="20" height="20" />
    <circle cx="9" cy="10" r="0.7" fill="currentColor" />
    <circle cx="15" cy="8" r="0.7" fill="currentColor" />
    <circle cx="20" cy="12" r="0.7" fill="currentColor" />
    <circle cx="11" cy="16" r="0.7" fill="currentColor" />
    <circle cx="18" cy="19" r="0.7" fill="currentColor" />
    <circle cx="8" cy="21" r="0.7" fill="currentColor" />
  </G>
);

const IconGlassHole = () => (
  <G>
    <rect x="4" y="4" width="20" height="20" />
    <circle cx="18" cy="10" r="4" />
    <line x1="18" y1="7.5" x2="18" y2="12.5" strokeWidth="0.6" />
    <line x1="15.5" y1="10" x2="20.5" y2="10" strokeWidth="0.6" />
  </G>
);

const IconGlassHoleRect = () => (
  <G>
    <rect x="4" y="4" width="20" height="20" />
    <rect x="14" y="7" width="7" height="5" strokeDasharray="1.5 1" />
  </G>
);

// Sash operation glyphs
const IconOpFixed = () => (
  <G>
    <rect x="4" y="4" width="20" height="20" />
    <text x="14" y="18" textAnchor="middle" fontSize="9" fill="currentColor" stroke="none" fontWeight="bold">F</text>
  </G>
);

const IconOpSlideL = () => (
  <G>
    <rect x="4" y="4" width="20" height="20" />
    <path d="M19 14h-9m0 0l3-3m-3 3l3 3" strokeWidth="1.2" />
  </G>
);

const IconOpSlideR = () => (
  <G>
    <rect x="4" y="4" width="20" height="20" />
    <path d="M9 14h9m0 0l-3-3m3 3l-3 3" strokeWidth="1.2" />
  </G>
);

const IconLouver = () => (
  <G>
    <rect x="4" y="4" width="20" height="20" />
    <line x1="6" y1="9" x2="22" y2="9" />
    <line x1="6" y1="13" x2="22" y2="13" />
    <line x1="6" y1="17" x2="22" y2="17" />
    <line x1="6" y1="21" x2="22" y2="21" />
  </G>
);

// ---------------------------------------------------------------------------
// Hardware glyphs (CAD PRD Feature E)
// ---------------------------------------------------------------------------
const IconHwHandle = () => (
  <G>
    <rect x="11" y="4" width="6" height="9" rx="2" />
    <rect x="12.5" y="13" width="3" height="11" rx="1.5" />
  </G>
);

const IconHwEspag = () => (
  <G>
    <rect x="12" y="3" width="4" height="22" rx="1.5" />
    <circle cx="14" cy="8" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="14" cy="14" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="14" cy="20" r="1.2" fill="currentColor" stroke="none" />
  </G>
);

const IconHwTiltTurn = () => (
  <G>
    <rect x="11" y="10" width="6" height="8" rx="2" />
    <path d="M14 10V4m0 14v6" />
    <path d="M14 4l-2 2m2-2l2 2" strokeWidth="1" />
  </G>
);

const IconHwHinge = () => (
  <G>
    <rect x="8" y="4" width="5" height="20" rx="1" />
    <rect x="15" y="4" width="5" height="20" rx="1" />
    <line x1="14" y1="3" x2="14" y2="25" strokeWidth="1.8" />
  </G>
);

const IconHwFrictionStay = () => (
  <G>
    <line x1="3" y1="8" x2="25" y2="8" strokeWidth="1.8" />
    <path d="M5 8l10 12h8" />
    <circle cx="15" cy="20" r="1.3" fill="currentColor" stroke="none" />
  </G>
);

const IconHwRestrictor = () => (
  <G>
    <path d="M5 20h8l6-12h4" />
    <circle cx="13" cy="20" r="1.5" />
  </G>
);

const IconHwLockPoint = () => (
  <G>
    <rect x="9" y="12" width="10" height="9" rx="1.5" />
    <path d="M11 12V9a3 3 0 0 1 6 0v3" />
  </G>
);

const IconHwStriker = () => (
  <G>
    <rect x="10" y="5" width="8" height="18" rx="2" />
    <ellipse cx="14" cy="14" rx="2" ry="3.5" />
  </G>
);

const IconHwDoorHandle = () => (
  <G>
    <rect x="9" y="6" width="4" height="16" rx="1.5" />
    <circle cx="11" cy="11" r="1.1" fill="currentColor" stroke="none" />
    <path d="M11 15h9" strokeWidth="2.2" strokeLinecap="round" />
  </G>
);

const IconHwPullHandle = () => (
  <G>
    <path d="M12 5h4v18h-4" />
    <line x1="16" y1="8" x2="16" y2="20" strokeWidth="2.4" />
  </G>
);

const IconHwMultipoint = () => (
  <G>
    <rect x="12" y="3" width="4" height="22" rx="1" />
    <rect x="10" y="7" width="8" height="4" rx="1" />
    <rect x="10" y="17" width="8" height="4" rx="1" />
  </G>
);

const IconHwCylinder = () => (
  <G>
    <circle cx="14" cy="10" r="4.5" />
    <path d="M11.5 13.5L10 22h8l-1.5-8.5" />
    <line x1="14" y1="8" x2="14" y2="12" strokeWidth="1.6" />
  </G>
);

const IconHwDoorHinge = () => (
  <G>
    <rect x="7" y="4" width="6" height="20" rx="1" />
    <rect x="15" y="4" width="6" height="20" rx="1" />
    <circle cx="10" cy="8" r="0.8" fill="currentColor" stroke="none" />
    <circle cx="18" cy="8" r="0.8" fill="currentColor" stroke="none" />
    <circle cx="10" cy="20" r="0.8" fill="currentColor" stroke="none" />
    <circle cx="18" cy="20" r="0.8" fill="currentColor" stroke="none" />
  </G>
);

const IconHwCloser = () => (
  <G>
    <rect x="4" y="7" width="13" height="6" rx="2" />
    <path d="M17 10h7l-4 8" />
  </G>
);

const IconHwFlushBolt = () => (
  <G>
    <rect x="11" y="4" width="6" height="12" rx="1" />
    <line x1="14" y1="16" x2="14" y2="24" strokeWidth="2" />
    <line x1="11" y1="24" x2="17" y2="24" strokeWidth="1.6" />
  </G>
);

const IconHwStopper = () => (
  <G>
    <path d="M9 22a5 5 0 0 1 10 0z" />
    <line x1="5" y1="24" x2="23" y2="24" strokeWidth="1.6" />
  </G>
);

const IconHwVent = () => (
  <G>
    <rect x="4" y="10" width="20" height="8" rx="2" />
    <line x1="7" y1="14" x2="10" y2="14" />
    <line x1="12" y1="14" x2="16" y2="14" />
    <line x1="18" y1="14" x2="21" y2="14" />
  </G>
);

const IconHwDrain = () => (
  <G>
    <rect x="6" y="11" width="16" height="6" rx="3" />
    <path d="M10 20l-1 3m5-3v3m4-3l1 3" strokeWidth="1" />
  </G>
);

const CatIconWindowHw = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.5" fill="none">
    <rect x="9" y="3" width="6" height="8" rx="2" />
    <rect x="10.5" y="11" width="3" height="10" rx="1.5" />
  </svg>
);

const CatIconDoorHw = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.5" fill="none">
    <rect x="5" y="2" width="14" height="20" rx="1" />
    <circle cx="15.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
  </svg>
);

const CatIconAccessories = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="1.5" fill="none">
    <rect x="3" y="9" width="18" height="6" rx="2" />
    <line x1="6" y1="12" x2="9" y2="12" />
    <line x1="11" y1="12" x2="14" y2="12" />
    <line x1="16" y1="12" x2="18" y2="12" />
  </svg>
);

type Category = {
  id: string;
  label: string;
  icon: React.ReactNode;
  items: PaletteItem[];
};

const CATEGORIES: Category[] = [
  {
    id: 'cursor',
    label: 'Cursor',
    icon: <MousePointer2 size={20} strokeWidth={1.5} />,
    items: []
  },
  {
    id: 'shapes',
    label: 'Shapes',
    icon: <CatIconShapes />,
    items: [
      { id: 'shape_rect_1', type: 'shape', label: '1 Panel Fixed', icon: <IconRect /> },
      { id: 'shape_rect_2', type: 'shape', label: '2 Panel', icon: <IconRect2 /> },
      { id: 'shape_rect_3', type: 'shape', label: '3 Panel', icon: <IconRect3 /> },
      { id: 'shape_grid_4', type: 'shape', label: '4 Lite Grid', icon: <IconGrid4 /> },
      { id: 'shape_arch_round', type: 'shape', label: 'Round Arch', icon: <IconArch /> },
      { id: 'shape_arch_gothic', type: 'shape', label: 'Gothic Arch', icon: <IconGothic /> },
      { id: 'shape_circle', type: 'shape', label: 'Circle', icon: <IconCircleShape /> },
      { id: 'mullion_vertical', type: 'mullion', label: 'Add Mullion', icon: <IconRect2 /> },
      { id: 'transom_horizontal', type: 'transom', label: 'Add Transom', icon: <IconGrid4 /> },
    ]
  },
  {
    id: 'casement',
    label: 'Casement',
    icon: <CatIconCasement />,
    items: [
      { id: 'casement_single_left', type: 'shape', label: 'Casement Left', icon: <IconCasementL /> },
      { id: 'casement_single_right', type: 'shape', label: 'Casement Right', icon: <IconCasementR /> },
      { id: 'casement_double', type: 'shape', label: 'French Casement', icon: <IconCasementDouble /> },
      { id: 'casement_top_hung', type: 'shape', label: 'Top Hung', icon: <IconTopHung /> },
      { id: 'casement_tilt_turn', type: 'shape', label: 'Tilt & Turn', icon: <IconTiltTurn /> },
      { id: 'casement_arch_double', type: 'shape', label: 'Arch Double', icon: <IconCasementArchDouble /> },
      { id: 'door_french', type: 'shape', label: 'French Door', icon: <IconFrenchDoor /> },
      { id: 'door_french_georgian', type: 'shape', label: 'French Door Georgian', icon: <IconFrenchGeorgian /> },
      { id: 'casement_georgian', type: 'shape', label: 'Casement Georgian', icon: <IconGeorgian2x3 /> },
    ]
  },
  {
    id: 'sliding',
    label: 'Sliding',
    icon: <CatIconSliding />,
    items: [
      { id: 'sliding_monorail', type: 'shape', label: 'Monorail (Fixed + Sash)', icon: <IconMonorail /> },
      { id: 'sliding_2track', type: 'shape', label: '2-Track 2 Panel', icon: <Icon2Track /> },
      { id: 'sliding_3panel', type: 'shape', label: '3 Panel Sliding', icon: <IconRect3 /> },
      { id: 'sliding_3track_mesh', type: 'shape', label: '3-Track + Mesh Shutter', icon: <Icon3TrackMesh /> },
      { id: 'sliding_with_fixed', type: 'shape', label: 'Sliding + Fixed', icon: <IconSlidingFixed /> },
      { id: 'sliding_vertical', type: 'shape', label: 'Vertical Sliding (Hung)', icon: <IconVerticalSliding /> },
      { id: 'sliding_4panel_oxxo', type: 'shape', label: '2-Track 4 Panel O-X-X-O', icon: <IconOXXO /> },
    ]
  },
  {
    id: 'slide_fold',
    label: 'Slide & Fold',
    icon: <CatIconSlideFold />,
    items: [
      { id: 'sliding_4panel_oxxo', type: 'shape', label: '4 Panel Patio', icon: <IconOXXO /> },
      { id: 'door_french', type: 'shape', label: 'French Door', icon: <IconFrenchDoor /> },
    ]
  },
  {
    id: 'grid',
    label: 'Georgian Grid',
    icon: <CatIconGrid />,
    items: [
      { id: 'grid_georgian_2x2', type: 'filling', label: 'Georgian 2×2', icon: <IconGeorgian2x2 /> },
      { id: 'grid_georgian_2x3', type: 'filling', label: 'Georgian 2×3', icon: <IconGeorgian2x3 /> },
      { id: 'grid_georgian_3x3', type: 'filling', label: 'Georgian 3×3', icon: <IconGeorgian3x3 /> },
    ]
  },
  {
    id: 'bay',
    label: 'Bay',
    icon: <CatIconBay />,
    items: [
      { id: 'bay_l_90', type: 'shape', label: 'L-Type 90°', icon: <IconBayL /> },
      { id: 'bay_u_135', type: 'shape', label: 'U-Type 135°', icon: <IconBayU /> },
      { id: 'bay_bow_5', type: 'shape', label: '5-Facet Bow', icon: <IconBow /> },
    ]
  },
  {
    id: 'arch',
    label: 'Arch',
    icon: <CatIconArch />,
    items: [
      { id: 'shape_arch_round', type: 'shape', label: 'Semi-Circular Arch', icon: <IconArch /> },
      { id: 'shape_arch_gothic', type: 'shape', label: 'Gothic Arch', icon: <IconGothic /> },
      { id: 'casement_arch_double', type: 'shape', label: 'Arch + Double', icon: <IconCasementArchDouble /> },
    ]
  },
  {
    id: 'circle',
    label: 'Circle',
    icon: <CatIconCircle />,
    items: [
      { id: 'shape_circle', type: 'shape', label: 'Porthole', icon: <IconCircleShape /> },
      { id: 'glass_hole_circle', type: 'filling', label: 'Glass Hole Ø', icon: <IconGlassHole /> },
      { id: 'glass_hole_rect', type: 'filling', label: 'Glass Cutout Rect', icon: <IconGlassHoleRect /> },
    ]
  },
  {
    id: 'specialty',
    label: 'Specialty',
    icon: <CatIconSpecialty />,
    items: [
      { id: 'specialty_corner_butt', type: 'shape', label: 'Glass-to-Glass 90° Corner', icon: <IconCornerButt /> },
      { id: 'specialty_corner_post', type: 'shape', label: 'Corner Post 90°', icon: <IconCornerPost /> },
      { id: 'sash_louver', type: 'shape', label: 'Louver', icon: <IconLouver /> },
    ]
  },
  {
    id: 'window_hw',
    label: 'Window Hardware',
    icon: <CatIconWindowHw />,
    items: [
      { id: 'hw_handle', type: 'hardware', label: 'Window Handle', icon: <IconHwHandle /> },
      { id: 'hw_espag_handle', type: 'hardware', label: 'Espagnolette Handle', icon: <IconHwEspag /> },
      { id: 'hw_tilt_turn_handle', type: 'hardware', label: 'Tilt & Turn Handle', icon: <IconHwTiltTurn /> },
      { id: 'hw_hinge', type: 'hardware', label: 'Window Hinge (pair)', icon: <IconHwHinge /> },
      { id: 'hw_friction_stay', type: 'hardware', label: 'Friction Stay (pair)', icon: <IconHwFrictionStay /> },
      { id: 'hw_restrictor', type: 'hardware', label: 'Opening Restrictor', icon: <IconHwRestrictor /> },
      { id: 'hw_locking_point', type: 'hardware', label: 'Locking Point', icon: <IconHwLockPoint /> },
      { id: 'hw_security_striker', type: 'hardware', label: 'Security Striker', icon: <IconHwStriker /> },
    ]
  },
  {
    id: 'door_hw',
    label: 'Door Hardware',
    icon: <CatIconDoorHw />,
    items: [
      { id: 'hw_door_handle', type: 'hardware', label: 'Lever Door Handle', icon: <IconHwDoorHandle /> },
      { id: 'hw_pull_handle', type: 'hardware', label: 'Pull Handle', icon: <IconHwPullHandle /> },
      { id: 'hw_multipoint_lock', type: 'hardware', label: 'Multipoint Lock', icon: <IconHwMultipoint /> },
      { id: 'hw_euro_cylinder', type: 'hardware', label: 'Euro Cylinder', icon: <IconHwCylinder /> },
      { id: 'hw_door_hinge', type: 'hardware', label: 'Door Hinges (set of 3)', icon: <IconHwDoorHinge /> },
      { id: 'hw_door_closer', type: 'hardware', label: 'Door Closer', icon: <IconHwCloser /> },
      { id: 'hw_flush_bolt', type: 'hardware', label: 'Flush / Shoot Bolt', icon: <IconHwFlushBolt /> },
      { id: 'hw_door_stopper', type: 'hardware', label: 'Door Stopper', icon: <IconHwStopper /> },
    ]
  },
  {
    id: 'accessories',
    label: 'Accessories',
    icon: <CatIconAccessories />,
    items: [
      { id: 'hw_trickle_vent', type: 'hardware', label: 'Trickle Ventilator', icon: <IconHwVent /> },
      { id: 'hw_drainage_cover', type: 'hardware', label: 'Drainage Cover', icon: <IconHwDrain /> },
      { id: 'mesh_bug', type: 'filling', label: 'Insect Mesh', icon: <IconFillMesh /> },
      { id: 'grid_georgian_2x2', type: 'filling', label: 'Georgian Bar 2×2', icon: <IconGeorgian2x2 /> },
    ]
  },
  {
    id: 'fillings',
    label: 'Fillings',
    icon: <CatIconFillings />,
    items: [
      { id: 'mesh_bug', type: 'filling', label: 'Insect Mesh', icon: <IconFillMesh /> },
      { id: 'filling_frosted', type: 'filling', label: 'Frosted Glass', icon: <IconFrosted /> },
      { id: 'glass_hole_circle', type: 'filling', label: 'Glass Hole', icon: <IconGlassHole /> },
      { id: 'sash_fixed', type: 'filling', label: 'Make Fixed', icon: <IconOpFixed /> },
      { id: 'sash_sliding_left', type: 'filling', label: 'Slide Left', icon: <IconOpSlideL /> },
      { id: 'sash_sliding_right', type: 'filling', label: 'Slide Right', icon: <IconOpSlideR /> },
      { id: 'sash_casement_left', type: 'filling', label: 'Casement Left', icon: <IconCasementL /> },
      { id: 'sash_casement_right', type: 'filling', label: 'Casement Right', icon: <IconCasementR /> },
      { id: 'sash_top_hung', type: 'filling', label: 'Top Hung', icon: <IconTopHung /> },
    ]
  },
  {
    id: 'more',
    label: 'More',
    icon: <MoreHorizontal size={20} strokeWidth={1.5} />,
    items: []
  }
];

export default function DraggableShapePalette({
  onSelectItem,
  onOpenQuote,
  onOpen3D,
  onDragItem
}: DraggableShapePaletteProps) {
  const [activeCategory, setActiveCategory] = useState<string>('shapes');
  const [isSubPaletteOpen, setIsSubPaletteOpen] = useState(true);

  const currentCategory = CATEGORIES.find(c => c.id === activeCategory);

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, item: PaletteItem) => {
    e.dataTransfer.setData('text/plain', item.id);
    e.dataTransfer.effectAllowed = 'copy';
    onDragItem?.(item.id);
  };

  const handleDragEnd = () => {
    onDragItem?.(null);
  };

  return (
    <div className="flex h-full select-none z-10 font-sans">

      {/* Tier 1: Primary Vertical Strip */}
      <div className="flex flex-col w-[36px] bg-white border-r border-slate-200 py-2 items-center flex-shrink-0 z-20">
        <div className="flex-1 w-full flex flex-col gap-1 items-center overflow-y-auto hide-scrollbar pb-2">
          {CATEGORIES.map(cat => (
            <button
              key={cat.id}
              onClick={() => {
                setActiveCategory(cat.id);
                if (cat.items.length > 0) setIsSubPaletteOpen(true);
              }}
              title={cat.label}
              className={`w-[32px] h-[32px] flex items-center justify-center rounded transition-colors ${
                activeCategory === cat.id
                  ? 'bg-blue-50 text-blue-600'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {cat.icon}
            </button>
          ))}
        </div>

        {/* Bottom Actions */}
        <div className="w-full flex flex-col items-center mt-2 border-t border-slate-200 pt-2 gap-2">
          {onOpenQuote && (
            <button
              onClick={onOpenQuote}
              className="w-[28px] h-[70px] bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors flex items-center justify-center"
              title="Quote"
            >
              <span className="text-[11px] font-medium tracking-wider" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>
                QUOTE
              </span>
            </button>
          )}
          {onOpen3D && (
            <button
              onClick={onOpen3D}
              className="w-[28px] h-[70px] bg-slate-100 text-slate-700 border border-slate-200 rounded hover:bg-slate-200 transition-colors flex items-center justify-center mb-2"
              title="Draw / 3D"
            >
              <span className="text-[11px] font-medium tracking-wider" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>
                DRAW
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Tier 2: Secondary Expandable Grid */}
      <div
        className={`relative bg-[#fafafa] border-r border-slate-200 transition-all duration-300 ease-in-out flex flex-col ${
          isSubPaletteOpen ? 'w-[130px]' : 'w-[4px] min-w-[4px] cursor-e-resize hover:bg-blue-300'
        }`}
        onClick={() => !isSubPaletteOpen && setIsSubPaletteOpen(true)}
      >
        {isSubPaletteOpen && currentCategory && (
          <>
            {/* Header */}
            <div className="flex items-center justify-end p-1">
              <button
                onClick={(e) => { e.stopPropagation(); setIsSubPaletteOpen(false); }}
                className="w-[24px] h-[24px] flex items-center justify-center text-slate-400 hover:text-slate-700 rounded hover:bg-slate-200"
              >
                <ChevronLeft size={16} />
              </button>
            </div>

            {/* Grid */}
            <div className="flex-1 overflow-y-auto px-2 pb-4 hide-scrollbar">
              {currentCategory.items.length > 0 ? (
                <div className="grid grid-cols-3 gap-1">
                  {currentCategory.items.map((item, i) => (
                    <div
                      key={`${item.id}-${i}`}
                      draggable
                      onDragStart={(e) => handleDragStart(e, item)}
                      onDragEnd={handleDragEnd}
                      onClick={() => onSelectItem(item)}
                      title={item.label}
                      className="aspect-square bg-white border border-slate-200 rounded flex items-center justify-center text-slate-700 hover:text-blue-600 hover:border-blue-300 hover:shadow-sm cursor-grab active:cursor-grabbing hover:scale-105 transition-all p-1"
                    >
                      {item.icon}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-slate-400 text-center mt-4 px-1">
                  No items in this category
                </div>
              )}
            </div>

            {/* Bottom Gear */}
            <div className="p-2 flex justify-center border-t border-slate-200">
              <button className="text-slate-400 hover:text-slate-700">
                <Settings size={16} />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Global styles for hide-scrollbar */}
      <style dangerouslySetInnerHTML={{__html: `
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}} />
    </div>
  );
}
