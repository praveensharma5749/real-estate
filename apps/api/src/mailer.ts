import nodemailer from "nodemailer";
import type { Config } from "./config.js";

export interface Mail { to: string; subject: string; text: string; html: string }
export interface Mailer { send(m: Mail): Promise<void> }

export function smtpMailer(c: Config): Mailer {
  const t = nodemailer.createTransport({
    host: c.smtp.host, port: c.smtp.port, secure: c.smtp.secure,
    auth: c.smtp.user ? { user: c.smtp.user, pass: c.smtp.pass } : undefined,
  });
  return { async send(m) { await t.sendMail({ from: c.smtp.from, ...m }); } };
}
