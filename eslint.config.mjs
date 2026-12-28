import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";
import jsxA11y from "eslint-plugin-jsx-a11y";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "storybook-static/**",
    "public/storybook/**",
    "next-env.d.ts",
    // Written by `convex dev`/`convex deploy`, never by hand: linting it only
    // produced warnings nobody could act on.
    "convex/_generated/**",
  ]),
  {
    // Every accessibility rule, not the handful Next.js ships. The plugin itself
    // is already registered by eslint-config-next.
    files: ["**/*.tsx"],
    rules: {
      ...jsxA11y.flatConfigs.strict.rules,
      // Left off by the strict preset.
      "jsx-a11y/control-has-associated-label": ["error", { ignoreElements: ["input", "textarea", "th", "td"], depth: 5 }],
      "jsx-a11y/no-aria-hidden-on-focusable": "error",
      "jsx-a11y/anchor-ambiguous-text": "error",
      "jsx-a11y/lang": "error",
      // Not "prefer-tag-over-role": email tables need role="presentation".
    },
  },
  {
    // A text typed straight into a screen exists in one language only. It goes
    // in src/lib/i18n/translations.ts.
    files: ["src/**/*.tsx", "emails/**/*.tsx"],
    // The two legal pages are written in French only: the French text binds.
    ignores: ["src/app/legal/page.tsx", "src/app/privacy/page.tsx"],
    rules: {
      "react/jsx-no-literals": [
        "error",
        // Names, punctuation and figures that read the same in both languages.
        { noStrings: true, ignoreProps: true, allowedStrings: ["feedmind", "FeedMind", ":00", "·", "—", "©", "1", "f", "feedmind.app/summary/", "MD", "PDF"] },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name=/^(aria-label|placeholder|title|alt)$/] > Literal[value=/[A-Za-zÀ-ÿ]{2}/]",
          message: "This text is read by someone: put it in the translations.",
        },
        // The same, written in braces: {"…"}, a template, either side of a ternary or of && and ||.
        ...["> Literal", "> ConditionalExpression > Literal", "> LogicalExpression > Literal", "> TemplateLiteral > TemplateElement"].map(
          (path) => ({
            selector: `JSXAttribute[name.name=/^(aria-label|placeholder|title|alt)$/] > JSXExpressionContainer ${path}[${path.endsWith("Element") ? "value.raw" : "value"}=/[A-Za-zÀ-ÿ]{2}/]`,
            message: "This text is read by someone: put it in the translations.",
          }),
        ),
      ],
    },
  },
  {
    // Stories show the components to whoever builds them: their sample texts
    // are never read by a user.
    files: ["**/*.stories.tsx", ".storybook/**/*.tsx"],
    rules: { "react/jsx-no-literals": "off", "no-restricted-syntax": "off" },
  },
  {
    rules: {
      // Every <img> here shows a remote YouTube thumbnail or avatar that the
      // CDN already serves at the size we ask for. Moving the 18 of them to
      // next/image changes sizing and loading behaviour for each one, so it is
      // a deliberate, separate piece of work (next.config.ts already lists the
      // hosts for it), not 18 standing warnings that hide the real ones.
      "@next/next/no-img-element": "off",
    },
  },
]);

export default eslintConfig;
