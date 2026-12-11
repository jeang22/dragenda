import type { AgendaWhatsAppAgentResult } from './agendaWhatsAppAgent.types';
import { detectYes, detectNo } from './agendaWhatsAppAgent.intents';
import { ensureCustomerAccount, rescheduleBookingById } from './agendaWhatsAppAgent.data';
import { createAgendaBooking } from '../agenda-bookings/agendaBookings.service';
import { saveState, clearState } from './agendaWhatsAppAgent.state';
import { formatDateTimePtBr } from '../../config/timezone';
import { renderWhatsAppTemplate } from '../agenda-whatsapp-templates/agendaWhatsAppTemplateRenderer';
import { createQuoteBooking } from '../agenda-quotes/agendaQuotes.deposit';
import { channelOfKey, isInstagramKey } from '../channels/contactKey';
import { ASK_WHATSAPP_REPLY, bookingPhone } from './agendaWhatsAppAgent.contactPhone';

export async function handleConfirming({ state, text, existingCustomer, companyId, phone, logOutgoing, company, templates }: { state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; text: string; existingCustomer: import("./agendaWhatsAppAgent.types").CustomerByPhone | null; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void; company: { name: string; } | null; templates: import("../agenda-whatsapp-templates/agendaWhatsAppTemplates.service").AgendaWhatsAppTemplatesConfig }): Promise<AgendaWhatsAppAgentResult | null> {
    // Instagram sem WhatsApp informado: nunca agenda com telefone vazio (vale também para vários serviços).
    if (detectYes(text) && isInstagramKey(phone) && !state.data.customerPhone) {
      state.data.awaitingField = 'customer_phone';
      await saveState(companyId, phone, state);
      logOutgoing(companyId, ASK_WHATSAPP_REPLY, 'agent');
      return { handled: true, companyId, reply: ASK_WHATSAPP_REPLY };
    }

    const ms = state.data.multiService;
    if (ms && ms.items?.length && ms.picks?.length === ms.items.length) {
      if (detectYes(text)) {
        if (!existingCustomer && state.data.customerName && state.data.customerPassword) {
          await ensureCustomerAccount({
            companyId,
            phone: bookingPhone(phone, state),
            name: state.data.customerName,
            password: state.data.customerPassword,
          });
        }

        const created: Array<{ serviceLabel: string; professionalLabel: string | null; date: string; time: string; customerName: string | null }> = [];

        for (const p of ms.picks) {
          const startsAt = new Date(p.startsAt);
          const r = await createAgendaBooking({
            companyId,
            phone: bookingPhone(phone, state),
            serviceKey: p.serviceKey || null,
            professionalKey: p.professionalKey || null,
            startsAt,
            customerName: p.customerName || state.data.customerName || null,
            origin: 'whatsapp_booking',
            metadata: {
              channel: channelOfKey(phone),
              serviceLabel: p.serviceLabel,
              professionalLabel: p.professionalLabel,
              attendeeName: p.customerName || null,
              unit: state.data.unit,
              multiService: true,
            },
          });

          if (!r.ok) {
            const reply = `Não consegui confirmar todos os horários (um deles pode ter ficado indisponível). Quer tentar outro horário para ${p.serviceLabel}?`;
            state.step = 'collecting';
            await saveState(companyId, phone, state);
            logOutgoing(companyId, reply, 'agent');
            return { handled: true, companyId, reply };
          }

          created.push({
            serviceLabel: p.serviceLabel,
            professionalLabel: p.professionalLabel,
            date: p.date,
            time: p.time,
            customerName: p.customerName || null,
          });
        }

        await clearState(companyId, phone);
        const lines = created
          .map((c, i) => {
            const who = c.customerName ? ` • ${c.customerName}` : '';
            return `(${i + 1}) ${c.serviceLabel}${who} • ${c.professionalLabel || 'Qualquer'} • ${c.date} ${c.time}`;
          })
          .join('\n');
        const reply = `Agendamentos confirmados! ✅\n\n${lines}`;
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      if (detectNo(text)) {
        state.step = 'collecting';
        await saveState(companyId, phone, state);
        const reply = 'Tudo bem. O que você deseja ajustar (serviço, data, profissional ou horário)?';
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }
    }

    if (detectYes(text) && state.data.startsAt) {
      if (!existingCustomer && state.data.customerName && state.data.customerPassword) {
        await ensureCustomerAccount({
          companyId,
          phone: bookingPhone(phone, state),
          name: state.data.customerName,
          password: state.data.customerPassword,
        });
      }
      const startsAt = new Date(state.data.startsAt);

      if (state.data.quoteId && !state.data.rescheduleFromBookingId) {
        const q = await createQuoteBooking({
          companyId,
          phone: bookingPhone(phone, state),
          quoteId: state.data.quoteId,
          startsAt,
          customerName: state.data.customerName || null,
          serviceLabel: state.data.serviceLabel || 'Sessão de tatuagem',
          professionalLabel: state.data.professionalLabel || null,
        });
        if (!q.ok && q.conflict) {
          state.step = 'collecting';
          state.data.time = null;
          state.data.startsAt = null;
          await saveState(companyId, phone, state);
          const reply = 'Esse horário acabou de ser ocupado. Pode me dizer outro horário?';
          logOutgoing(companyId, reply, 'agent');
          return { handled: true, companyId, reply };
        }
        await clearState(companyId, phone);
        const reply = q.ok ? q.reply : 'Esse orçamento não está mais disponível para agendar. Vou chamar o estúdio pra te ajudar 🙂';
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      const isReschedule = Boolean(state.data.rescheduleFromBookingId);
      const result = isReschedule
        ? await rescheduleBookingById({
            companyId,
            phone: bookingPhone(phone, state),
            bookingId: String(state.data.rescheduleFromBookingId),
            startsAt,
            // Sessão de orçamento não tem serviço: a duração vem do próprio agendamento.
            serviceKey: state.data.serviceKey === '__quote__' ? null : state.data.serviceKey || null,
            professionalKey: state.data.professionalKey || null,
          })
        : await createAgendaBooking({
            companyId,
            phone: bookingPhone(phone, state),
            serviceKey: state.data.serviceKey || null,
            professionalKey: state.data.professionalKey || null,
            startsAt,
            customerName: state.data.customerName || null,
            origin: 'whatsapp_booking',
            metadata: {
              channel: channelOfKey(phone),
              serviceLabel: state.data.serviceLabel,
              professionalLabel: state.data.professionalLabel,
              unit: state.data.unit,
            },
          });

      if (!result.ok && (result as any).conflict) {
        state.step = 'collecting';
        state.data.time = null;
        state.data.startsAt = null;
        await saveState(companyId, phone, state);
        const reply = 'Esse horário não está disponível. Pode me informar outro horário?';
        logOutgoing(companyId, reply, 'agent');
        return {
          handled: true,
          companyId,
          reply,
        };
      }

      if (!result.ok && (result as any).notFound) {
        await clearState(companyId, phone);
        const reply = 'Não encontrei o agendamento para reagendar. Quer marcar um novo?';
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      await clearState(companyId, phone);

      const servico = state.data.serviceLabel || state.data.serviceKey || '';
      const empresa = String(company?.name || '').trim();
      const data = formatDateTimePtBr(startsAt, { day: '2-digit', month: '2-digit', year: 'numeric' });
      const hora = formatDateTimePtBr(startsAt, { hour: '2-digit', minute: '2-digit' });

      const confirmation = renderWhatsAppTemplate(templates.templates.bookingConfirmation, {
        nome: state.data.customerName || '',
        data,
        hora,
        servico,
        empresa,
      });

      const reply = confirmation || 'Agendamento confirmado com sucesso! ✅';
      logOutgoing(companyId, reply, 'agent');

      return {
        handled: true,
        companyId,
        reply,
      };
    }

    if (detectNo(text)) {
      state.step = 'collecting';
      // Refaz o horário com o que o cliente ajustar; "outro dia" já descarta data e hora.
      state.data.startsAt = null;
      if (/\boutr[oa] (dia|data)\b/i.test(text)) {
        state.data.date = null;
        state.data.time = null;
      }
      await saveState(companyId, phone, state);
      const reply = 'Tudo bem. Me informe o que deseja ajustar (serviço, profissional, data ou horário).';
      logOutgoing(companyId, reply, 'agent');
      return {
        handled: true,
        companyId,
        reply,
      };
    }
  return null;
}
