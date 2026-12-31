import { describe, expect, it } from "vitest";
import {
  BookFormatSchema,
  BookStatusSchema,
  RecordReadingSessionInputSchema,
  UpdateBookInputSchema,
  UpdateProgressInputSchema,
} from "./books.js";
import { ReadingIdleTimer } from "../reading/idle-timer.js";

describe("M2 book & progress schemas", () => {
  it("validates book format, status, and update payloads", () => {
    expect(BookFormatSchema.parse("epub")).toBe("epub");
    expect(BookFormatSchema.parse("pdf")).toBe("pdf");
    expect(() => BookFormatSchema.parse("mobi")).toThrow();

    expect(BookStatusSchema.parse("inbox")).toBe("inbox");
    expect(BookStatusSchema.parse("later")).toBe("later");
    expect(BookStatusSchema.parse("archive")).toBe("archive");
    expect(() => BookStatusSchema.parse("deleted")).toThrow();

    const patch = UpdateBookInputSchema.parse({
      status: "later",
      area: "Finance & Trading",
      tags: ["quant", "risk"],
      isStarred: true,
      summaryMarkdown: "## Key Takeaways",
    });
    expect(patch.tags).toEqual(["quant", "risk"]);
    expect(patch.isStarred).toBe(true);
  });

  it("enforces progressPercent in 0..100 and positive session duration", () => {
    expect(
      UpdateProgressInputSchema.parse({ progressPercent: 0, lastLocation: "p1" }).progressPercent,
    ).toBe(0);
    expect(
      UpdateProgressInputSchema.parse({ progressPercent: 100, lastLocation: "p10" })
        .progressPercent,
    ).toBe(100);
    expect(() =>
      UpdateProgressInputSchema.parse({ progressPercent: -1, lastLocation: "p1" }),
    ).toThrow();
    expect(() =>
      UpdateProgressInputSchema.parse({ progressPercent: 101, lastLocation: "p1" }),
    ).toThrow();

    expect(
      RecordReadingSessionInputSchema.parse({
        bookId: "b1",
        startedAt: 1000,
        endedAt: 61000,
        durationSeconds: 60,
      }).durationSeconds,
    ).toBe(60);
    expect(() =>
      RecordReadingSessionInputSchema.parse({
        bookId: "b1",
        startedAt: 1000,
        endedAt: 1000,
        durationSeconds: 0,
      }),
    ).toThrow();
  });
});

describe("ReadingIdleTimer", () => {
  it("counts active foreground reading seconds and pauses when hidden or idle > 2 min", () => {
    const timer = new ReadingIdleTimer({ idleThresholdMs: 120_000, initialNowMs: 0 });

    // Active for 60s
    timer.tick(60_000);
    expect(timer.getActiveSeconds()).toBe(60);

    // User interacts at 60s, then reads another 50s -> still active (110s total)
    timer.recordActivity(60_000);
    timer.tick(110_000);
    expect(timer.getActiveSeconds()).toBe(110);

    // No activity until 300s (240s since last activity at 60s -> only 70s remaining before 120s idle cap at 180s)
    timer.tick(300_000);
    expect(timer.getActiveSeconds()).toBe(180);

    // Tab becomes hidden at 300s, activity resumes at 350s while hidden -> does NOT count
    timer.setVisible(false, 300_000);
    timer.tick(400_000);
    expect(timer.getActiveSeconds()).toBe(180);

    // Tab visible again at 400s, reads 30s -> 210s
    timer.setVisible(true, 400_000);
    timer.tick(430_000);
    expect(timer.getActiveSeconds()).toBe(210);

    // Flush returns accumulated seconds and resets
    expect(timer.flush(430_000)).toBe(210);
    expect(timer.getActiveSeconds()).toBe(0);

    // Default constructor & non-advancing tick are handled safely
    const defaultTimer = new ReadingIdleTimer();
    expect(defaultTimer.getActiveSeconds()).toBe(0);
    timer.tick(400_000); // older than lastTickMs -> no-op
    expect(timer.getActiveSeconds()).toBe(0);
  });
});
