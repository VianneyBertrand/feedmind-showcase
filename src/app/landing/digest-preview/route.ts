import { render } from '@react-email/render';

import DigestEmail, { type DigestVideo } from '../../../../emails/digest';
import { resolveLocale } from '../../../../emails/i18n';
import { formatMinutes } from '@/lib/feed/time';
import { getLandingShot } from '@/components/landing/landing-fixtures';

/**
 * Renders the REAL digest template (`emails/digest.tsx`) as a standalone page
 * so the landing page can show it inside a phone frame via an iframe. Nothing
 * about the mail is redrawn: change the template and this shot changes with it.
 *
 * Same-origin by design — the site CSP allows `frame-src 'self'` only.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const locale = resolveLocale(searchParams.get('locale') ?? undefined);

  const { videos } = getLandingShot(locale);

  const digestVideos: DigestVideo[] = videos.map((v) => ({
    id: v.video_id,
    title: v.title,
    creatorName: v.channel_name,
    creatorAvatarUrl: v.channel_thumbnail ?? '',
    // i.ytimg.com rather than img.youtube.com — the only YouTube image host
    // whitelisted in the site CSP (`src/proxy.ts`).
    thumbnailUrl: `https://i.ytimg.com/vi/${v.video_id}/mqdefault.jpg`,
    takeaway: v.takeaway ?? '',
    duration: v.duration_seconds ? formatMinutes(Math.round(v.duration_seconds / 60), locale) : '',
    // Ancres, pas des URLs : la landing écoute les clics dans l'iframe (même
    // origine) et ouvre le résumé par-dessus. Si l'écoute échoue, un lien
    // d'ancre ne fait rien — le visiteur n'est jamais emmené hors de la page.
    //
    // Deux préfixes DISTINCTS : le template pose le même href sur la miniature,
    // le titre ET le bouton. Avec une ancre unique, viser « le lien du résumé »
    // attrapait la miniature, qui vient en premier dans le DOM.
    summaryUrl: `#summary-${v.video_id}`,
    videoUrl: `#video-${v.video_id}`,
  }));

  const date = new Date().toLocaleDateString(locale === 'fr' ? 'fr-FR' : 'en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const html = await render(
    DigestEmail({
      videos: digestVideos,
      date,
      locale,
      followingCount: new Set(videos.map((v) => v.channel_name)).size,
      unsubscribeUrl: `${origin}/signup`,
      // Relative: behind another host name (127.0.0.1 for localhost), an
      // absolute address is refused by the page's own CSP.
      logoUrl: '/logo-feedmind.png',
    }),
  );

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'public, max-age=0, s-maxage=3600',
    },
  });
}
