/**
 * Vercel Serverless Function: /api/send-registration-email
 * 使用 Resend API 由系統信箱寄出會員註冊成功／失敗通知信。
 *
 * Vercel 環境變數設定：
 * - RESEND_API_KEY（必填，從 https://resend.com 取得）
 * - MAZY_MAIL_FROM（選填，預設 onboarding@resend.dev；驗證網域後可改為 imazylab 網域信箱）
 * - MAZY_REPLY_TO（選填，預設 imazylab@gmail.com）
 */

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ sent: false, message: 'Method Not Allowed' });
  }

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const mailFrom = process.env.MAZY_MAIL_FROM?.trim() || 'MazyHome <onboarding@resend.dev>';
  const replyTo = process.env.MAZY_REPLY_TO?.trim() || 'imazylab@gmail.com';

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const to = String(body.to || '').trim();
  const subject = String(body.subject || '').trim();
  const text = String(body.text || '').trim();

  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !subject || !text) {
    return res.status(400).json({ sent: false, message: '無效的收件人或信件內容' });
  }

  if (!resendApiKey) {
    return res.status(200).json({
      sent: false,
      reason: 'NOT_CONFIGURED',
      message: '尚未在 Vercel 設定 RESEND_API_KEY，暫時無法實際寄出通知信。',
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

    return res.status(200).json({ sent: true, id: data?.id || null });
  } catch (err: any) {
    return res.status(500).json({
      sent: false,
      message: err?.message || '伺服器寄信時發生異常',
    });
  }
}
