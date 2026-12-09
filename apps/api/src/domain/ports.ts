export interface OAuthProfile {
  googleSub: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export interface OAuthVerifierPort {
  buildAuthorizationUrl(params: { state: string; codeChallenge: string }): string;
  exchangeCode(params: { code: string; codeVerifier: string }): Promise<OAuthProfile>;
}

export interface ClockPort {
  now(): number;
}

export const SystemClock: ClockPort = {
  now: () => Date.now(),
};
