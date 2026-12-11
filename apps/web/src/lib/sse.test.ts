import { describe, expect, it } from "vitest";
import { consumeSseResponse } from "./sse";

describe("consumeSseResponse", () => {
  it("streams progressive deltas even when SSE lines are split across chunks and stops at [DONE]", async () => {
    const encoder = new TextEncoder();
    const chunks = [
      encoder.encode('data: {"del'),
      encoder.encode('ta":"Hello "}\n\ndata: {"delta":"Siftleaf"}\n\n'),
      encoder.encode('data: [DONE]\n\ndata: {"delta":"ignored"}\n\n'),
    ];

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const c of chunks) controller.enqueue(c);
        controller.close();
      },
    });

    const received: string[] = [];
    const res = new Response(stream, {
      status: 200,
      headers: { "content-type": "text/event-stream" },
    });

    const full = await consumeSseResponse(res, (delta) => received.push(delta));
    expect(received).toEqual(["Hello ", "Siftleaf"]);
    expect(full).toBe("Hello Siftleaf");
  });

  it("falls back to reading full text when response body stream is unavailable", async () => {
    const fakeRes = {
      body: null,
      text: async () => 'data: {"delta":"Fallback "}\n\ndata: {"delta":"OK"}\n\ndata: [DONE]\n\n',
    } as unknown as Response;

    const received: string[] = [];
    const full = await consumeSseResponse(fakeRes, (delta) => received.push(delta));
    expect(received).toEqual(["Fallback ", "OK"]);
    expect(full).toBe("Fallback OK");
  });
});
