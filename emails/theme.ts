// What every email shares. The colours are the light ones of DESIGN.md, written
// out because a mail app reads neither our CSS variables nor our classes.

export const SITE_URL = "https://feedmind.app";

export const FONT =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export const COLORS = {
  page: "#f1f2f5",
  ink: "#16171c",
  soft: "#3a3b42",
  muted: "#5a5c68",
  line: "#e6e7ec",
} as const;

/**
 * The file is 340 by 100 pixels: another ratio here stretches the name. Its
 * white background is part of the image, so that the black name stays readable
 * in a mail app that turns the email dark.
 */
export const LOGO = {
  src: `${SITE_URL}/logo-feedmind.png`,
  alt: "FeedMind",
  width: 102,
  height: 30,
} as const;
