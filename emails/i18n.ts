export type EmailLocale = "fr" | "en";

export function resolveLocale(uiLocale: string | undefined): EmailLocale {
  if (uiLocale === "fr") return "fr";
  if (uiLocale === "en") return "en";
  // "auto" or undefined → default to "en"
  return "en";
}

export const t = {
  fr: {
    subject: (n: number) =>
      `${n} nouvelle${n > 1 ? "s" : ""} vidéo${n > 1 ? "s" : ""} de tes créateurs`,
    headline: (n: number) =>
      `${n} nouvelle${n > 1 ? "s" : ""} vidéo${n > 1 ? "s" : ""} de tes créateurs aujourd'hui.`,
    headlinePersonal: (n: number, name: string) =>
      `${n} nouvelle${n > 1 ? "s" : ""} vidéo${n > 1 ? "s" : ""} pour toi aujourd'hui, ${name}.`,
    previewText: (n: number, titles: string) =>
      `${n} nouvelle${n > 1 ? "s" : ""} vidéo${n > 1 ? "s" : ""} : ${titles}`,
    fullSummary: "Lire le résumé complet",
    following: (n: number) =>
      `Tu suis ${n} créateur${n > 1 ? "s" : ""}`,
    privacy: "Politique de confidentialité",
    unsubscribe: "Se désabonner",
    dateLocale: "fr-FR",
    welcome: {
      subject: "Bienvenue sur FeedMind",
      headline: "Bienvenue sur FeedMind !",
      body: "Voici comment commencer.",
      confirmStep:
        "Confirme ton adresse avec le lien reçu dans un autre mail. Sans ça, FeedMind ne peut pas résumer de nouvelles vidéos pour toi.",
      steps: [
        "Suis tes créateurs YouTube préférés.",
        "Lis l'essentiel de leurs nouvelles vidéos en quelques minutes.",
        "Reçois le mail du jour quand ils publient. Rien à lire, pas de mail.",
      ],
      cta: "Voir mon fil",
    },
    deletion: {
      subject: "Ton compte a été supprimé",
      headline: "Compte supprimé",
      body: "Ton compte FeedMind et toutes tes données associées (créateurs suivis, favoris, historique, préférences) ont été définitivement supprimés.",
      farewell: "Merci d'avoir utilisé FeedMind. Si tu changes d'avis, tu peux recréer un compte à tout moment.",
    },
  },
  en: {
    subject: (n: number) =>
      `${n} new video${n > 1 ? "s" : ""} from your creators`,
    headline: (n: number) =>
      `${n} new video${n > 1 ? "s" : ""} from your creators today.`,
    headlinePersonal: (n: number, name: string) =>
      `${n} new video${n > 1 ? "s" : ""} for you today, ${name}.`,
    previewText: (n: number, titles: string) =>
      `${n} new video${n > 1 ? "s" : ""}: ${titles}`,
    fullSummary: "Read the full summary",
    following: (n: number) =>
      `You're following ${n} creator${n > 1 ? "s" : ""}`,
    privacy: "Privacy policy",
    unsubscribe: "Unsubscribe",
    dateLocale: "en-US",
    welcome: {
      subject: "Welcome to FeedMind",
      headline: "Welcome to FeedMind!",
      body: "Here is how to start.",
      confirmStep:
        "Confirm your address with the link we sent in another email. Until then, FeedMind cannot summarize new videos for you.",
      steps: [
        "Follow your favorite YouTube creators.",
        "Read the key points of their new videos in a few minutes.",
        "Get the daily email when they publish. Nothing to read, no email.",
      ],
      cta: "View my feed",
    },
    deletion: {
      subject: "Your account has been deleted",
      headline: "Account deleted",
      body: "Your FeedMind account and all associated data (followed creators, favorites, history, preferences) have been permanently deleted.",
      farewell: "Thank you for using FeedMind. If you change your mind, you can create a new account anytime.",
    },
  },
} as const;
