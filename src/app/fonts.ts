import { Schibsted_Grotesk, Sora } from "next/font/google";

/** The two typefaces, shared by the site and Storybook. */
export const schibsted = Schibsted_Grotesk({
  variable: "--font-schibsted",
  subsets: ["latin", "latin-ext"],
});

export const sora = Sora({
  variable: "--font-sora-face",
  subsets: ["latin"],
  weight: ["700"],
});
