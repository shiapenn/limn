import type { BuildMeta } from '@limn/core';
import { renderField, renderFormSection } from '../../../primitives/index.js';

export function renderBuildSettingsSection(
  buildMeta: BuildMeta | null | undefined,
  visible: boolean
): string {
  const bm = buildMeta ?? {};
  const buildFieldsHtml = `<div class="lp-stack lp-gap-related">
  ${renderField({
    kind: 'select',
    id: 'ref-build-cover-kind',
    name: 'buildCoverKind',
    label: 'Cover media type',
    value: bm.cover?.kind ?? '',
    options: [
      { value: '', label: 'None' },
      { value: 'image', label: 'Image' },
      { value: 'video', label: 'Video' },
    ],
  })}
  ${renderField({
    kind: 'input',
    id: 'ref-build-cover-uri',
    name: 'buildCoverUri',
    label: 'Cover media URL',
    value: bm.cover?.uri ?? '',
    placeholder: 'https://example.com/cover.png',
  })}
  ${renderField({
    kind: 'input',
    id: 'ref-build-cover-alt',
    name: 'buildCoverAlt',
    label: 'Cover alt text',
    value: bm.cover?.alt ?? '',
    placeholder: 'Describe the cover visual',
  })}
  ${renderField({
    kind: 'input',
    id: 'ref-build-primary-cta-label',
    name: 'buildPrimaryCtaLabel',
    label: 'Primary button label',
    value: bm.primaryCta?.label ?? '',
    placeholder: 'e.g. Open live demo',
  })}
  ${renderField({
    kind: 'input',
    inputType: 'url',
    id: 'ref-build-primary-cta-url',
    name: 'buildPrimaryCtaUrl',
    label: 'Primary button URL',
    value: bm.primaryCta?.url ?? '',
    placeholder: 'https://example.com',
    help: 'Must start with http:// or https://',
  })}
  ${renderField({
    kind: 'input',
    id: 'ref-build-secondary-cta-label',
    name: 'buildSecondaryCtaLabel',
    label: 'Secondary button label',
    value: bm.secondaryCta?.label ?? '',
    placeholder: 'e.g. Read source',
  })}
  ${renderField({
    kind: 'input',
    inputType: 'url',
    id: 'ref-build-secondary-cta-url',
    name: 'buildSecondaryCtaUrl',
    label: 'Secondary button URL',
    value: bm.secondaryCta?.url ?? '',
    placeholder: 'https://github.com/owner/repo',
    help: 'Must start with http:// or https://',
  })}
</div>`;

  return renderFormSection({
    id: 'ref-build-section',
    title: 'Build',
    className: visible ? undefined : 'lp-is-hidden',
    fieldsHtml: buildFieldsHtml,
  }).replace(
    '<section id="ref-build-section"',
    visible ? '<section id="ref-build-section"' : '<section id="ref-build-section" hidden'
  );
}
