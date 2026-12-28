import { Text } from "@react-email/components";

import { EmailFrame, textStyle } from "./frame";
import { t, type EmailLocale } from "./i18n";
import { COLORS } from "./theme";

export interface AccountDeletedEmailProps {
  locale?: EmailLocale;
}

export const AccountDeletedEmail = ({ locale = "en" }: AccountDeletedEmailProps) => {
  const strings = t[locale].deletion;

  return (
    <EmailFrame locale={locale} preview={strings.headline}>
      <Text style={textStyle({ fontSize: "20px", fontWeight: 600, lineHeight: "1.4", margin: "0 0 16px" })}>
        {strings.headline}
      </Text>
      <Text style={textStyle({ fontSize: "15px", color: COLORS.soft, lineHeight: "1.6", margin: "0 0 16px" })}>
        {strings.body}
      </Text>
      <Text style={textStyle({ fontSize: "15px", color: COLORS.soft, lineHeight: "1.6" })}>{strings.farewell}</Text>
    </EmailFrame>
  );
};

export default AccountDeletedEmail;
