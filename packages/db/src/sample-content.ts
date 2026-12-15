import { chunkMarkdown } from '@living-portfolio/core';
import type { IPortfolioRepository } from './repository.js';

export const SAMPLE_SUGGESTED_PROMPTS = [
  'Why did you drop Redis for Postgres advisory locks?',
  'What went wrong with the 2022 microservice split?',
  'How did you keep local CPU embeddings fast on Arm64?',
] as const;

export interface SampleEntrySpec {
  slug: string;
  title: string;
  profile: string;
  view: 'article' | 'structured';
  written_at: string;
  valid_from: string;
  valid_to?: string | null;
  is_hindsight?: boolean;
  body_md: string;
  facts?: Array<[string, string]>;
  evidence?: { href: string; label: string; check: string };
  lesson?: { outcome: 'worked' | 'partly' | 'failed' | 'unresolved'; text: string };
  revisesSlug?: string;
}

/**
 * Round 8 WP-19.4a sample dataset:
 * - Preserves the 5 reference entries from js/content.js (titles, dates, facts, evidence, lessons, revises link).
 * - Adds 6 extra sample entries across Work, Writing, and Build so every year 2021..2026 is represented
 *   with a >12-month gap (May 2022 -> Sep 2023 = 16 months) and every section scrolls.
 * - Loaded only on explicit owner action (`Load sample content` / `pnpm sample:load`) and reversible (`pnpm sample:clear`).
 */
export const SAMPLE_ENTRIES: readonly SampleEntrySpec[] = [
  {
    slug: 'sample-onnx-arm64-embeddings',
    title: 'Local CPU Embeddings with ONNX Runtime on Arm64',
    profile: 'case-study',
    view: 'article',
    written_at: '2026-08-15T10:00:00Z',
    valid_from: '2026-08-01T00:00:00Z',
    body_md: `## Summary
Benchmarked local CPU embeddings using ONNX Runtime (bge-small-en-v1.5, 384d) inside our worker container.

## Notes
Quantized INT8 inference stayed under 14ms p95 per chunk on a 2-vCPU Arm64 host, removing external embedding API keys from the hot path. (Sample entry)`,
  },
  {
    slug: 'sample-writing-zero-dependency-search',
    title: 'Why Boring SQLite FTS5 Beat Our Vector Sidecar for Small Sites',
    profile: 'essay',
    view: 'article',
    written_at: '2026-05-10T11:00:00Z',
    valid_from: '2026-05-01T00:00:00Z',
    body_md: `## Summary
Under 5,000 paragraphs, lexical BM25 with date filtering answered 94% of visitor questions faster and with clearer citations than an external vector database. (Sample entry)`,
  },
  {
    slug: 'sample-split-retrospective-2026',
    title: 'Why Our 2022 Microservice Split Was Premature (2026 Retrospective)',
    profile: 'essay',
    view: 'article',
    written_at: '2026-02-12T14:00:00Z',
    valid_from: '2022-05-01T00:00:00Z',
    is_hindsight: true,
    body_md: `## Summary
Looking back from 2026 at our 2022 microservice split: splitting our monolith into 9 services when we only had 4 backend engineers slowed feature delivery by half.

## What changed
We merged 6 of the services back into a modular monolith in 2024 and cut cross-service deploy coordination to zero. (Sample entry)`,
  },
  {
    slug: 'sample-build-backup-verifier',
    title: 'Automated Scratch-Restore Drills on Every Nightly Snapshot',
    profile: 'build-log',
    view: 'structured',
    written_at: '2025-11-04T09:00:00Z',
    valid_from: '2025-11-01T00:00:00Z',
    body_md: `## The goal
Prove every nightly archive can restore cleanly into an empty database before claiming backups work.

## What I built
A 90-line runner that unpacks the latest snapshot into a disposable schema, verifies row checksums, and alerts only when drift occurs. (Sample entry)`,
  },
  {
    slug: 'sample-strata-timeline',
    title: 'Designing the Strata Timeline: Making Time Legible Without Card Grids',
    profile: 'build-log',
    view: 'structured',
    written_at: '2025-07-10T12:00:00Z',
    valid_from: '2025-07-01T00:00:00Z',
    body_md: `## The goal
Design a portfolio interface where a person’s accumulated engineering and design work is legible across time without decorative card grids.

## What I built
A single vertical strand with proportional month spacing and a fixed viewing marker so visitors feel real calendar gaps instead of uniform tiles. (Sample entry)`,
  },
  {
    slug: 'sample-advisory-locks-revisited',
    title: 'Advisory Locks, Revisited: Dropping Redis for Postgres 15',
    profile: 'case-study',
    view: 'structured',
    written_at: '2024-03-15T14:30:00Z',
    valid_from: '2024-03-10T00:00:00Z',
    revisesSlug: 'sample-redis-webhook-locks',
    facts: [
      ['database', 'PostgreSQL'],
      ['stack', 'PostgreSQL 15, PgBouncer, TypeScript'],
      ['team_size', '12 people'],
    ],
    evidence: {
      href: 'https://github.com/example/pg-pulse/pull/482',
      label: 'Pull request #482 in example/pg-pulse',
      check: 'Verified (PR #482, verified GPG signature)',
    },
    lesson: {
      outcome: 'worked',
      text: 'Transaction-scoped PostgreSQL advisory locks (pg_try_advisory_xact_lock) outperform external Redis locks under 50k TPS when paired with short transactions.',
    },
    body_md: `## The goal
Eliminate the separate Redis lock cluster while keeping p99 webhook coordination latency under 50ms for a team of 12 engineers.

## What I did
We replaced Redis Redlock with transaction-scoped PostgreSQL advisory locks (pg_try_advisory_xact_lock) hashed on the tenant and webhook ID, using PgBouncer in transaction pooling mode.

## What got in the way
Session-level advisory locks leaked across pooled connections in PgBouncer until we switched strictly to transaction-scoped locks tied to short transactions.

## The decision
We standardized on pg_try_advisory_xact_lock inside PostgreSQL 15 and decommissioned the standalone Redis lock cluster.`,
  },
  {
    slug: 'sample-build-token-pipeline',
    title: 'Single-Source Design Tokens with Zero-Slack CSS Ratchets',
    profile: 'build-log',
    view: 'article',
    written_at: '2023-11-20T16:00:00Z',
    valid_from: '2023-11-01T00:00:00Z',
    body_md: `## Summary
Generated CSS custom properties and markdown reference tables from one JSON contract, backed by a zero-slack CI guard that blocks literal colors and radii. (Sample entry)`,
  },
  {
    slug: 'sample-writing-calm-incident-reviews',
    title: 'Writing Incident Reviews People Actually Read Six Months Later',
    profile: 'essay',
    view: 'article',
    written_at: '2023-09-12T10:00:00Z',
    valid_from: '2023-09-01T00:00:00Z',
    body_md: `## Summary
Short chronological timelines with concrete rollback thresholds aged far better than five-page root-cause templates. (Sample entry)`,
  },
  {
    slug: 'sample-work-pgbouncer-pooling',
    title: 'Cutting Postgres Idle Connections by 85% with Transaction Pooling',
    profile: 'case-study',
    view: 'structured',
    written_at: '2022-04-18T13:00:00Z',
    valid_from: '2022-04-01T00:00:00Z',
    body_md: `## The goal
Stop connection storms during rolling deploys without resizing the primary database instance.

## What happened
Moving stateless API workers behind PgBouncer transaction pooling cut active backend connections from 420 to 58 at peak traffic. (Sample entry)`,
  },
  {
    slug: 'sample-build-cli-migrations',
    title: 'Idempotent SQL Migrations with Checksum Verification',
    profile: 'build-log',
    view: 'article',
    written_at: '2022-01-22T09:30:00Z',
    valid_from: '2022-01-15T00:00:00Z',
    body_md: `## Summary
Built a tiny migration runner that hashes every applied SQL file and refuses startup if a historical migration was edited in place. (Sample entry)`,
  },
  {
    slug: 'sample-redis-webhook-locks',
    title: 'Distributed Webhook Coordination with Redis Locks',
    profile: 'case-study',
    view: 'structured',
    written_at: '2021-09-14T10:00:00Z',
    valid_from: '2021-08-01T00:00:00Z',
    valid_to: '2024-03-10T00:00:00Z',
    body_md: `## The goal
We needed distributed job coordination across 16 worker nodes processing billing webhooks without double-charging customers.

## What I did
We deployed a 3-node Redis cluster using Redlock leases with a 5-second TTL around every webhook processor.`,
  },
];

export const SAMPLE_ENTRY_SLUGS: readonly string[] = SAMPLE_ENTRIES.map((e) => e.slug);

export async function loadSampleContent(repo: IPortfolioRepository): Promise<{
  created: number;
  skipped: number;
  slugs: string[];
  suggestedPrompts: readonly string[];
}> {
  const existing = await repo.listEntries({ visibility: ['public', 'unlisted', 'private'] });
  const bySlug = new Map(existing.map((e) => [e.slug, e]));
  let created = 0;
  let skipped = 0;
  const createdIds = new Map<string, { entryId: string; revisionId: string }>();

  for (const spec of SAMPLE_ENTRIES) {
    const found = bySlug.get(spec.slug);
    if (found) {
      skipped++;
      if (found.current_revision_id) {
        createdIds.set(spec.slug, { entryId: found.id, revisionId: found.current_revision_id });
      }
      continue;
    }

    const { entry, revision } = await repo.createEntry(
      {
        slug: spec.slug,
        title: spec.title,
        profile: spec.profile,
        view: spec.view,
        visibility: 'public',
        current_revision_id: null,
      },
      {
        body_md: spec.body_md,
        body_hash: `sample-v1-${spec.slug}`,
        written_at: spec.written_at,
        valid_from: spec.valid_from,
        valid_to: spec.valid_to ?? null,
        temporal_level: 'exact',
        is_hindsight: Boolean(spec.is_hindsight),
      }
    );

    created++;
    createdIds.set(spec.slug, { entryId: entry.id, revisionId: revision.id });

    const spans = await repo.saveSpans(chunkMarkdown(revision.id, spec.body_md, { targetTokens: 60, maxTokens: 120 }));
    if (spec.facts && spec.facts.length > 0) {
      for (const [key, value] of spec.facts) {
        await repo.saveFacet({
          entry_id: entry.id,
          revision_id: revision.id,
          key,
          value,
          source: 'owner',
          status: 'confirmed',
          confidence: 1.0,
          source_span_id: spans[0]?.id,
        });
      }
    }
    if (spec.evidence) {
      await repo.saveEvidence({
        entry_id: entry.id,
        kind: 'url',
        url: spec.evidence.href,
        verification: {
          label: spec.evidence.label,
          status: 'verified',
          detail: spec.evidence.check,
          verified_at: spec.written_at,
        },
      });
    }
    if (spec.lesson) {
      await repo.saveClaim({
        revision_id: revision.id,
        text: spec.lesson.text,
        kind: 'lesson',
        outcome_status: spec.lesson.outcome,
        scope: spec.facts ? Object.fromEntries(spec.facts) : {},
        valid_from: spec.valid_from,
        valid_to: spec.valid_to ?? null,
        temporal_level: 'exact',
        is_hindsight: Boolean(spec.is_hindsight),
        source_span_id: spans[0]?.id,
        source: 'owner',
        status: 'accepted',
      });
    }
  }

  // Wire revises/supersedes relations between sample entries
  for (const spec of SAMPLE_ENTRIES) {
    if (!spec.revisesSlug) continue;
    const newer = createdIds.get(spec.slug);
    const older = createdIds.get(spec.revisesSlug);
    if (newer && older && typeof (repo as any).saveRelation === 'function') {
      try {
        await (repo as any).saveRelation({
          from_entry_id: newer.entryId,
          to_entry_id: older.entryId,
          kind: 'supersedes',
          status: 'accepted',
          note: `${spec.title} revisits ${spec.revisesSlug}`,
        });
      } catch {
        // Ignore duplicate relation on idempotent reload
      }
    }
  }

  return {
    created,
    skipped,
    slugs: [...SAMPLE_ENTRY_SLUGS],
    suggestedPrompts: SAMPLE_SUGGESTED_PROMPTS,
  };
}

export async function clearSampleContent(repo: IPortfolioRepository): Promise<{ deleted: number; slugs: string[] }> {
  const existing = await repo.listEntries({ visibility: ['public', 'unlisted', 'private'] });
  const slugSet = new Set(SAMPLE_ENTRY_SLUGS);
  const deletedSlugs: string[] = [];
  for (const entry of existing) {
    if (!slugSet.has(entry.slug)) continue;
    if (typeof (repo as any).deleteEntry === 'function') {
      await (repo as any).deleteEntry(entry.id);
      deletedSlugs.push(entry.slug);
    }
  }
  return { deleted: deletedSlugs.length, slugs: deletedSlugs };
}
