import { Column, Link, Row, Section, Text } from "@react-email/components";

import { EmailFrame, textStyle } from "./frame";
import { t, type EmailLocale } from "./i18n";
import { COLORS, FONT, SITE_URL } from "./theme";

export interface WelcomeEmailProps {
  locale?: EmailLocale;
  /**
   * True for an account made with a password: its address is not checked yet,
   * and FeedMind makes no new summary for it before that. Google and the login
   * link check the address by themselves.
   */
  mustConfirm: boolean;
}

export const WelcomeEmail = ({ locale = "en", mustConfirm }: WelcomeEmailProps) => {
  const strings = t[locale].welcome;
  const steps = [...(mustConfirm ? [strings.confirmStep] : []), ...strings.steps];

  return (
    <EmailFrame locale={locale} preview={strings.body}>
      <Text style={textStyle({ fontSize: "20px", fontWeight: 600, lineHeight: "1.4", margin: "0 0 8px" })}>
        {strings.headline}
      </Text>
      <Text style={textStyle({ fontSize: "15px", color: COLORS.soft, lineHeight: "1.6", margin: "0 0 24px" })}>
        {strings.body}
      </Text>

      {steps.map((step, i) => (
        <Row key={step} style={{ marginBottom: "12px" }}>
          <Column style={{ width: "24px", verticalAlign: "top" }}>
            <Text style={textStyle({ fontSize: "15px", fontWeight: 600, lineHeight: "1.6" })}>{i + 1}</Text>
          </Column>
          <Column style={{ verticalAlign: "top" }}>
            <Text style={textStyle({ fontSize: "15px", lineHeight: "1.6" })}>{step}</Text>
          </Column>
        </Row>
      ))}

      <Section style={{ paddingTop: "12px" }}>
        <Link
          href={SITE_URL}
          style={{
            display: "inline-block",
            backgroundColor: COLORS.ink,
            color: "#ffffff",
            fontSize: "14px",
            fontWeight: 600,
            padding: "12px 24px",
            borderRadius: "6px",
            textDecoration: "none",
            fontFamily: FONT,
          }}
        >
          {strings.cta}
        </Link>
      </Section>
    </EmailFrame>
  );
};

export default WelcomeEmail;
