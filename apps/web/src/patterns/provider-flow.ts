import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  renderActionBar,
  renderChoiceGroup,
  renderField,
  renderStack,
  renderStepper,
  type ChoiceOption,
} from '../primitives/index.js';

export type ProviderId = 'local' | 'openai' | 'anthropic' | 'ollama';

export interface ProviderMeta {
  id: ProviderId;
  label: string;
  description: string;
  dataNote: string;
  privacyBoundary: string;
  capabilities: string[];
  authType: 'none' | 'bearer' | 'x-api-key';
  defaultBaseUrl: string | null;
  models: string[];
  requiresKey: boolean;
}

export const CUSTOM_MODEL_OPTION = '__other__';

function loadProvidersFromContract(): readonly ProviderMeta[] {
  const candidates = [
    resolve(process.cwd(), 'docs/design/contract'),
    resolve(process.cwd(), '../../docs/design/contract'),
  ];
  let providersRaw: { providers: Array<Omit<ProviderMeta, 'dataNote' | 'models'>> } | null = null;
  let snapshotRaw: { providers: Record<string, string[]> } | null = null;
  for (const dir of candidates) {
    try {
      providersRaw = JSON.parse(readFileSync(resolve(dir, 'providers.json'), 'utf8'));
      snapshotRaw = JSON.parse(readFileSync(resolve(dir, 'models-snapshot.json'), 'utf8'));
      break;
    } catch {
      // try next candidate
    }
  }
  if (!providersRaw || !snapshotRaw) {
    throw new Error('Could not load docs/design/contract/providers.json and models-snapshot.json');
  }
  return providersRaw.providers.map((p) => ({
    ...p,
    dataNote: p.privacyBoundary,
    models: Array.isArray(snapshotRaw!.providers[p.id]) ? [...snapshotRaw!.providers[p.id]] : [],
  }));
}

export const PROVIDERS_CATALOG: readonly ProviderMeta[] = loadProvidersFromContract();

export interface ProviderFlowProps {
  step: 1 | 2 | 3;
  selectedProvider?: ProviderId | '';
  selectedModel?: string;
  errorMessage?: string;
  stepPrefix?: string;
  hideStepper?: boolean;
  hidePrimaryWhenLocal?: boolean;
}

/**
 * Shared 3-step Wizard flow for Providers (D-FINAL #19, D-PROV) and Setup Step 3.
 */
export function renderProviderFlow(props: ProviderFlowProps): string {
  const provider = PROVIDERS_CATALOG.find((p) => p.id === props.selectedProvider) ?? PROVIDERS_CATALOG[0];
  const totalSteps = provider.requiresKey ? 3 : 2;
  const stepNames: Record<number, string> = {
    1: 'Provider',
    2: 'Model',
    3: 'Key',
  };

  const stepperHtml = props.hideStepper
    ? ''
    : renderStepper({
        id: 'lp-provider-stepper',
        currentStep: Math.min(props.step, totalSteps),
        totalSteps,
        stepTitle: stepNames[props.step],
      });

  if (props.step === 1) {
    const options: ChoiceOption[] = PROVIDERS_CATALOG.map((p) => ({
      id: `provider-opt-${p.id}`,
      value: p.id,
      label: p.label,
      description: `${p.description} ${p.dataNote}`,
      checked: Boolean(props.selectedProvider && p.id === props.selectedProvider),
    }));
    const choiceHtml = renderChoiceGroup({
      id: 'lp-provider-choice',
      name: 'provider',
      mode: 'single',
      variant: 'card',
      options,
    });
    const actionsHtml =
      props.hidePrimaryWhenLocal && (!props.selectedProvider || props.selectedProvider === 'local')
        ? ''
        : renderActionBar({
            level: 'page',
            primary: { id: 'lp-provider-next', label: 'Next', variant: 'primary', type: 'button' },
          });
    return renderStack({ gap: 'group', childrenHtml: `${stepperHtml}${choiceHtml}${actionsHtml}` });
  }

  if (props.step === 2) {
    const modelField =
      provider.models.length > 0
        ? renderField({
            kind: 'select',
            id: 'lp-provider-model',
            name: 'model',
            label: 'Model',
            value: props.selectedModel ?? provider.models[0],
            options: [
              ...provider.models.map((m) => ({ value: m, label: m })),
              { value: CUSTOM_MODEL_OPTION, label: 'Other (enter a model id)' },
            ],
            help: 'Choose the model used for answering.',
          }) +
          `<div id="lp-provider-custom-model-wrap" class="lp-is-hidden" hidden>${renderField({
            kind: 'input',
            id: 'lp-provider-custom-model',
            name: 'customModel',
            label: 'Custom model ID',
            placeholder: 'e.g. gpt-4.1-mini or llama3.3',
          })}</div>`
        : renderField({
            kind: 'input',
            id: 'lp-provider-model',
            name: 'model',
            label: 'Model',
            value: props.selectedModel ?? '',
            placeholder: 'Enter model name',
            help: 'Leave blank for extractive local quotes only.',
          });

    const actionsHtml = renderActionBar({
      level: 'page',
      primary: {
        id: provider.requiresKey ? 'lp-provider-next' : 'lp-provider-save',
        label: provider.requiresKey ? 'Next' : 'Save',
        variant: 'primary',
        type: 'button',
      },
    });
    return renderStack({ gap: 'group', childrenHtml: `${stepperHtml}${modelField}${actionsHtml}` });
  }

  const keyField = renderField({
    kind: 'input',
    inputType: 'password',
    id: 'lp-provider-key',
    name: 'apiKey',
    label: 'API key',
    placeholder: 'Paste key',
    help: 'Write-only: stored encrypted and never shown again.',
    error: props.errorMessage,
    attributes: 'autocomplete="off"',
  });
  const actionsHtml = renderActionBar({
    level: 'page',
    primary: { id: 'lp-provider-test-save', label: 'Test and save', variant: 'primary', type: 'button' },
  });
  return renderStack({ gap: 'group', childrenHtml: `${stepperHtml}${keyField}${actionsHtml}` });
}
