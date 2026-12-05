import { prisma } from '../../infra/prisma';
import { escapeHtml, isPlainObject, safeText } from './agendaBookingConfirmations.service.sendAgendaBookingConfirmations';

export function renderBookingEmailBatch(params: {
  theme: 'studio' | 'barber' | 'default';
  brandName: string;
  logoUrl: string | null;
  attendeeName: string | null;
  items: Array<{ serviceName: string; professionalName: string; date: string; time: string; attendeeName: string | null }>;
  whatsappLink: string | null;
}) {
  const brandName = escapeHtml(params.brandName);
  const attendeeName = escapeHtml(params.attendeeName || '');

  const headerStyle =
    params.theme === 'studio'
      ? 'background:linear-gradient(135deg,#e8cfc4,#d8b4a0);'
      : params.theme === 'barber'
        ? 'background:linear-gradient(135deg,#0b0b0f,#1f1a12);'
        : 'background:#4f46e5;';
  const headerTitleColor = params.theme === 'barber' ? '#f5efe6' : '#3a2f2a';
  const headerSubtitleColor = params.theme === 'barber' ? '#d7c7b3' : '#5c4a43';
  const bg = params.theme === 'barber' ? '#0b0b0f' : '#f6f1ee';
  const cardBg = '#ffffff';
  const infoBg = params.theme === 'barber' ? '#14131a' : '#faf7f5';
  const infoBorder = params.theme === 'barber' ? '#2a2530' : 'transparent';
  const infoText = params.theme === 'barber' ? '#efe7dd' : '#333333';
  const muted = params.theme === 'barber' ? '#b9a890' : '#888888';
  const buttonBg = params.theme === 'barber' ? '#c8a45a' : '#d8b4a0';
  const buttonText = params.theme === 'barber' ? '#0b0b0f' : '#ffffff';

  const logoHtml = params.logoUrl
    ? `<img src="${escapeHtml(params.logoUrl)}" width="120" style="display:block;margin:0 auto 20px;" alt="${brandName}">`
    : `<div style="font-weight:800;font-size:16px;letter-spacing:0.4px;margin:0 auto 20px;color:${headerTitleColor};">${brandName}</div>`;

  const rows = params.items
    .map((it) => {
      const lineAtt = it.attendeeName ? ` <span style="color:${params.theme === 'barber' ? '#d7c7b3' : '#6b5b54'};">(para ${escapeHtml(it.attendeeName)})</span>` : '';
      return `
        <tr>
          <td style="padding:10px 0;border-bottom:1px solid ${params.theme === 'barber' ? '#2a2530' : '#eadfda'};font-size:14px;line-height:20px;color:${infoText};">
            <div><strong>${escapeHtml(it.date)} ${escapeHtml(it.time)}</strong>${lineAtt}</div>
            <div style="opacity:0.95;">${escapeHtml(it.serviceName)}${it.professionalName ? ` • <span style=\"opacity:0.9\">${escapeHtml(it.professionalName)}</span>` : ''}</div>
          </td>
        </tr>
      `;
    })
    .join('');

  const buttonHtml = params.whatsappLink
    ? `
      <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:30px;">
        <tr>
          <td align="center">
            <a href="${escapeHtml(params.whatsappLink)}" style="background:${buttonBg};color:${buttonText};text-decoration:none;padding:14px 28px;border-radius:30px;font-size:14px;letter-spacing:0.5px;display:inline-block;">Reagendar ou Cancelar</a>
          </td>
        </tr>
      </table>
    `
    : '';

  const subtitle = params.theme === 'barber' ? 'Seus horários estão reservados ✨' : 'Estamos te esperando para um momento especial ✨';

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
</head>
<body style="margin:0;padding:0;background-color:${bg};font-family:'Helvetica Neue',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background:${cardBg};margin:40px 0;border-radius:16px;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,0.08);">
          <tr>
            <td align="center" style="${headerStyle}padding:40px 20px;">
              ${logoHtml}
              <h1 style="margin:0;font-weight:600;font-size:24px;color:${headerTitleColor};">Agendamentos Confirmados${params.theme === 'studio' ? ' 💖' : ''}</h1>
              <p style="margin:8px 0 0;font-size:15px;color:${headerSubtitleColor};">${escapeHtml(subtitle)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:40px;">
              <p style="font-size:16px;color:${params.theme === 'barber' ? '#efe7dd' : '#444'};margin:0;">Olá${attendeeName ? ` <strong>${attendeeName}</strong>` : ''}, seus horários foram confirmados!</p>

              <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:25px;background:${infoBg};border:${infoBorder === 'transparent' ? '0' : `1px solid ${infoBorder}`};border-radius:12px;padding:16px 25px;">
                ${rows}
              </table>

              ${buttonHtml}

              <p style="margin-top:30px;font-size:13px;color:${muted};">Este é um email automático. Caso precise de ajuda, fale conosco pelo WhatsApp.</p>
            </td>
          </tr>

          <tr>
            <td align="center" style="padding:25px;background:${params.theme === 'barber' ? '#14131a' : '#faf7f5'};font-size:12px;color:${params.theme === 'barber' ? '#b9a890' : '#777'};">
              <strong>${brandName}</strong>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}
export async function markBatchSent(params: { bookingIds: string[]; channel: 'whatsapp' | 'email' }) {
  const now = new Date().toISOString();
  for (const bookingId of params.bookingIds) {
    try {
      const row = await prisma.agendaTotemBooking.findUnique({ where: { id: bookingId }, select: { metadata: true } });
      const meta = isPlainObject(row?.metadata) ? (row?.metadata as any) : {};
      const channelRoot = isPlainObject(meta[params.channel]) ? meta[params.channel] : {};
      const next = {
        ...meta,
        [params.channel]: {
          ...channelRoot,
          batchConfirmationSentAt: now,
        },
      };
      await prisma.agendaTotemBooking.update({ where: { id: bookingId }, data: { metadata: next } });
    } catch {
      // best-effort
    }
  }
}
export async function buildServiceAndProfessionalMaps(companyId: string): Promise<{
  serviceNameByKey: Map<string, string>;
  professionalNameByKey: Map<string, string>;
}> {
  const [servicesRow, prosRow] = await Promise.all([
    prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: 'agenda_services' } },
      select: { configValue: true },
    }),
    prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: 'agenda_professionals' } },
      select: { configValue: true },
    }),
  ]);

  const serviceNameByKey = new Map<string, string>();
  const services = Array.isArray(servicesRow?.configValue) ? (servicesRow?.configValue as any[]) : [];
  for (const s of services) {
    const id = safeText(s?.id);
    const name = safeText(s?.name || s?.nome);
    if (id) serviceNameByKey.set(id, name || id);
  }

  const professionalNameByKey = new Map<string, string>();
  const pros = Array.isArray(prosRow?.configValue) ? (prosRow?.configValue as any[]) : [];
  for (const p of pros) {
    const id = safeText(p?.id);
    const name = safeText(p?.name || p?.nome);
    if (id) professionalNameByKey.set(id, name || id);
  }

  return { serviceNameByKey, professionalNameByKey };
}
