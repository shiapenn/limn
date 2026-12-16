export const APPEARANCE_ZIP_MAX_FILES = 8;
export const APPEARANCE_ZIP_MAX_UNCOMPRESSED_BYTES = 256 * 1024;
export const APPEARANCE_SHADER_MAX_BYTES = 50 * 1024;
export const CONTRAST_GATE_WARNING =
  'The contrast gate at upload does not prove readability of the rendered shader.';

const ALLOWED_ORNAMENT_PROPS = new Set([
  'width',
  'height',
  'left',
  'right',
  'border-radius',
  'filter',
  'box-shadow',
  'opacity',
]);

export interface AppearanceZipEntryLike {
  name: string;
  size: number;
  isSymlink?: boolean;
}

export interface AppearanceValidationResult {
  ok: boolean;
  errors: string[];
}

/**
 * Streaming zip upload safety validator (ADR-027 Amendment 3).
 * Rejects absolute paths, `..` traversal, symlinks, duplicate names, > 8 files,
 * and > 256 KB uncompressed total — checked incrementally while iterating.
 */
export function validateAppearanceZipEntries(entries: Iterable<AppearanceZipEntryLike>): AppearanceValidationResult {
  const errors: string[] = [];
  const seen = new Set<string>();
  let fileCount = 0;
  let totalBytes = 0;

  for (const entry of entries) {
    fileCount++;
    if (fileCount > APPEARANCE_ZIP_MAX_FILES) {
      errors.push(`Zip exceeds maximum file count (${APPEARANCE_ZIP_MAX_FILES}).`);
      return { ok: false, errors };
    }
    const rawName = String(entry.name || '');
    if (!rawName || rawName.startsWith('/') || rawName.startsWith('\\') || /^[a-zA-Z]:/.test(rawName)) {
      errors.push(`Rejected absolute path in zip: "${rawName}".`);
      return { ok: false, errors };
    }
    const parts = rawName.split(/[/\\]+/);
    if (parts.some((p) => p === '..')) {
      errors.push(`Rejected path traversal ("..") in zip: "${rawName}".`);
      return { ok: false, errors };
    }
    if (entry.isSymlink) {
      errors.push(`Rejected symlink in zip: "${rawName}".`);
      return { ok: false, errors };
    }
    const normalized = parts.join('/');
    if (seen.has(normalized)) {
      errors.push(`Rejected duplicate filename in zip: "${normalized}".`);
      return { ok: false, errors };
    }
    seen.add(normalized);

    const sz = Math.max(0, Number(entry.size) || 0);
    totalBytes += sz;
    if (totalBytes > APPEARANCE_ZIP_MAX_UNCOMPRESSED_BYTES) {
      errors.push(`Zip exceeds maximum uncompressed size (${APPEARANCE_ZIP_MAX_UNCOMPRESSED_BYTES} bytes).`);
      return { ok: false, errors };
    }
  }

  if (fileCount === 0) {
    errors.push('Zip archive is empty.');
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Validates an appearance pack manifest (contract v1 + ADR-027 Amendment 4 firstStop offset).
 */
export function validateAppearanceManifest(manifest: unknown, shaderBytes?: number): AppearanceValidationResult {
  const errors: string[] = [];
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return { ok: false, errors: ['Manifest must be a JSON object.'] };
  }
  const m = manifest as Record<string, unknown>;
  if (m.contract !== 1) errors.push(`Unsupported contract version: ${String(m.contract)} (expected 1).`);
  if (typeof m.name !== 'string' || !m.name.trim()) errors.push('Manifest requires a non-empty name.');
  if (m.type !== 'fragment-shader') errors.push(`Unsupported pack type: ${String(m.type)}.`);
  if (typeof m.entry !== 'string' || !/^[a-z0-9._-]+\.(frag|glsl)$/i.test(m.entry)) {
    errors.push(`Invalid shader entry filename: "${String(m.entry)}".`);
  }
  if (typeof shaderBytes === 'number' && shaderBytes > APPEARANCE_SHADER_MAX_BYTES) {
    errors.push(`Shader exceeds ${APPEARANCE_SHADER_MAX_BYTES} byte cap (${shaderBytes} bytes).`);
  }

  // Amendment 4: colors.firstStop may be an absolute year OR { offsetYears: number }
  const colors = m.colors as Record<string, unknown> | undefined;
  if (colors && typeof colors === 'object') {
    const fs = colors.firstStop;
    const validYear = typeof fs === 'number' && Number.isFinite(fs) && fs >= 1970 && fs <= 2100;
    const validOffset =
      Boolean(fs && typeof fs === 'object' && !Array.isArray(fs)) &&
      typeof (fs as Record<string, unknown>).offsetYears === 'number' &&
      Number.isFinite((fs as Record<string, unknown>).offsetYears);
    if (!validYear && !validOffset) {
      errors.push('colors.firstStop must be a valid year (1970..2100) or { offsetYears: number }.');
    }
  } else {
    errors.push('Manifest requires colors object.');
  }

  // Declarative strand validation (ADR-027 Amendment 2: no pack JS execution in Contract v1)
  const strand = m.strand as Record<string, unknown> | undefined;
  if (strand !== undefined) {
    if (!strand || typeof strand !== 'object' || Array.isArray(strand)) {
      errors.push('strand must be an object.');
    } else {
      if ('entry' in strand) {
        errors.push('Code strand ("strand.entry") is not allowed in contract v1; use declarative strand.kind.');
      }
      if (strand.kind !== 'motes' && strand.kind !== 'line') {
        errors.push(`Unsupported declarative strand kind: "${String(strand.kind)}" (expected "motes" or "line").`);
      }
      const ink = strand.ink as Record<string, unknown> | undefined;
      if (ink !== undefined) {
        if (!ink || typeof ink !== 'object' || Array.isArray(ink)) {
          errors.push('strand.ink must be an object with light and dark hex colors.');
        } else {
          for (const mode of ['light', 'dark']) {
            if (typeof ink[mode] !== 'string' || !/^#[0-9a-f]{6}$/i.test(String(ink[mode]))) {
              errors.push(`strand.ink.${mode} must be a 6-digit hex color.`);
            }
          }
        }
      }
    }
  }

  // Ornaments strict CSS property allow-list (zero url(), expression(), @import)
  const ornaments = m.ornaments as Record<string, unknown> | undefined;
  if (ornaments && typeof ornaments === 'object') {
    for (const [slot, def] of Object.entries(ornaments)) {
      if (slot !== 'asof-mark' && slot !== 'choice-trace') {
        errors.push(`Disallowed ornament slot "${slot}".`);
        continue;
      }
      const style = (def as Record<string, unknown>)?.style as Record<string, unknown> | undefined;
      if (style && typeof style === 'object') {
        for (const [prop, val] of Object.entries(style)) {
          if (!ALLOWED_ORNAMENT_PROPS.has(prop)) {
            errors.push(`Disallowed CSS property "${prop}" in ornament "${slot}".`);
          }
          const strVal = String(val ?? '');
          if (/url\s*\(|expression\s*\(|@import|javascript:/i.test(strVal)) {
            errors.push(`Forbidden CSS value in "${slot}.${prop}".`);
          }
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}
