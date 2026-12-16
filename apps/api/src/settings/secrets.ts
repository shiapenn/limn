/**
 * Provider Secrets Encryption Facility (WP-18.13b V68, WP-18.13c V85, ADR-026)
 *
 * Encrypts provider API keys at rest using AES-256-GCM with `SECRETS_MASTER_KEY`.
 * - Outside dev/test (NODE_ENV=production or DEPLOYMENT_CLASS=production),
 *   `SECRETS_MASTER_KEY` (min 16 chars) is mandatory; fallback to `SESSION_SECRET`
 *   or dev seed is forbidden.
 * - Decrypt failure returns `{ ok: false, status: 'Key invalid' }` via `tryDecryptSecret`
 *   so callers never throw an unhandled HTTP 500 on key rotation.
 * Ciphertext format: `enc:v1:<iv_b64>:<authTag_b64>:<ciphertext_b64>`.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const CIPHER_PREFIX = 'enc:v1:';
const DEV_FALLBACK_SEED = 'limn-dev-secrets-master-key-do-not-use-in-prod';

export const SECRET_KEY_INVALID_STATUS = 'Key invalid' as const;

export function isProductionSecretsEnv(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.DEPLOYMENT_CLASS === 'production' || env.NODE_ENV === 'production';
}

export function assertSecretsMasterKeyInProduction(
  explicitKey?: string,
  env: NodeJS.ProcessEnv = process.env
): void {
  if (!isProductionSecretsEnv(env)) return;
  const key = (explicitKey && explicitKey.trim()) || (env.SECRETS_MASTER_KEY && env.SECRETS_MASTER_KEY.trim()) || '';
  if (key.length < 16) {
    throw new Error(
      'SECRETS_MASTER_KEY (min 16 chars) is required in production; falling back to SESSION_SECRET or a dev seed is forbidden (ADR-026, V85).'
    );
  }
}

function resolveMasterKey(explicitKey?: string): Buffer {
  const fromExplicit = explicitKey && explicitKey.trim();
  const fromEnv = process.env.SECRETS_MASTER_KEY && process.env.SECRETS_MASTER_KEY.trim();
  if (fromExplicit) {
    return createHash('sha256').update(fromExplicit, 'utf8').digest();
  }
  if (fromEnv) {
    return createHash('sha256').update(fromEnv, 'utf8').digest();
  }
  if (isProductionSecretsEnv()) {
    throw new Error(
      'SECRETS_MASTER_KEY (min 16 chars) is required in production; falling back to SESSION_SECRET or a dev seed is forbidden (ADR-026, V85).'
    );
  }
  // Dev/test only fallback
  const devRaw = (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) || DEV_FALLBACK_SEED;
  return createHash('sha256').update(devRaw, 'utf8').digest();
}

export function isEncryptedSecret(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(CIPHER_PREFIX);
}

export function encryptSecret(plaintext: string, explicitMasterKey?: string): string {
  const key = resolveMasterKey(explicitMasterKey);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${CIPHER_PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(ciphertext: string, explicitMasterKey?: string): string {
  if (!isEncryptedSecret(ciphertext)) {
    throw new Error('Invalid encrypted secret format.');
  }
  const parts = ciphertext.slice(CIPHER_PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted secret payload.');
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = resolveMasterKey(explicitMasterKey);
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const data = Buffer.from(dataB64, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString('utf8');
}

export type DecryptSecretResult =
  | { ok: true; value: string }
  | { ok: false; status: typeof SECRET_KEY_INVALID_STATUS; reason: string };

export function tryDecryptSecret(ciphertext: string, explicitMasterKey?: string): DecryptSecretResult {
  try {
    const value = decryptSecret(ciphertext, explicitMasterKey);
    return { ok: true, value };
  } catch (err) {
    return {
      ok: false,
      status: SECRET_KEY_INVALID_STATUS,
      reason: err instanceof Error ? err.message : 'Unable to decrypt stored provider key.',
    };
  }
}
