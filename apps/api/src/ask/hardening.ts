import { createHmac, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { NoopChallengeProvider, type ChallengeProvider, type NotificationChannel } from '@living-portfolio/core';

export interface AskSubmissionRecord {
  id: string;
  token_hash: string;
  created_at: string;
  scope: 'portfolio' | 'entry';
  entry_id: string | null;
  as_of: string | null;
  question: string;
  answer_ref: string | null;
  sources: Array<{ title: string; slug: string; date?: string }>;
  status: 'answered' | 'no-answer' | 'filtered' | 'error';
  client_hash: string;
  spam_score: number;
  contact_info: string | null;
  is_content_gap: boolean;
}

export interface AskHardeningOptions {
  /** Directory under DATA_DIR/cache for persistent rate-limit counters (survives restart). */
  cacheDir?: string;
  signingKey?: string;
  asksPerMinute?: number;
  asksPerHour?: number;
  dailyRequestBudget?: number;
  dailyTokenBudget?: number;
  maxConcurrency?: number;
  maxQueueDepth?: number;
  retentionDays?: number;
  maxNotificationsPerHour?: number;
  enforceSignedToken?: boolean;
  challengeProvider?: ChallengeProvider;
  notificationChannel?: NotificationChannel;
}

interface RateBucketState {
  minTimestamps: number[];
  hourTimestamps: number[];
}

interface PersistedLimiterState {
  buckets: Record<string, RateBucketState>;
  dailyDay: string;
  dailyRequests: number;
  dailyTokens: number;
}

export interface AsyncAskJob {
  token: string;
  status: 'pending' | 'completed' | 'error';
  createdAt: number;
  result?: unknown;
  error?: string;
}

export class AskHardeningService {
  private readonly signingKey: string;
  private readonly cacheFile: string | null;
  private asksPerMinute: number;
  private asksPerHour: number;
  private dailyRequestBudget: number;
  private dailyTokenBudget: number;
  private maxConcurrency: number;
  private maxQueueDepth: number;
  private retentionDays: number;
  private maxNotificationsPerHour: number;
  readonly enforceSignedToken: boolean;
  readonly challengeProvider: ChallengeProvider;
  private readonly notificationChannel?: NotificationChannel;

  private buckets = new Map<string, RateBucketState>();
  private dailyDay = new Date().toISOString().slice(0, 10);
  private dailyRequests = 0;
  private dailyTokens = 0;
  private contentVersion = 1;
  private answerCache = new Map<string, { payload: any; cachedAt: number }>();
  private consumedFormTokens = new Map<string, number>();
  private submissions: AskSubmissionRecord[] = [];
  private jobs = new Map<string, AsyncAskJob>();
  private inFlight = 0;
  private queue: Array<() => Promise<void>> = [];
  private notificationTimestamps: number[] = [];
  private pendingDigestItems: AskSubmissionRecord[] = [];

  constructor(options: AskHardeningOptions = {}) {
    this.signingKey = options.signingKey || randomBytes(32).toString('hex');
    this.cacheFile = options.cacheDir ? resolve(options.cacheDir, 'ask-rate-limits.json') : null;
    this.asksPerMinute = options.asksPerMinute ?? 5;
    this.asksPerHour = options.asksPerHour ?? 30;
    this.dailyRequestBudget = options.dailyRequestBudget ?? 500;
    this.dailyTokenBudget = options.dailyTokenBudget ?? 250_000;
    this.maxConcurrency = options.maxConcurrency ?? 4;
    this.maxQueueDepth = options.maxQueueDepth ?? 24;
    this.retentionDays = options.retentionDays ?? 90;
    this.maxNotificationsPerHour = options.maxNotificationsPerHour ?? 10;
    this.enforceSignedToken = options.enforceSignedToken ?? false;
    this.challengeProvider = options.challengeProvider ?? new NoopChallengeProvider();
    this.notificationChannel = options.notificationChannel;
    this.loadLimiterState();
  }

  private loadLimiterState(): void {
    if (!this.cacheFile || !existsSync(this.cacheFile)) return;
    try {
      const raw = JSON.parse(readFileSync(this.cacheFile, 'utf8')) as PersistedLimiterState;
      this.dailyDay = raw.dailyDay || this.dailyDay;
      this.dailyRequests = Number(raw.dailyRequests) || 0;
      this.dailyTokens = Number(raw.dailyTokens) || 0;
      for (const [k, v] of Object.entries(raw.buckets || {})) {
        this.buckets.set(k, {
          minTimestamps: Array.isArray(v.minTimestamps) ? v.minTimestamps : [],
          hourTimestamps: Array.isArray(v.hourTimestamps) ? v.hourTimestamps : [],
        });
      }
    } catch {
      // ignore corrupt cache file
    }
  }

  private persistLimiterState(): void {
    if (!this.cacheFile) return;
    try {
      mkdirSync(dirname(this.cacheFile), { recursive: true });
      const out: PersistedLimiterState = {
        buckets: Object.fromEntries(this.buckets.entries()),
        dailyDay: this.dailyDay,
        dailyRequests: this.dailyRequests,
        dailyTokens: this.dailyTokens,
      };
      writeFileSync(this.cacheFile, JSON.stringify(out), 'utf8');
    } catch {
      // non-fatal if cache dir is unavailable
    }
  }

  getContentVersion(): number {
    return this.contentVersion;
  }

  bumpContentVersion(): number {
    this.contentVersion += 1;
    this.answerCache.clear();
    return this.contentVersion;
  }

  getEtag(asOf?: string): string {
    const day = asOf ? asOf.slice(0, 10) : 'now';
    return `"cv-${this.contentVersion}-${day}"`;
  }

  sanitizeQuestion(raw: string): { ok: boolean; text: string; reason?: string } {
    const stripped = String(raw || '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim();
    if (!stripped) return { ok: false, text: '', reason: 'Question is required.' };
    if (stripped.length > 500) {
      return { ok: false, text: stripped.slice(0, 500), reason: 'Question must be 500 characters or fewer.' };
    }
    return { ok: true, text: stripped };
  }

  issueFormToken(clientHash: string, nowMs = Date.now()): string {
    const nonce = randomBytes(12).toString('hex');
    const exp = nowMs + 10 * 60 * 1000;
    const payload = `${clientHash}.${exp}.${nonce}`;
    const sig = createHmac('sha256', this.signingKey).update(payload).digest('hex');
    return `${payload}.${sig}`;
  }

  verifyAndConsumeFormToken(token: string, clientHash: string, nowMs = Date.now()): { ok: boolean; reason?: string } {
    if (!token || typeof token !== 'string') return { ok: false, reason: 'Missing form token.' };
    const parts = token.split('.');
    if (parts.length !== 4) return { ok: false, reason: 'Malformed form token.' };
    const [tokClient, expStr, nonce, sig] = parts;
    if (tokClient !== clientHash) return { ok: false, reason: 'Form token session mismatch.' };
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp < nowMs) return { ok: false, reason: 'Form token expired.' };
    const payload = `${tokClient}.${expStr}.${nonce}`;
    const expectedSig = createHmac('sha256', this.signingKey).update(payload).digest('hex');
    const sigBuf = Buffer.from(sig, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return { ok: false, reason: 'Invalid form token signature.' };
    }
    const tokenHash = createHash('sha256').update(token).digest('hex');
    if (this.consumedFormTokens.has(tokenHash)) {
      return { ok: false, reason: 'Form token replay rejected.' };
    }
    this.consumedFormTokens.set(tokenHash, exp);
    // Prune expired entries
    for (const [k, e] of this.consumedFormTokens.entries()) {
      if (e < nowMs) this.consumedFormTokens.delete(k);
    }
    return { ok: true };
  }

  checkRateLimit(clientHash: string, nowMs = Date.now()): { allowed: boolean; retryAfterSeconds: number; softTripped: boolean } {
    const bucket = this.buckets.get(clientHash) || { minTimestamps: [], hourTimestamps: [] };
    bucket.minTimestamps = bucket.minTimestamps.filter((t) => nowMs - t < 60_000);
    bucket.hourTimestamps = bucket.hourTimestamps.filter((t) => nowMs - t < 3_600_000);

    if (bucket.minTimestamps.length >= this.asksPerMinute) {
      const oldest = bucket.minTimestamps[0];
      const retryAfter = Math.max(1, Math.ceil((60_000 - (nowMs - oldest)) / 1000));
      return { allowed: false, retryAfterSeconds: retryAfter, softTripped: true };
    }
    if (bucket.hourTimestamps.length >= this.asksPerHour) {
      const oldest = bucket.hourTimestamps[0];
      const retryAfter = Math.max(1, Math.ceil((3_600_000 - (nowMs - oldest)) / 1000));
      return { allowed: false, retryAfterSeconds: retryAfter, softTripped: true };
    }
    const softTripped = bucket.minTimestamps.length >= Math.max(1, this.asksPerMinute - 1);
    bucket.minTimestamps.push(nowMs);
    bucket.hourTimestamps.push(nowMs);
    this.buckets.set(clientHash, bucket);
    this.persistLimiterState();
    return { allowed: true, retryAfterSeconds: 0, softTripped };
  }

  checkAndConsumeDailyBudget(estimatedTokens = 250, now = new Date()): { allowed: boolean } {
    const today = now.toISOString().slice(0, 10);
    if (today !== this.dailyDay) {
      this.dailyDay = today;
      this.dailyRequests = 0;
      this.dailyTokens = 0;
    }
    if (this.dailyRequests >= this.dailyRequestBudget || this.dailyTokens + estimatedTokens > this.dailyTokenBudget) {
      return { allowed: false };
    }
    this.dailyRequests += 1;
    this.dailyTokens += estimatedTokens;
    this.persistLimiterState();
    return { allowed: true };
  }

  computeCacheKey(input: { question: string; scope: string; entryId?: string | null; asOf?: string | null }): string {
    const normQ = input.question.trim().toLowerCase().replace(/\s+/g, ' ');
    const qHash = createHash('sha256').update(normQ).digest('hex').slice(0, 16);
    const asOfDay = input.asOf ? input.asOf.slice(0, 10) : 'today';
    return `${qHash}|${input.scope}|${input.entryId || ''}|${asOfDay}|v${this.contentVersion}`;
  }

  getCachedAnswer(key: string): any | null {
    return this.answerCache.get(key)?.payload ?? null;
  }

  setCachedAnswer(key: string, payload: any): void {
    this.answerCache.set(key, { payload, cachedAt: Date.now() });
  }

  restrictAnswerLinks(answer: string, allowedSlugs: string[]): string {
    const allow = new Set(allowedSlugs.map((s) => s.toLowerCase()));
    return answer.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+|\/[^)]+)\)/g, (full, label, href) => {
      const normalized = String(href).toLowerCase();
      for (const slug of allow) {
        if (slug && normalized.includes(slug)) return full;
      }
      return label;
    });
  }

  async recordSubmission(input: Omit<AskSubmissionRecord, 'id' | 'created_at' | 'is_content_gap'> & { created_at?: string }): Promise<AskSubmissionRecord> {
    const record: AskSubmissionRecord = {
      ...input,
      id: `ask-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`,
      created_at: input.created_at || new Date().toISOString(),
      is_content_gap: input.status === 'no-answer',
    };
    this.submissions.push(record);
    await this.dispatchNotification(record);
    return record;
  }

  private async dispatchNotification(record: AskSubmissionRecord): Promise<void> {
    if (record.status === 'filtered' || record.spam_score >= 0.8) {
      return; // V136: filtered/spam never notifies
    }
    const hasContact = Boolean(record.contact_info && record.contact_info.trim());
    if (!hasContact) {
      this.pendingDigestItems.push(record);
      return; // V136: anonymous questions go to daily digest, not immediate alert
    }
    const nowMs = Date.now();
    this.notificationTimestamps = this.notificationTimestamps.filter((t) => nowMs - t < 3_600_000);
    if (this.notificationTimestamps.length >= this.maxNotificationsPerHour) {
      this.pendingDigestItems.push(record);
      return;
    }
    this.notificationTimestamps.push(nowMs);
    if (this.notificationChannel) {
      await this.notificationChannel.send({
        severity: 'info',
        title: 'New visitor question with contact info',
        message: record.question.slice(0, 140),
      });
    }
  }

  getPendingDigestCount(): number {
    return this.pendingDigestItems.length;
  }

  listSubmissions(): AskSubmissionRecord[] {
    return [...this.submissions];
  }

  deleteSubmission(id: string): boolean {
    const idx = this.submissions.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    this.submissions.splice(idx, 1);
    return true;
  }

  purgeExpiredSubmissions(nowMs = Date.now()): number {
    const cutoff = nowMs - this.retentionDays * 86_400_000;
    const before = this.submissions.length;
    this.submissions = this.submissions.filter((s) => Date.parse(s.created_at) >= cutoff);
    return before - this.submissions.length;
  }

  enqueueAsync(work: () => Promise<unknown>): { accepted: true; token: string } | { accepted: false; retryAfterSeconds: number } {
    if (this.queue.length >= this.maxQueueDepth) {
      return { accepted: false, retryAfterSeconds: 10 };
    }
    const token = randomBytes(16).toString('hex');
    const job: AsyncAskJob = { token, status: 'pending', createdAt: Date.now() };
    this.jobs.set(token, job);

    const run = async () => {
      this.inFlight += 1;
      try {
        job.result = await work();
        job.status = 'completed';
      } catch (err: any) {
        job.status = 'error';
        job.error = String(err?.message || err);
      } finally {
        this.inFlight -= 1;
        this.drainQueue();
      }
    };

    if (this.inFlight < this.maxConcurrency) {
      void run();
    } else {
      this.queue.push(run);
    }
    return { accepted: true, token };
  }

  private drainQueue(): void {
    while (this.inFlight < this.maxConcurrency && this.queue.length > 0) {
      const next = this.queue.shift();
      if (next) void next();
    }
  }

  getAsyncJob(token: string): AsyncAskJob | null {
    return this.jobs.get(token) ?? null;
  }
}
