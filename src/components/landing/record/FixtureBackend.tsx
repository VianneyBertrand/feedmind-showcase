'use client';

import { useEffect, useMemo, type ReactNode } from 'react';
import { ConvexProvider } from 'convex/react';
import { getFunctionName } from 'convex/server';

import { AuthContext, type AuthContextValue } from '@/lib/auth/context';
import { getDemoContentCreators } from '@/lib/demo/content';
import { getLandingShot } from '@/components/landing/landing-fixtures';
import type { FeedVideo } from '@/hooks/useFeed';

/**
 * Le plateau de tournage : les VRAIS composants, des données figées.
 *
 * Le panneau feed de la landing était auparavant une réplique dessinée à la
 * main dans `RecordPanes` — navbar refaite en deux `<div>`, pas de barre chips,
 * un `overflow-y-auto` interne à la place du défilement de page. Elle a dérivé
 * du produit exactement comme le curseur `setTimeout` qu'elle avait remplacé :
 * la barre de recherche, les vignettes créateurs, le `+`, le filtre favoris et
 * le comportement sticky manquaient tous à l'image, sans que rien ne le
 * signale. Une maquette ne prévient pas quand elle vieillit.
 *
 * D'où ce module : plutôt que de redessiner l'écran, on monte `AuthFeedClient`
 * tel quel et on remplace ce dont il se nourrit. `useQuery` de `convex/react`
 * lit le client du contexte le plus proche — un `ConvexProvider` imbriqué dans
 * la page suffit donc à détourner toutes les requêtes de ce sous-arbre, sans
 * qu'aucun hook ni composant produit n'ait à connaître le tournage.
 *
 * Conséquence voulue : le jour où la barre chips change, le film change. Il n'y
 * a plus de copie à tenir à jour, donc plus de copie qui puisse diverger.
 */

// ── Le client ────────────────────────────────────────────────────────────────

/**
 * `QueriesObserver` n'appelle que trois choses sur ce que rend `watchQuery` :
 * `localQueryResult()`, `onUpdate(cb)` et `journal()` (testé par `in`). Les
 * données étant figées, `onUpdate` n'a jamais rien à notifier et rend un
 * désabonnement vide. On n'implémente donc que cette surface-là, plutôt que de
 * simuler un `ConvexReactClient` complet dont on n'utilise rien.
 */
function makeWatch(value: unknown) {
  return {
    localQueryResult: () => value,
    onUpdate: () => () => {},
    journal: () => undefined,
  };
}

/** Chemin inverse de `mapVideo` : le vrai hook attend le document Convex brut. */
function toFeedDoc(v: FeedVideo) {
  return {
    _id: v.id,
    channelId: v.channel_id,
    videoId: v.video_id,
    title: v.title,
    publishedAt: v.published_at,
    thumbnailUrl: v.thumbnail_url,
    type: v.type,
    channelName: v.channel_name,
    channelThumbnail: v.channel_thumbnail,
    tagName: v.tag_name,
    status: v.status,
    isFavorite: v.is_favorite,
    takeaway: v.takeaway,
    readingMinutes: v.reading_minutes,
    durationSeconds: v.duration_seconds,
    summaryState: v.summary_state,
  };
}

function buildClient(locale: 'fr' | 'en') {
  const shot = getLandingShot(locale);
  const videos = shot.videos;

  /**
   * Le document Convex BRUT, pas la forme déjà mappée : `useCreators` applique
   * son propre `mapCreator`, qui lit du camelCase et fait
   * `new Date(doc._creationTime).toISOString()`. Rendre ici un `FollowedCreator`
   * tout prêt faisait tomber le rendu sur « Invalid time value » — et c'est la
   * leçon du refactor en miniature : dès qu'on façonne la donnée à la main au
   * lieu de respecter le contrat, ça dérive. On imite le document, le vrai code
   * fait le reste.
   */
  const creationTime = Date.now();
  const creators = getDemoContentCreators(locale).map((c, i) => ({
    _id: `record-${c.channel_id}`,
    _creationTime: creationTime - i * 1000,
    userId: 'record',
    channelId: c.channel_id,
    channelName: c.channel_name,
    channelThumbnail: c.channel_thumbnail,
    tagId: null,
    subscriberCount: null,
    isPopular: true,
  }));

  /**
   * Routage par nom de fonction. Une requête non prévue rend `undefined`, ce
   * que `useQuery` interprète comme « en cours de chargement » — un écran figé
   * plutôt qu'un plateau qui explose en pleine prise.
   */
  function resolve(name: string, args: Record<string, unknown>): unknown {
    switch (name) {
      case 'feed:get': {
        const creatorFilter = args?.channelId as string | undefined;
        const favoritesOnly = args?.favoritesOnly as boolean | undefined;
        let rows = videos;
        if (creatorFilter) rows = rows.filter((v) => v.channel_id === creatorFilter);
        if (favoritesOnly) rows = rows.filter((v) => v.is_favorite);
        return { videos: rows.map(toFeedDoc), hasMore: false, nextCursor: null };
      }
      case 'feedStatus:countFavorites':
        return videos.filter((v) => v.is_favorite).length;
      case 'creators:list':
        return creators;
      default:
        return undefined;
    }
  }

  return {
    watchQuery(query: unknown, args: Record<string, unknown> = {}) {
      return makeWatch(resolve(getFunctionName(query as never), args ?? {}));
    },
    // Le tournage ne clique sur rien qui écrive. Ces trois-là existent parce
    // que `useMutation`/`useAction` les lisent au montage, pas pour servir.
    mutation: async () => undefined,
    action: async () => undefined,
    query: async (query: unknown, args: Record<string, unknown> = {}) =>
      resolve(getFunctionName(query as never), args ?? {}),
    setAuth: () => {},
    clearAuth: () => {},
    close: async () => {},
  };
}

// ── Le provider ──────────────────────────────────────────────────────────────

/** Session figée : le fil authentifié n'a de sens que connecté. */
const FIXTURE_AUTH: AuthContextValue = {
  user: { id: 'record', email: 'record@feedmind.app', emailVerified: true, name: 'V' },
  tier: 'premium',
  summaryCount: 0,
  uiLocale: 'auto',
  loading: false,
  isGuest: false,
  sessionUnreachable: false,
  refreshAuth: async () => {},
};

export default function FixtureBackend({
  locale,
  children,
}: {
  locale: 'fr' | 'en';
  children: ReactNode;
}) {
  const client = useMemo(() => buildClient(locale), [locale]);
  const summaries = useMemo(() => getLandingShot(locale).summaries, [locale]);

  /**
   * Le seul point que le client Convex ne couvre pas : ouvrir une tuile fait
   * passer la VRAIE carte par `useSummarize`, qui interroge `/api/summary/cached`
   * puis `/api/summarize` — des routes Next, pas des fonctions Convex. Le script
   * de tournage les intercepte et répond depuis cette table ; sur un cache
   * servi, `useSummarize` ne lance jamais le streaming. On expose donc les
   * résumés ici plutôt que de dupliquer les fixtures dans le script.
   */
  useEffect(() => {
    (window as unknown as { __recSummaries?: unknown }).__recSummaries = summaries;
  }, [summaries]);

  return (
    // Le faux client n'implémente que ce que les hooks appellent réellement ;
    // `ConvexProvider` en attend le type complet, d'où le cast.
    <ConvexProvider client={client as never}>
      <AuthContext value={FIXTURE_AUTH}>{children}</AuthContext>
    </ConvexProvider>
  );
}
