import { prisma } from '../../infra/prisma';
import emailService from '../../services/email.service';
import { enqueueWhatsAppMessage } from '../whatsapp-outbox/whatsappOutbox.service';
import { getAgendaCompanyDisplayName } from '../agenda-site/agendaSiteBranding.service';
import { getAgendaWhatsAppTemplates } from '../agenda-whatsapp-templates/agendaWhatsAppTemplates.service';
import { renderWhatsAppTemplate } from '../agenda-whatsapp-templates/agendaWhatsAppTemplateRenderer';
import { buildWhatsAppLink, formatDateBR, formatTimeBR, getAgendaSiteBranding, normalizeEmail, normalizePhone, safeText } from './agendaBookingConfirmations.service.sendAgendaBookingConfirmations';
import { buildServiceAndProfessionalMaps, markBatchSent, renderBookingEmailBatch } from './agendaBookingConfirmations.service.sendAgendaBookingConfirmations2';
import { normalizePhoneForWhatsapp } from './agendaBookingConfirmations.service.shared';
export { sendAgendaBookingConfirmations } from './agendaBookingConfirmations.service.sendAgendaBookingConfirmations3';

export async function sendAgendaBookingConfirmationsBatch(params: {
  companyId: string;
  bookingIds: string[];
  customerEmail?: string | null;
  sendWhatsapp?: boolean;
  sendEmail?: boolean;
}): Promise<{
  whatsappSent: boolean;
  whatsappReason?: string;
  emailSent: boolean;
  emailReason?: string;
}> {
  const companyId = String(params.companyId || '').trim();
  const bookingIds = Array.isArray(params.bookingIds) ? params.bookingIds.map((x) => String(x || '').trim()).filter(Boolean) : [];
  if (!companyId || bookingIds.length === 0) {
    return { whatsappSent: false, whatsappReason: 'missing_params', emailSent: false, emailReason: 'missing_params' };
  }

  const bookings = await prisma.agendaTotemBooking.findMany({
    where: { id: { in: bookingIds }, companyId },
    select: {
      id: true,
      companyId: true,
      phone: true,
      customerName: true,
      startsAt: true,
      serviceKey: true,
      professionalKey: true,
      metadata: true,
      status: true,
    },
  });

  if (!bookings.length) {
    return { whatsappSent: false, whatsappReason: 'booking_not_found', emailSent: false, emailReason: 'booking_not_found' };
  }

  const sorted = [...bookings].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const primary = sorted[0];
  const primaryPhone = normalizePhone(primary.phone);

  const forceWhatsapp = String(process.env.AGENDA_WHATSAPP_FORCE_SEND || '').trim() === '1';
  const forceEmail = String(process.env.AGENDA_EMAIL_FORCE_SEND || '').trim() === '1';
  const sendWhatsapp = forceWhatsapp ? true : params.sendWhatsapp !== false;
  const sendEmail = forceEmail ? true : params.sendEmail !== false;

  const [{ serviceNameByKey, professionalNameByKey }, company, branding, waCfg] = await Promise.all([
    buildServiceAndProfessionalMaps(companyId),
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true, segment: true } }),
    getAgendaSiteBranding(companyId),
    getAgendaWhatsAppTemplates(companyId),
  ]);

  const companyName = String((await getAgendaCompanyDisplayName(companyId)) || branding?.brandName || company?.name || '').trim() || 'Agenda';
  const segment = String(company?.segment || '').trim().toLowerCase();
  const theme: 'studio' | 'barber' | 'default' = segment === 'studio' ? 'studio' : segment === 'barbearia' || segment === 'barber' || segment === 'tatuagem' ? 'barber' : 'default';

  const items = sorted.map((b) => {
    const serviceKey = safeText(b.serviceKey);
    const proKey = safeText(b.professionalKey);
    const serviceName = serviceKey ? serviceNameByKey.get(serviceKey) || serviceKey : '—';
    const professionalName = proKey ? professionalNameByKey.get(proKey) || proKey : '';
    return {
      bookingId: b.id,
      attendeeName: safeText(b.customerName) || null,
      serviceName,
      professionalName,
      date: formatDateBR(b.startsAt),
      time: formatTimeBR(b.startsAt),
      startsAt: b.startsAt,
    };
  });

  // WhatsApp consolidated
  let whatsappSent = false;
  let whatsappReason: string | undefined;
  if (!sendWhatsapp) {
    whatsappSent = false;
    whatsappReason = 'disabled';
  } else {
    try {
      const to = normalizePhoneForWhatsapp(primaryPhone);
      if (!to) {
        whatsappSent = false;
        whatsappReason = 'missing_phone';
      } else {
        const isEnabled = () => {
          if ((waCfg as any)?.autoMessagesEnabled === false) return false;
          const map = (waCfg as any)?.autoMessagesEnabledByKey;
          if (map && typeof map === 'object' && !Array.isArray(map) && typeof (map as any).bookingConfirmation === 'boolean') {
            return Boolean((map as any).bookingConfirmation);
          }
          return true;
        };

        if (!isEnabled()) {
          whatsappSent = false;
          whatsappReason = 'template_disabled';
        } else {
          const isBatch = sorted.length > 1;
          const template = String(
            (isBatch
              ? (waCfg as any)?.templates?.bookingConfirmationBatch || (waCfg as any)?.templates?.bookingConfirmation
              : (waCfg as any)?.templates?.bookingConfirmation) ||
              ''
          ).trim();
          if (!template) {
            whatsappSent = false;
            whatsappReason = 'empty_template';
          } else {
            const empresa = await getAgendaCompanyDisplayName(companyId);

            const primaryServiceKey = safeText(primary.serviceKey);
            const primaryProKey = safeText(primary.professionalKey);
            const servicoPrimary = primaryServiceKey ? serviceNameByKey.get(primaryServiceKey) || primaryServiceKey : '';
            const profissionalPrimary = primaryProKey ? professionalNameByKey.get(primaryProKey) || primaryProKey : '';

            const itens = sorted
              .map((b) => {
                const serviceKey = safeText((b as any)?.serviceKey);
                const proKey = safeText((b as any)?.professionalKey);
                const servico = serviceKey ? serviceNameByKey.get(serviceKey) || serviceKey : '';
                const profissional = proKey ? professionalNameByKey.get(proKey) || proKey : '';
                const cliente = safeText((b as any)?.customerName || '') || 'Cliente';
                const data = formatDateBR(b.startsAt);
                const hora = formatTimeBR(b.startsAt);

                const lines: string[] = [];
                lines.push(`💆‍♀️ Serviço: ${servico || '—'}`);
                lines.push(`👤 Cliente: ${cliente}`);
                lines.push(`📅 Data: ${data}`);
                lines.push(`⏰ Horário: ${hora}`);
                if (String(profissional || '').trim()) lines.push(`👩‍🎨 Profissional: ${profissional}`);
                return lines.join('\n');
              })
              .join('\n\n');

            const vars = {
              nome: safeText(primary.customerName || '') || 'Cliente',
              empresa,
              itens,
              // compat: se alguém usar essas vars no template batch, preenche com o primeiro
              servico: servicoPrimary,
              data: formatDateBR(primary.startsAt),
              hora: formatTimeBR(primary.startsAt),
              profissional: profissionalPrimary,
            };

            const text = renderWhatsAppTemplate(template, vars).trim();

            // Vai pela fila; batchConfirmationSentAt é gravado pelo tratador 'booking_confirmation_batch' quando sair.
            const q = await enqueueWhatsAppMessage({
              companyId,
              to,
              text,
              priority: 0,
              kind: 'booking_confirmation_batch',
              // Confirmação depois do primeiro horário não serve.
              expiresAt: new Date(primary.startsAt),
              dedupeKey: `confirm-batch:${[...bookingIds].sort().join(',')}`,
              metadata: { bookingIds },
            });
            whatsappSent = q.status === 'PENDING' || q.status === 'SENDING' || q.status === 'SENT';
            whatsappReason = q.reason;
          }
        }
      }
    } catch (err) {
      whatsappSent = false;
      whatsappReason = err instanceof Error ? err.message : String(err);
    }
  }

  // Email consolidated
  if (!sendEmail) {
    return { whatsappSent, whatsappReason, emailSent: false, emailReason: 'disabled' };
  }

  const explicitEmail = normalizeEmail(params.customerEmail);
  let to = explicitEmail;

  if (!to) {
    const phoneNorm = normalizePhone(primary.phone);
    if (phoneNorm) {
      const customer = await prisma.customer.findFirst({
        where: { companyId, phoneNorm },
        select: { email: true },
      });
      to = normalizeEmail(customer?.email);
    }
  }

  if (!to) {
    return { whatsappSent, whatsappReason, emailSent: false, emailReason: 'missing_email' };
  }

  let emailSent = false;
  let emailReason: string | undefined;

  try {
    const subject = `Agendamentos confirmados - ${companyName}`;
    const whatsappLink = buildWhatsAppLink(branding?.whatsappPhone, branding?.whatsappMessage);
    const html = renderBookingEmailBatch({
      theme,
      brandName: companyName,
      logoUrl: branding?.logoUrl || null,
      attendeeName: safeText(primary.customerName) || null,
      items: items.map((it) => ({
        serviceName: it.serviceName,
        professionalName: it.professionalName,
        date: it.date,
        time: it.time,
        attendeeName: it.attendeeName,
      })),
      whatsappLink,
    });

    const ok = await emailService.sendEmail({ to, subject, html, fromName: companyName, companyId } as any);
    emailSent = !!ok;
    if (!emailSent) emailReason = 'smtp_not_configured_or_failed';
    if (emailSent) await markBatchSent({ bookingIds, channel: 'email' });
  } catch (err) {
    emailSent = false;
    emailReason = err instanceof Error ? err.message : String(err);
  }

  return { whatsappSent, whatsappReason, emailSent, emailReason };
}
