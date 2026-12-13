import type pg from 'pg';
import { MIGRATION_0001_INIT_NAME, MIGRATION_0001_INIT_SQL } from './migrations/0001_init.js';
import { MIGRATION_0002_GOVERNOR_LEDGER_NAME, MIGRATION_0002_GOVERNOR_LEDGER_SQL } from './migrations/0002_governor_ledger.js';
import { MIGRATION_0003_BOOKINGS_NAME, MIGRATION_0003_BOOKINGS_SQL } from './migrations/0003_bookings_and_receipts.js';
import { MIGRATION_0004_MEDIA_ASSETS_NAME, MIGRATION_0004_MEDIA_ASSETS_SQL } from './migrations/0004_media_assets_metadata.js';
import { MIGRATION_0005_MEDIA_HARDENING_NAME, MIGRATION_0005_MEDIA_HARDENING_SQL } from './migrations/0005_media_dimensions_and_references.js';
import {
  MIGRATION_0006_RUNTIME_SETTINGS_NAME,
  MIGRATION_0006_RUNTIME_SETTINGS_SQL,
  MIGRATION_0006_RUNTIME_SETTINGS_DOWN_SQL,
} from './migrations/0006_runtime_settings.js';
import {
  MIGRATION_0007_UNIFIED_ENTRIES_NAME,
  MIGRATION_0007_UNIFIED_ENTRIES_SQL,
  MIGRATION_0007_UNIFIED_ENTRIES_DOWN_SQL,
} from './migrations/0007_unified_entries_build.js';
import {
  MIGRATION_0008_ASK_SUBMISSIONS_NAME,
  MIGRATION_0008_ASK_SUBMISSIONS_SQL,
  MIGRATION_0008_ASK_SUBMISSIONS_DOWN_SQL,
} from './migrations/0008_ask_submissions.js';

/**
 * Authoritative QRXP schema version tracked in schema_info table (§9, §19).
 */
export const QRXP_SCHEMA_VERSION = '0.1.0';

export interface MigrationStep {
  name: string;
  version: string;
  sql: string;
  downSql?: string;
}

export const MIGRATIONS: MigrationStep[] = [
  {
    name: MIGRATION_0001_INIT_NAME,
    version: QRXP_SCHEMA_VERSION,
    sql: MIGRATION_0001_INIT_SQL,
  },
  {
    name: MIGRATION_0002_GOVERNOR_LEDGER_NAME,
    version: QRXP_SCHEMA_VERSION,
    sql: MIGRATION_0002_GOVERNOR_LEDGER_SQL,
  },
  {
    name: MIGRATION_0003_BOOKINGS_NAME,
    version: QRXP_SCHEMA_VERSION,
    sql: MIGRATION_0003_BOOKINGS_SQL,
  },
  {
    name: MIGRATION_0004_MEDIA_ASSETS_NAME,
    version: QRXP_SCHEMA_VERSION,
    sql: MIGRATION_0004_MEDIA_ASSETS_SQL,
  },
  {
    name: MIGRATION_0005_MEDIA_HARDENING_NAME,
    version: QRXP_SCHEMA_VERSION,
    sql: MIGRATION_0005_MEDIA_HARDENING_SQL,
  },
  {
    name: MIGRATION_0006_RUNTIME_SETTINGS_NAME,
    version: QRXP_SCHEMA_VERSION,
    sql: MIGRATION_0006_RUNTIME_SETTINGS_SQL,
    downSql: MIGRATION_0006_RUNTIME_SETTINGS_DOWN_SQL,
  },
  {
    name: MIGRATION_0007_UNIFIED_ENTRIES_NAME,
    version: QRXP_SCHEMA_VERSION,
    sql: MIGRATION_0007_UNIFIED_ENTRIES_SQL,
    downSql: MIGRATION_0007_UNIFIED_ENTRIES_DOWN_SQL,
  },
  {
    name: MIGRATION_0008_ASK_SUBMISSIONS_NAME,
    version: QRXP_SCHEMA_VERSION,
    sql: MIGRATION_0008_ASK_SUBMISSIONS_SQL,
    downSql: MIGRATION_0008_ASK_SUBMISSIONS_DOWN_SQL,
  },
];

export interface Queryable {
  query: (sql: string, params?: any[]) => Promise<any>;
}

/**
 * Retrieves the currently recorded QRXP schema version from schema_info table.
 * Returns null if the table does not exist or has no entries.
 */
export async function getSchemaVersion(client: Queryable): Promise<string | null> {
  try {
    const res = await client.query(
      'SELECT qrxp_schema_version FROM schema_info ORDER BY applied_at DESC LIMIT 1;'
    );
    if (res && res.rows && res.rows.length > 0) {
      return res.rows[0].qrxp_schema_version;
    }
    return null;
  } catch (err: any) {
    // 42P01 is PostgreSQL code for undefined_table
    if (err?.code === '42P01' || err?.message?.includes('relation "schema_info" does not exist')) {
      return null;
    }
    throw err;
  }
}

/**
 * Verifies that the database is running the expected schema version (§9, §19).
 * Throws a descriptive error refusing to boot and providing the exact migration command if mismatched.
 */
export async function assertSchemaVersion(
  client: Queryable,
  expectedVersion: string = QRXP_SCHEMA_VERSION
): Promise<void> {
  const currentVersion = await getSchemaVersion(client);

  if (!currentVersion || currentVersion !== expectedVersion) {
    throw new Error(
      `Database schema version mismatch or uninitialized. Expected '${expectedVersion}', found '${
        currentVersion ?? 'none'
      }'. Refusing to start. Run 'pnpm --filter @living-portfolio/db migrate' to apply pending migrations.`
    );
  }
}

/**
 * Alias for assertSchemaVersion (§9, §19, P2).
 */
export const verifySchemaVersion = assertSchemaVersion;

/**
 * Runs all forward migrations idempotently and records the applied schema version in schema_info (§9, §19).
 */
export async function runMigrations(
  client: Queryable
): Promise<{ applied: string[]; currentVersion: string }> {
  const applied: string[] = [];

  for (const migration of MIGRATIONS) {
    // Execute DDL batch
    await client.query(migration.sql);

    // Record schema version in schema_info table
    await client.query(
      `INSERT INTO schema_info (qrxp_schema_version, applied_at)
       VALUES ($1, now())
       ON CONFLICT (qrxp_schema_version) DO UPDATE SET applied_at = now();`,
      [migration.version]
    );

    applied.push(migration.name);
  }

  return {
    applied,
    currentVersion: QRXP_SCHEMA_VERSION,
  };
}

/**
 * Reverts a named reversible migration using its declared downSql (WP-18.13b, V67).
 */
export async function rollbackMigration(client: Queryable, migrationName: string): Promise<void> {
  const step = MIGRATIONS.find((m) => m.name === migrationName);
  if (!step || !step.downSql) {
    throw new Error(`Migration '${migrationName}' does not define a reversible downSql.`);
  }
  await client.query(step.downSql);
}
