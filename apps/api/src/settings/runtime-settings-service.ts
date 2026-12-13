/**
 * Persistent Runtime Settings Service (WP-18.13b, V67, V68, V79, V80)
 *
 * Replaces the in-memory RuntimeSettingsState source of truth with PostgreSQL
 * `runtime_settings` persistence (via IRuntimeSettingsStore). Seeds missing keys
 * from environment defaults on first hydration and persists every write immediately.
 */
import type { AppConfig } from '@living-portfolio/config';
import { DEFAULT_STRATA_THEME } from '@living-portfolio/core';
import { getDefaultExclusions } from '@living-portfolio/ai';
import {
  BUILTIN_THEME_PACKS_V2,
  DEFAULT_ADMIN_THEME_PACK,
  DEFAULT_PUBLIC_THEME_PACK,
  type ThemePackId,
  type ThemePackV2,
} from '@living-portfolio/ui-core';
import type { IRuntimeSettingsStore } from '@living-portfolio/db';
import type { RuntimeSettingsState } from '../routes/settings.js';
import { encryptSecret, tryDecryptSecret, SECRET_KEY_INVALID_STATUS } from './secrets.js';

export interface ActiveProviderPublic {
  id: string;
  name: string;
  label: string;
  model?: string;
  enabled: boolean;
  configured: boolean;
  hasKey: boolean;
  status?: 'Connected' | 'Key invalid' | 'Not set up';
}

interface StoredProvidersGroup {
  activeProvider: ActiveProviderPublic | null;
  encryptedApiKey?: string;
}

export function buildEnvSeedState(cfg: AppConfig, setupCompleted: boolean): RuntimeSettingsState {
  const defaultStatement = 'Independent builder documenting real engineering work, decisions, and outcomes.';
  const backupDir = process.env.BACKUP_DIR || '';
  return {
    automatedAnsweringEnabled: true,
    calibrationFrozen: false,
    simulatedDegradationMode: 'normal',
    tier1_floor: 0.82,
    tier2_floor: 0.55,
    facet_known_threshold: 0.9,
    replyTimeEstimate: 'Within 24 hours',
    publicConfidenceDisclosure: true,
    setupWizardCompleted: false,
    dashboardChecklistDismissed: false,
    ownerDisplayName: '',
    hostingPreset: cfg.PRESET || 'free-cloud',
    publicAddress: '',
    notificationChannel: '',
    notificationTarget: '',
    backupDestination: backupDir,
    backupAgePublicKey: process.env.AGE_PUBLIC_KEY || '',
    allowSearchIndexing: true,
    blockAiCrawlers: false,
    federationEnabled: false,
    theme: structuredClone(DEFAULT_STRATA_THEME),
    selectedThemePreset: '',
    appearanceV2: {
      admin: { ...DEFAULT_ADMIN_THEME_PACK, accent: { ...DEFAULT_ADMIN_THEME_PACK.accent } },
      public: { ...DEFAULT_PUBLIC_THEME_PACK, accent: { ...DEFAULT_PUBLIC_THEME_PACK.accent } },
    },
    redactionExclusions: getDefaultExclusions(),
    calibration: {
      suggestion_thresholds: cfg.calibration?.suggestion_thresholds ?? false,
      routing_calibration: cfg.calibration?.routing_calibration ?? false,
      topology_audit: cfg.calibration?.topology_audit ?? true,
      scoped_constraint_mining: cfg.calibration?.scoped_constraint_mining ?? true,
    },
    home: {
      statement: defaultStatement,
      featuredCount: 3,
      recentCount: 10,
      featuredSlugs: [],
    },
    pages: undefined,
    storage: {
      maxImageMb: 10,
      maxVideoMb: 100,
      quotaGb: 5,
    },
    activeProvider: undefined,
  };
}

export class RuntimeSettingsService {
  readonly state: RuntimeSettingsState;
  private hydrated = false;
  private hydrating: Promise<void> | null = null;
  private encryptedProviderKey?: string;

  constructor(
    private readonly store: IRuntimeSettingsStore,
    private readonly cfg: AppConfig,
    setupCompleted: boolean
  ) {
    this.state = buildEnvSeedState(cfg, setupCompleted);
  }

  async ensureHydrated(): Promise<void> {
    if (this.hydrated) return;
    if (!this.hydrating) {
      this.hydrating = this.hydrateFromStore().finally(() => {
        this.hydrated = true;
        this.hydrating = null;
      });
    }
    await this.hydrating;
  }

  private async hydrateFromStore(): Promise<void> {
    const rows = await this.store.getAll();
    const s = this.state;

    if (rows.setup && typeof rows.setup === 'object') {
      const g = rows.setup as Record<string, unknown>;
      if (typeof g.completed === 'boolean') s.setupWizardCompleted = g.completed;
      if (typeof g.dashboardChecklistDismissed === 'boolean') s.dashboardChecklistDismissed = g.dashboardChecklistDismissed;
    }
    if (rows.site && typeof rows.site === 'object') {
      const g = rows.site as Record<string, unknown>;
      if (typeof g.ownerDisplayName === 'string') s.ownerDisplayName = g.ownerDisplayName;
    }
    if (rows.hosting && typeof rows.hosting === 'object') {
      const g = rows.hosting as Record<string, unknown>;
      if (typeof g.preset === 'string') s.hostingPreset = g.preset;
      if (typeof g.publicAddress === 'string') s.publicAddress = g.publicAddress;
    }
    if (rows.notifications && typeof rows.notifications === 'object') {
      const g = rows.notifications as Record<string, unknown>;
      if (typeof g.channel === 'string') s.notificationChannel = g.channel;
      if (typeof g.target === 'string') s.notificationTarget = g.target;
    }
    if (rows.backups && typeof rows.backups === 'object') {
      const g = rows.backups as Record<string, unknown>;
      if (typeof g.destination === 'string') s.backupDestination = g.destination;
      if (typeof g.agePublicKey === 'string') s.backupAgePublicKey = g.agePublicKey;
    }
    if (rows.routing && typeof rows.routing === 'object') {
      const g = rows.routing as Record<string, unknown>;
      if (typeof g.automatedAnsweringEnabled === 'boolean') s.automatedAnsweringEnabled = g.automatedAnsweringEnabled;
      if (typeof g.calibrationFrozen === 'boolean') s.calibrationFrozen = g.calibrationFrozen;
      if (g.simulatedDegradationMode === 'normal' || g.simulatedDegradationMode === 'extractive' || g.simulatedDegradationMode === 'disabled') {
        s.simulatedDegradationMode = g.simulatedDegradationMode;
      }
      if (typeof g.tier1_floor === 'number') s.tier1_floor = g.tier1_floor;
      if (typeof g.tier2_floor === 'number') s.tier2_floor = g.tier2_floor;
      if (typeof g.facet_known_threshold === 'number') s.facet_known_threshold = g.facet_known_threshold;
      if (typeof g.replyTimeEstimate === 'string') s.replyTimeEstimate = g.replyTimeEstimate;
      if (typeof g.publicConfidenceDisclosure === 'boolean') s.publicConfidenceDisclosure = g.publicConfidenceDisclosure;
    }
    if (rows.calibration && typeof rows.calibration === 'object') {
      s.calibration = { ...s.calibration!, ...(rows.calibration as any) };
    }
    if (rows.visibility && typeof rows.visibility === 'object') {
      const g = rows.visibility as Record<string, unknown>;
      if (typeof g.allowSearchIndexing === 'boolean') s.allowSearchIndexing = g.allowSearchIndexing;
      if (typeof g.blockAiCrawlers === 'boolean') s.blockAiCrawlers = g.blockAiCrawlers;
      if (typeof g.federationEnabled === 'boolean') s.federationEnabled = g.federationEnabled;
    }
    if (rows.theme && typeof rows.theme === 'object') {
      const g = rows.theme as Record<string, unknown>;
      if (typeof g.preset === 'string') s.selectedThemePreset = g.preset;
      if (g.lightTokens && typeof g.lightTokens === 'object') {
        s.theme.lightTokens = { ...s.theme.lightTokens, ...(g.lightTokens as Record<string, string>) };
      }
      if (g.darkTokens && typeof g.darkTokens === 'object') {
        s.theme.darkTokens = { ...s.theme.darkTokens, ...(g.darkTokens as Record<string, string>) };
      }
      if (g.appearanceV2 && typeof g.appearanceV2 === 'object') {
        s.appearanceV2 = g.appearanceV2 as Record<string, unknown>;
      }
    }
    if (rows.home && typeof rows.home === 'object') {
      s.home = { ...s.home!, ...(rows.home as any) };
    }
    if (rows.pages && typeof rows.pages === 'object') {
      s.pages = rows.pages as any;
    }
    if (rows.storage && typeof rows.storage === 'object') {
      s.storage = { ...s.storage!, ...(rows.storage as any) };
    }
    if (rows.redaction && typeof rows.redaction === 'object') {
      const g = rows.redaction as Record<string, unknown>;
      if (Array.isArray(g.exclusions)) s.redactionExclusions = g.exclusions.map(String);
    }
    if (rows.providers && typeof rows.providers === 'object') {
      const g = rows.providers as StoredProvidersGroup;
      if (g.activeProvider) {
        // Strip any accidental secret fields on load; expose hasKey only
        const p = g.activeProvider;
        s.activeProvider = {
          id: p.id,
          name: p.name,
          label: p.label,
          model: p.model,
          enabled: Boolean(p.enabled),
          configured: Boolean(p.configured),
          hasKey: Boolean(p.hasKey || g.encryptedApiKey),
        };
      }
      if (typeof g.encryptedApiKey === 'string') {
        this.encryptedProviderKey = g.encryptedApiKey;
        const check = tryDecryptSecret(g.encryptedApiKey, this.cfg.SECRETS_MASTER_KEY || undefined);
        if (!check.ok && s.activeProvider) {
          s.activeProvider = {
            ...s.activeProvider,
            configured: false,
            status: SECRET_KEY_INVALID_STATUS,
          };
        }
      }
    }

    // Seed any missing canonical keys from env defaults on first boot
    const seedEntries: Record<string, unknown> = {};
    if (!rows.hosting) seedEntries.hosting = { preset: s.hostingPreset, publicAddress: s.publicAddress };
    if (!rows.notifications) seedEntries.notifications = { channel: s.notificationChannel, target: s.notificationTarget };
    if (!rows.backups) seedEntries.backups = { destination: s.backupDestination, agePublicKey: s.backupAgePublicKey };
    if (!rows.site) seedEntries.site = { ownerDisplayName: s.ownerDisplayName || '' };
    if (!rows.setup) seedEntries.setup = { completed: s.setupWizardCompleted, dashboardChecklistDismissed: Boolean(s.dashboardChecklistDismissed) };
    if (Object.keys(seedEntries).length > 0) {
      await this.store.setMany(seedEntries);
    }
  }

  syncThemePresetToAppearanceV2(preset: string): void {
    const s = this.state;
    s.selectedThemePreset = preset;
    if (!s.appearanceV2 || typeof s.appearanceV2 !== 'object') {
      s.appearanceV2 = {
        admin: { ...DEFAULT_ADMIN_THEME_PACK, accent: { ...DEFAULT_ADMIN_THEME_PACK.accent } },
        public: { ...DEFAULT_PUBLIC_THEME_PACK, accent: { ...DEFAULT_PUBLIC_THEME_PACK.accent } },
      };
    }
    const scopes = s.appearanceV2 as { admin: ThemePackV2; public: ThemePackV2 };
    const builtin = BUILTIN_THEME_PACKS_V2[preset as ThemePackId];
    if (builtin) {
      scopes.admin = { ...builtin, accent: { ...builtin.accent } };
    } else {
      scopes.admin = { ...scopes.admin, id: preset as ThemePackId };
    }
  }

  async persistGroup(group: string): Promise<void> {
    const s = this.state;
    switch (group) {
      case 'setup':
        await this.store.set('setup', {
          completed: s.setupWizardCompleted,
          dashboardChecklistDismissed: Boolean(s.dashboardChecklistDismissed),
        });
        break;
      case 'site':
        await this.store.set('site', { ownerDisplayName: s.ownerDisplayName || '' });
        break;
      case 'hosting':
        await this.store.set('hosting', {
          preset: s.hostingPreset || 'free-cloud',
          publicAddress: s.publicAddress || '',
        });
        break;
      case 'notifications':
        await this.store.set('notifications', {
          channel: s.notificationChannel || '',
          target: s.notificationTarget || '',
        });
        break;
      case 'backups':
        await this.store.set('backups', {
          destination: s.backupDestination || '',
          agePublicKey: s.backupAgePublicKey || '',
        });
        break;
      case 'routing':
        await this.store.set('routing', {
          automatedAnsweringEnabled: s.automatedAnsweringEnabled,
          calibrationFrozen: s.calibrationFrozen,
          simulatedDegradationMode: s.simulatedDegradationMode,
          tier1_floor: s.tier1_floor,
          tier2_floor: s.tier2_floor,
          facet_known_threshold: s.facet_known_threshold,
          replyTimeEstimate: s.replyTimeEstimate || 'Within 24 hours',
          publicConfidenceDisclosure: s.publicConfidenceDisclosure ?? true,
        });
        break;
      case 'calibration':
        await this.store.set('calibration', s.calibration);
        break;
      case 'visibility':
        await this.store.set('visibility', {
          allowSearchIndexing: s.allowSearchIndexing ?? true,
          blockAiCrawlers: s.blockAiCrawlers ?? false,
          federationEnabled: s.federationEnabled ?? false,
        });
        break;
      case 'theme':
        await this.store.set('theme', {
          preset: s.selectedThemePreset || 'editorial-classic',
          lightTokens: s.theme.lightTokens,
          darkTokens: s.theme.darkTokens,
          appearanceV2: s.appearanceV2,
        });
        break;
      case 'home':
        await this.store.set('home', s.home);
        break;
      case 'pages':
        await this.store.set('pages', s.pages);
        break;
      case 'storage':
        await this.store.set('storage', s.storage);
        break;
      case 'redaction':
        await this.store.set('redaction', { exclusions: s.redactionExclusions ?? [] });
        break;
      case 'providers':
        await this.store.set('providers', {
          activeProvider: s.activeProvider ?? null,
          ...(this.encryptedProviderKey ? { encryptedApiKey: this.encryptedProviderKey } : {}),
        } satisfies StoredProvidersGroup);
        break;
    }
  }

  async saveProvider(activeProvider: ActiveProviderPublic, plaintextApiKey?: string): Promise<void> {
    this.state.activeProvider = {
      ...activeProvider,
      hasKey: Boolean(plaintextApiKey || activeProvider.hasKey),
      status: activeProvider.configured ? 'Connected' : activeProvider.status,
    };
    if (plaintextApiKey) {
      this.encryptedProviderKey = encryptSecret(plaintextApiKey, this.cfg.SECRETS_MASTER_KEY || undefined);
    } else if (!activeProvider.hasKey) {
      this.encryptedProviderKey = undefined;
    }
    await this.persistGroup('providers');
  }

  resolveProviderApiKey():
    | { ok: true; apiKey: string | undefined }
    | { ok: false; status: typeof SECRET_KEY_INVALID_STATUS; reason: string } {
    if (!this.encryptedProviderKey) {
      return { ok: true, apiKey: undefined };
    }
    const res = tryDecryptSecret(this.encryptedProviderKey, this.cfg.SECRETS_MASTER_KEY || undefined);
    if (!res.ok) {
      if (this.state.activeProvider) {
        this.state.activeProvider = {
          ...this.state.activeProvider,
          configured: false,
          status: SECRET_KEY_INVALID_STATUS,
        };
      }
      return res;
    }
    return { ok: true, apiKey: res.value };
  }

  /**
   * V84: Reset runtime settings state & backing store to the environment seed.
   * Used exclusively by test-only isolation routes (never exposed in production).
   */
  async resetToSeed(setupCompleted: boolean): Promise<void> {
    const existingKeys = Object.keys(await this.store.getAll());
    for (const k of existingKeys) {
      await this.store.delete(k);
    }
    const seed = buildEnvSeedState(this.cfg, setupCompleted);
    for (const k of Object.keys(this.state) as Array<keyof RuntimeSettingsState>) {
      delete (this.state as any)[k];
    }
    Object.assign(this.state, seed);
    this.encryptedProviderKey = undefined;
    this.hydrated = false;
    this.hydrating = null;
    await this.ensureHydrated();
  }

  /**
   * V84: Compare current runtime settings against the canonical environment seed.
   */
  diffFromSeed(setupCompleted: boolean): string[] {
    const seed = buildEnvSeedState(this.cfg, setupCompleted);
    const diffs: string[] = [];
    const keysToCompare: Array<keyof RuntimeSettingsState> = [
      'automatedAnsweringEnabled',
      'calibrationFrozen',
      'simulatedDegradationMode',
      'tier1_floor',
      'tier2_floor',
      'facet_known_threshold',
      'replyTimeEstimate',
      'publicConfidenceDisclosure',
      'dashboardChecklistDismissed',
      'ownerDisplayName',
      'hostingPreset',
      'publicAddress',
      'notificationChannel',
      'notificationTarget',
      'backupDestination',
      'backupAgePublicKey',
      'allowSearchIndexing',
      'blockAiCrawlers',
      'federationEnabled',
      'selectedThemePreset',
      'calibration',
      'home',
      'storage',
      'activeProvider',
    ];
    for (const key of keysToCompare) {
      const actual = JSON.stringify(this.state[key] ?? null);
      const expected = JSON.stringify(seed[key] ?? null);
      if (actual !== expected) {
        diffs.push(`${String(key)}: actual=${actual} expected=${expected}`);
      }
    }
    return diffs;
  }
}
