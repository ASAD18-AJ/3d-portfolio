import nodemailer from 'nodemailer';

export function createSmtpNotifier(config, transport) {
  if (!config.MAIL_ENABLED) return { enabled: false };
  const sender = transport ?? nodemailer.createTransport({
    host: config.SMTP_HOST, port: config.SMTP_PORT, secure: config.SMTP_SECURE,
    requireTLS: !config.SMTP_SECURE, auth: { user: config.SMTP_USER, pass: config.SMTP_PASSWORD },
    logger: false, debug: false, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10_000,
    disableFileAccess: true, disableUrlAccess: true,
  });
  return {
    enabled: true,
    async send(message) {
      await sender.sendMail({
        from: config.MAIL_FROM, to: config.CONTACT_NOTIFICATION_TO,
        replyTo: { address: message.email }, subject: 'New portfolio inquiry',
        text: `Name: ${message.name}\nEmail: ${message.email}\nSubject: ${message.subject ?? '(none)'}\n\n${message.message}`,
        disableFileAccess: true, disableUrlAccess: true,
      });
    },
  };
}
