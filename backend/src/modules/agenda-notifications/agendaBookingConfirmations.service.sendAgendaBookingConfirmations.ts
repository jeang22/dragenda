import { prisma } from '../../infra/prisma';

export function normalizeEmail(raw: unknown) {
  const value = String(raw || '').trim().toLowerCase();
  return value || null;
}
export function normalizePhone(raw: unknown) {
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  if (digits.startsWith('55') && digits.length > 11) {
    const stripped = digits.slice(2);
    if (stripped.length === 10 || stripped.length === 11) return stripped;
  }
  return digits || null;
}
export function formatDateBR(date: Date): string {
  try {
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}
export function formatTimeBR(date: Date): string {
  try {
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return date.toISOString().slice(11, 16);
  }
}
export async function getAgendaServiceName(companyId: string, serviceKey: string | null | undefined): Promise<string> {
  const key = String(serviceKey || '').trim();
  if (!key) return '';

  try {
    const row = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: 'agenda_services' } },
      select: { configValue: true },
    });
    const services = Array.isArray(row?.configValue) ? (row?.configValue as any[]) : [];
    const found = services.find((s) => String(s?.id || '').trim() === key) || null;
    const name = String(found?.name || found?.nome || '').trim();
    return name || key;
  } catch {
    return key;
  }
}
export async function getAgendaProfessionalName(companyId: string, professionalKey: string | null | undefined): Promise<string> {
  const key = String(professionalKey || '').trim();
  if (!key) return '';

  try {
    const row = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: 'agenda_professionals' } },
      select: { configValue: true },
    });
    const list = Array.isArray(row?.configValue) ? (row?.configValue as any[]) : [];
    const found = list.find((p) => String(p?.id || '').trim() === key) || null;
    const name = String(found?.name || found?.nome || '').trim();
    return name || key;
  } catch {
    return key;
  }
}
export function safeText(raw: unknown): string {
  return String(raw ?? '').replace(/[\u0000-\u001F\u007F]/g, '').trim();
}
export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
export function buildWhatsAppLink(phoneDigits: string | null, message: string | null) {
  const digits = String(phoneDigits || '').replace(/\D+/g, '').trim();
  if (!digits) return null;
  const text = String(message || '').trim();
  return `https://wa.me/${encodeURIComponent(digits)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
export function isPlainObject(value: any): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
export async function getAgendaSiteBranding(companyId: string): Promise<{
  brandName: string | null;
  logoUrl: string | null;
  whatsappPhone: string | null;
  whatsappMessage: string | null;
}> {
  try {
    const row = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: 'agenda_site' } },
      select: { configValue: true },
    });
    const cfg = isPlainObject(row?.configValue) ? (row?.configValue as any) : {};
    const brandName = safeText(cfg?.brandName || cfg?.empresa) || null;
    const logoUrl = safeText(cfg?.logoUrl || cfg?.logo) || null;

    const whatsapp = isPlainObject(cfg?.whatsapp) ? (cfg.whatsapp as any) : {};
    const whatsappPhone = safeText(whatsapp?.phone || whatsapp?.numero || whatsapp?.whatsapp) || null;
    const whatsappMessage = safeText(whatsapp?.message || whatsapp?.mensagem) || null;

    return { brandName, logoUrl, whatsappPhone, whatsappMessage };
  } catch {
    return { brandName: null, logoUrl: null, whatsappPhone: null, whatsappMessage: null };
  }
}
export function renderBookingEmailSingle(params: {
  theme: 'studio' | 'barber' | 'default';
  brandName: string;
  logoUrl: string | null;
  attendeeName: string | null;
  serviceName: string | null;
  professionalName: string | null;
  date: string;
  time: string;
  whatsappLink: string | null;
}) {
  const brandName = escapeHtml(params.brandName);
  const attendeeName = escapeHtml(params.attendeeName || '');
  const serviceName = escapeHtml(params.serviceName || '—');
  const professionalName = escapeHtml(params.professionalName || '—');
  const date = escapeHtml(params.date);
  const time = escapeHtml(params.time);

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

  const subtitle = params.theme === 'barber' ? 'Seu horário está reservado ✨' : 'Estamos te esperando para um momento especial ✨';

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
              <h1 style="margin:0;font-weight:600;font-size:24px;color:${headerTitleColor};">Agendamento Confirmado${params.theme === 'studio' ? ' 💖' : ''}</h1>
              <p style="margin:8px 0 0;font-size:15px;color:${headerSubtitleColor};">${escapeHtml(subtitle)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:40px;">
              <p style="font-size:16px;color:${params.theme === 'barber' ? '#efe7dd' : '#444'};margin:0;">Olá${attendeeName ? ` <strong>${attendeeName}</strong>` : ''}, seu horário foi confirmado!</p>

              <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:25px;background:${infoBg};border:${infoBorder === 'transparent' ? '0' : `1px solid ${infoBorder}`};border-radius:12px;padding:25px;">
                <tr>
                  <td style="font-size:15px;color:${infoText};line-height:26px;">
                    <strong>💆 Serviço:</strong> ${serviceName}<br>
                    <strong>${params.theme === 'barber' ? '💈' : '👩‍🔬'} Profissional:</strong> ${professionalName}<br>
                    <strong>📅 Data:</strong> ${date}<br>
                    <strong>⏰ Horário:</strong> ${time}
                  </td>
                </tr>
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
