#!/usr/bin/env node
/**
 * WP-19.3a Appearance Extension Contract Generator (V138, K178)
 * Reads docs/design/contract/extension-slots.json and emits:
 *   1. packages/design-tokens/src/appearance-extension-types.ts
 *   2. docs/design/contract/appearance-manifest.schema.json
 *   3. docs/design/extension-slots.md
 * Pass --check to fail on drift without writing.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CONTRACT_PATH = resolve(ROOT, 'docs/design/contract/extension-slots.json');
const TYPES_PATH = resolve(ROOT, 'packages/design-tokens/src/appearance-extension-types.ts');
const SCHEMA_PATH = resolve(ROOT, 'docs/design/contract/appearance-manifest.schema.json');
const DOCS_PATH = resolve(ROOT, 'docs/design/extension-slots.md');

const contract = JSON.parse(readFileSync(CONTRACT_PATH, 'utf8'));
const checkOnly = process.argv.includes('--check');

const packSlots = contract.slots.filter((s) => s.owner === 'pack').map((s) => s.id);
const platformSlots = contract.slots.filter((s) => s.owner === 'platform').map((s) => s.id);
const allowedOrnamentProps = contract.ornamentAllowedProperties;

const safeRelativePathPattern = '^(?!/)(?!.*\\.\\.)(?!.*://)[a-zA-Z0-9._/-]+$';
const safeOrnamentValuePattern = '^(?!.*(?i:url\\s*\\(|@import|expression\\s*\\(|javascript:|data:)).{1,200}$';

const manifestSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://living-portfolio.dev/schemas/appearance-manifest.v1.json',
  title: 'Appearance Pack Manifest',
  description: 'Generated from docs/design/contract/extension-slots.json (WP-19.3a V138).',
  type: 'object',
  additionalProperties: false,
  required: ['id', 'name', 'version', 'contractVersion', 'overlay', 'palette'],
  properties: {
    id: {
      type: 'string',
      pattern: '^[a-z0-9][a-z0-9-]{1,47}$',
    },
    name: {
      type: 'string',
      minLength: 1,
      maxLength: 80,
    },
    version: {
      type: 'string',
      pattern: '^\\d+\\.\\d+\\.\\d+$',
    },
    contractVersion: {
      type: 'integer',
      enum: contract.contractVersionsSupported,
    },
    description: {
      type: 'string',
      maxLength: 240,
    },
    resolution: {
      type: 'number',
      minimum: 0.1,
      maximum: contract.limits.resolutionMax,
    },
    overlay: {
      type: 'object',
      additionalProperties: false,
      required: ['page', 'travelling', 'side'],
      properties: {
        page: { type: 'number', minimum: contract.limits.overlayMin, maximum: contract.limits.overlayMax },
        travelling: { type: 'number', minimum: contract.limits.overlayMin, maximum: contract.limits.overlayMax },
        side: { type: 'number', minimum: contract.limits.overlayMin, maximum: contract.limits.overlayMax },
      },
    },
    palette: {
      type: 'object',
      additionalProperties: false,
      required: ['light', 'dark'],
      properties: {
        light: {
          type: 'array',
          minItems: 1,
          maxItems: 8,
          items: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
        },
        dark: {
          type: 'array',
          minItems: 1,
          maxItems: 8,
          items: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
        },
      },
    },
    files: {
      type: 'object',
      additionalProperties: false,
      properties: {
        shader: {
          type: 'string',
          pattern: safeRelativePathPattern,
          maxLength: 120,
        },
        strand: {
          type: 'string',
          pattern: safeRelativePathPattern,
          maxLength: 120,
        },
      },
    },
    declaredBytes: {
      type: 'object',
      additionalProperties: false,
      properties: {
        manifest: { type: 'integer', minimum: 1, maximum: contract.limits.manifestMaxBytes },
        shader: { type: 'integer', minimum: 0, maximum: contract.limits.shaderMaxBytes },
        strand: { type: 'integer', minimum: 0, maximum: contract.limits.strandMaxBytes },
        total: { type: 'integer', minimum: 1, maximum: contract.limits.packTotalMaxBytes },
      },
    },
    runsCode: {
      type: 'boolean',
    },
    ornaments: {
      type: 'object',
      additionalProperties: false,
      properties: {
        'asof-mark': {
          type: 'object',
          additionalProperties: false,
          properties: Object.fromEntries(
            allowedOrnamentProps.map((prop) => [prop, { type: 'string', pattern: '^((?!url\\s*\\(|@import|expression\\s*\\(|javascript:|data:).){1,200}$' }])
          ),
        },
        'choice-trace': {
          type: 'object',
          additionalProperties: false,
          properties: Object.fromEntries(
            allowedOrnamentProps.map((prop) => [prop, { type: 'string', pattern: '^((?!url\\s*\\(|@import|expression\\s*\\(|javascript:|data:).){1,200}$' }])
          ),
        },
      },
    },
    params: {
      type: 'array',
      maxItems: 12,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['key', 'label', 'min', 'max', 'default'],
        properties: {
          key: { type: 'string', pattern: '^[a-zA-Z][a-zA-Z0-9_]{0,31}$' },
          label: { type: 'string', minLength: 1, maxLength: 48 },
          min: { type: 'number' },
          max: { type: 'number' },
          step: { type: 'number', exclusiveMinimum: 0 },
          default: { type: 'number' },
        },
      },
    },
  },
};

const typesTs = `/* AUTO-GENERATED FROM docs/design/contract/extension-slots.json — DO NOT EDIT BY HAND */

export type AppearancePackSlotId = ${packSlots.map((id) => `'${id}'`).join(' | ')};
export type AppearancePlatformSlotId = ${platformSlots.map((id) => `'${id}'`).join(' | ')};
export type AppearanceSlotId = AppearancePackSlotId | AppearancePlatformSlotId;
export type AppearanceSlotOwner = 'pack' | 'platform';

export const APPEARANCE_LIMITS = ${JSON.stringify(contract.limits, null, 2)} as const;

export const APPEARANCE_ORNAMENT_ALLOWED_PROPERTIES = ${JSON.stringify(allowedOrnamentProps, null, 2)} as const;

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
`;

const docsMd = `# Appearance Extension Slot Registry (Generated)

> Auto-generated from \`docs/design/contract/extension-slots.json\` (WP-19.3a, V138). Do not edit by hand.

## Limits & Budgets

| Constraint | Value |
| --- | --- |
| Supported contract versions | \`${contract.contractVersionsSupported.join(', ')}\` |
| Pack root | \`${contract.storage.packRoot}\` |
| Default pack | \`${contract.storage.defaultPack}\` (0 bytes, 0 requests) |
| Manifest max size | ${contract.limits.manifestMaxBytes} bytes (8 KB) |
| Shader max size | ${contract.limits.shaderMaxBytes} bytes (50 KB) |
| Strand max size | ${contract.limits.strandMaxBytes} bytes (20 KB) |
| Pack total max size | ${contract.limits.packTotalMaxBytes} bytes (256 KB) |
| Resolution cap | <= ${contract.limits.resolutionMax} |
| Overlay clamp | ${contract.limits.overlayMin}..${contract.limits.overlayMax} |
| Runtime loader chunk cap | <= ${contract.limits.runtimeChunkMaxGzipBytes} bytes gzip (12 KB) |
| Frame-time watchdog | p95 > ${contract.limits.watchdogFrameP95Ms} ms over ${contract.limits.watchdogWindowMs} ms |
| Upload contrast floor | >= ${contract.limits.minContrastRatio}:1 (WCAG AA) |

## Slot Registry

| Slot ID | Owner | Contract Version | Allowed Types | Fallback |
| --- | --- | --- | --- | --- |
${contract.slots
  .map(
    (s) =>
      `| \`${s.id}\` | \`${s.owner}\` | v${s.contractVersion} | ${s.allowedTypes.join(', ')} | ${s.fallback} |`
  )
  .join('\n')}
`;

const outputs = [
  [TYPES_PATH, typesTs],
  [SCHEMA_PATH, JSON.stringify(manifestSchema, null, 2) + '\n'],
  [DOCS_PATH, docsMd],
];

let drifted = false;
for (const [outPath, content] of outputs) {
  if (checkOnly) {
    const existing = existsSync(outPath) ? readFileSync(outPath, 'utf8') : '';
    if (existing !== content) {
      console.error(`✗ [APPEARANCE-CONTRACT-DRIFT] ${outPath} is out of sync with extension-slots.json`);
      drifted = true;
    }
  } else {
    writeFileSync(outPath, content, 'utf8');
  }
}

if (checkOnly) {
  if (drifted) {
    console.error('Run: node scripts/generate-appearance-contract.mjs');
    process.exit(1);
  }
  console.log(`✓ Appearance extension contract in sync (${contract.slots.length} slots, 3 generated artifacts).`);
} else {
  console.log(`✓ Generated appearance extension contract artifacts (${contract.slots.length} slots).`);
}
