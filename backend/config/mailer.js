import nodemailer from 'nodemailer';

let cachedTransporter = null;

export function isMailerConfigured() {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS
  );
}

function getTransporter() {
  if (!isMailerConfigured()) return null;
  if (cachedTransporter) return cachedTransporter;

  const port = Number(process.env.SMTP_PORT) || 587;
  cachedTransporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
  return cachedTransporter;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapLayout(heading, bodyHtml) {
  return `
  <div style="font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f6f9fd;padding:28px 16px;color:#16191d;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e4ecf6;border-radius:18px;padding:28px;">
      <p style="margin:0 0 8px;font-size:12px;font-weight:600;color:#125fd6;letter-spacing:0.04em;">SAHULAT SERVICES</p>
      <h2 style="margin:0 0 16px;font-size:20px;font-weight:600;color:#16191d;">${escapeHtml(heading)}</h2>
      <div style="font-size:14px;line-height:1.6;color:#3f4742;">${bodyHtml}</div>
      <hr style="border:none;border-top:1px solid #eef1ef;margin:24px 0 14px;" />
      <p style="margin:0;font-size:11px;color:#7a847d;">Sahulat · One app for everyday Pakistani services</p>
    </div>
  </div>`;
}

export async function sendMail({ to, subject, text, html }) {
  if (!to || typeof to !== 'string') return { delivered: false, mode: 'skipped' };

  const transporter = getTransporter();
  const from = process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@sahulat.pk';

  if (!transporter) {
    // Preview / local mode without SMTP secrets — never fail user requests
    console.info(`[Sahulat Mailer:preview] To: ${to} | Subject: ${subject}`);
    return { delivered: false, mode: 'preview' };
  }

  try {
    const info = await transporter.sendMail({ from, to, subject, text, html });
    return { delivered: true, mode: 'smtp', messageId: info.messageId };
  } catch (err) {
    console.error('[Sahulat Mailer] Failed to send email:', err?.message || err);
    return { delivered: false, mode: 'error' };
  }
}

export async function sendVerificationEmail({ to, name, otp }) {
  const safeName = escapeHtml(name);
  const safeOtp = escapeHtml(otp);
  return sendMail({
    to,
    subject: 'Verify your Sahulat email address',
    text: `Assalam-o-Alaikum ${name}, your Sahulat email verification code is ${otp}. It expires in 15 minutes.`,
    html: wrapLayout(
      'Verify your email address',
      `<p>Assalam-o-Alaikum ${safeName},</p>
       <p>Use the 6-digit verification code below to confirm your Sahulat account email:</p>
       <div style="margin:18px 0;padding:14px 20px;background:#eef4ff;border:1px solid #cfe0fa;border-radius:12px;text-align:center;font-family:monospace;font-size:26px;font-weight:700;letter-spacing:6px;color:#125fd6;">${safeOtp}</div>
       <p style="font-size:12px;color:#6e7871;">This code expires in 15 minutes. If you did not create a Sahulat account, you can ignore this email.</p>`
    ),
  });
}

export async function sendNewBookingEmail({ to, providerName, customerName, booking }) {
  return sendMail({
    to,
    subject: `New Sahulat job request: ${booking.trackingNumber}`,
    text: `Assalam-o-Alaikum ${providerName}, ${customerName} booked ${booking.serviceTitle} (${booking.trackingNumber}) in ${booking.area} for ${booking.scheduledDate} at ${booking.scheduledTime}.`,
    html: wrapLayout(
      `New job request · ${booking.trackingNumber}`,
      `<p>Assalam-o-Alaikum ${escapeHtml(providerName)},</p>
       <p><strong>${escapeHtml(customerName)}</strong> booked <strong>${escapeHtml(booking.serviceTitle)}</strong>.</p>
       <p><strong>Area:</strong> ${escapeHtml(booking.area)}<br/>
          <strong>Schedule:</strong> ${escapeHtml(booking.scheduledDate)} at ${escapeHtml(booking.scheduledTime)}<br/>
          <strong>Status:</strong> Requested</p>
       <p>Sign in to your Sahulat Provider Dashboard to accept and manage this job.</p>`
    ),
  });
}

export async function sendBookingStatusEmail({ to, recipientName, booking, status, note, actorName }) {
  return sendMail({
    to,
    subject: `Booking ${booking.trackingNumber} is now ${status}`,
    text: `Hi ${recipientName}, your booking ${booking.trackingNumber} (${booking.serviceTitle}) was updated to ${status} by ${actorName}.${note ? ` Note: ${note}` : ''}`,
    html: wrapLayout(
      `${booking.trackingNumber} is now ${status}`,
      `<p>Assalam-o-Alaikum ${escapeHtml(recipientName)},</p>
       <p><strong>${escapeHtml(booking.serviceTitle)}</strong> has been updated to <strong>${escapeHtml(status)}</strong> by ${escapeHtml(actorName)}.</p>
       ${note ? `<p><strong>Note:</strong> ${escapeHtml(note)}</p>` : ''}
       <p style="font-size:12px;color:#6e7871;">This update has been permanently recorded in the booking status history.</p>`
    ),
  });
}

export async function sendProviderReviewEmail({ to, providerName, verified, reason }) {
  return sendMail({
    to,
    subject: verified
      ? 'Your Sahulat provider profile is verified'
      : 'Action needed on your Sahulat verification',
    text: verified
      ? `Congratulations ${providerName}! Your Sahulat Verified Badge is now active.`
      : `Hi ${providerName}, your verification documents were not approved.${reason ? ` Reason: ${reason}` : ''} Please upload updated documents in your dashboard.`,
    html: wrapLayout(
      verified ? 'Your Verified Badge is now live' : 'Verification needs updates',
      verified
        ? `<p>Assalam-o-Alaikum ${escapeHtml(providerName)},</p>
           <p>An administrator has verified your documents. Your <strong>Verified Provider Badge</strong> is now visible across Sahulat, and customers can book your services.</p>`
        : `<p>Assalam-o-Alaikum ${escapeHtml(providerName)},</p>
           <p>Your recent verification submission could not be approved.</p>
           ${reason ? `<p><strong>Reviewer note:</strong> ${escapeHtml(reason)}</p>` : ''}
           <p>Please open your Provider Dashboard and re-upload clear copies of your CNIC or certificates.</p>`
    ),
  });
}
