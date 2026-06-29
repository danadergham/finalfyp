import nodemailer from 'nodemailer';

let _transporter = null;

function getTransporter() {
  if (_transporter) return _transporter;

  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    throw new Error(
      'Email not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS environment variables.'
    );
  }

  _transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  return _transporter;
}

export async function sendOtpEmail(to, otp) {
  const from = process.env.SMTP_FROM || `LU Scheduler <${process.env.SMTP_USER}>`;

  await getTransporter().sendMail({
    from,
    to,
    subject: 'LU Scheduler – Email Verification Code',
    text: `Your verification code is: ${otp}\n\nThis code expires in 10 minutes.\nIf you did not request this, ignore this email.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px;">
        <h2 style="color:#D82018;margin:0 0 4px;">LU Scheduler</h2>
        <p style="color:#888;margin:0 0 28px;font-size:14px;">Email Verification</p>
        <div style="background:#FDF2F1;border-radius:12px;padding:28px;text-align:center;margin-bottom:24px;">
          <p style="color:#666;font-size:14px;margin:0 0 10px;">Your verification code</p>
          <p style="font-size:40px;font-weight:700;letter-spacing:10px;color:#D82018;margin:0;">${otp}</p>
          <p style="color:#aaa;font-size:12px;margin:10px 0 0;">Expires in 10 minutes</p>
        </div>
        <p style="color:#aaa;font-size:12px;">If you did not request this, you can safely ignore this email.</p>
      </div>
    `,
  });
}
