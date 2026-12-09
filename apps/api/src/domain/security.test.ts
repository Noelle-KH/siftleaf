import { describe, expect, it } from "vitest";
import {
  computePkceChallenge,
  decryptSecret,
  encryptSecret,
  generateRandomToken,
  maskSecret,
  sha256Hex,
} from "./security.js";

const TEST_MASTER_KEY = "a".repeat(64); // 32 bytes hex

describe("security utils (AES-256-GCM, masking, PKCE)", () => {
  it("encrypts and decrypts BYOK API keys symmetrically", () => {
    const plaintext = "sk-proj-1234567890abcdef8a2f";
    const encrypted = encryptSecret(plaintext, TEST_MASTER_KEY);

    expect(encrypted.ciphertext).not.toContain(plaintext);
    expect(encrypted.iv).toHaveLength(24); // 12 bytes hex
    expect(encrypted.authTag).toHaveLength(32); // 16 bytes hex

    const decrypted = decryptSecret(encrypted, TEST_MASTER_KEY);
    expect(decrypted).toBe(plaintext);
  });

  it("throws when auth_tag is tampered or master key is wrong", () => {
    const encrypted = encryptSecret("sk-secret-key", TEST_MASTER_KEY);
    const badTag = {
      ...encrypted,
      authTag: encrypted.authTag.slice(0, -2) + (encrypted.authTag.endsWith("00") ? "ff" : "00"),
    };
    expect(() => decryptSecret(badTag, TEST_MASTER_KEY)).toThrow();
    expect(() => decryptSecret(encrypted, "b".repeat(64))).toThrow();
  });

  it("rejects invalid master encryption key length", () => {
    expect(() => encryptSecret("secret", "short-key")).toThrow(/32-byte/i);
    expect(() =>
      decryptSecret({ ciphertext: "00", iv: "00".repeat(12), authTag: "00".repeat(16) }, "short"),
    ).toThrow(/32-byte/i);
  });

  it("masks API keys without exposing full plaintext", () => {
    expect(maskSecret("sk-proj-1234567890abcdef8a2f")).toBe("sk-proj-...8a2f");
    expect(maskSecret("AIzaSyD1234567890xyz")).toBe("AIza...0xyz");
    expect(maskSecret("short123")).toBe("****");
  });

  it("generates high-entropy random tokens and deterministic SHA-256 / PKCE S256 challenge", () => {
    const t1 = generateRandomToken(32);
    const t2 = generateRandomToken(32);
    expect(t1).not.toBe(t2);
    expect(t1.length).toBeGreaterThanOrEqual(40);

    // RFC 7636 Appendix B test vector
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    expect(computePkceChallenge(verifier)).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    expect(sha256Hex("hello")).toBe(
      "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
    );
  });
});
