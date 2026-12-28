/**
 * The creators a new account starts with (`convex/migrateGuest.ts`) and those the
 * app suggests, by UI locale: three of the well-known creators of `/demo`, on
 * different subjects, among those who publish the most often.
 *
 * The RSS cron always fetches these channels and their videos are summarized,
 * even when no signed-in user follows them, so that a new account does not open
 * on an empty feed. Each one added here is paid for every day: that is why the
 * list is shorter than the demo's, whose content is frozen and costs nothing.
 *
 * The front reads this list through `src/lib/config/popular-creators.ts`. A test
 * keeps the names and pictures equal to those of the demo.
 */

export interface DemoCreatorSeed {
  channelId: string;
  channelName: string;
  channelThumbnail: string;
  /** Tag name — must match one of the GUEST_TAGS seeded in migrateGuest. */
  tag: string;
}

export const DEMO_CREATORS_FR: DemoCreatorSeed[] = [
  {
    channelId: "UCUo1RqYV8tGjV38sQ8S5p9A",
    channelName: "HugoDécrypte - Grands formats",
    channelThumbnail:
      "https://yt3.googleusercontent.com/K9oQlDW3f-YUPAw7A-rjg4DQDP8HJMohnhpjoJrL7zhhvvSCD-6ykCkFvHaCVujCJyK2sgAH=s240-c-k-c0x00ffffff-no-rj",
    tag: "News",
  },
  {
    channelId: "UCP46_MXP_WG_auH88FnfS1A",
    channelName: "Nota Bene",
    channelThumbnail:
      "https://yt3.googleusercontent.com/14yJywmBpZLujps3kbe32_WRi46fZomUBtbnUH4gNh92LMQU0u81K-Y-j433em0AWnBVpP64-Q=s240-c-k-c0x00ffffff-no-rj",
    tag: "Entertainment",
  },
  {
    channelId: "UCS_7tplUgzJG4DhA16re5Yg",
    channelName: "Balade Mentale",
    channelThumbnail:
      "https://yt3.googleusercontent.com/G9u5bB4UgW8oF21MNIDMnZyhdt7f1VoWbVWlpwHskNQb2ONvdIz6YUjq1DlHMo3_jasdU9vV=s240-c-k-c0x00ffffff-no-rj",
    tag: "Entertainment",
  },
];

export const DEMO_CREATORS_EN: DemoCreatorSeed[] = [
  {
    channelId: "UCBJycsmduvYEL83R_U4JriQ",
    channelName: "Marques Brownlee",
    channelThumbnail:
      "https://yt3.googleusercontent.com/qu4TmIaYUlS41-dJ9gZ7DUR3nilvmB5_11i6OKSdvNnBNiyOusZP1bMN6ICnuxtjFBb6ioKgRQ=s240-c-k-c0x00ffffff-no-rj",
    tag: "Tech",
  },
  {
    channelId: "UCsXVk37bltHxD1rDPwtNM8Q",
    channelName: "Kurzgesagt – In a Nutshell",
    channelThumbnail:
      "https://yt3.googleusercontent.com/ytc/AIdro_n1Ribd7LwdP_qKtqWL3ZDfIgv9M1d6g78VwpHGXVR2Ir4=s240-c-k-c0x00ffffff-no-rj",
    tag: "Entertainment",
  },
  {
    channelId: "UCmGSJVG3mCRXVOP4yZrU1Dw",
    channelName: "Johnny Harris",
    channelThumbnail:
      "https://yt3.googleusercontent.com/ytc/AIdro_kswBDn49WW5IneVE-5RlKyud5GvdzyQQ5SJQyVvJ4S3pk=s240-c-k-c0x00ffffff-no-rj",
    tag: "News",
  },
];

/**
 * Demo creators to seed for a given UI locale.
 * FR → francophone list, anything else → anglophone list.
 */
export function getDemoCreatorSeeds(locale: "fr" | "en"): DemoCreatorSeed[] {
  return locale === "fr" ? DEMO_CREATORS_FR : DEMO_CREATORS_EN;
}

/**
 * Flat list of every demo channel ID (both locales). Consumed by the RSS cron
 * (`creators.getAllChannelIds`) so a new account finds videos right away.
 */
export const DEMO_CHANNEL_IDS: string[] = [
  ...DEMO_CREATORS_FR.map((c) => c.channelId),
  ...DEMO_CREATORS_EN.map((c) => c.channelId),
];
