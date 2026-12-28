/**
 * Voyage AI embeddings client.
 *
 * Anthropic does not ship an embeddings API and points to Voyage:
 * https://platform.claude.com/docs/en/build-with-claude/embeddings
 *
 * Plain fetch, no SDK — Convex actions have fetch natively and this avoids
 * a dependency for one endpoint.
 */

const VOYAGE_ENDPOINT = "https://api.voyageai.com/v1/embeddings";

/** Must stay in sync with `dimensions` on the videoEmbeddings vectorIndex. */
export const VOYAGE_MODEL = "voyage-4-lite";
export const VOYAGE_DIMENSIONS = 512;

/**
 * Voyage enforces TWO independent caps per request: at most 1000 inputs, AND
 * at most 1,000,000 tokens summed across all inputs in the request. Either
 * one can be hit first depending on document length — a batch of 500 full
 * video summaries can blow the token cap while sitting nowhere near 1000
 * inputs. (Root cause of a real incident: `backfill` sent 500 summaries in
 * one request, the request failed on the token cap, `indexVideos` caught and
 * only warned, and `backfill` reported success anyway — a silent infinite
 * loop that never wrote a single row.)
 *
 * We don't tokenize precisely — that needs a real tokenizer dependency for a
 * call site that can afford to be wrong on the safe side instead. We
 * estimate tokens from character count using a conservative (i.e. low)
 * chars-per-token ratio, which overestimates real token counts and so
 * chunks earlier than strictly necessary, and we keep large headroom below
 * the actual cap. The corpus here is small — a few extra round-trips cost
 * nothing. A batch silently exceeding the cap costs everything.
 *
 * MAX_BATCH is also lowered well below Voyage's 1000-input ceiling as
 * defense in depth: it limits how many mid-sized documents can accumulate
 * into one chunk before the token budget check has a chance to act. It does
 * NOT protect against a single document whose own estimated token count
 * already exceeds TOKEN_BUDGET_PER_REQUEST — chunkByTokenBudget's
 * `current.length > 0` guard means a lone over-budget input is still
 * emitted unsplit, as a one-item chunk of its own (we never split inside a
 * single text). That request will then fail at Voyage's API. This is a
 * known, currently-unaddressed limit rather than a bug: it's rare in
 * practice (one video's embeddable text would have to be enormous on its
 * own), and when it does happen the failure now surfaces as a reported
 * error (see indexVideos in convex/embeddings.ts) instead of being silently
 * swallowed.
 */
const MAX_BATCH = 100;
const CHARS_PER_TOKEN_ESTIMATE = 3; // conservative: real text is usually ~4 chars/token
const TOKEN_BUDGET_PER_REQUEST = 200_000; // generous headroom below the 1,000,000 token cap

function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN_ESTIMATE);
}

/** Splits `texts` into request-sized chunks, respecting BOTH the input-count
 * cap and the token-budget cap — whichever is hit first ends the chunk. */
function chunkByTokenBudget(texts: string[]): string[][] {
  const chunks: string[][] = [];
  let current: string[] = [];
  let currentTokens = 0;

  for (const text of texts) {
    const tokens = estimateTokens(text);
    const wouldExceed =
      current.length > 0 &&
      (current.length >= MAX_BATCH || currentTokens + tokens > TOKEN_BUDGET_PER_REQUEST);

    if (wouldExceed) {
      chunks.push(current);
      current = [];
      currentTokens = 0;
    }

    current.push(text);
    currentTokens += tokens;
  }

  if (current.length > 0) chunks.push(current);
  return chunks;
}

async function callVoyage(
  input: string[],
  inputType: "document" | "query",
  apiKey: string,
): Promise<number[][]> {
  const response = await fetch(VOYAGE_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input,
      model: VOYAGE_MODEL,
      input_type: inputType,
      output_dimension: VOYAGE_DIMENSIONS,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Voyage API error ${response.status}: ${detail.slice(0, 300)}`);
  }

  const payload = (await response.json()) as {
    data: Array<{ embedding: number[]; index: number }>;
  };

  // Results may come back in any order — reorder by `index`, never by position.
  const ordered: number[][] = new Array(input.length);
  for (const item of payload.data) {
    ordered[item.index] = item.embedding;
  }

  // Guard against incomplete responses: if any slot is unfilled, the API
  // returned fewer results than inputs, or duplicate indices.
  for (let i = 0; i < ordered.length; i++) {
    if (ordered[i] === undefined) {
      throw new Error(
        `Voyage API incomplete: expected ${input.length} embeddings, got ${payload.data.length}`,
      );
    }
  }

  return ordered;
}

export async function embedDocuments(
  texts: string[],
  apiKey: string,
): Promise<number[][]> {
  if (texts.length === 0) return [];

  const out: number[][] = [];
  for (const chunk of chunkByTokenBudget(texts)) {
    out.push(...(await callVoyage(chunk, "document", apiKey)));
  }
  return out;
}

export async function embedQuery(
  text: string,
  apiKey: string,
): Promise<number[]> {
  const [vector] = await callVoyage([text], "query", apiKey);
  return vector;
}
