import type { OAuthProfile, OAuthVerifierPort } from "../domain/ports.js";

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export class GoogleOAuthVerifier implements OAuthVerifierPort {
  constructor(private readonly config: GoogleOAuthConfig) {}

  buildAuthorizationUrl(params: { state: string; codeChallenge: string }): string {
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", this.config.clientId);
    url.searchParams.set("redirect_uri", this.config.redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid email profile");
    url.searchParams.set("state", params.state);
    url.searchParams.set("code_challenge", params.codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
    return url.toString();
  }

  async exchangeCode(params: { code: string; codeVerifier: string }): Promise<OAuthProfile> {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        redirect_uri: this.config.redirectUri,
        grant_type: "authorization_code",
        code: params.code,
        code_verifier: params.codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      throw new Error(`Google token exchange failed (${tokenRes.status})`);
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      throw new Error("Google token response missing access_token");
    }

    const userInfoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (!userInfoRes.ok) {
      throw new Error(`Google userinfo failed (${userInfoRes.status})`);
    }

    const info = (await userInfoRes.json()) as {
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
    };
    if (!info.sub || !info.email) {
      throw new Error("Google userinfo missing required claims");
    }

    return {
      googleSub: info.sub,
      email: info.email,
      name: info.name ?? info.email,
      avatarUrl: info.picture ?? null,
    };
  }
}
