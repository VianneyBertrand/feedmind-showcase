import { afterEach, describe, expect, it, vi } from 'vitest';
import { getVideoTitle } from '../../src/lib/youtube/title';

const answer = (body: unknown, status = 200) => {
  const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('getVideoTitle', () => {
  it('returns the title YouTube gives', async () => {
    const fetch = answer({ title: ' Never Gonna Give You Up ' });
    expect(await getVideoTitle('dQw4w9WgXcQ')).toBe('Never Gonna Give You Up');
    expect(fetch).toHaveBeenCalledWith(
      'https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ&format=json',
      expect.anything()
    );
  });

  it('returns null, and says so in the log, when YouTube has none or is down', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    answer('Unauthorized', 401);
    expect(await getVideoTitle('dQw4w9WgXcQ')).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('timeout'); }));
    expect(await getVideoTitle('dQw4w9WgXcQ')).toBeNull();
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
