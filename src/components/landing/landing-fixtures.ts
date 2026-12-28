import { getDemoFeed } from '@/lib/demo/content';
import type { FrozenFeed } from '@/lib/feed/frozen';

/**
 * What the landing page, its clips and the digest preview show: five videos of
 * the demo, three of today and two of yesterday. The first one is the hero's,
 * the next two are the mail's.
 *
 * After a change here, or to one of these videos in `src/lib/demo/`, run
 * `pnpm record:landing`: the clips are films of this content.
 */
const SHOWN = {
  fr: ['wrFsapf0Enk', 'XCu_ZJkIEkw', '7JXBJw4jxs0', 'OugCJys6N9A', 'i9d52r9PQkQ'],
  en: ['tL9Lw250spc', 'pLtHyLlLt4Y', 'ESABTN4VtrA', 'TH9gLyvOmlA', '0npZBzpDyI4'],
};

export function getLandingShot(locale: 'fr' | 'en'): FrozenFeed {
  const { videos, summaries } = getDemoFeed(locale);
  return { videos: videos.filter((v) => SHOWN[locale].includes(v.video_id)), summaries };
}
