/* AUTO-GENERATED FROM docs/design/contract/extension-slots.json — DO NOT EDIT BY HAND */

export type AppearancePackSlotId = 'background-scene' | 'timeline-strand' | 'asof-mark' | 'choice-trace';
export type AppearancePlatformSlotId = 'layout-and-sheets' | 'panel-toggles-and-geometry' | 'timeline-titles-and-interaction' | 'time-banner' | 'core-components' | 'header-footer-typography' | 'travel-date-and-blur' | 'nothing-after-chosen-month' | 'animation-run-policy' | 'wcag-contrast-and-pause';
export type AppearanceSlotId = AppearancePackSlotId | AppearancePlatformSlotId;
export type AppearanceSlotOwner = 'pack' | 'platform';

export const APPEARANCE_LIMITS = {
  "manifestMaxBytes": 8192,
  "shaderMaxBytes": 51200,
  "strandMaxBytes": 20480,
  "packTotalMaxBytes": 262144,
  "resolutionMax": 0.5,
  "overlayMin": 30,
  "overlayMax": 100,
  "runtimeChunkMaxGzipBytes": 12288,
  "watchdogFrameP95Ms": 24,
  "watchdogWindowMs": 2000,
  "minContrastRatio": 4.5
} as const;

export const APPEARANCE_ORNAMENT_ALLOWED_PROPERTIES = [
  "background",
  "background-color",
  "background-image",
  "border-radius",
  "box-shadow",
  "color",
  "opacity",
  "filter",
  "transform",
  "transition-timing-function"
] as const;

export interface AppearanceOverlayConfig {
  page: number;
  travelling: number;
  side: number;
}

export interface AppearanceParamSpec {
  key: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  default: number;
}

export interface AppearancePackManifest {
  id: string;
  name: string;
  version: string;
  contractVersion: 1 | 2;
  description?: string;
  resolution?: number;
  overlay: AppearanceOverlayConfig;
  palette: {
    light: string[];
    dark: string[];
  };
  files?: {
    shader?: string;
    strand?: string;
  };
  declaredBytes?: {
    manifest?: number;
    shader?: number;
    strand?: number;
    total?: number;
  };
  runsCode?: boolean;
  ornaments?: Partial<Record<'asof-mark' | 'choice-trace', Record<string, string>>>;
  params?: AppearanceParamSpec[];
}
