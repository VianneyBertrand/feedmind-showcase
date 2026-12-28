import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// Les tailles typo composites de DESIGN.md (text-title-xl, text-body-sm…)
// sont des utilitaires font-size custom : sans cette config, tailwind-merge
// les classe comme des couleurs texte et supprime text-foreground & co
// lors du merge (ex. titre de la modale résumé rendu sans couleur).
const twMerge = extendTailwindMerge({
  extend: {
    // Same trap for the spacing names: unknown to tailwind-merge, `p-md` was
    // not in conflict with a caller's `p-0`, so both stayed and the padding
    // the caller had removed was still there.
    theme: {
      spacing: ["xxs", "xs", "sm", "md", "lg", "xl", "xxl", "section", "page-top"],
    },
    classGroups: {
      "font-size": [
        {
          text: [
            "hero", "section", "display-lg", "display-md",
            "title-xl", "title-md", "title-sm",
            "body-xl", "body-lg", "body", "body-sm",
            "caption",
          ],
        },
      ],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
