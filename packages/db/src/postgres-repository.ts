import type {
  Annotation,
  BookingRequest,
  CalibrationChange,
  Claim,
  CorrectionLog,
  Entry,
  EntryRevision,
  Escalation,
  Evidence,
  Facet,
  ImportJob,
  MediaAsset,
  Relation,
  ScopedConstraint,
  Span,
  TopologyReport,
  Visibility,
} from '@limn/core';
import { isTemporallyValid, resolveEntrySection, type SectionId } from '@limn/core';
import {
  pgSaveMedia,
  pgUpdateMedia,
  pgGetMedia,
  pgListMedia,
  pgDeleteMedia,
  pgGetTotalMediaBytes,
  pgSyncRevisionMediaReferences,
  pgSyncEntryMediaReferences,
} from './media-helpers.js';
import { eq, inArray, desc, and, or, sql } from 'drizzle-orm';
import type { IPortfolioRepository, SearchResult, TemporalExpandOptions, ChunkVectorRecord, GovernorLedgerEntry } from './repository.js';
import { createDrizzleDb, getDefaultDb, type LimnDb } from './connection.js';
import { PostgresRuntimeSettingsStore, type IRuntimeSettingsStore, type RuntimeSettingRow } from './settings-store.js';
import * as schema from './schema/index.js';

function toIso(d: Date | string | null | undefined): string | undefined {
  if (!d) return undefined;
  if (d instanceof Date) return d.toISOString();
  return d;
}

function toIsoRequired(d: Date | string): string {
  if (d instanceof Date) return d.toISOString();
  return d;
}

function toDate(d: string | Date | null | undefined): Date | null {
  if (!d) return null;
  if (d instanceof Date) return d;
  return new Date(d);
}

function mapEntry(row: typeof schema.entries.$inferSelect): Entry {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    profile: row.profile as any,
    view: row.view as any,
    visibility: row.visibility as any,
    build_meta: (row.build_meta as any) ?? undefined,
    current_revision_id: row.current_revision_id ?? undefined,
    created_at: toIsoRequired(row.created_at),
  };
}

function mapRevision(row: typeof schema.entryRevisions.$inferSelect): EntryRevision {
  return {
    id: row.id,
    entry_id: row.entry_id,
    body_md: row.body_md,
    body_hash: row.body_hash,
    written_at: toIsoRequired(row.written_at),
    valid_from: toIso(row.valid_from),
    valid_to: toIso(row.valid_to),
    temporal_level: row.temporal_level as any,
    valid_from_range_end: toIso(row.valid_from_range_end),
    is_hindsight: row.is_hindsight,
  };
}

function mapSpan(row: typeof schema.spans.$inferSelect): Span {
  return {
    id: row.id,
    revision_id: row.revision_id,
    ordinal: row.ordinal,
    start_off: row.start_off,
    end_off: row.end_off,
    text_exact: row.text_exact,
    prefix: row.prefix ?? undefined,
    suffix: row.suffix ?? undefined,
    token_count: row.token_count,
  };
}

function mapAnnotation(row: typeof schema.annotations.$inferSelect): Annotation {
  return {
    id: row.id,
    span_id: row.span_id,
    role: row.role as any,
    profile: row.profile as any,
    source: row.source as any,
    status: row.status as any,
    confidence: row.confidence ?? undefined,
    created_at: toIsoRequired(row.created_at),
  };
}

function mapFacet(row: typeof schema.facets.$inferSelect): Facet {
  return {
    id: row.id,
    entry_id: row.entry_id,
    revision_id: row.revision_id ?? undefined,
    key: row.key,
    value: row.value,
    source: row.source as any,
    status: row.status as any,
    confidence: row.confidence ?? undefined,
    source_span_id: row.source_span_id ?? undefined,
  };
}

function mapClaim(row: typeof schema.claims.$inferSelect): Claim {
  return {
    id: row.id,
    revision_id: row.revision_id,
    text: row.text,
    kind: row.kind as any,
    outcome_status: (row.outcome_status as any) ?? undefined,
    scope: (row.scope as any) ?? undefined,
    valid_from: toIso(row.valid_from),
    valid_to: toIso(row.valid_to),
    recorded_at: toIsoRequired(row.recorded_at),
    temporal_level: (row.temporal_level as any) ?? undefined,
    is_hindsight: row.is_hindsight,
    source_span_id: row.source_span_id ?? undefined,
    source: row.source as any,
    status: row.status as any,
  };
}

function mapRelation(row: typeof schema.relations.$inferSelect): Relation {
  return {
    id: row.id,
    src_claim: row.src_claim,
    dst_claim: row.dst_claim,
    type: row.type as any,
    scope: (row.scope as any) ?? undefined,
    status: row.status as any,
    recorded_at: toIsoRequired(row.recorded_at),
    valid_from: toIso(row.valid_from),
  };
}

function mapEvidence(row: typeof schema.evidence.$inferSelect): Evidence {
  return {
    id: row.id,
    entry_id: row.entry_id ?? undefined,
    span_id: row.span_id ?? undefined,
    claim_id: row.claim_id ?? undefined,
    kind: row.kind as any,
    url: row.url ?? undefined,
    media_id: row.media_id ?? undefined,
    verification: (row.verification as any) ?? undefined,
    verified_at: toIso(row.verified_at),
  };
}

function mapEscalation(row: typeof schema.escalations.$inferSelect): Escalation {
  return {
    id: row.id,
    question: row.question,
    query_class: row.query_class as any,
    facets: (row.facets as any) ?? undefined,
    draft: row.draft ?? undefined,
    final: row.final ?? undefined,
    draft_edit_distance: row.draft_edit_distance ?? undefined,
    citation_clicks: row.citation_clicks ?? 0,
    booked: row.booked ?? false,
    status: row.status as any,
    due_at: toIso(row.due_at),
    status_token: row.status_token ?? undefined,
    visitor_contact: row.visitor_contact ?? undefined,
    rejection_reason: row.rejection_reason ?? undefined,
    at: toIsoRequired(row.at),
  };
}

function mapBooking(row: typeof schema.bookings.$inferSelect): BookingRequest {
  return {
    id: row.id,
    topic: row.topic,
    visitor_name: row.visitor_name ?? undefined,
    visitor_contact: row.visitor_contact,
    facets: (row.facets as any) ?? undefined,
    preferred_time: row.preferred_time ?? undefined,
    notes: row.notes ?? undefined,
    status: row.status as any,
    at: toIsoRequired(row.at),
  };
}

function mapCorrection(row: typeof schema.correctionLog.$inferSelect): CorrectionLog {
  return {
    id: row.id,
    kind: (row.kind as any) ?? undefined,
    role: (row.role as any) ?? undefined,
    domain: row.domain ?? undefined,
    machine_confidence: row.machine_confidence ?? undefined,
    owner_action: row.owner_action as any,
    edit_distance: row.edit_distance ?? undefined,
    at: toIsoRequired(row.at),
  };
}

function mapCalibration(row: typeof schema.calibrationChanges.$inferSelect): CalibrationChange {
  return {
    id: row.id,
    parameter: row.parameter,
    old_value: row.old_value,
    new_value: row.new_value,
    evidence_count: row.evidence_count,
    applied_by: row.applied_by as any,
    reversible: row.reversible,
    at: toIsoRequired(row.at),
  };
}

function mapScopedConstraint(row: typeof schema.scopedConstraints.$inferSelect): ScopedConstraint {
  return {
    id: row.id,
    constraint: row.constraint as any,
    scope: row.scope as any,
    source_escalation: row.source_escalation ?? undefined,
    source_quote: row.source_quote ?? undefined,
    status: row.status as any,
    at: toIsoRequired(row.at),
  };
}

function mapTopologyReport(row: typeof schema.topologyReports.$inferSelect): TopologyReport {
  return {
    id: row.id,
    claim_a: row.claim_a,
    claim_b: row.claim_b,
    confidence: row.confidence,
    overlap: (row.overlap as any) ?? null,
    status: row.status as any,
    at: toIsoRequired(row.at),
  };
}

function mapImportJob(row: typeof schema.importJobs.$inferSelect): ImportJob {
  return {
    id: row.id,
    status: row.status as any,
    total_documents: row.total_documents,
    processed_count: row.processed_count,
    failed_count: row.failed_count,
    checkpoints: (row.checkpoints as any) || [],
    items: (row.items as any) || [],
    config: (row.config as any) || {},
    created_at: toIsoRequired(row.created_at),
    updated_at: toIsoRequired(row.updated_at),
  };
}

function mapGovernorLedger(row: typeof schema.governorLedger.$inferSelect): GovernorLedgerEntry {
  return {
    id: row.id,
    provider_id: row.provider_id,
    day_utc: row.day_utc,
    visitor_tokens: row.visitor_tokens,
    owner_tokens: row.owner_tokens,
    background_tokens: row.background_tokens,
    requests_count: row.requests_count,
    last_reset: toIsoRequired(row.last_reset),
    is_rate_limited_until: toIso(row.is_rate_limited_until),
    effective_tpm_discount: row.effective_tpm_discount,
    updated_at: toIsoRequired(row.updated_at),
  };
}

/**
 * PostgreSQL + pgvector persistence repository implementing IPortfolioRepository (§9, §10.4, OSR-14).
 */
export class PostgresPortfolioRepository implements IPortfolioRepository {
  private db: LimnDb;

  constructor(customDbOrUrl?: LimnDb | string) {
    if (typeof customDbOrUrl === 'string') {
      this.db = createDrizzleDb(customDbOrUrl);
    } else {
      this.db = customDbOrUrl ?? (process.env.DATABASE_URL ? createDrizzleDb() : getDefaultDb());
    }
  }

  // --- Entries & Revisions ---
  async createEntry(
    e: Omit<Entry, 'id' | 'created_at'>,
    rev: Omit<EntryRevision, 'id' | 'entry_id' | 'written_at'> & { written_at?: string }
  ): Promise<{ entry: Entry; revision: EntryRevision }> {
    const existing = await this.getEntryBySlug(e.slug);
    if (existing) {
      throw new Error(`Duplicate entry slug: '${e.slug}' already exists`);
    }

    const now = new Date();
    const writtenAt = rev.written_at ? new Date(rev.written_at) : now;

    const [entryRow] = await this.db
      .insert(schema.entries)
      .values({
        id: (e as any).id ?? undefined,
        slug: e.slug,
        title: e.title ?? 'Untitled',
        profile: e.profile ?? 'case-study',
        view: (e.view as any) ?? 'article',
        visibility: e.visibility ?? 'private',
        build_meta: e.build_meta ?? null,
        created_at: (e as any).created_at ? new Date((e as any).created_at) : writtenAt,
      })
      .returning();

    const [revRow] = await this.db
      .insert(schema.entryRevisions)
      .values({
        id: (rev as any).id ?? undefined,
        entry_id: entryRow.id,
        body_md: rev.body_md,
        body_hash: rev.body_hash,
        written_at: writtenAt,
        valid_from: toDate(rev.valid_from),
        valid_to: toDate(rev.valid_to),
        temporal_level: rev.temporal_level ?? 'estimated',
        valid_from_range_end: toDate(rev.valid_from_range_end),
        is_hindsight: rev.is_hindsight ?? false,
      })
      .returning();

    await this.db
      .update(schema.entries)
      .set({ current_revision_id: revRow.id })
      .where(eq(schema.entries.id, entryRow.id));
    await pgSyncRevisionMediaReferences(this.db, entryRow.id, revRow.id, rev.body_md);
    entryRow.current_revision_id = revRow.id;
    return {
      entry: mapEntry(entryRow),
      revision: mapRevision(revRow),
    };
  }

  async getEntryBySlug(
    slug: string,
    allowedVisibilities?: Visibility[]
  ): Promise<{ entry: Entry; currentRevision: EntryRevision | null } | null> {
    const rows = await this.db.select().from(schema.entries).where(eq(schema.entries.slug, slug));
    if (rows.length === 0) return null;
    const entry = mapEntry(rows[0]);
    if (allowedVisibilities && !allowedVisibilities.includes(entry.visibility)) {
      return null;
    }
    let currentRevision: EntryRevision | null = null;
    if (entry.current_revision_id) {
      const revRows = await this.db
        .select()
        .from(schema.entryRevisions)
        .where(eq(schema.entryRevisions.id, entry.current_revision_id));
      if (revRows.length > 0) {
        currentRevision = mapRevision(revRows[0]);
      }
    }
    return { entry, currentRevision };
  }

  async getEntry(
    id: string,
    allowedVisibilities?: Visibility[]
  ): Promise<{ entry: Entry; currentRevision: EntryRevision | null } | null> {
    const rows = await this.db.select().from(schema.entries).where(eq(schema.entries.id, id));
    if (rows.length === 0) return null;
    const entry = mapEntry(rows[0]);
    if (allowedVisibilities && !allowedVisibilities.includes(entry.visibility)) {
      return null;
    }
    let currentRevision: EntryRevision | null = null;
    if (entry.current_revision_id) {
      const revRows = await this.db
        .select()
        .from(schema.entryRevisions)
        .where(eq(schema.entryRevisions.id, entry.current_revision_id));
      if (revRows.length > 0) {
        currentRevision = mapRevision(revRows[0]);
      }
    }
    return { entry, currentRevision };
  }

  async updateEntry(id: string, updates: Partial<Entry>): Promise<Entry | null> {
    const updatesObj: any = {};
    if (updates.slug !== undefined) updatesObj.slug = updates.slug;
    if (updates.title !== undefined) updatesObj.title = updates.title;
    if (updates.profile !== undefined) updatesObj.profile = updates.profile;
    if (updates.view !== undefined) updatesObj.view = updates.view;
    if (updates.visibility !== undefined) updatesObj.visibility = updates.visibility;
    if (updates.build_meta !== undefined) updatesObj.build_meta = updates.build_meta ?? null;
    if (updates.current_revision_id !== undefined) updatesObj.current_revision_id = updates.current_revision_id ?? null;

    const [updated] = await this.db
      .update(schema.entries)
      .set(updatesObj)
      .where(eq(schema.entries.id, id))
      .returning();
    if (updated) await pgSyncEntryMediaReferences(this.db, id);
    return updated ? mapEntry(updated) : null;
  }

  async deleteEntry(id: string): Promise<{
    deletedRevisions: number;
    deletedSpans: number;
    deletedClaims: number;
    deletedRelations: number;
    deletedFacets: number;
  }> {
    const revRows = await this.db
      .select({ id: schema.entryRevisions.id })
      .from(schema.entryRevisions)
      .where(eq(schema.entryRevisions.entry_id, id));
    const revIds = revRows.map((r) => r.id);

    let deletedSpans = 0;
    let deletedClaims = 0;
    let deletedRelations = 0;

    if (revIds.length > 0) {
      const spanRows = await this.db
        .select({ id: schema.spans.id })
        .from(schema.spans)
        .where(inArray(schema.spans.revision_id, revIds));
      deletedSpans = spanRows.length;

      const claimRows = await this.db
        .select({ id: schema.claims.id })
        .from(schema.claims)
        .where(inArray(schema.claims.revision_id, revIds));
      deletedClaims = claimRows.length;

      const claimIds = claimRows.map((c) => c.id);
      if (claimIds.length > 0) {
        const relRows = await this.db
          .select({ id: schema.relations.id })
          .from(schema.relations)
          .where(or(inArray(schema.relations.src_claim, claimIds), inArray(schema.relations.dst_claim, claimIds)));
        deletedRelations = relRows.length;
      }
    }

    const facetRows = await this.db
      .select({ id: schema.facets.id })
      .from(schema.facets)
      .where(eq(schema.facets.entry_id, id));
    const deletedFacets = facetRows.length;

    await this.db.delete(schema.entries).where(eq(schema.entries.id, id));

    return {
      deletedRevisions: revIds.length,
      deletedSpans,
      deletedClaims,
      deletedRelations,
      deletedFacets,
    };
  }

  async listEntries(filter?: { visibility?: Visibility[]; type?: SectionId }): Promise<Entry[]> {
    let query = this.db.select().from(schema.entries);
    const conditions: any[] = [];
    if (filter?.visibility && filter.visibility.length > 0) {
      conditions.push(inArray(schema.entries.visibility, filter.visibility));
    }
    const rows = conditions.length > 0
      ? await query.where(and(...conditions)).orderBy(desc(schema.entries.created_at))
      : await query.orderBy(desc(schema.entries.created_at));
    let mapped = rows.map(mapEntry);
    if (filter?.type) {
      mapped = mapped.filter((e) => resolveEntrySection(e.profile).id === filter.type);
    }
    return mapped;
  }

  async createRevision(
    entry_id: string,
    rev: Omit<EntryRevision, 'id' | 'entry_id' | 'written_at'> & { written_at?: string }
  ): Promise<EntryRevision> {
    const now = new Date();
    const writtenAt = rev.written_at ? new Date(rev.written_at) : now;

    const [row] = await this.db
      .insert(schema.entryRevisions)
      .values({
        id: (rev as any).id ?? undefined,
        entry_id,
        body_md: rev.body_md,
        body_hash: rev.body_hash,
        written_at: writtenAt,
        valid_from: toDate(rev.valid_from),
        valid_to: toDate(rev.valid_to),
        temporal_level: rev.temporal_level ?? 'estimated',
        valid_from_range_end: toDate(rev.valid_from_range_end),
        is_hindsight: rev.is_hindsight ?? false,
      })
      .returning();

    await this.db
      .update(schema.entries)
      .set({ current_revision_id: row.id })
      .where(eq(schema.entries.id, entry_id));
    await pgSyncRevisionMediaReferences(this.db, entry_id, row.id, rev.body_md);
    return mapRevision(row);
  }

  async getRevisions(entry_id: string): Promise<EntryRevision[]> {
    const rows = await this.db
      .select()
      .from(schema.entryRevisions)
      .where(eq(schema.entryRevisions.entry_id, entry_id))
      .orderBy(desc(schema.entryRevisions.written_at));
    return rows.map(mapRevision);
  }

  // --- Spans & Annotations ---
  async saveSpans(spansList: Omit<Span, 'id'>[]): Promise<Span[]> {
    if (spansList.length === 0) return [];
    const rows = await this.db
      .insert(schema.spans)
      .values(
        spansList.map((s) => ({
          id: (s as any).id ?? undefined,
          revision_id: s.revision_id,
          ordinal: s.ordinal,
          start_off: s.start_off,
          end_off: s.end_off,
          text_exact: s.text_exact,
          prefix: s.prefix ?? null,
          suffix: s.suffix ?? null,
          token_count: s.token_count,
        }))
      )
      .returning();
    return rows.map(mapSpan);
  }

  async getSpans(revision_id: string): Promise<Span[]> {
    const rows = await this.db
      .select()
      .from(schema.spans)
      .where(eq(schema.spans.revision_id, revision_id))
      .orderBy(schema.spans.ordinal);
    return rows.map(mapSpan);
  }

  async saveAnnotation(a: Omit<Annotation, 'id' | 'created_at'>): Promise<Annotation> {
    const [row] = await this.db
      .insert(schema.annotations)
      .values({
        id: (a as any).id ?? undefined,
        span_id: a.span_id,
        role: a.role,
        profile: a.profile,
        source: a.source,
        status: a.status,
        confidence: a.confidence ?? null,
        created_at: (a as any).created_at ? new Date((a as any).created_at) : undefined,
      })
      .returning();
    return mapAnnotation(row);
  }

  async updateAnnotation(id: string, updates: Partial<Annotation>): Promise<Annotation | null> {
    const updatesObj: any = {};
    if (updates.status !== undefined) updatesObj.status = updates.status;
    if (updates.role !== undefined) updatesObj.role = updates.role;
    if (updates.profile !== undefined) updatesObj.profile = updates.profile;
    if (updates.confidence !== undefined) updatesObj.confidence = updates.confidence;

    const [updated] = await this.db
      .update(schema.annotations)
      .set(updatesObj)
      .where(eq(schema.annotations.id, id))
      .returning();
    return updated ? mapAnnotation(updated) : null;
  }

  async getAnnotations(span_id: string): Promise<Annotation[]> {
    const rows = await this.db
      .select()
      .from(schema.annotations)
      .where(eq(schema.annotations.span_id, span_id));
    return rows.map(mapAnnotation);
  }

  async listAnnotationsForRevision(revision_id: string): Promise<Annotation[]> {
    const spansList = await this.getSpans(revision_id);
    if (spansList.length === 0) return [];
    const spanIds = spansList.map((s) => s.id);
    const rows = await this.db
      .select()
      .from(schema.annotations)
      .where(inArray(schema.annotations.span_id, spanIds));
    return rows.map(mapAnnotation);
  }

  // --- Facets ---
  async saveFacet(f: Omit<Facet, 'id'>): Promise<Facet> {
    const [row] = await this.db
      .insert(schema.facets)
      .values({
        id: (f as any).id ?? undefined,
        entry_id: f.entry_id,
        revision_id: f.revision_id ?? null,
        key: f.key,
        value: f.value,
        source: f.source,
        status: f.status,
        confidence: f.confidence ?? null,
        source_span_id: f.source_span_id ?? null,
      })
      .returning();
    return mapFacet(row);
  }

  async updateFacet(id: string, updates: Partial<Facet>): Promise<Facet | null> {
    const updatesObj: any = {};
    if (updates.key !== undefined) updatesObj.key = updates.key;
    if (updates.value !== undefined) updatesObj.value = updates.value;
    if (updates.status !== undefined) updatesObj.status = updates.status;
    if (updates.confidence !== undefined) updatesObj.confidence = updates.confidence;

    const [updated] = await this.db
      .update(schema.facets)
      .set(updatesObj)
      .where(eq(schema.facets.id, id))
      .returning();
    return updated ? mapFacet(updated) : null;
  }

  async getFacetsForEntry(entry_id: string): Promise<Facet[]> {
    const rows = await this.db
      .select()
      .from(schema.facets)
      .where(eq(schema.facets.entry_id, entry_id));
    return rows.map(mapFacet);
  }

  // --- Claims & Relations ---
  async saveClaim(c: Omit<Claim, 'id' | 'recorded_at'>): Promise<Claim> {
    const [row] = await this.db
      .insert(schema.claims)
      .values({
        id: (c as any).id ?? undefined,
        revision_id: c.revision_id,
        text: c.text,
        kind: c.kind,
        outcome_status: c.outcome_status ?? null,
        scope: c.scope ?? null,
        valid_from: toDate(c.valid_from),
        valid_to: toDate(c.valid_to),
        temporal_level: c.temporal_level ?? null,
        is_hindsight: c.is_hindsight ?? false,
        source_span_id: c.source_span_id ?? null,
        source: c.source,
        status: c.status,
        recorded_at: (c as any).recorded_at ? new Date((c as any).recorded_at) : undefined,
      })
      .returning();
    return mapClaim(row);
  }

  async updateClaim(id: string, updates: Partial<Claim>): Promise<Claim | null> {
    const updatesObj: any = {};
    if (updates.text !== undefined) updatesObj.text = updates.text;
    if (updates.kind !== undefined) updatesObj.kind = updates.kind;
    if (updates.outcome_status !== undefined) updatesObj.outcome_status = updates.outcome_status;
    if (updates.scope !== undefined) updatesObj.scope = updates.scope;
    if (updates.status !== undefined) updatesObj.status = updates.status;
    if (updates.valid_from !== undefined) updatesObj.valid_from = toDate(updates.valid_from);
    if (updates.valid_to !== undefined) updatesObj.valid_to = toDate(updates.valid_to);

    const [updated] = await this.db
      .update(schema.claims)
      .set(updatesObj)
      .where(eq(schema.claims.id, id))
      .returning();
    return updated ? mapClaim(updated) : null;
  }

  async getClaimsForRevision(revision_id: string): Promise<Claim[]> {
    const rows = await this.db
      .select()
      .from(schema.claims)
      .where(eq(schema.claims.revision_id, revision_id));
    return rows.map(mapClaim);
  }

  async listClaimsForEntry(entry_id: string): Promise<Claim[]> {
    const revRows = await this.db
      .select({ id: schema.entryRevisions.id })
      .from(schema.entryRevisions)
      .where(eq(schema.entryRevisions.entry_id, entry_id));
    if (revRows.length === 0) return [];
    const revIds = revRows.map((r) => r.id);
    const rows = await this.db
      .select()
      .from(schema.claims)
      .where(inArray(schema.claims.revision_id, revIds));
    return rows.map(mapClaim);
  }

  async saveRelation(r: Omit<Relation, 'id' | 'recorded_at'>): Promise<Relation> {
    const [row] = await this.db
      .insert(schema.relations)
      .values({
        id: (r as any).id ?? undefined,
        src_claim: r.src_claim,
        dst_claim: r.dst_claim,
        type: r.type,
        scope: r.scope ?? null,
        status: r.status,
        valid_from: toDate(r.valid_from),
        recorded_at: (r as any).recorded_at ? new Date((r as any).recorded_at) : undefined,
      })
      .returning();
    return mapRelation(row);
  }

  async updateRelation(id: string, updates: Partial<Relation>): Promise<Relation | null> {
    const patch: Record<string, any> = {};
    if (updates.type !== undefined) patch.type = updates.type;
    if (updates.status !== undefined) patch.status = updates.status;
    if (updates.scope !== undefined) patch.scope = updates.scope;
    if (updates.valid_from !== undefined) patch.valid_from = toDate(updates.valid_from);
    if (Object.keys(patch).length === 0) {
      const [existing] = await this.db.select().from(schema.relations).where(eq(schema.relations.id, id));
      return existing ? mapRelation(existing) : null;
    }
    const [row] = await this.db.update(schema.relations).set(patch).where(eq(schema.relations.id, id)).returning();
    return row ? mapRelation(row) : null;
  }

  async getRelationsForClaim(claim_id: string): Promise<Relation[]> {
    const rows = await this.db
      .select()
      .from(schema.relations)
      .where(or(eq(schema.relations.src_claim, claim_id), eq(schema.relations.dst_claim, claim_id)));
    return rows.map(mapRelation);
  }

  async listAcceptedRelations(): Promise<Relation[]> {
    const relRows = await this.db
      .select()
      .from(schema.relations)
      .where(eq(schema.relations.status, 'accepted'));

    if (relRows.length === 0) return [];

    const dstClaimIds = Array.from(new Set(relRows.map((r) => r.dst_claim)));
    const claimRows = await this.db
      .select()
      .from(schema.claims)
      .where(inArray(schema.claims.id, dstClaimIds));
    const claimMap = new Map(claimRows.map((c) => [c.id, c]));

    const revIds = Array.from(new Set(claimRows.map((c) => c.revision_id)));
    const revRows = revIds.length > 0
      ? await this.db.select().from(schema.entryRevisions).where(inArray(schema.entryRevisions.id, revIds))
      : [];
    const revMap = new Map(revRows.map((r) => [r.id, r]));

    const entryIds = Array.from(new Set(revRows.map((r) => r.entry_id)));
    const entryRows = entryIds.length > 0
      ? await this.db.select().from(schema.entries).where(inArray(schema.entries.id, entryIds))
      : [];
    const entryMap = new Map(entryRows.map((e) => [e.id, e]));

    return relRows.map((r) => {
      const dstClaim = claimMap.get(r.dst_claim);
      const dstRev = dstClaim ? revMap.get(dstClaim.revision_id) : undefined;
      const dstEntry = dstRev ? entryMap.get(dstRev.entry_id) : undefined;

      return {
        ...mapRelation(r),
        ...(dstClaim ? { dst_claim_text: dstClaim.text, dst_claim_scope: dstClaim.scope as any } : {}),
        ...(dstEntry ? { dst_entry_slug: dstEntry.slug, dst_entry_title: dstEntry.title } : {}),
        ...(dstRev ? { dst_written_at: toIso(dstRev.written_at) } : {}),
      };
    });
  }

  // --- Evidence ---
  async saveEvidence(ev: Omit<Evidence, 'id'>): Promise<Evidence> {
    const [row] = await this.db
      .insert(schema.evidence)
      .values({
        id: (ev as any).id ?? undefined,
        entry_id: ev.entry_id ?? null,
        span_id: ev.span_id ?? null,
        claim_id: ev.claim_id ?? null,
        kind: ev.kind,
        url: ev.url ?? null,
        media_id: ev.media_id ?? null,
        verification: ev.verification ?? null,
        verified_at: toDate(ev.verified_at),
      })
      .returning();
    return mapEvidence(row);
  }

  async getEvidenceForEntry(entry_id: string): Promise<Evidence[]> {
    const rows = await this.db
      .select()
      .from(schema.evidence)
      .where(eq(schema.evidence.entry_id, entry_id));
    return rows.map(mapEvidence);
  }

  // --- Media Assets ---
  saveMedia(m: Omit<MediaAsset, 'id'>): Promise<MediaAsset> { return pgSaveMedia(this.db, m); }
  updateMedia(id: string, updates: { alt_text?: string | null; caption?: string | null }): Promise<MediaAsset | null> { return pgUpdateMedia(this.db, id, updates); }
  getMedia(id: string): Promise<MediaAsset | null> { return pgGetMedia(this.db, id); }
  listMedia(): Promise<MediaAsset[]> { return pgListMedia(this.db); }
  deleteMedia(id: string): Promise<boolean> { return pgDeleteMedia(this.db, id); }
  getTotalMediaBytes(): Promise<number> { return pgGetTotalMediaBytes(this.db); }

  // --- Operational ---
  async saveEscalation(esc: Omit<Escalation, 'id' | 'at'>): Promise<Escalation> {
    const [row] = await this.db
      .insert(schema.escalations)
      .values({
        id: (esc as any).id ?? undefined,
        question: esc.question,
        query_class: esc.query_class,
        facets: esc.facets ?? null,
        draft: esc.draft ?? null,
        final: esc.final ?? null,
        draft_edit_distance: esc.draft_edit_distance ?? null,
        citation_clicks: esc.citation_clicks ?? 0,
        booked: esc.booked ?? false,
        status: esc.status,
        due_at: toDate(esc.due_at),
        status_token: esc.status_token ?? null,
        visitor_contact: esc.visitor_contact ?? null,
        rejection_reason: esc.rejection_reason ?? null,
        at: (esc as any).at ? new Date((esc as any).at) : undefined,
      })
      .returning();
    return mapEscalation(row);
  }

  async getEscalations(status?: string): Promise<Escalation[]> {
    let query = this.db.select().from(schema.escalations);
    const rows = status
      ? await query.where(eq(schema.escalations.status, status)).orderBy(desc(schema.escalations.at))
      : await query.orderBy(desc(schema.escalations.at));
    return rows.map(mapEscalation);
  }

  async getEscalation(id: string): Promise<Escalation | null> {
    const rows = await this.db.select().from(schema.escalations).where(eq(schema.escalations.id, id));
    return rows.length > 0 ? mapEscalation(rows[0]) : null;
  }

  async getEscalationByStatusToken(token: string): Promise<Escalation | null> {
    const rows = await this.db.select().from(schema.escalations).where(eq(schema.escalations.status_token, token));
    return rows.length > 0 ? mapEscalation(rows[0]) : null;
  }

  async updateEscalation(id: string, updates: Partial<Escalation>): Promise<Escalation> {
    const updatesObj: any = {};
    if (updates.status !== undefined) updatesObj.status = updates.status;
    if (updates.draft !== undefined) updatesObj.draft = updates.draft;
    if (updates.final !== undefined) updatesObj.final = updates.final;
    if (updates.draft_edit_distance !== undefined) updatesObj.draft_edit_distance = updates.draft_edit_distance;
    if (updates.citation_clicks !== undefined) updatesObj.citation_clicks = updates.citation_clicks;
    if (updates.booked !== undefined) updatesObj.booked = updates.booked;
    if (updates.due_at !== undefined) updatesObj.due_at = toDate(updates.due_at);
    if (updates.status_token !== undefined) updatesObj.status_token = updates.status_token;
    if (updates.visitor_contact !== undefined) updatesObj.visitor_contact = updates.visitor_contact;
    if (updates.rejection_reason !== undefined) updatesObj.rejection_reason = updates.rejection_reason;

    const [updated] = await this.db
      .update(schema.escalations)
      .set(updatesObj)
      .where(eq(schema.escalations.id, id))
      .returning();
    if (!updated) throw new Error(`Escalation ${id} not found`);
    return mapEscalation(updated);
  }

  async saveBooking(booking: Omit<BookingRequest, 'id' | 'at'>): Promise<BookingRequest> {
    const [row] = await this.db
      .insert(schema.bookings)
      .values({
        id: (booking as any).id ?? undefined,
        topic: booking.topic,
        visitor_name: booking.visitor_name ?? null,
        visitor_contact: booking.visitor_contact,
        facets: booking.facets ?? null,
        preferred_time: booking.preferred_time ?? null,
        notes: booking.notes ?? null,
        status: booking.status ?? 'pending',
        at: (booking as any).at ? new Date((booking as any).at) : undefined,
      })
      .returning();
    return mapBooking(row);
  }

  async getBookings(status?: string): Promise<BookingRequest[]> {
    let query = this.db.select().from(schema.bookings);
    const rows = status
      ? await query.where(eq(schema.bookings.status, status)).orderBy(desc(schema.bookings.at))
      : await query.orderBy(desc(schema.bookings.at));
    return rows.map(mapBooking);
  }

  async getBooking(id: string): Promise<BookingRequest | null> {
    const rows = await this.db.select().from(schema.bookings).where(eq(schema.bookings.id, id));
    return rows.length > 0 ? mapBooking(rows[0]) : null;
  }

  async saveCorrection(log: Omit<CorrectionLog, 'id' | 'at'>): Promise<CorrectionLog> {
    const [row] = await this.db
      .insert(schema.correctionLog)
      .values({
        id: (log as any).id ?? undefined,
        kind: log.kind ?? null,
        role: log.role ?? null,
        domain: log.domain ?? null,
        machine_confidence: log.machine_confidence ?? null,
        owner_action: log.owner_action,
        edit_distance: log.edit_distance ?? null,
        at: (log as any).at ? new Date((log as any).at) : undefined,
      })
      .returning();
    return mapCorrection(row);
  }

  async getCorrectionLogs(kind?: string): Promise<CorrectionLog[]> {
    let query = this.db.select().from(schema.correctionLog);
    const rows = kind
      ? await query.where(eq(schema.correctionLog.kind, kind)).orderBy(desc(schema.correctionLog.at))
      : await query.orderBy(desc(schema.correctionLog.at));
    return rows.map(mapCorrection);
  }

  async saveCalibrationChange(c: Omit<CalibrationChange, 'id' | 'at'>): Promise<CalibrationChange> {
    const [row] = await this.db
      .insert(schema.calibrationChanges)
      .values({
        id: (c as any).id ?? undefined,
        parameter: c.parameter,
        old_value: c.old_value,
        new_value: c.new_value,
        evidence_count: c.evidence_count,
        applied_by: c.applied_by,
        reversible: c.reversible,
        at: (c as any).at ? new Date((c as any).at) : undefined,
      })
      .returning();
    return mapCalibration(row);
  }

  async getCalibrationChanges(): Promise<CalibrationChange[]> {
    const rows = await this.db
      .select()
      .from(schema.calibrationChanges)
      .orderBy(desc(schema.calibrationChanges.at));
    return rows.map(mapCalibration);
  }

  async saveScopedConstraint(sc: Omit<ScopedConstraint, 'id' | 'at'>): Promise<ScopedConstraint> {
    const [row] = await this.db
      .insert(schema.scopedConstraints)
      .values({
        id: (sc as any).id ?? undefined,
        constraint: sc.constraint,
        scope: sc.scope,
        source_escalation: sc.source_escalation ?? null,
        source_quote: sc.source_quote ?? null,
        status: sc.status,
        at: (sc as any).at ? new Date((sc as any).at) : undefined,
      })
      .returning();
    return mapScopedConstraint(row);
  }

  async getScopedConstraints(status?: string): Promise<ScopedConstraint[]> {
    let query = this.db.select().from(schema.scopedConstraints);
    const rows = status
      ? await query.where(eq(schema.scopedConstraints.status, status)).orderBy(desc(schema.scopedConstraints.at))
      : await query.orderBy(desc(schema.scopedConstraints.at));
    return rows.map(mapScopedConstraint);
  }

  async updateScopedConstraint(id: string, updates: Partial<Pick<ScopedConstraint, 'status'>>): Promise<ScopedConstraint | null> {
    const [row] = await this.db
      .update(schema.scopedConstraints)
      .set(updates)
      .where(eq(schema.scopedConstraints.id, id))
      .returning();
    return row ? mapScopedConstraint(row) : null;
  }

  async saveTopologyReport(report: Omit<TopologyReport, 'id' | 'at'>): Promise<TopologyReport> {
    const [row] = await this.db
      .insert(schema.topologyReports)
      .values({
        id: (report as any).id ?? undefined,
        claim_a: report.claim_a,
        claim_b: report.claim_b,
        confidence: report.confidence,
        overlap: report.overlap ?? null,
        status: report.status,
        at: (report as any).at ? new Date((report as any).at) : undefined,
      })
      .returning();
    return mapTopologyReport(row);
  }

  async getTopologyReports(status?: string): Promise<TopologyReport[]> {
    let query = this.db.select().from(schema.topologyReports);
    const rows = status
      ? await query.where(eq(schema.topologyReports.status, status)).orderBy(desc(schema.topologyReports.confidence))
      : await query.orderBy(desc(schema.topologyReports.confidence));
    return rows.map(mapTopologyReport);
  }

  async updateTopologyReport(id: string, updates: Partial<TopologyReport>): Promise<TopologyReport | null> {
    const patch: Record<string, any> = {};
    if (updates.status !== undefined) patch.status = updates.status;
    if (updates.confidence !== undefined) patch.confidence = updates.confidence;
    if (updates.overlap !== undefined) patch.overlap = updates.overlap;
    if (Object.keys(patch).length === 0) {
      const [existing] = await this.db.select().from(schema.topologyReports).where(eq(schema.topologyReports.id, id));
      return existing ? mapTopologyReport(existing) : null;
    }
    const [row] = await this.db
      .update(schema.topologyReports)
      .set(patch)
      .where(eq(schema.topologyReports.id, id))
      .returning();
    return row ? mapTopologyReport(row) : null;
  }

  async createImportJob(job: Omit<ImportJob, 'id' | 'created_at' | 'updated_at'>): Promise<ImportJob> {
    const [row] = await this.db
      .insert(schema.importJobs)
      .values({
        id: (job as any).id ?? crypto.randomUUID(),
        status: job.status,
        total_documents: job.total_documents,
        processed_count: job.processed_count,
        failed_count: job.failed_count,
        checkpoints: job.checkpoints as any,
        items: job.items as any,
        config: job.config as any,
      })
      .returning();
    return mapImportJob(row);
  }

  async getImportJob(id: string): Promise<ImportJob | null> {
    const [row] = await this.db.select().from(schema.importJobs).where(eq(schema.importJobs.id, id));
    return row ? mapImportJob(row) : null;
  }

  async updateImportJob(id: string, updates: Partial<ImportJob>): Promise<ImportJob | null> {
    const updateValues: Record<string, any> = {
      updated_at: new Date(),
    };
    if (updates.status !== undefined) updateValues.status = updates.status;
    if (updates.processed_count !== undefined) updateValues.processed_count = updates.processed_count;
    if (updates.failed_count !== undefined) updateValues.failed_count = updates.failed_count;
    if (updates.checkpoints !== undefined) updateValues.checkpoints = updates.checkpoints;
    if (updates.items !== undefined) updateValues.items = updates.items;
    if (updates.config !== undefined) updateValues.config = updates.config;

    const [row] = await this.db
      .update(schema.importJobs)
      .set(updateValues)
      .where(eq(schema.importJobs.id, id))
      .returning();
    return row ? mapImportJob(row) : null;
  }

  // --- Hybrid Search & Graph Traversal (§10.4) ---
  async hybridSearch(
    query: string,
    options: {
      visibility: Visibility[];
      as_of_date?: string | Date;
      limit?: number;
      embedding?: number[];
    }
  ): Promise<SearchResult[]> {
    const limit = options.limit ?? 10;
    const queryTokens = query.toLowerCase().split(/\s+/).filter(Boolean);

    // Fetch entries matching visibility
    const entriesRows = await this.db
      .select()
      .from(schema.entries)
      .where(inArray(schema.entries.visibility, options.visibility));
    if (entriesRows.length === 0) return [];

    const entryIds = entriesRows.map((e) => e.id);
    const entryMap = new Map(entriesRows.map((e) => [e.id, mapEntry(e)]));

    // Fetch revisions for these entries
    const revRows = await this.db
      .select()
      .from(schema.entryRevisions)
      .where(inArray(schema.entryRevisions.entry_id, entryIds));
    if (revRows.length === 0) return [];

    // Filter by temporal validity if as_of_date is provided
    const validRevRows: typeof schema.entryRevisions.$inferSelect[] = [];
    for (const r of revRows) {
      const mappedRev = mapRevision(r);
      if (options.as_of_date) {
        const check = isTemporallyValid(mappedRev, options.as_of_date);
        if (check.valid) {
          validRevRows.push(r);
        }
      } else {
        validRevRows.push(r);
      }
    }
    if (validRevRows.length === 0) return [];

    const revIds = validRevRows.map((r) => r.id);
    const revMap = new Map(validRevRows.map((r) => [r.id, mapRevision(r)]));

    // Fetch spans for valid revisions
    const spanRows = await this.db
      .select()
      .from(schema.spans)
      .where(inArray(schema.spans.revision_id, revIds));
    if (spanRows.length === 0) return [];

    // Compute BM25 simulated keyword scores
    const scoredSpans: Array<{
      span: Span;
      entry: Entry;
      revision: EntryRevision;
      bm25Score: number;
      similarity: number;
    }> = [];

    for (const spanRow of spanRows) {
      const span = mapSpan(spanRow);
      const rev = revMap.get(span.revision_id);
      if (!rev) continue;
      const entry = entryMap.get(rev.entry_id);
      if (!entry) continue;

      const textLower = span.text_exact.toLowerCase();
      let matchCount = 0;
      for (const token of queryTokens) {
        if (textLower.includes(token)) matchCount++;
      }

      const bm25Score = queryTokens.length > 0 ? matchCount / queryTokens.length : 0;
      scoredSpans.push({
        span,
        entry,
        revision: rev,
        bm25Score,
        similarity: 0,
      });
    }

    // Sort by BM25
    scoredSpans.sort((a, b) => b.bm25Score - a.bm25Score);

    // Compute Reciprocal Rank Fusion (RRF)
    const results: SearchResult[] = scoredSpans.map((item, index) => {
      const bm25Rank = index + 1;
      const rrfScore = item.bm25Score > 0 ? 1 / (60 + bm25Rank) : 0;
      return {
        ...item,
        rrfScore,
      };
    });

    return results
      .filter((r) => r.bm25Score > 0 || !query.trim())
      .sort((a, b) => b.rrfScore - a.rrfScore)
      .slice(0, limit);
  }

  async temporalExpand(options: TemporalExpandOptions): Promise<Claim[]> {
    const hops = options.hops ?? options.max_hops ?? 2;
    const seeds = options.seedClaimIds ?? options.seed_claim_ids ?? [];
    const visitedClaimIds = new Set<string>(seeds);
    let frontier = Array.from(visitedClaimIds);

    for (let hop = 0; hop < hops; hop++) {
      if (frontier.length === 0) break;

      const relRows = await this.db
        .select()
        .from(schema.relations)
        .where(
          and(
            eq(schema.relations.status, 'accepted'),
            or(inArray(schema.relations.src_claim, frontier), inArray(schema.relations.dst_claim, frontier))
          )
        );

      const nextFrontier: string[] = [];
      for (const rel of relRows) {
        const neighborId = frontier.includes(rel.src_claim) ? rel.dst_claim : rel.src_claim;
        if (!visitedClaimIds.has(neighborId)) {
          visitedClaimIds.add(neighborId);
          nextFrontier.push(neighborId);
        }
      }
      frontier = nextFrontier;
    }

    const allClaimIds = Array.from(visitedClaimIds);
    if (allClaimIds.length === 0) return [];

    const claimRows = await this.db
      .select()
      .from(schema.claims)
      .where(inArray(schema.claims.id, allClaimIds));

    // Filter by temporal validity as of t_q
    const validClaims: Claim[] = [];
    for (const c of claimRows) {
      const claim = mapClaim(c);
      const revRows = await this.db
        .select()
        .from(schema.entryRevisions)
        .where(eq(schema.entryRevisions.id, claim.revision_id));
      if (revRows.length > 0) {
        const rev = mapRevision(revRows[0]);
        const check = isTemporallyValid(rev, options.t_q);
        if (check.valid) {
          validClaims.push(claim);
        }
      } else {
        validClaims.push(claim);
      }
    }

    return validClaims;
  }

  // --- Vectors & Embeddings (§8, Fix 8, P3) ---
  private defaultEmbeddingSetId: string | null = null;

  private async getOrCreateDefaultEmbeddingSet(
    modelId = 'local-onnx/bge-small-en-v1.5',
    modelVersion = '1.5.0',
    dim = 384
  ): Promise<string> {
    if (this.defaultEmbeddingSetId) return this.defaultEmbeddingSetId;

    const existing = await this.db
      .select()
      .from(schema.embeddingSets)
      .where(eq(schema.embeddingSets.model_id, modelId))
      .limit(1);

    if (existing.length > 0) {
      this.defaultEmbeddingSetId = existing[0].id;
      return existing[0].id;
    }

    const [created] = await this.db
      .insert(schema.embeddingSets)
      .values({
        model_id: modelId,
        model_version: modelVersion,
        dim,
        status: 'active',
      })
      .returning();

    this.defaultEmbeddingSetId = created.id;
    return created.id;
  }

  async saveChunkVectors(vectors: Array<{
    chunk_id: string;
    vector: number[];
    text_snippet: string;
    model_id?: string;
    model_version?: string;
    dim?: number;
  }>): Promise<ChunkVectorRecord[]> {
    if (vectors.length === 0) return [];

    const embeddingSetId = await this.getOrCreateDefaultEmbeddingSet(
      vectors[0].model_id,
      vectors[0].model_version,
      vectors[0].dim
    );

    const values = vectors.map((v) => ({
      id: (v as any).id ?? undefined,
      chunk_id: v.chunk_id,
      embedding_set_id: embeddingSetId,
      vector: v.vector,
      text_snippet: v.text_snippet,
    }));

    const rows = await this.db
      .insert(schema.chunkVectors)
      .values(values)
      .returning();

    return rows.map((r) => ({
      id: r.id,
      chunk_id: r.chunk_id,
      vector: r.vector,
      text_snippet: r.text_snippet,
      embedding_set_id: r.embedding_set_id,
    }));
  }

  async getChunkVectors(chunk_id: string): Promise<ChunkVectorRecord[]> {
    const rows = await this.db
      .select()
      .from(schema.chunkVectors)
      .where(eq(schema.chunkVectors.chunk_id, chunk_id));

    return rows.map((r) => ({
      id: r.id,
      chunk_id: r.chunk_id,
      vector: r.vector,
      text_snippet: r.text_snippet,
      embedding_set_id: r.embedding_set_id,
    }));
  }

  async getChunkVectorsForRevision(revision_id: string): Promise<ChunkVectorRecord[]> {
    const spanRows = await this.db
      .select({ id: schema.spans.id })
      .from(schema.spans)
      .where(eq(schema.spans.revision_id, revision_id));

    if (spanRows.length === 0) return [];
    const spanIds = spanRows.map((s) => s.id);

    const rows = await this.db
      .select()
      .from(schema.chunkVectors)
      .where(inArray(schema.chunkVectors.chunk_id, spanIds));

    return rows.map((r) => ({
      id: r.id,
      chunk_id: r.chunk_id,
      vector: r.vector,
      text_snippet: r.text_snippet,
      embedding_set_id: r.embedding_set_id,
    }));
  }

  // --- BudgetGovernor Ledger (§13.5, B1-B4, Fix 11) ---
  async getGovernorLedger(provider_id: string, day_utc: string): Promise<GovernorLedgerEntry | null> {
    const [row] = await this.db
      .select()
      .from(schema.governorLedger)
      .where(
        and(
          eq(schema.governorLedger.provider_id, provider_id),
          eq(schema.governorLedger.day_utc, day_utc)
        )
      )
      .limit(1);
    return row ? mapGovernorLedger(row) : null;
  }

  async saveGovernorLedger(ledger: GovernorLedgerEntry): Promise<GovernorLedgerEntry> {
    const existing = await this.getGovernorLedger(ledger.provider_id, ledger.day_utc);
    if (existing) {
      const [updated] = await this.db
        .update(schema.governorLedger)
        .set({
          visitor_tokens: ledger.visitor_tokens,
          owner_tokens: ledger.owner_tokens,
          background_tokens: ledger.background_tokens,
          requests_count: ledger.requests_count,
          last_reset: ledger.last_reset ? new Date(ledger.last_reset) : new Date(),
          is_rate_limited_until: ledger.is_rate_limited_until ? new Date(ledger.is_rate_limited_until) : null,
          effective_tpm_discount: ledger.effective_tpm_discount,
          updated_at: new Date(),
        })
        .where(
          and(
            eq(schema.governorLedger.provider_id, ledger.provider_id),
            eq(schema.governorLedger.day_utc, ledger.day_utc)
          )
        )
        .returning();
      return mapGovernorLedger(updated);
    } else {
      const [inserted] = await this.db
        .insert(schema.governorLedger)
        .values({
          id: ledger.id || undefined,
          provider_id: ledger.provider_id,
          day_utc: ledger.day_utc,
          visitor_tokens: ledger.visitor_tokens,
          owner_tokens: ledger.owner_tokens,
          background_tokens: ledger.background_tokens,
          requests_count: ledger.requests_count,
          last_reset: ledger.last_reset ? new Date(ledger.last_reset) : new Date(),
          is_rate_limited_until: ledger.is_rate_limited_until ? new Date(ledger.is_rate_limited_until) : null,
          effective_tpm_discount: ledger.effective_tpm_discount,
          updated_at: new Date(),
        })
        .returning();
      return mapGovernorLedger(inserted);
    }
  }

  // --- Subsystem Health & Readiness (WP-2.5, Fix 8, F3) ---
  async checkHealth(): Promise<boolean> {
    try {
      await this.db.execute(sql`SELECT 1`);
      return true;
    } catch {
      return false;
    }
  }

  private runtimeSettingsStore?: IRuntimeSettingsStore;
  getRuntimeSettingsStore(): IRuntimeSettingsStore {
    if (!this.runtimeSettingsStore) {
      const client = (this.db as any).$client;
      this.runtimeSettingsStore = new PostgresRuntimeSettingsStore(client);
    }
    return this.runtimeSettingsStore;
  }
  async dumpRuntimeSettingsRows(): Promise<RuntimeSettingRow[]> { return this.getRuntimeSettingsStore().dumpRawRows(); }
}
