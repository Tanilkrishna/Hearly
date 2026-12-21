import nodemailer from "nodemailer";
import type { AuthConfig } from "@/modules/auth/config";
export type AuthEmail = { to: string; url: string; purpose: "verify" | "reset" };
export type SendAuthEmail = (message: AuthEmail) => Promise<void>;
export function createSmtpSender(config: AuthConfig): SendAuthEmail {
  const transport = nodemailer.createTransport({
    host: config.SMTP_HOST, port: config.SMTP_PORT,
    secure: config.SMTP_PORT === 465,
    requireTLS: config.SMTP_LOCAL_INSECURE !== "true" && config.SMTP_PORT !== 465,
    auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASSWORD! } : undefined,
    connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000,
  });
  return async ({to,url,purpose}) => {
    const subject = purpose === "verify" ? "Verify your Hearly email" : "Reset your Hearly password";
    await transport.sendMail({from:config.SMTP_FROM,to,subject,text:subject + "\n\n" + url + "\n\nIf you did not request this, ignore the email."});
  };
}
