import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const DEFAULT_NOTIFY_TO = 'modernkentorkestrasi@gmail.com';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 8;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  if (rateBuckets.size > 500) {
    for (const [key, bucket] of rateBuckets.entries()) {
      if (bucket.resetAt <= now) {
        rateBuckets.delete(key);
      }
    }
  }
  const existing = rateBuckets.get(ip);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (existing.count >= RATE_MAX_REQUESTS) {
    return false;
  }
  existing.count += 1;
  return true;
}

function sanitizeHeaderLine(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeMultiline(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveNotificationRecipient(): string {
  const configured = sanitizeHeaderLine(process.env.NOTIFICATION_EMAIL_TO, 160);
  if (configured && EMAIL_PATTERN.test(configured)) {
    return configured;
  }
  return DEFAULT_NOTIFY_TO;
}

async function sendNotificationEmail(params: {
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}): Promise<{ sent: boolean; reason?: 'not_configured' }> {
  const toAddress = resolveNotificationRecipient();
  const rawGmailPass = (process.env.GMAIL_APP_PASSWORD || '').trim();
  const rawSmtpPass = (process.env.SMTP_PASS || '').trim();
  const smtpHost = sanitizeHeaderLine(process.env.SMTP_HOST, 160) || 'smtp.gmail.com';
  const isGmailHost = smtpHost.toLowerCase() === 'smtp.gmail.com';
  const selectedRawPass = rawSmtpPass || rawGmailPass;
  const smtpPass = isGmailHost ? selectedRawPass.replace(/\s+/g, '') : selectedRawPass;
  const smtpUser =
    sanitizeHeaderLine(process.env.SMTP_USER, 160) ||
    (smtpPass ? DEFAULT_NOTIFY_TO : '');
  const smtpPort = Number(process.env.SMTP_PORT) || 465;
  const smtpSecure = process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE === 'true'
    : smtpPort === 465;

  if (smtpUser && smtpPass) {
    const mailMessage = {
      from: `"Modern Kent Orkestrası Portal" <${smtpUser}>`,
      to: toAddress,
      replyTo: params.replyTo,
      subject: params.subject,
      text: params.text,
      html: params.html,
    };

    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transporter.sendMail(mailMessage);
      return { sent: true };
    } catch (primaryErr) {
      if (isGmailHost && smtpPort === 465) {
        const fallbackTransporter = nodemailer.createTransport({
          host: smtpHost,
          port: 587,
          secure: false,
          requireTLS: true,
          auth: { user: smtpUser, pass: smtpPass },
        });
        await fallbackTransporter.sendMail(mailMessage);
        return { sent: true };
      }
      throw primaryErr;
    }
  }

  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendApiKey) {
    const resendFrom =
      sanitizeHeaderLine(process.env.RESEND_FROM_EMAIL, 160) ||
      'Modern Kent Portal <onboarding@resend.dev>';
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: resendFrom,
        to: [toAddress],
        reply_to: params.replyTo,
        subject: params.subject,
        text: params.text,
        html: params.html,
      }),
    });

    if (!response.ok) {
      throw new Error(`Mail servisi hatası (${response.status})`);
    }
    return { sent: true };
  }

  return { sent: false, reason: 'not_configured' };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.post('/api/callback-notify', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        error: 'Çok fazla istek gönderildi. Lütfen birkaç dakika sonra tekrar deneyin.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const kind = body.kind === 'inquiry' ? 'inquiry' : 'callback';
    const fullName = sanitizeHeaderLine(body.fullName, 120);
    const phone = sanitizeHeaderLine(body.phone, 60);
    const eventDate = sanitizeHeaderLine(body.eventDate, 40);
    const hotelName = sanitizeHeaderLine(body.hotelName, 160);
    const contactEmail = sanitizeHeaderLine(body.contactEmail, 160);
    const groupName = sanitizeHeaderLine(body.groupName, 120);
    const message = sanitizeMultiline(body.message, 2000);

    if (fullName.length < 2) {
      res.status(400).json({ ok: false, error: 'Geçerli isim soyisim gereklidir.' });
      return;
    }

    if (kind === 'callback' && phone.length < 7) {
      res.status(400).json({ ok: false, error: 'Geçerli telefon numarası gereklidir.' });
      return;
    }

    const validReplyTo =
      contactEmail && EMAIL_PATTERN.test(contactEmail) ? contactEmail : undefined;
    const submittedAt = new Date().toLocaleString('tr-TR', {
      timeZone: 'Europe/Istanbul',
    });

    const subject =
      kind === 'callback'
        ? `Yeni Aranma Talebi — ${fullName} (${phone})`
        : `Yeni Etkinlik Teklif Talebi — ${hotelName || fullName}`;

    const textLines =
      kind === 'callback'
        ? [
            'Modern Kent Orkestrası Portalı — Yeni "Biz Sizi Arayalım" Talebi',
            '------------------------------------------------------------',
            `İsim Soyisim: ${fullName}`,
            `Telefon Numarası: ${phone}`,
            `Seçili Tarih: ${eventDate || 'Belirtilmedi'}`,
            `Gönderim Zamanı: ${submittedAt}`,
            '',
            'Bu bildirim portal üzerinden otomatik olarak gönderilmiştir.',
          ]
        : [
            'Modern Kent Orkestrası Portalı — Yeni Etkinlik Teklif Talebi',
            '------------------------------------------------------------',
            `Otel / Kurum: ${hotelName || '-'}`,
            `Yetkili: ${fullName}`,
            `E-Posta: ${contactEmail || '-'}`,
            `Telefon: ${phone || '-'}`,
            `Tarih: ${eventDate || 'Belirtilmedi'}`,
            `Müzik Grubu: ${groupName || '-'}`,
            `Gönderim Zamanı: ${submittedAt}`,
            '',
            'Mesaj:',
            message || '-',
          ];

    const html = `
      <div style="font-family: Arial, sans-serif; background:#06111B; color:#F5EFE6; padding:24px; border:1px solid #D4AF6A;">
        <h2 style="color:#D4AF6A; margin:0 0 12px 0; font-size:18px;">
          ${
            kind === 'callback'
              ? 'Yeni "Biz Sizi Arayalım" Talebi'
              : 'Yeni Etkinlik Teklif Talebi'
          }
        </h2>
        <table style="width:100%; border-collapse:collapse; font-size:14px;">
          ${
            kind === 'inquiry' && hotelName
              ? `<tr><td style="padding:6px 0; color:#D4AF6A; width:150px;"><strong>Otel / Kurum:</strong></td><td style="padding:6px 0;">${escapeHtml(hotelName)}</td></tr>`
              : ''
          }
          <tr>
            <td style="padding:6px 0; color:#D4AF6A; width:150px;"><strong>İsim Soyisim:</strong></td>
            <td style="padding:6px 0;">${escapeHtml(fullName)}</td>
          </tr>
          <tr>
            <td style="padding:6px 0; color:#D4AF6A;"><strong>Telefon:</strong></td>
            <td style="padding:6px 0;">
              ${
                phone
                  ? `<a href="tel:${escapeHtml(phone.replace(/\s+/g, ''))}" style="color:#F5EFE6; text-decoration:none;">${escapeHtml(phone)}</a>`
                  : '-'
              }
            </td>
          </tr>
          ${
            validReplyTo
              ? `<tr><td style="padding:6px 0; color:#D4AF6A;"><strong>E-Posta:</strong></td><td style="padding:6px 0;">${escapeHtml(validReplyTo)}</td></tr>`
              : ''
          }
          ${
            groupName
              ? `<tr><td style="padding:6px 0; color:#D4AF6A;"><strong>Müzik Grubu:</strong></td><td style="padding:6px 0;">${escapeHtml(groupName)}</td></tr>`
              : ''
          }
          <tr>
            <td style="padding:6px 0; color:#D4AF6A;"><strong>Seçili Tarih:</strong></td>
            <td style="padding:6px 0;">${escapeHtml(eventDate || 'Belirtilmedi')}</td>
          </tr>
          <tr>
            <td style="padding:6px 0; color:#D4AF6A;"><strong>Zaman:</strong></td>
            <td style="padding:6px 0;">${escapeHtml(submittedAt)}</td>
          </tr>
        </table>
        ${
          message
            ? `<div style="margin-top:14px; padding-top:12px; border-top:1px solid rgba(212,175,106,0.3); font-size:13px; white-space:pre-wrap;">${escapeHtml(message)}</div>`
            : ''
        }
      </div>
    `;

    try {
      const result = await sendNotificationEmail({
        subject,
        text: textLines.join('\n'),
        html,
        replyTo: validReplyTo,
      });
      res.json({ ok: true, emailed: result.sent, reason: result.reason });
    } catch (err) {
      console.error('Callback email notification failed:', err);
      res.status(502).json({
        ok: false,
        error: 'E-posta bildirimi gönderilemedi.',
      });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    const applyNoStoreHeaders = (res: express.Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    };
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest' ||
            base.startsWith('workbox-')
          ) {
            applyNoStoreHeaders(res);
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        applyNoStoreHeaders(res);
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (typeof document === 'undefined' || linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (typeof document === 'undefined') return;
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
