import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  RecordReadingSessionInputSchema,
  type ReadingStats,
  type RecordReadingSessionInput,
} from "@siftleaf/shared";
import type { AppDatabase } from "../db/client.js";
import { books, readingSessions } from "../db/schema.js";
import { SystemClock, type ClockPort } from "../domain/ports.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export class StatsService {
  constructor(
    private readonly db: AppDatabase,
    private readonly clock: ClockPort = SystemClock,
  ) {}

  async recordSession(
    userId: string,
    input: RecordReadingSessionInput,
  ): Promise<{ id: string } | null> {
    const validated = RecordReadingSessionInputSchema.parse(input);

    const ownedBook = await this.db
      .select({ id: books.id })
      .from(books)
      .where(and(eq(books.userId, userId), eq(books.id, validated.bookId)))
      .limit(1);
    if (!ownedBook[0]) return null;

    const id = randomUUID();
    await this.db.insert(readingSessions).values({
      id,
      userId,
      bookId: validated.bookId,
      startedAt: validated.startedAt,
      endedAt: validated.endedAt,
      durationSeconds: validated.durationSeconds,
    });

    return { id };
  }

  async getStats(userId: string): Promise<ReadingStats> {
    const nowMs = this.clock.now();
    const startOfTodayUtc = Date.UTC(
      new Date(nowMs).getUTCFullYear(),
      new Date(nowMs).getUTCMonth(),
      new Date(nowMs).getUTCDate(),
    );
    const weekCutoff = nowMs - 7 * DAY_MS;
    const monthCutoff = nowMs - 30 * DAY_MS;

    const sessionRows = await this.db
      .select({
        startedAt: readingSessions.startedAt,
        durationSeconds: readingSessions.durationSeconds,
      })
      .from(readingSessions)
      .where(eq(readingSessions.userId, userId));

    let todaySeconds = 0;
    let weekSeconds = 0;
    let monthSeconds = 0;
    let totalSeconds = 0;

    for (const s of sessionRows) {
      totalSeconds += s.durationSeconds;
      if (s.startedAt >= startOfTodayUtc) todaySeconds += s.durationSeconds;
      if (s.startedAt >= weekCutoff) weekSeconds += s.durationSeconds;
      if (s.startedAt >= monthCutoff) monthSeconds += s.durationSeconds;
    }

    const userBooks = await this.db
      .select({ progressPercent: books.progressPercent })
      .from(books)
      .where(eq(books.userId, userId));

    const completedBooksCount = userBooks.filter((b) => b.progressPercent >= 100).length;

    return {
      todaySeconds,
      weekSeconds,
      monthSeconds,
      totalSeconds,
      completedBooksCount,
      totalBooksCount: userBooks.length,
    };
  }
}
