import { describe, expect, it } from "vitest";
import { apiUrl } from "./api";

describe("apiUrl", () => {
  it("returns relative path when base URL is empty", () => {
    expect(apiUrl("/api/books", "")).toBe("/api/books");
    expect(apiUrl("api/health", "")).toBe("/api/health");
  });

  it("prefixes normalized base URL when configured for production", () => {
    expect(apiUrl("/api/books", "https://siftleaf-api.onrender.com/")).toBe(
      "https://siftleaf-api.onrender.com/api/books",
    );
    expect(apiUrl("api/auth/me", "https://siftleaf-api.onrender.com")).toBe(
      "https://siftleaf-api.onrender.com/api/auth/me",
    );
  });
});
