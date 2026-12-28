import type { ConvexReactClient } from 'convex/react';
import { getFunctionName } from 'convex/server';

/** The answers of the queries a story shows, by function name ("creators:list"). */
export type ConvexAnswers = Record<string, unknown>;

/**
 * Stands in for the database: no address, no network. A query with no answer
 * stays loading, and a mutation or an action succeeds and changes nothing.
 */
export function fakeConvex(answers: ConvexAnswers): ConvexReactClient {
  return {
    watchQuery: (query: Parameters<typeof getFunctionName>[0]) => ({
      localQueryResult: () => answers[getFunctionName(query)],
      onUpdate: () => () => {},
      journal: () => undefined,
    }),
    mutation: async () => null,
    action: async () => null,
  } as unknown as ConvexReactClient;
}
