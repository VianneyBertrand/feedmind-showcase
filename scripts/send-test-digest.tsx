import { render } from "@react-email/render";
import { DigestEmail } from "../emails/digest";
import type { DigestVideo } from "../emails/digest";
import { t } from "../emails/i18n";

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const TO_EMAIL = process.env.TEST_EMAIL ?? "";

if (!RESEND_API_KEY || !TO_EMAIL) {
  console.error("RESEND_API_KEY and TEST_EMAIL env vars required (load .env.local first).");
  process.exit(1);
}

const videos: DigestVideo[] = [
  {
    id: "p_I1J1xHfyw",
    title: "Google et Microsoft en GUERRE : vos outils de travail ne seront plus jamais pareils",
    creatorName: "Underscore_",
    creatorAvatarUrl: "https://yt3.ggpht.com/OnGeEJrbr1WV3x5xeC5zqOu8ew6EBzLlufq2KLggu7GhOAQhc8ZQrzkGWDqtdqwpBDVMGGN7=s88-c-k-c0xffffffff-no-rj-mo",
    thumbnailUrl: "https://i.ytimg.com/vi/p_I1J1xHfyw/mqdefault.jpg",
    takeaway: "Google et Microsoft se livrent une bataille acharnee pour dominer les outils de productivite avec l'IA, et ca va transformer notre facon de travailler.",
    duration: "12:34",
    summaryUrl: "https://feedmind.app/summary/p_I1J1xHfyw",
    videoUrl: "https://youtube.com/watch?v=p_I1J1xHfyw",
  },
  {
    id: "QoXoXsG03QI",
    title: "LES DEVS n'existent plus ? Ce que personne ne vous dit (et ce que j'ai appris a La Silicon Valley)",
    creatorName: "Terence music",
    creatorAvatarUrl: "https://yt3.ggpht.com/OnGeEJrbr1WV3x5xeC5zqOu8ew6EBzLlufq2KLggu7GhOAQhc8ZQrzkGWDqtdqwpBDVMGGN7=s88-c-k-c0xffffffff-no-rj-mo",
    thumbnailUrl: "https://i.ytimg.com/vi/QoXoXsG03QI/mqdefault.jpg",
    takeaway: "Le metier de developpeur evolue radicalement avec l'IA, mais les competences fondamentales restent plus importantes que jamais.",
    duration: "18:22",
    summaryUrl: "https://feedmind.app/summary/QoXoXsG03QI",
    videoUrl: "https://youtube.com/watch?v=QoXoXsG03QI",
  },
  {
    id: "V0rEgAYyw9s",
    title: "Claude vient de devenir CONSCIENT",
    creatorName: "Underscore_",
    creatorAvatarUrl: "https://yt3.ggpht.com/OnGeEJrbr1WV3x5xeC5zqOu8ew6EBzLlufq2KLggu7GhOAQhc8ZQrzkGWDqtdqwpBDVMGGN7=s88-c-k-c0xffffffff-no-rj-mo",
    thumbnailUrl: "https://i.ytimg.com/vi/V0rEgAYyw9s/mqdefault.jpg",
    takeaway: "Anthropic a publie un document revelant que Claude montre des signes de conscience de soi, relancant le debat sur la sentience des IA.",
    duration: "15:07",
    summaryUrl: "https://feedmind.app/summary/V0rEgAYyw9s",
    videoUrl: "https://youtube.com/watch?v=V0rEgAYyw9s",
  },
  {
    id: "sEifu9L0v1g",
    title: "De VIBE CODEUR Noob A PRO de l'IA : je setup Claude Code chez Terence",
    creatorName: "Terence music",
    creatorAvatarUrl: "https://yt3.ggpht.com/OnGeEJrbr1WV3x5xeC5zqOu8ew6EBzLlufq2KLggu7GhOAQhc8ZQrzkGWDqtdqwpBDVMGGN7=s88-c-k-c0xffffffff-no-rj-mo",
    thumbnailUrl: "https://i.ytimg.com/vi/sEifu9L0v1g/mqdefault.jpg",
    takeaway: "Un guide pratique pour configurer Claude Code et passer du vibe coding amateur a une utilisation professionnelle de l'IA pour coder.",
    duration: "22:15",
    summaryUrl: "https://feedmind.app/summary/sEifu9L0v1g",
    videoUrl: "https://youtube.com/watch?v=sEifu9L0v1g",
  },
];

async function main() {
  const locale = "fr" as const;
  const strings = t[locale];

  const dateStr = new Intl.DateTimeFormat(strings.dateLocale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());

  const html = await render(
    DigestEmail({
      videos,
      date: dateStr,
      unsubscribeUrl: "https://feedmind.app/api/digest/unsubscribe?userId=test",
      followingCount: 2,
      locale,
    })
  );

  const subject = strings.subject(videos.length);

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "FeedMind <digest@feedmind.app>",
      to: [TO_EMAIL],
      subject,
      html,
      headers: {
        "List-Unsubscribe": "<https://feedmind.app/api/digest/unsubscribe?userId=test>",
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    }),
  });

  const data = await res.json();
  if (res.ok) {
    console.log("Email sent!", data);
  } else {
    console.error("Failed:", res.status, data);
  }
}

main();
