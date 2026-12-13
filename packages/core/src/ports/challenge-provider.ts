/**
 * Optional visitor challenge provider port (WP-19.1f V134(5)).
 *
 * The application runs securely standalone with `NoopChallengeProvider`.
 * Operators who wish to add Turnstile, hCaptcha, or ALTCHA after the soft rate
 * limit trips may plug in a custom implementation without altering Ask routes.
 */
export interface ChallengeVerifyInput {
  token: string;
  clientHash: string;
  action?: string;
}

export interface ChallengeVerifyResult {
  ok: boolean;
  provider: string;
  reason?: string;
}

export interface ChallengeProvider {
  readonly id: string;
  readonly enabled: boolean;
  verify(input: ChallengeVerifyInput): Promise<ChallengeVerifyResult>;
}

export class NoopChallengeProvider implements ChallengeProvider {
  readonly id = 'none';
  readonly enabled = false;

  async verify(_input: ChallengeVerifyInput): Promise<ChallengeVerifyResult> {
    return { ok: true, provider: this.id };
  }
}
