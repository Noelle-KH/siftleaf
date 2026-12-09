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

export interface StoredObject {
  body: Buffer;
  contentType: string;
  size: number;
}

export interface StoragePort {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
  getRange(key: string, start: number, end: number): Promise<Buffer | null>;
  delete(key: string): Promise<void>;
}
