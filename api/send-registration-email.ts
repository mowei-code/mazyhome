import nodemailer from 'nodemailer';

/**
 * Vercel Serverless Function: /api/send-registration-email
 * 優先使用 Gmail SMTP（imazylab@gmail.com）寄出會員註冊通知信；
 * 若尚未設定 Gmail 應用程式密碼，則退回 Resend API。
 *
 * Vercel 環境變數設定：
 * - GMAIL_USER（選填，預設 imazylab@gmail.com）
 * - GMAIL_APP_PASSWORD（建議設定，16 碼 Google 應用程式密碼）
 * - RESEND_API_KEY（備援）
 */

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ sent: false, message: 'Method Not Allowed' });
  }

  const gmailUser = (process.env.GMAIL_USER || process.env.SMTP_USER || 'imazylab@gmail.com').trim();
  const gmailPass = (process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS || '').replace(/\s+/g, '').trim();
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const mailFrom = process.env.MAZY_MAIL_FROM?.trim() || 'MazyHome <onboarding@resend.dev>';
  const replyTo = process.env.MAZY_REPLY_TO?.trim() || gmailUser;

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const to = String(body.to || '').trim();
  const subject = String(body.subject || '').trim();
  const text = String(body.text || '').trim();

  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !subject || !text) {
    return res.status(400).json({ sent: false, message: '無效的收件人或信件內容' });
  }

  // 1. 優先使用 Gmail SMTP（可寄給任何會員信箱，不需額外驗證網域）
  if (gmailUser && gmailPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: {
          user: gmailUser,
          pass: gmailPass,
        },
      });
      const info = await transporter.sendMail({
        from: `MazyHome <${gmailUser}>`,
        to,
        replyTo,
        subject,
        text,
      });
      return res.status(200).json({ sent: true, provider: 'gmail', id: info.messageId || null });
    } catch (err: any) {
      return res.status(502).json({
        sent: false,
        message: `Gmail 寄信失敗：${err?.message || '請確認 GMAIL_APP_PASSWORD 是否正確'}`,
      });
    }
  }

  // 2. 退回 Resend API（需自訂網域或僅限寄給 Resend 帳戶信箱）
  if (!resendApiKey) {
    return res.status(200).json({
      sent: false,
      reason: 'NOT_CONFIGURED',
      message: '尚未在 Vercel 設定 GMAIL_APP_PASSWORD（或 RESEND_API_KEY），暫時無法寄出通知信。',
    });
  }

  try {
    const apiRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: mailFrom,
        to: [to],
        reply_to: replyTo,
        subject,
        text,
      }),
    });

    const data = await apiRes.json().catch(() => ({}));
    if (!apiRes.ok) {
      return res.status(502).json({
        sent: false,
        message: data?.message || `Resend 寄信失敗 (${apiRes.status})`,
      });
    }

    return res.status(200).json({ sent: true, provider: 'resend', id: data?.id || null });
  } catch (err: any) {
    return res.status(500).json({
      sent: false,
      message: err?.message || '伺服器寄信時發生異常',
    });
  }
}
