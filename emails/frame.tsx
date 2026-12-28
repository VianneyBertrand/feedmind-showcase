import {
  Html,
  Head,
  Body,
  Container,
  Section,
  Text,
  Img,
  Link,
  Preview,
} from "@react-email/components";
import type { CSSProperties, ReactNode } from "react";

import type { EmailLocale } from "./i18n";
import { COLORS, FONT as fontFamily, LOGO, SITE_URL } from "./theme";

/** One style of text, with the margins React Email would otherwise add. */
export const textStyle = (style: CSSProperties): CSSProperties => ({ margin: 0, color: COLORS.ink, fontFamily, ...style });

/** The page around a short message, with the header and the footer of the daily email. */
export function EmailFrame({
  locale,
  preview,
  children,
}: {
  locale: EmailLocale;
  preview: string;
  children: ReactNode;
}) {
  return (
    <Html lang={locale}>
      <Head>
        <title>{preview}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
      </Head>
      <Body style={{ margin: 0, padding: 0 }}>
        <Preview>{preview}</Preview>
        <table
          role="presentation"
          width="100%"
          cellPadding={0}
          cellSpacing={0}
          border={0}
          style={{ backgroundColor: COLORS.page, fontFamily }}
        >
          <tbody>
            <tr>
              <td align="center">
                <Container style={{ maxWidth: "600px", width: "100%", backgroundColor: "#ffffff" }}>
                  <Section style={{ padding: "16px 28px" }}>
                    <Img {...LOGO} style={{ display: "block" }} />
                  </Section>
                  <Section style={{ padding: "20px 28px 32px" }}>{children}</Section>
                  <Section style={{ borderTop: `1px solid ${COLORS.line}`, padding: "20px 28px" }}>
                    <Text style={textStyle({ fontSize: "12px", color: COLORS.muted })}>
                      <Link href={SITE_URL} style={{ color: COLORS.muted, textDecoration: "underline" }}>
                        FeedMind
                      </Link>
                    </Text>
                  </Section>
                </Container>
              </td>
            </tr>
          </tbody>
        </table>
      </Body>
    </Html>
  );
}
