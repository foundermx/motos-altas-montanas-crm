import "server-only";

import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Preview,
  Section,
  Text,
  render,
} from "react-email";
import type { CSSProperties, ReactNode } from "react";

import { appBaseURL } from "@/lib/auth/base-url";
import { branding } from "@/lib/branding";

/** Hex versions of the `globals.css` tokens: email clients support neither variables nor oklch. */
export const emailColors = {
  page: "#FBF3EA",
  shell: "#FFD09B",
  card: "#FFFFFF",
  primary: "#FE7E01",
  tint: "#FFF4E8",
  tintBorder: "#FAD7B0",
  text: "#1C1917",
  muted: "#57534E",
} as const;

export const emailText = {
  body: { margin: "0 0 24px", fontSize: 16, lineHeight: "26px", color: emailColors.text },
  note: { margin: 0, fontSize: 14, lineHeight: "22px", color: emailColors.muted },
} satisfies Record<string, CSSProperties>;

/** The full-size logo is too heavy for an inbox, so relative paths go through Next's optimizer. */
function emailLogoUrl(): string {
  const { logoSrc } = branding;
  if (!logoSrc.startsWith("/")) return logoSrc;
  return `${appBaseURL}/_next/image?url=${encodeURIComponent(logoSrc)}&w=256&q=75`;
}

type EmailLayoutProps = {
  /** Organization (or app, before sign-in) the email speaks for. */
  brandName: string;
  /** Inbox snippet shown next to the subject. */
  preview: string;
  title: string;
  children: ReactNode;
};

/** Shared frame of every email: logo on the brand backdrop, white card and footer. */
export function EmailLayout({ brandName, preview, title, children }: EmailLayoutProps) {
  return (
    <Html lang="es">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
      </Head>
      <Preview>{preview}</Preview>
      <Body
        style={{
          margin: 0,
          padding: "32px 12px",
          backgroundColor: emailColors.page,
          fontFamily: "'Instrument Sans',-apple-system,'Segoe UI',Helvetica,Arial,sans-serif",
        }}
      >
        <Container
          style={{
            maxWidth: 520,
            backgroundColor: emailColors.card,
            borderRadius: 20,
            overflow: "hidden",
          }}
        >
          <Section style={{ padding: "28px 24px", backgroundColor: emailColors.shell }}>
            <Img
              src={emailLogoUrl()}
              alt={brandName}
              width={112}
              height={112}
              style={{ margin: "0 auto", fontSize: 18, fontWeight: 700, color: emailColors.text }}
            />
          </Section>
          <Section style={{ padding: "36px 32px" }}>
            <Heading
              as="h1"
              style={{
                margin: "0 0 12px",
                fontSize: 26,
                lineHeight: "32px",
                letterSpacing: "-0.02em",
                color: emailColors.text,
              }}
            >
              {title}
            </Heading>
            {children}
          </Section>
        </Container>
        <Text style={{ ...emailText.note, margin: "20px 0 0", fontSize: 13, textAlign: "center" }}>
          Correo automático de {brandName}
        </Text>
      </Body>
    </Html>
  );
}

export { render as renderEmail };
