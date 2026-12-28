import {
  Html,
  Head,
  Body,
  Container,
  Section,
  Row,
  Column,
  Text,
  Img,
  Link,
  Hr,
  Preview,
} from "@react-email/components";

import { t, type EmailLocale } from "./i18n";
import { FONT as fontFamily, LOGO } from "./theme";

export interface DigestVideo {
  id: string;
  title: string;
  creatorName: string;
  creatorAvatarUrl: string;
  thumbnailUrl: string;
  takeaway: string;
  duration: string;
  summaryUrl: string;
  videoUrl: string;
}

export interface DigestEmailProps {
  userName?: string;
  videos: DigestVideo[];
  date: string;
  unsubscribeUrl: string;
  followingCount?: number;
  locale?: EmailLocale;
  /**
   * Absolute in real mail (clients have no page to resolve against). The
   * landing preview overrides it with a same-origin path so the shot isn't
   * blocked by the site CSP.
   */
  logoUrl?: string;
}

const previewVideos: DigestVideo[] = [
  {
    id: "1",
    title: "Google et Microsoft en GUERRE : vos outils de travail ne seront jamais pareils",
    creatorName: "Underscore_",
    creatorAvatarUrl: "https://yt3.googleusercontent.com/ytc/AIdro_kEwV5yVfxAVMzSZDMxHqCJQcJMqA7z7l3e4sXE1-blLg=s88-c-k-c0x00ffffff-no-rj",
    thumbnailUrl: "https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg",
    takeaway: "Microsoft et Google se livrent une bataille féroce sur l'IA intégrée aux outils de productivité. Copilot vs Gemini : qui va transformer votre façon de travailler ?",
    duration: "18:42",
    summaryUrl: "https://feedmind.app/summary/abc123",
    videoUrl: "https://youtube.com/watch?v=dQw4w9WgXcQ",
  },
  {
    id: "2",
    title: "De VIBE CODEUR Noob à PRO : je setup Claude Code chez Térence",
    creatorName: "Mehyora",
    creatorAvatarUrl: "https://yt3.googleusercontent.com/ytc/AIdro_kEwV5yVfxAVMzSZDMxHqCJQcJMqA7z7l3e4sXE1-blLg=s88-c-k-c0x00ffffff-no-rj",
    thumbnailUrl: "https://i.ytimg.com/vi/jNQXAC9IVRw/mqdefault.jpg",
    takeaway: "Térence découvre le vibe coding avec Claude Code. Setup complet, premiers résultats et les pièges à éviter quand on débute.",
    duration: "24:15",
    summaryUrl: "https://feedmind.app/summary/def456",
    videoUrl: "https://youtube.com/watch?v=jNQXAC9IVRw",
  },
  {
    id: "3",
    title: "LES DEVS n'existent plus ? Ce que personne ne vous dit",
    creatorName: "Melvynx",
    creatorAvatarUrl: "https://yt3.googleusercontent.com/ytc/AIdro_kEwV5yVfxAVMzSZDMxHqCJQcJMqA7z7l3e4sXE1-blLg=s88-c-k-c0x00ffffff-no-rj",
    thumbnailUrl: "https://i.ytimg.com/vi/9bZkp7q19f0/mqdefault.jpg",
    takeaway: "L'IA va-t-elle remplacer les développeurs ? Analyse lucide du marché tech en 2026 et pourquoi les vrais devs n'ont rien à craindre.",
    duration: "15:33",
    summaryUrl: "https://feedmind.app/summary/ghi789",
    videoUrl: "https://youtube.com/watch?v=9bZkp7q19f0",
  },
];

export const DigestEmail = ({
  videos = previewVideos,
  unsubscribeUrl = "https://feedmind.app/unsubscribe",
  followingCount = 12,
  locale = "en",
  logoUrl = LOGO.src,
}: DigestEmailProps) => {
  const strings = t[locale];
  const n = videos.length;
  const titles = videos.slice(0, 2).map((v) => v.title).join(", ");
  const previewText = strings.previewText(n, titles);

  return (
    <Html lang={locale}>
      <Head>
        <title>{previewText}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <style dangerouslySetInnerHTML={{ __html: `
          @media only screen and (max-width: 480px) {
            .video-row td.thumb-col,
            .video-row td.info-col {
              display: block !important;
              width: 100% !important;
            }
            .video-row td.thumb-col {
              padding-right: 0 !important;
              padding-bottom: 10px !important;
            }
            .video-row td.thumb-col img {
              width: 100% !important;
              height: auto !important;
            }
          }
        ` }} />
      </Head>
        <Body style={{ margin: 0, padding: 0 }}>
          <Preview>{previewText}</Preview>
          <table
            role="presentation"
            width="100%"
            cellPadding={0}
            cellSpacing={0}
            border={0}
            style={{ backgroundColor: "#f1f2f5", fontFamily }}
          >
            <tbody>
              <tr>
                <td align="center">
          <Container
            style={{
              maxWidth: "600px",
              width: "100%",
              backgroundColor: "#ffffff",
            }}
          >
            {/* HEADER */}
            <Section
              style={{
                padding: "16px 28px",
              }}
            >
              <Img
                {...LOGO}
                src={logoUrl}
                style={{
                  display: "block",
                }}
              />
            </Section>

            {/* VIDEO CARDS */}
            {videos.map((video, index) => (
              <Section key={video.id}>
                <Section style={{ padding: "20px 28px" }}>
                  {/* Creator + duration */}
                  <Row style={{ marginBottom: "12px" }}>
                    <Column style={{ width: "24px", verticalAlign: "middle" }}>
                      <Img
                        src={video.creatorAvatarUrl}
                        alt={video.creatorName}
                        width={24}
                        height={24}
                        style={{ borderRadius: "50%" }}
                      />
                    </Column>
                    <Column style={{ paddingLeft: "8px", verticalAlign: "middle" }}>
                      <Text
                        style={{
                          fontSize: "14px",
                          fontWeight: 600,
                          color: "#5a5c68",
                          margin: 0,
                          fontFamily,
                        }}
                      >
                        {video.creatorName}
                        {/* Duration is absent on most video records — render the
                            separator only when there is something after it. */}
                        {video.duration ? (
                          <span
                            style={{
                              color: "#5a5c68",
                              fontWeight: 400,
                              fontSize: "14px",
                            }}
                          >
                            {" "}
                            &middot; {video.duration}
                          </span>
                        ) : null}
                      </Text>
                    </Column>
                  </Row>

                  {/* Thumbnail (left) + Title (right) — stacks on mobile */}
                  <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" className="video-row">
                    <tbody>
                      <tr>
                        <td
                          className="thumb-col"
                          style={{ width: "200px", verticalAlign: "top", paddingRight: "16px" }}
                        >
                          <Link href={video.videoUrl} style={{ textDecoration: "none" }}>
                            <Img
                              src={video.thumbnailUrl}
                              alt={video.title}
                              width={200}
                              style={{
                                width: "200px",
                                height: "auto",
                                borderRadius: "6px",
                                display: "block",
                              }}
                            />
                          </Link>
                        </td>
                        <td
                          className="info-col"
                          style={{ verticalAlign: "top" }}
                        >
                          <Link
                            href={video.videoUrl}
                            style={{
                              fontSize: "15px",
                              fontWeight: 600,
                              color: "#16171c",
                              lineHeight: "1.4",
                              textDecoration: "none",
                              fontFamily,
                            }}
                          >
                            {video.title}
                          </Link>
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Takeaway */}
                  {video.takeaway ? (
                    <Text
                      style={{
                        fontSize: "14px",
                        color: "#43454f",
                        lineHeight: "1.5",
                        margin: "12px 0 16px",
                        fontFamily,
                      }}
                    >
                      {video.takeaway}
                    </Text>
                  ) : null}

                  {/* Full summary button — bulletproof table-based */}
                  <table role="presentation" cellPadding={0} cellSpacing={0} border={0}>
                    <tbody>
                      <tr>
                        <td
                          align="center"
                          style={{
                            backgroundColor: "#16171c",
                            borderRadius: "6px",
                            padding: "9px 18px",
                          }}
                        >
                          <Link
                            href={video.summaryUrl}
                            style={{
                              fontSize: "14px",
                              fontWeight: 600,
                              color: "#ffffff",
                              textDecoration: "none",
                              fontFamily,
                            }}
                          >
                            {strings.fullSummary}
                          </Link>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </Section>

                {/* Divider between cards */}
                {index < videos.length - 1 && (
                  <Section style={{ padding: "0 28px" }}>
                    <Hr
                      style={{
                        borderColor: "#e6e7ec",
                        borderWidth: "1px 0 0",
                        margin: 0,
                      }}
                    />
                  </Section>
                )}
              </Section>
            ))}

            {/* FOOTER */}
            <Section
              style={{
                borderTop: "1px solid #e6e7ec",
                padding: "20px 28px",
              }}
            >
              {followingCount !== undefined && (
                <Text
                  style={{
                    fontSize: "12px",
                    color: "#5a5c68",
                    margin: "0 0 6px",
                    fontFamily,
                  }}
                >
                  {strings.following(followingCount)}
                </Text>
              )}
              <Text
                style={{
                  fontSize: "12px",
                  color: "#5a5c68",
                  margin: "0 0 6px",
                  fontFamily,
                }}
              >
                <Link
                  href="https://feedmind.app/privacy"
                  style={{ color: "#5a5c68", textDecoration: "underline" }}
                >
                  {strings.privacy}
                </Link>
              </Text>
              <Text
                style={{
                  fontSize: "12px",
                  color: "#5a5c68",
                  margin: 0,
                  fontFamily,
                }}
              >
                <Link
                  href={unsubscribeUrl}
                  style={{ color: "#5a5c68", textDecoration: "underline" }}
                >
                  {strings.unsubscribe}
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
};

export default DigestEmail;
