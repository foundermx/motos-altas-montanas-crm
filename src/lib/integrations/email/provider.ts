/**
 * Transactional email boundary (password reset codes today). Domain code only depends on this
 * interface; the concrete provider is resolved from env in `./index.ts`.
 */
export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type EmailSendResult =
  | { status: "sent"; providerMessageId: string }
  | { status: "unavailable"; reason: string }
  | { status: "failed"; reason: string };

export interface EmailProvider {
  readonly name: "resend" | "console" | "none";
  send(message: EmailMessage): Promise<EmailSendResult>;
}
