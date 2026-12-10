import { prisma } from '../../infra/prisma';
import { sendBookingConfirmationWhatsApp } from '../agenda-whatsapp-automation/agendaWhatsAppAutomation.service';
import { getAgendaCompanyDisplayName } from '../agenda-site/agendaSiteBranding.service';
import emailService from '../../services/email.service';
import { buildWhatsAppLink, formatDateBR, formatTimeBR, getAgendaProfessionalName, getAgendaServiceName, getAgendaSiteBranding, normalizeEmail, normalizePhone, renderBookingEmailSingle } from './agendaBookingConfirmations.service.sendAgendaBookingConfirmations';

export async function sendAgendaBookingConfirmations(params: {
  companyId: string;
  bookingId: string;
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
  const bookingId = String(params.bookingId || '').trim();
  if (!companyId || !bookingId) {
    return {
      whatsappSent: false,
      whatsappReason: 'missing_params',
      emailSent: false,
      emailReason: 'missing_params',
    };
  }

  const booking = await prisma.agendaTotemBooking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      companyId: true,
      phone: true,
      customerName: true,
      startsAt: true,
      serviceKey: true,
      professionalKey: true,
      metadata: true,
    },
  });

  if (!booking || booking.companyId !== companyId) {
    return {
      whatsappSent: false,
      whatsappReason: 'booking_not_found',
      emailSent: false,
      emailReason: 'booking_not_found',
    };
  }

  const forceWhatsapp = String(process.env.AGENDA_WHATSAPP_FORCE_SEND || '').trim() === '1';
  const forceEmail = String(process.env.AGENDA_EMAIL_FORCE_SEND || '').trim() === '1';

  const sendWhatsapp = forceWhatsapp ? true : params.sendWhatsapp !== false;
  const sendEmail = forceEmail ? true : params.sendEmail !== false;

  // WhatsApp
  let whatsappSent = false;
  let whatsappReason: string | undefined;
  if (!sendWhatsapp) {
    whatsappSent = false;
    whatsappReason = 'disabled';
  } else {
    try {
      const r = await sendBookingConfirmationWhatsApp(companyId, booking as any);
      whatsappSent = !!r.sent;
      whatsappReason = r.reason;
    } catch (err) {
      whatsappSent = false;
      whatsappReason = err instanceof Error ? err.message : String(err);
    }
  }

  // Email
  if (!sendEmail) {
    return { whatsappSent, whatsappReason, emailSent: false, emailReason: 'disabled' };
  }

  const explicitEmail = normalizeEmail(params.customerEmail);
  let to = explicitEmail;

  if (!to) {
    const phoneNorm = normalizePhone(booking.phone);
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
    const [company, serviceName, professionalName, branding, companyDisplayName] = await Promise.all([
      prisma.company.findUnique({ where: { id: companyId }, select: { name: true, segment: true } }),
      getAgendaServiceName(companyId, booking.serviceKey),
      getAgendaProfessionalName(companyId, (booking as any)?.professionalKey),
      getAgendaSiteBranding(companyId),
      getAgendaCompanyDisplayName(companyId),
    ]);

    const companyName = String(companyDisplayName || branding?.brandName || company?.name || '').trim() || 'Agenda';
    const segment = String(company?.segment || '').trim().toLowerCase();
    const theme: 'studio' | 'barber' | 'default' = segment === 'studio' ? 'studio' : segment === 'barbearia' || segment === 'barber' || segment === 'tatuagem' ? 'barber' : 'default';

    const whatsappLink = buildWhatsAppLink(branding?.whatsappPhone, branding?.whatsappMessage);
    const date = formatDateBR(booking.startsAt);
    const time = formatTimeBR(booking.startsAt);
    const attendeeName = String(booking.customerName || '').trim();
    const subject = `Agendamento confirmado - ${companyName} (${date} ${time})`;

    const html = renderBookingEmailSingle({
      theme,
      brandName: companyName,
      logoUrl: branding?.logoUrl || null,
      attendeeName: attendeeName || null,
      serviceName: serviceName || null,
      professionalName: professionalName || null,
      date,
      time,
      whatsappLink,
    });

    const ok = await emailService.sendEmail({
      to,
      subject,
      html,
      fromName: companyName,
      companyId,
    } as any);

    emailSent = !!ok;
    if (!emailSent) emailReason = 'smtp_not_configured_or_failed';
  } catch (err) {
    emailSent = false;
    emailReason = err instanceof Error ? err.message : String(err);
  }

  return { whatsappSent, whatsappReason, emailSent, emailReason };
}
