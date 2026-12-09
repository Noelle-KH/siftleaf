import type { OAuthProfile, OAuthVerifierPort } from "../domain/ports.js";

export class FakeOAuthVerifier implements OAuthVerifierPort {
  private readonly codeMap = new Map<string, OAuthProfile>();

  registerCode(code: string, profile: OAuthProfile): void {
    this.codeMap.set(code, profile);
  }

  buildAuthorizationUrl(params: { state: string; codeChallenge: string }): string {
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("response_type", "code");
    url.searchParams.set("state", params.state);
    url.searchParams.set("code_challenge", params.codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
    return url.toString();
  }

  async exchangeCode(params: { code: string; codeVerifier: string }): Promise<OAuthProfile> {
    if (!params.codeVerifier) {
      throw new Error("Missing PKCE codeVerifier");
    }
    const profile = this.codeMap.get(params.code);
    if (!profile) {
      throw new Error("Invalid OAuth authorization code");
    }
    return profile;
  }
}
