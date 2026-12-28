import { describe, it, expect, vi, afterEach } from "vitest";
import {
  embedDocuments,
  embedQuery,
  VOYAGE_DIMENSIONS,
  VOYAGE_MODEL,
} from "../../convex/lib/voyage";

function mockFetchOnce(body: unknown, ok = true, status = 200) {
  const spy = vi.fn().mockResolvedValue({
    ok, status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  });
  vi.stubGlobal("fetch", spy);
  return spy;
}

afterEach(() => vi.unstubAllGlobals());

describe("embedDocuments", () => {
  it("returns embeddings ordered by the API index field", async () => {
    const spy = mockFetchOnce({
      data: [
        { embedding: [0.2], index: 1 },
        { embedding: [0.1], index: 0 },
      ],
    });
    const result = await embedDocuments(["first", "second"], "key");
    expect(result).toEqual([[0.1], [0.2]]);
    expect(spy).toHaveBeenCalledOnce();
  });

  it("sends model, dimension and document input_type", async () => {
    const spy = mockFetchOnce({ data: [{ embedding: [0.1], index: 0 }] });
    await embedDocuments(["hello"], "secret-key");

    const [url, init] = spy.mock.calls[0];
    expect(url).toBe("https://api.voyageai.com/v1/embeddings");
    expect(init.headers.Authorization).toBe("Bearer secret-key");
    const body = JSON.parse(init.body);
    expect(body.model).toBe(VOYAGE_MODEL);
    expect(body.output_dimension).toBe(VOYAGE_DIMENSIONS);
    expect(body.input_type).toBe("document");
    expect(body.input).toEqual(["hello"]);
  });

  it("chunks batches larger than the input-count cap into several calls", async () => {
    const spy = vi.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse((init as { body: string }).body);
      return {
        ok: true, status: 200,
        json: async () => ({
          data: body.input.map((_: string, i: number) => ({ embedding: [i], index: i })),
        }),
        text: async () => "",
      };
    });
    vi.stubGlobal("fetch", spy);

    // Short texts, so the count cap (not the token budget) is what splits
    // these: 250 inputs at a 100-input cap per request → 3 calls (100/100/50).
    const texts = Array.from({ length: 250 }, (_, i) => `text ${i}`);
    const result = await embedDocuments(texts, "key");
    expect(spy).toHaveBeenCalledTimes(3);
    expect(result).toHaveLength(250);
  });

  it("chunks by token budget even when inputs are individually small and far under the count cap", async () => {
    const spy = vi.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse((init as { body: string }).body);
      return {
        ok: true, status: 200,
        json: async () => ({
          data: body.input.map((_: string, i: number) => ({ embedding: [i], index: i })),
        }),
        text: async () => "",
      };
    });
    vi.stubGlobal("fetch", spy);

    // Regression test for the incident: a batch of full video summaries blew
    // Voyage's per-request token cap while sitting nowhere near the 1000/100
    // input-count cap. Each text here is on its own comfortably under the
    // per-request token budget, but 5 of them combined are not — this must
    // still split into more than one request.
    //
    // Exact expected chunking, worked out from the algorithm: each text is
    // ~50k estimated tokens (150_000 chars / 3 chars-per-token). Budget is
    // 200_000/request, so the first 4 texts fit exactly at 200_000 (not yet
    // over), and the 5th tips it over, forcing a new chunk — 2 calls: [4, 1].
    const bigText = "x".repeat(150_000); // ~50k estimated tokens on its own
    const texts = Array.from({ length: 5 }, () => bigText); // ~250k tokens combined
    const result = await embedDocuments(texts, "key");

    expect(spy).toHaveBeenCalledTimes(2);
    expect(result).toHaveLength(5);
  });

  it("returns an empty array without calling the API for no input", async () => {
    const spy = mockFetchOnce({ data: [] });
    expect(await embedDocuments([], "key")).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it("throws with the status code when the API errors", async () => {
    mockFetchOnce({ detail: "bad key" }, false, 401);
    await expect(embedDocuments(["x"], "key")).rejects.toThrow(/401/);
  });

  it("throws when the API returns fewer embeddings than inputs", async () => {
    mockFetchOnce({ data: [{ embedding: [0.1], index: 0 }] });
    await expect(embedDocuments(["first", "second"], "key")).rejects.toThrow(
      /incomplete.*expected 2.*got 1/i,
    );
  });
});

describe("embedQuery", () => {
  it("sends query input_type and returns a single vector", async () => {
    const spy = mockFetchOnce({ data: [{ embedding: [0.5, 0.6], index: 0 }] });
    const result = await embedQuery("rate limiting", "key");
    expect(result).toEqual([0.5, 0.6]);
    expect(JSON.parse(spy.mock.calls[0][1].body).input_type).toBe("query");
  });
});
