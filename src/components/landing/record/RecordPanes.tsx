'use client';

import { useMemo, useRef, useState } from 'react';
import { Search, Menu, Mail, ArrowLeft } from 'lucide-react';

import { t as emailText } from '../../../../emails/i18n';
import { useTranslation } from '@/lib/i18n/context';
import { SITE_TEXT } from '@/components/frame/site';
import { SiteHeader } from '@/components/frame/SiteHeader';
import { PublicSummaryView } from '@/components/PublicSummaryView';
import { getLandingShot } from '@/components/landing/landing-fixtures';
import { MailRow } from './MailRow';
import { useDigestLinks } from './useDigestLinks';

/**
 * The mail pane, as filmed.
 *
 * The feed pane used to live here too, redrawn by hand. It doesn't any more:
 * `RecordStage` mounts the real `AuthFeedClient` against a stubbed backend, so
 * there is nothing left to keep in sync. Read the comment there for why.
 *
 * What remains is a mail client, and that one is legitimately a drawing — it
 * belongs to Google, not to us, so there is no shipping component to mount and
 * no risk of drifting from a product we don't own. Everything FeedMind inside it
 * is real: `PublicSummaryView` and `emails/digest.tsx` behind the iframe.
 *
 * Not shipped in the landing bundle — `ProductShow` plays a video. This lives
 * here so that video stays regenerable.
 *
 * There is no demo choreography here on purpose. Playwright drives a real mouse
 * over this pane, so hover states, clicks and scrolling are the browser's own —
 * the previous hand-rolled cursor and its `setTimeout` score are gone. The
 * `data-rec` attributes are the script's targets; they are the contract between
 * this file and `scripts/record-landing.mjs`.
 */

// ── Panneau « Dans ta boîte mail » ───────────────────────────────────────────

/**
 * A mail client, laid out like the real thing: search bar on top, folder rail on
 * the left, and ONE line per message — no reading pane, because mainstream web
 * mail doesn't have one by default. Opening a message replaces the list.
 *
 * Deliberately unbranded: this reproduces the familiar layout without any real
 * provider's logo or wordmark. The message body itself is the real
 * `emails/digest.tsx`, iframed.
 */

const FOLDERS = ['inbox', 'starred', 'snoozed', 'sent', 'drafts'] as const;

export function MailPane() {
  const { t, locale } = useTranslation();
  const shot = useMemo(() => getLandingShot(locale === 'fr' ? 'fr' : 'en'), [locale]);
  const subject = emailText[locale === 'fr' ? 'fr' : 'en'].subject(shot.videos.length);

  const [opened, setOpened] = useState(false);
  const [summaryId, setSummaryId] = useState<string | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const summaryVideo = summaryId ? shot.videos.find((v) => v.video_id === summaryId) : undefined;

  useDigestLinks(frameRef, opened, setSummaryId);

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-white">
      {/* Barre supérieure */}
      <div className="flex shrink-0 items-center gap-md border-b border-zinc-200 px-md py-sm">
        <Menu className="size-5 shrink-0 text-zinc-500" strokeWidth={1.5} />
        <Mail className="size-5 shrink-0 text-zinc-400" strokeWidth={1.5} />
        <div className="flex h-8 min-w-0 flex-1 items-center gap-sm rounded-lg bg-zinc-100 px-md">
          <Search className="size-4 shrink-0 text-zinc-500" strokeWidth={1.5} />
          <span className="truncate text-body-sm text-zinc-500">{t('landing.record.mailSearch')}</span>
        </div>
        <span className="size-7 shrink-0 rounded-full bg-zinc-300" aria-hidden="true" />
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Rail des dossiers */}
        <div className="hidden w-47.5 shrink-0 flex-col gap-xxs py-sm pr-sm sm:flex">
          {FOLDERS.map((f, i) => (
            <span
              key={f}
              className={`flex items-center justify-between rounded-r-full py-xs pl-md pr-md text-body-sm ${
                i === 0 ? 'bg-blue-100 text-zinc-900' : 'text-zinc-600'
              }`}
            >
              {t(`landing.record.folder_${f}` as Parameters<typeof t>[0])}
              {i === 0 && <span className="text-caption text-zinc-600">1</span>}
            </span>
          ))}
        </div>

        {/* Liste, ou message ouvert — un client mail n'a pas de volet de lecture */}
        <div className="relative min-w-0 flex-1 border-l border-zinc-200">
          {opened ? (
            <div className="flex h-full flex-col">
              <div className="flex shrink-0 items-center gap-sm border-b border-zinc-200 px-md py-xs">
                <button
                  type="button"
                  onClick={() => setOpened(false)}
                  aria-label={t('landing.record.backToInbox')}
                  className="rounded-full p-xxs text-zinc-500 transition-colors duration-fast hover:bg-zinc-100 hover:text-zinc-900"
                >
                  <ArrowLeft className="size-4" strokeWidth={1.5} />
                </button>
                <span className="truncate text-body-sm text-zinc-900">{subject}</span>
              </div>
              <iframe
                ref={frameRef}
                data-rec="digest-frame"
                src={`/landing/digest-preview?locale=${locale === 'fr' ? 'fr' : 'en'}`}
                title={t('landing.record.emailLabel')}
                className="min-h-0 w-full flex-1 border-0"
              />
            </div>
          ) : (
            <div className="h-full">
              <MailRow
                data-rec="digest-row"
                from="FeedMind"
                subject={subject}
                preview={shot.videos.map((v) => v.title).join(', ')}
                time="07:30"
                unread
                onClick={() => setOpened(true)}
              />
              <MailRow from="GitHub" subject={t('landing.record.inboxOther1')} preview="CI · main" time="06:12" />
              <MailRow from="Vercel" subject={t('landing.record.inboxOther2')} preview="feedmind — production" time="23:41" />
            </div>
          )}
        </div>
      </div>

      {/* Le bouton du digest ne rouvre PAS la modale de l'app : il mène à la
          page publique `/summary/[token]`, un document autonome. On sort donc
          du client mail — l'URL de la fenêtre suit, côté landing. */}
      {/* Une animation CSS et pas framer-motion : la prise ralentit la
          timeline du document (`Animation.setPlaybackRate`), que suivent les
          animations CSS mais pas la boucle JS de framer-motion — son fondu
          restait figé à opacité 0, et le clip n'atteignait jamais la page. */}
      {summaryVideo && shot.summaries[summaryVideo.video_id] && (
        <div
          data-rec="public-summary"
          data-theme="light"
          className="absolute inset-0 z-30 overflow-y-auto bg-background text-foreground animate-in fade-in duration-normal"
        >
          <SiteHeader width={SITE_TEXT} />
          <PublicSummaryView
            title={summaryVideo.title}
            creator={summaryVideo.channel_name}
            creatorAvatarUrl={summaryVideo.channel_thumbnail}
            videoId={summaryVideo.video_id}
            thumbnailUrl={summaryVideo.thumbnail_url}
            durationSeconds={summaryVideo.duration_seconds}
            summaryContent={shot.summaries[summaryVideo.video_id].content}
            locale={locale === 'fr' ? 'fr' : 'en'}
          />
        </div>
      )}
    </div>
  );
}
