import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Hono, type Context, type Next } from 'hono';
import { hexToBase32, buildOtpAuthUri, generateQrCodeSvg } from './totp.js';
import { registerAccountRoutes } from './account-routes.js';

export interface AdminAccount {
  username: string;
  passwordSalt: string;
  passwordHash: string;
  totpSecret: string;
  createdAt: string;
  totpConfirmed?: boolean;
  recoveryCodeHashes?: string[];
}

export interface AdminSession {
  id: string;
  username: string;
  csrfToken: string;
  createdAtMs: number;
  expiresAtMs: number;
  legacyRecoveryUsed?: boolean;
}

export interface ApiBearerTokenRecord {
  id: string;
  label: string;
  tokenHash: string;
  createdAt: string;
  revokedAt: string | null;
}

export interface RedactionPreviewTokenPayload {
  jti: string;
  entryId: string;
  bodyHash: string;
  scanHash: string;
  warningCount: number;
  exp: number;
}

export function computeRecoveryCodeHash(code: string, salt: string, key: string): string {
  if (!key || key.trim() === '') throw new Error('Recovery code HMAC key is required; fallback secrets are forbidden.');
  return createHmac('sha256', key).update(`${salt}:${code}`).digest('hex');
}

export function generateRecoveryCodes(count = 8, key: string, options?: { legacyFormat?: boolean }): { rawCodes: string[]; hashedCodes: string[] } {
  if (!options?.legacyFormat && (!key || key.trim() === '')) throw new Error('Recovery code HMAC key is required; fallback secrets are forbidden.');
  const rawCodes: string[] = [];
  const hashedCodes: string[] = [];
  for (let i = 0; i < count; i++) {
    if (options?.legacyFormat) {
      // Legacy 32-bit format (8 hex chars, xxxx-xxxx, plain unsalted SHA-256)
      const hex = randomBytes(4).toString('hex');
      const code = `${hex.slice(0, 4)}-${hex.slice(4)}`;
      rawCodes.push(code);
      hashedCodes.push(sha256Hex(code));
    } else {
      // 8 random bytes = 16 hex chars = 64 bits of entropy (formatted as xxxx-xxxx-xxxx-xxxx)
      const buf = randomBytes(8);
      const hex = buf.toString('hex');
      const code = `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
      const salt = randomBytes(16).toString('hex');
      const hash = computeRecoveryCodeHash(code, salt, key);
      rawCodes.push(code);
      hashedCodes.push(`${salt}:${hash}`);
    }
  }
  return { rawCodes, hashedCodes };
}

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

export function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex ?? randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return { salt, hash: derived.toString('hex') };
}

export function verifyPassword(password: string, saltHex: string, expectedHashHex: string): boolean {
  const { hash } = hashPassword(password, saltHex);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHashHex, 'hex');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * RFC 6238 HMAC-SHA1 TOTP (6 digits, 30-second step)
 */
export function computeTotpCode(secretHex: string, timestampMs = Date.now()): string {
  const counter = Math.floor(timestampMs / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const key = Buffer.from(secretHex, 'hex');
  const hmac = createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    (((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff)) %
    1_000_000;
  return String(code).padStart(6, '0');
}

export function verifyTotpCode(secretHex: string, code: string, timestampMs = Date.now()): boolean {
  if (!/^\d{6}$/.test(String(code || ''))) return false;
  for (const offsetSteps of [-1, 0, 1]) {
    const candidate = computeTotpCode(secretHex, timestampMs + offsetSteps * 30_000);
    if (candidate === code) return true;
  }
  return false;
}

export interface AuthManagerOptions {
  signingKey?: string;
  bootstrapAdminToken?: string;
  storagePath?: string;
}

export class AuthManager {
  private signingKey: string;
  private dailyIpSalt: string;
  private storagePath?: string;
  private account: AdminAccount | null = null;
  private sessions = new Map<string, AdminSession>();
  private bearerTokens = new Map<string, ApiBearerTokenRecord>();
  private loginFailures = new Map<string, { count: number; windowStartMs: number }>();
  private consumedPreviewTokens = new Set<string>();

  constructor(options?: AuthManagerOptions) {
    const explicitSigningKey = options?.signingKey || process.env.SESSION_SECRET;
    if ((!explicitSigningKey || explicitSigningKey.trim().length < 16) && process.env.DEPLOYMENT_CLASS === 'production') {
      throw new Error('SESSION_SECRET (min 16 chars) is required in production; fallback signing secrets are forbidden.');
    }
    this.signingKey = explicitSigningKey || randomBytes(32).toString('hex');
    this.dailyIpSalt = `${new Date().toISOString().slice(0, 10)}:${this.signingKey}`;
    this.storagePath = options?.storagePath || process.env.AUTH_STATE_FILE;
    if (this.storagePath && existsSync(this.storagePath)) {
      try {
        const data = JSON.parse(readFileSync(this.storagePath, 'utf8'));
        if (data.account) this.account = data.account;
        if (Array.isArray(data.bearerTokens)) {
          for (const token of data.bearerTokens) this.bearerTokens.set(token.id, token);
        }
      } catch {}
    }

    if (options?.bootstrapAdminToken && !this.account) {
      this.registerRawBearerToken('bootstrap-token', options.bootstrapAdminToken);
    }
  }

  private persistState(): void {
    if (!this.storagePath) return;
    try {
      const dir = dirname(this.storagePath);
      if (dir && !existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }
      const data = {
        account: this.account,
        bearerTokens: Array.from(this.bearerTokens.values()),
      };
      writeFileSync(this.storagePath, JSON.stringify(data, null, 2), 'utf8');
    } catch {
      // Best-effort persistence
    }
  }

  hasAccount(): boolean {
    return this.account !== null;
  }

  isSetupCompleted(): boolean {
    return this.account !== null && this.account.totpConfirmed !== false;
  }

  isConfigured(): boolean {
    return this.isSetupCompleted();
  }

  setupAdminAccount(
    username: string,
    password: string,
    customTotpSecretHex?: string,
    siteName?: string,
    totpConfirmed: boolean = true
  ): {
    username: string;
    totpSecret: string;
    totpSecretBase32: string;
    otpauthUri: string;
    recoveryCodes: string[];
    initialBearerToken: string;
    tokenRecord: ApiBearerTokenRecord;
  } {
    if (this.account) {
      throw new Error('Admin account already configured');
    }
    const { salt, hash } = hashPassword(password);
    const totpSecret = customTotpSecretHex || randomBytes(20).toString('hex');
    const totpSecretBase32 = hexToBase32(totpSecret);
    const issuer = siteName || process.env.PUBLIC_SITE_NAME || 'The Living Portfolio';
    const otpauthUri = buildOtpAuthUri({
      issuer,
      accountName: username,
      secretBase32: totpSecretBase32,
    });
    const { rawCodes, hashedCodes } = generateRecoveryCodes(8, this.signingKey);
    this.account = {
      username,
      passwordSalt: salt,
      passwordHash: hash,
      totpSecret,
      createdAt: new Date().toISOString(),
      totpConfirmed,
      recoveryCodeHashes: hashedCodes,
    };
    this.persistState();
    const { rawToken, record } = this.issueBearerToken('initial-owner-token');
    return {
      username,
      totpSecret,
      totpSecretBase32,
      otpauthUri,
      recoveryCodes: rawCodes,
      initialBearerToken: rawToken,
      tokenRecord: record,
    };
  }

  createSession(
    username: string,
    nowMs = Date.now(),
    options?: { legacyRecoveryUsed?: boolean }
  ): AdminSession {
    const session: AdminSession = {
      id: randomBytes(24).toString('hex'),
      username,
      csrfToken: randomBytes(24).toString('hex'),
      createdAtMs: nowMs,
      expiresAtMs: nowMs + 12 * 3600 * 1000,
      legacyRecoveryUsed: options?.legacyRecoveryUsed ?? false,
    };
    this.sessions.set(session.id, session);
    return session;
  }

  confirmTotpSetup(code: string): { ok: boolean; status: number; session?: AdminSession; error?: string; message?: string } {
    if (!this.account) {
      return {
        ok: false,
        status: 400,
        error: 'No account setup in progress',
        message: 'Initialize account setup before confirming TOTP.',
      };
    }
    if (this.account.totpConfirmed === true) {
      return {
        ok: false,
        status: 409,
        error: 'Setup already completed',
        message: 'TOTP authentication has already been confirmed for this account.',
      };
    }
    if (!verifyTotpCode(this.account.totpSecret, code)) {
      return {
        ok: false,
        status: 400,
        error: 'Invalid TOTP code',
        message: 'Check the 6-digit code in your authenticator app and retry.',
      };
    }
    this.account.totpConfirmed = true;
    this.persistState();
    const session = this.createSession(this.account.username);
    return { ok: true, status: 200, session };
  }

  registerRawBearerToken(label: string, rawToken: string): ApiBearerTokenRecord {
    const id = randomBytes(8).toString('hex');
    const record: ApiBearerTokenRecord = {
      id,
      label,
      tokenHash: sha256Hex(rawToken),
      createdAt: new Date().toISOString(),
      revokedAt: null,
    };
    this.bearerTokens.set(id, record);
    this.persistState();
    return record;
  }

  issueBearerToken(label: string): { rawToken: string; record: ApiBearerTokenRecord } {
    const rawToken = `lp_pat_${randomBytes(24).toString('hex')}`;
    const record = this.registerRawBearerToken(label, rawToken);
    return { rawToken, record };
  }

  revokeBearerToken(id: string): boolean {
    const rec = this.bearerTokens.get(id);
    if (!rec) return false;
    rec.revokedAt = new Date().toISOString();
    this.persistState();
    return true;
  }

  listBearerTokens(): Omit<ApiBearerTokenRecord, 'tokenHash'>[] {
    return Array.from(this.bearerTokens.values()).map(({ tokenHash, ...rest }) => rest);
  }

  regenerateRecoveryCodes(options?: { legacyFormat?: boolean }): { rawCodes: string[]; recoveryCodeHashes: string[] } {
    if (!this.account) {
      throw new Error('Account not initialized');
    }
    const { rawCodes, hashedCodes } = generateRecoveryCodes(8, this.signingKey, options);
    this.account.recoveryCodeHashes = hashedCodes;
    this.persistState();
    return { rawCodes, recoveryCodeHashes: hashedCodes };
  }

  verifyBearerToken(rawToken: string): boolean {
    const candidateHash = sha256Hex(rawToken);
    const candidateBuf = Buffer.from(candidateHash, 'hex');
    for (const rec of this.bearerTokens.values()) {
      if (rec.revokedAt) continue;
      const storedBuf = Buffer.from(rec.tokenHash, 'hex');
      if (storedBuf.length === candidateBuf.length && timingSafeEqual(storedBuf, candidateBuf)) {
        return true;
      }
    }
    return false;
  }

  checkLoginThrottle(hashedClientIp: string, nowMs = Date.now()): boolean {
    const windowMs = 15 * 60 * 1000;
    const entry = this.loginFailures.get(hashedClientIp);
    if (!entry) return true;
    if (nowMs - entry.windowStartMs > windowMs) {
      this.loginFailures.delete(hashedClientIp);
      return true;
    }
    return entry.count < 5;
  }

  recordLoginFailure(hashedClientIp: string, nowMs = Date.now()): void {
    const windowMs = 15 * 60 * 1000;
    const entry = this.loginFailures.get(hashedClientIp);
    if (!entry || nowMs - entry.windowStartMs > windowMs) {
      this.loginFailures.set(hashedClientIp, { count: 1, windowStartMs: nowMs });
    } else {
      entry.count += 1;
    }
  }

  clearLoginFailures(hashedClientIp: string): void {
    this.loginFailures.delete(hashedClientIp);
  }

  authenticateLogin(
    username: string,
    password: string,
    code: string,
    hashedClientIp: string,
    nowMs = Date.now(),
    options?: { isRecovery?: boolean }
  ): { ok: true; session: AdminSession } | { ok: false; status: 400 | 401 | 429; error: string; message: string } {
    if (!this.checkLoginThrottle(hashedClientIp, nowMs)) {
      return {
        ok: false,
        status: 429,
        error: 'Too many failed login attempts. Try again later.',
        message: 'Too many sign-in attempts. Try again in 15 minutes.',
      };
    }
    if (!this.account || this.account.username !== username) {
      this.recordLoginFailure(hashedClientIp, nowMs);
      return { ok: false, status: 401, error: 'Invalid credentials', message: 'Check your username and password, then retry.' };
    }
    if (!verifyPassword(password, this.account.passwordSalt, this.account.passwordHash)) {
      this.recordLoginFailure(hashedClientIp, nowMs);
      return { ok: false, status: 401, error: 'Invalid credentials', message: 'Check your username and password, then retry.' };
    }

    const rawInput = (code || '').trim();

    // WP-13.8 & WP-13.11: Check for multiple codes pasted / multi-line list
    const lines = rawInput.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const strippedInput = rawInput.replace(/[\s-]+/g, '');
    const tokens = rawInput.trim().split(/\s+/);
    const hasMultipleCodes =
      lines.length > 1 ||
      strippedInput.length >= 32 ||
      (tokens.length > 1 && tokens.filter((t) => /^[a-zA-Z0-9]{4}-[a-zA-Z0-9]{4}$/.test(t)).length > 1);
    if (hasMultipleCodes) {
      return {
        ok: false,
        status: 400,
        error: 'Multiple recovery codes entered',
        message: 'Enter one code at a time',
      };
    }

    const isRecoveryMode = options?.isRecovery || rawInput.includes('-') || (rawInput.length > 0 && !/^\d{6}$/.test(rawInput));
    let wasLegacyRecovery = false;

    if (isRecoveryMode) {
      // WP-13.11: Normalize recovery code (strip whitespace and hyphens, lowercase)
      const stripped = rawInput.toLowerCase().replace(/[\s-]+/g, '');
      const formattedRecovery = /^[a-z0-9]{16}$/.test(stripped)
        ? `${stripped.slice(0, 4)}-${stripped.slice(4, 8)}-${stripped.slice(8, 12)}-${stripped.slice(12, 16)}`
        : (/^[a-z0-9]{8}$/.test(stripped)
          ? `${stripped.slice(0, 4)}-${stripped.slice(4)}`
          : rawInput.trim().toLowerCase());

      let usedRecoveryCode = false;
      let matchedIndex = -1;
      const key = this.signingKey;
      if (this.account.recoveryCodeHashes && this.account.recoveryCodeHashes.length > 0) {
        for (let i = 0; i < this.account.recoveryCodeHashes.length; i++) {
          const entry = this.account.recoveryCodeHashes[i];
          if (entry.includes(':')) {
            const [salt, storedHash] = entry.split(':');
            const candidateHash = computeRecoveryCodeHash(formattedRecovery, salt, key);
            const a = Buffer.from(candidateHash, 'hex');
            const b = Buffer.from(storedHash, 'hex');
            if (a.length === b.length && timingSafeEqual(a, b)) {
              if (matchedIndex === -1) {
                matchedIndex = i;
              }
            }
          } else {
            // Backwards compatibility with legacy unsalted sha256 hashes
            const candidateHash = sha256Hex(formattedRecovery);
            const a = Buffer.from(candidateHash, 'hex');
            const b = Buffer.from(entry, 'hex');
            if (a.length === b.length && timingSafeEqual(a, b)) {
              if (matchedIndex === -1) {
                matchedIndex = i;
                wasLegacyRecovery = true;
              }
            }
          }
        }
      }

      if (matchedIndex !== -1 && this.account.recoveryCodeHashes) {
        const matchedEntry = this.account.recoveryCodeHashes[matchedIndex];
        if (!matchedEntry.includes(':') || /^[a-z0-9]{8}$/.test(stripped)) {
          wasLegacyRecovery = true;
        }
        this.account.recoveryCodeHashes.splice(matchedIndex, 1);
        this.persistState();
        usedRecoveryCode = true;
      }

      if (!usedRecoveryCode) {
        this.recordLoginFailure(hashedClientIp, nowMs);
        return {
          ok: false,
          status: 401,
          error: 'Invalid recovery code',
          message: "That recovery code wasn't recognised. Enter one code, like abcd-1234. Each code works once.",
        };
      }
    } else {
      // TOTP verification
      const isTotpValid = verifyTotpCode(this.account.totpSecret, rawInput, nowMs);
      if (!isTotpValid) {
        this.recordLoginFailure(hashedClientIp, nowMs);
        return {
          ok: false,
          status: 401,
          error: 'Invalid TOTP code',
          message: 'Check the 6-digit code in your authenticator app, then retry.',
        };
      }
    }

    this.clearLoginFailures(hashedClientIp);
    const session = this.createSession(this.account.username, nowMs, { legacyRecoveryUsed: wasLegacyRecovery });
    return { ok: true, session };
  }

  revokeSession(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  getHashedClientIp(c: Context): string {
    const trustProxy = process.env.TRUST_PROXY === 'true';
    const rawIp = trustProxy
      ? c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1'
      : '127.0.0.1';
    return sha256Hex(`${this.dailyIpSalt}:${rawIp}`);
  }

  /**
   * Checks whether request has valid admin authentication (either non-revoked Bearer token
   * or active session cookie + CSRF header on state-changing methods).
   */
  isAdminAuthenticated(c: Context): { authenticated: boolean; csrfFailed?: boolean } {
    const authHeader = c.req.header('authorization') || c.req.header('Authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const rawToken = authHeader.slice(7).trim();
      if (this.verifyBearerToken(rawToken)) {
        return { authenticated: true };
      }
      return { authenticated: false };
    }

    const cookieHeader = c.req.header('cookie') || '';
    const sessionMatch = cookieHeader.match(/(?:^|;\s*)lp_session=([a-f0-9]+)/);
    if (!sessionMatch) {
      return { authenticated: false };
    }

    const session = this.sessions.get(sessionMatch[1]);
    if (!session || Date.now() > session.expiresAtMs) {
      if (session) this.sessions.delete(session.id);
      return { authenticated: false };
    }

    const method = c.req.method.toUpperCase();
    if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
      const csrfHeader = c.req.header('x-csrf-token') || c.req.header('X-CSRF-Token');
      if (!csrfHeader || csrfHeader !== session.csrfToken) {
        return { authenticated: false, csrfFailed: true };
      }
    }

    return { authenticated: true };
  }

  requireAdminMiddleware() {
    return async (c: Context, next: Next) => {
      const check = this.isAdminAuthenticated(c);
      if (!check.authenticated) {
        if (check.csrfFailed) {
          return c.json({
            error: 'Forbidden: missing or invalid CSRF token',
            code: 'CSRF_INVALID',
            message: 'Your security token expired. Refresh the page and try again.',
          }, 403);
        }
        const accept = c.req.header('accept') || c.req.header('Accept') || '';
        if (accept.includes('text/html')) {
          const target = this.isSetupCompleted() ? '/admin/login' : '/admin/setup';
          return c.redirect(target, 302);
        }
        return c.json({
          error: 'Unauthorized: admin authentication required',
          message: "You're signed out. Sign in to continue.",
        }, 401);
      }
      await next();
    };
  }

  /**
   * Issues a signed redaction-preview confirmation token bound to entryId, bodyHash, and scan result, with expiry (C.4, WP-14.8).
   */
  issueRedactionPreviewToken(params: {
    entryId: string;
    bodyMd: string;
    warnings: unknown[];
    ttlMs?: number;
  }): { token: string; payload: RedactionPreviewTokenPayload } {
    const jti = randomBytes(16).toString('hex');
    const bodyHash = sha256Hex(params.bodyMd);
    const scanHash = sha256Hex(JSON.stringify(params.warnings));
    const payload: RedactionPreviewTokenPayload = {
      jti,
      entryId: params.entryId,
      bodyHash,
      scanHash,
      warningCount: params.warnings.length,
      exp: Date.now() + (params.ttlMs ?? 15 * 60 * 1000),
    };
    const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = createHmac('sha256', this.signingKey).update(encodedPayload).digest('base64url');
    return { token: `${encodedPayload}.${sig}`, payload };
  }

  /**
   * Verifies a signed redaction-preview confirmation token against entryId, bodyMd, scan result, expiry, and single-use consumption (C.4, WP-14.8).
   */
  verifyRedactionPreviewToken(
    token: unknown,
    expected: { entryId: string; bodyMd: string; warnings: unknown[]; consume?: boolean }
  ): { valid: boolean; reason?: string } {
    if (typeof token !== 'string' || !token.includes('.')) {
      return { valid: false, reason: 'Signed redaction preview token is required before publishing as public' };
    }
    const [encodedPayload, providedSig] = token.split('.');
    if (!encodedPayload || !providedSig) {
      return { valid: false, reason: 'Malformed redaction preview token' };
    }
    const expectedSig = createHmac('sha256', this.signingKey).update(encodedPayload).digest('base64url');
    const sigA = Buffer.from(providedSig);
    const sigB = Buffer.from(expectedSig);
    if (sigA.length !== sigB.length || !timingSafeEqual(sigA, sigB)) {
      return { valid: false, reason: 'Invalid redaction preview token signature' };
    }

    let payload: RedactionPreviewTokenPayload;
    try {
      payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    } catch {
      return { valid: false, reason: 'Invalid redaction preview token payload' };
    }

    if (Date.now() > payload.exp) {
      return { valid: false, reason: 'Redaction preview token has expired' };
    }
    if (payload.entryId !== expected.entryId) {
      return { valid: false, reason: 'Redaction preview token entryId mismatch' };
    }
    const expectedBodyHash = sha256Hex(expected.bodyMd);
    const expectedTrimmedHash = sha256Hex(expected.bodyMd.trim());
    if (payload.bodyHash !== expectedBodyHash && payload.bodyHash !== expectedTrimmedHash) {
      return { valid: false, reason: 'Redaction preview token bodyHash does not match current revision content' };
    }
    const expectedScanHash = sha256Hex(JSON.stringify(expected.warnings));
    if (payload.scanHash !== expectedScanHash) {
      return { valid: false, reason: 'Redaction preview token scan result mismatch' };
    }

    const tokenKey = payload.jti || token;
    if (this.consumedPreviewTokens.has(tokenKey)) {
      return { valid: false, reason: 'Redaction preview token has already been used and cannot be reused' };
    }
    if (expected.consume !== false) {
      this.consumedPreviewTokens.add(tokenKey);
    }

    return { valid: true };
  }
}

export function createAuthRoutes(auth: AuthManager) {
  const router = new Hono();

  // First-run admin setup wizard endpoint (C.3, WP-13.1)
  router.post('/setup', async (c) => {
    if (auth.hasAccount()) {
      return c.json({ error: 'Admin account is already configured' }, 409);
    }
    const body = await c.req.json();
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!username || password.length < 12) {
      return c.json({ error: 'Username and password (min 12 chars) are required' }, 400);
    }

    const siteName = process.env.PUBLIC_SITE_NAME || 'The Living Portfolio';
    const result = auth.setupAdminAccount(username, password, body.totpSecret, siteName, false);
    const qrCodeSvg = await generateQrCodeSvg(result.otpauthUri);

    return c.json(
      {
        configured: true,
        username: result.username,
        totpSecretBase32: result.totpSecretBase32,
        otpauthUri: result.otpauthUri,
        qrCodeSvg,
        recoveryCodes: result.recoveryCodes,
        bearerToken: result.initialBearerToken,
      },
      201
    );
  });

  // Verify TOTP enrollment code before setup is marked complete (WP-13.1, UX-26, WP-13.2, WP-18.14d V114)
  router.post('/totp/confirm', async (c) => {
    if (auth.isSetupCompleted()) {
      return c.json({ error: 'Setup already completed' }, 409);
    }
    const body = await c.req.json();
    const code = String(body.code || '').trim();
    const res = auth.confirmTotpSetup(code);
    if (!res.ok || !res.session) {
      return c.json({ error: res.error, message: res.message }, res.status as any);
    }
    c.header(
      'Set-Cookie',
      `lp_session=${res.session.id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`
    );
    return c.json(
      {
        ok: true,
        message: 'TOTP authentication confirmed. Setup complete.',
        authenticated: true,
        username: res.session.username,
        csrfToken: res.session.csrfToken,
        expiresAt: new Date(res.session.expiresAtMs).toISOString(),
      },
      200
    );
  });

  // Login with password + TOTP/recovery code and IP throttling (C.3, WP-13.3, WP-13.8)
  router.post('/login', async (c) => {
    const body = await c.req.json();
    const hashedIp = auth.getHashedClientIp(c);
    const code = String(body.totpCode || body.recoveryCode || body.code || '');
    const isRecovery = Boolean(body.recoveryCode);
    const res = auth.authenticateLogin(
      String(body.username || ''),
      String(body.password || ''),
      code,
      hashedIp,
      Date.now(),
      { isRecovery }
    );

    if (!res.ok) {
      return c.json({ error: res.error, message: res.message }, res.status as any);
    }

    c.header(
      'Set-Cookie',
      `lp_session=${res.session.id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`
    );
    return c.json({
      authenticated: true,
      username: res.session.username,
      csrfToken: res.session.csrfToken,
      expiresAt: new Date(res.session.expiresAtMs).toISOString(),
      legacyRecoveryUsed: res.session.legacyRecoveryUsed ?? false,
    });
  });

  // Logout (requires admin auth + CSRF if session-based)
  router.post('/logout', auth.requireAdminMiddleware(), async (c) => {
    const cookieHeader = c.req.header('cookie') || '';
    const match = cookieHeader.match(/(?:^|;\s*)lp_session=([a-f0-9]+)/);
    if (match) {
      auth.revokeSession(match[1]);
    }
    c.header('Set-Cookie', 'lp_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
    return c.json({ loggedOut: true });
  });

  // Issue hashed, revocable Bearer token (C.3)
  router.post('/tokens', auth.requireAdminMiddleware(), async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const label = String(body.label || 'owner-api-token');
    const { rawToken, record } = auth.issueBearerToken(label);
    return c.json(
      {
        token: rawToken,
        id: record.id,
        label: record.label,
        createdAt: record.createdAt,
      },
      201
    );
  });

  router.get('/tokens', auth.requireAdminMiddleware(), (c) => {
    return c.json({ tokens: auth.listBearerTokens() });
  });

  // Revoke Bearer token (C.3)
  router.delete('/tokens/:id', auth.requireAdminMiddleware(), (c) => {
    const id = c.req.param('id') || '';
    const ok = auth.revokeBearerToken(id);
    if (!ok) return c.json({ error: 'Token not found' }, 404);
    return c.json({ revoked: true, id });
  });

  // Inspect active session (C.3, OSR-12)
  router.get('/session', (c) => {
    const check = auth.isAdminAuthenticated(c);
    const cookieHeader = c.req.header('cookie') || '';
    const sessionMatch = cookieHeader.match(/(?:^|;\s*)lp_session=([a-f0-9]+)/);
    let csrfToken: string | undefined = undefined;
    let username: string | undefined = undefined;
    let legacyRecoveryUsed = false;
    if (sessionMatch) {
      const s = (auth as any).sessions?.get(sessionMatch[1]);
      if (s) {
        csrfToken = s.csrfToken;
        username = s.username;
        legacyRecoveryUsed = Boolean(s.legacyRecoveryUsed);
      }
    }
    return c.json({
      authenticated: check.authenticated,
      username,
      csrfToken,
      setupRequired: !auth.isSetupCompleted(),
      legacyRecoveryUsed,
    });
  });

  // Regenerate emergency recovery codes (WP-13.12: invalidates all existing codes, issues fresh 64-bit salted codes)
  router.post('/recovery-codes/regenerate', auth.requireAdminMiddleware(), async (c) => {
    try {
      const body = await c.req.json().catch(() => ({}));
      const { rawCodes } = auth.regenerateRecoveryCodes({ legacyFormat: Boolean((body as any)?.legacyFormat) });
      return c.json({ regenerated: true, recoveryCodes: rawCodes, message: 'New recovery codes generated. Old recovery codes are permanently invalidated. Save these codes immediately.' });
    } catch (err: any) {
      return c.json({ error: err.message || 'Failed to regenerate recovery codes' }, 500);
    }
  });
  registerAccountRoutes(router, auth);
  return router;
}
