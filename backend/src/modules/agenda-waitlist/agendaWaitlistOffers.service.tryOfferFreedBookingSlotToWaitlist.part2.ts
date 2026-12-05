import { getPartsInAppTimeZone, startOfDayInAppTimeZone } from '../../config/timezone';
import { prisma } from '../../infra/prisma';
import { getAgendaWhatsAppTemplates } from '../agenda-whatsapp-templates/agendaWhatsAppTemplates.service';
import { renderWhatsAppTemplate } from '../agenda-whatsapp-templates/agendaWhatsAppTemplateRenderer';
import type { WhatsAppDispatchResult } from '../whatsapp/whatsappNotificationDispatcher.service';
import { enqueueWhatsAppMessage, type OutboxRow } from '../whatsapp-outbox/whatsappOutbox.service';
import { AUTO_RETURN_SOURCE, fillWaitlistWithReturnDueClients } from '../agenda-retention/returnDueWaitlist.service';
import { DEFAULT_WAITLIST_OFFER_TTL_MINUTES, WAITLIST_OFFER_BATCH_LIMIT, addSkippedOfferSlot, extractDigitsFromJid, formatDateBrFromParts, formatTimeBrFromParts, getAgendaProfessionalName, getAgendaServiceName, getOfferExpiresAtIso, getSkippedOfferSlots, getWaitlistMetaRoot, normalizePhoneDigits, normalizePhoneForWhatsapp, parseTtlMinutes, setWaitlistOfferConversationState } from './agendaWaitlistOffers.service.tryOfferFreedBookingSlotToWaitlist';

export async function tryOfferFreedBookingSlotToWaitlist(params: {
  companyId: string;
  startsAt: Date;
  serviceKey: string | null;
  professionalKey: string | null;
}): Promise<{ attempted: boolean; sent: boolean; reason?: string; entryId?: string }> {
  const companyId = String(params.companyId || '').trim();
  if (!companyId) return { attempted: false, sent: false, reason: 'missing_company' };

  const startsAt = params.startsAt instanceof Date ? params.startsAt : new Date(params.startsAt as any);
  if (!Number.isFinite(startsAt.getTime())) return { attempted: false, sent: false, reason: 'invalid_startsAt' };

  // Never offer slots in the past (can happen if an admin cancels old bookings).
  // We allow a small clock skew/grace.
  const now = new Date();
  if (startsAt.getTime() < now.getTime() - 60_000) {
    return { attempted: true, sent: false, reason: 'slot_in_past' };
  }

  const serviceKey = String(params.serviceKey || '').trim();
  if (!serviceKey) return { attempted: false, sent: false, reason: 'missing_serviceKey' };

  const professionalKey = params.professionalKey != null ? String(params.professionalKey || '').trim() || null : null;

  // Find matching waitlist entries for this day + minute.
  const p = getPartsInAppTimeZone(startsAt);
  const day = startOfDayInAppTimeZone(startsAt);
  const minuteOfDay = p.hour * 60 + p.minute;

  // Find oldest WAITING entry matching the slot.
  // Fetch a small batch and skip entries that already missed this exact slot.
  const candidates = await prisma.agendaWaitlistEntry.findMany({
    where: {
      companyId,
      status: 'WAITING',
      day,
      serviceKey,
      windowStartMin: { lte: minuteOfDay },
      // End is inclusive: if the customer chose 08:00–20:00, a 20:00 slot should match.
      windowEndMin: { gte: minuteOfDay },
      ...(professionalKey
        ? { OR: [{ professionalKey }, { professionalKey: null }] }
        : { professionalKey: null }),
    },
    orderBy: { createdAt: 'asc' },
    take: WAITLIST_OFFER_BATCH_LIMIT,
    select: {
      id: true,
      phone: true,
      phoneNorm: true,
      professionalKey: true,
      metadata: true,
      customerId: true,
    },
  });

  const slotStartsAtIso = startsAt.toISOString();
  const entry =
    candidates.find((c) => {
      const meta = getWaitlistMetaRoot((c as any).metadata);
      const skipped = getSkippedOfferSlots(meta.whatsapp);
      return !skipped.includes(slotStartsAtIso);
    }) || null;

  if (!entry) {
    // Ninguém na lista para esta vaga: oferece a clientes "na época" de voltar (opção do painel).
    // Não entra em laço: o preenchimento devolve 0 se esta vaga já foi preenchida assim.
    const created = await fillWaitlistWithReturnDueClients({ companyId, startsAt, serviceKey }).catch(() => 0);
    if (created > 0) return tryOfferFreedBookingSlotToWaitlist(params);
    return { attempted: true, sent: false, reason: 'no_waitlist_match' };
  }

  const customerPhoneRow = entry.customerId
    ? await prisma.customer.findUnique({
        where: { id: entry.customerId },
        select: { phone: true, phoneNorm: true },
      })
    : null;

  const to =
    normalizePhoneForWhatsapp(customerPhoneRow?.phoneNorm) ||
    normalizePhoneForWhatsapp(customerPhoneRow?.phone) ||
    normalizePhoneForWhatsapp(entry.phoneNorm) ||
    normalizePhoneForWhatsapp(entry.phone) ||
    (entry.phoneNorm ? normalizePhoneForWhatsapp(`55${entry.phoneNorm}`) : null) ||
    null;

  if (!to) return { attempted: true, sent: false, reason: 'missing_phone' };

  const meta = getWaitlistMetaRoot((entry as any).metadata);
  const nowIso = new Date().toISOString();
  const cfg = await getAgendaWhatsAppTemplates(companyId);
  const ttlMinutes = parseTtlMinutes((cfg as any)?.waitlistOfferTtlMinutes, DEFAULT_WAITLIST_OFFER_TTL_MINUTES);
  const expiresAtIso = getOfferExpiresAtIso(nowIso, ttlMinutes);

  // Marca OFFERED e grava a chave da oferta ANTES de enfileirar: o worker pode enviar (e chamar o
  // tratador/precheck, que casam pela chave) antes de esta função terminar.
  const dedupeKey = `offer:${entry.id}:${slotStartsAtIso}`;
  try {
    await prisma.agendaWaitlistEntry.update({
      where: { id: entry.id },
      data: {
        status: 'OFFERED',
        metadata: {
          ...meta.root,
          offer: {
            startsAt: startsAt.toISOString(),
            professionalKey,
            serviceKey,
            createdAt: nowIso,
            expiresAt: expiresAtIso,
            ttlMinutes,
          },
          whatsapp: {
            ...meta.whatsapp,
            waitlistOfferAttempts: Number(meta.whatsapp?.waitlistOfferAttempts || 0) + 1,
            waitlistOfferLastAttemptAt: nowIso,
            waitlistOfferDedupeKey: dedupeKey,
            waitlistOfferQueuedAt: nowIso,
            waitlistOfferOutboxId: undefined,
            waitlistOfferSentAt: undefined,
            waitlistOfferLastReason: undefined,
          },
        } as any,
      },
      select: { id: true },
    });
  } catch {
    // Sem a chave gravada a oferta não teria dono (precheck/tratador não casariam): não envia.
    return { attempted: true, sent: false, reason: 'update_failed', entryId: entry.id };
  }

  const [company, serviceName, proName, customer] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
    getAgendaServiceName(companyId, serviceKey),
    professionalKey ? getAgendaProfessionalName(companyId, professionalKey) : Promise.resolve(''),
    entry.customerId ? prisma.customer.findUnique({ where: { id: entry.customerId }, select: { name: true } }) : Promise.resolve(null),
  ]);

  const companyName = String(company?.name || '').trim() || 'Agenda';
  const dateBr = formatDateBrFromParts(p);
  const timeBr = formatTimeBrFromParts(p);
  const profLabel = professionalKey ? (proName || professionalKey) : 'Qualquer profissional';

  const vars = {
    nome: String(customer?.name || '').trim(),
    empresa: companyName,
    servico: serviceName ? serviceName : serviceKey,
    data: dateBr,
    hora: timeBr,
    profissional: profLabel,
    ttl_minutos: String(ttlMinutes),
  };

  // Entrada criada pelo sistema (cliente "na época", não pediu lista de espera) usa modelo próprio.
  const offerTemplate = String(
    ((meta.root as any)?.source === AUTO_RETURN_SOURCE ? cfg?.templates?.waitlistAutoReturnOffer : cfg?.templates?.waitlistOffer) || ''
  );
  const text =
    offerTemplate.trim().length > 0
      ? renderWhatsAppTemplate(offerTemplate, vars)
      : [
          `🎯 Vaga liberada - ${companyName}`,
          serviceName ? `Serviço: ${serviceName}` : `Serviço: ${serviceKey}`,
          `Dia: ${dateBr}`,
          `Hora: ${timeBr}`,
          `Profissional: ${profLabel}`,
          '',
          `Você tem ${ttlMinutes} minutos para responder, senão essa vaga será ofertada para outra pessoa.`,
          'Responda SIM para garantir a vaga.',
          'Responda NÃO para ignorar.',
        ].join('\n');

  // Vai pela fila. O prazo da oferta passa a contar do envio real (applyWaitlistOfferOutboxResult);
  // se não sair dentro do TTL, vira EXPIRED e o tratador passa a vaga para o próximo.
  let q: Awaited<ReturnType<typeof enqueueWhatsAppMessage>> | null = null;
  try {
    q = await enqueueWhatsAppMessage({
      companyId,
      to,
      text,
      priority: 1,
      kind: 'waitlist_offer',
      dedupeKey,
      expiresAt: new Date(Date.now() + ttlMinutes * 60_000),
      metadata: { entryId: entry.id, ttlMinutes },
    });
  } catch {
    q = null;
  }
  // Deduplicada contra uma oferta antiga já resolvida não conta como oferta ativa.
  if (q && (q.status === 'PENDING' || q.status === 'SENDING')) return { attempted: true, sent: true, entryId: entry.id };

  // Não entrou na fila: pula esta pessoa neste horário e tenta a próxima da lista.
  // O horário pulado tira a entrada dos candidatos, o que limita a recursão ao tamanho do lote.
  const reason = q ? q.reason || 'send_failed' : 'enqueue_failed';
  if (await releaseOfferSlot(entry.id, slotStartsAtIso, reason)) return tryOfferFreedBookingSlotToWaitlist(params);
  return { attempted: true, sent: false, reason, entryId: entry.id };
}

/** Devolve a entrada para WAITING com o horário marcado como pulado. true só se o horário ficou gravado. */
async function releaseOfferSlot(entryId: string, slotStartsAtIso: string, reason: string): Promise<boolean> {
  try {
    const row = await prisma.agendaWaitlistEntry.findUnique({ where: { id: entryId }, select: { metadata: true } });
    const m = getWaitlistMetaRoot(row?.metadata);
    await prisma.agendaWaitlistEntry.update({
      where: { id: entryId },
      data: {
        status: 'WAITING',
        metadata: {
          ...m.root,
          whatsapp: {
            ...m.whatsapp,
            waitlistOfferDedupeKey: undefined,
            waitlistOfferOutboxId: undefined,
            waitlistOfferLastReason: reason,
            ...(slotStartsAtIso ? { waitlistOfferSkippedSlotStartsAt: addSkippedOfferSlot(m.whatsapp, slotStartsAtIso) } : {}),
          },
        } as any,
      },
      select: { id: true },
    });
    return !!slotStartsAtIso;
  } catch {
    return false;
  }
}

/** Tratador da fila para 'waitlist_offer'. */
export async function applyWaitlistOfferOutboxResult(msg: OutboxRow, r: WhatsAppDispatchResult | null): Promise<void> {
  const entryId = String((msg.metadata as any)?.entryId || '');
  if (!entryId) return;
  const entry = await prisma.agendaWaitlistEntry.findUnique({ where: { id: entryId }, select: { status: true, metadata: true } });
  if (!entry) return;
  const meta = getWaitlistMetaRoot(entry.metadata);
  // Só trata a oferta que ainda é a atual desta entrada (a chave é gravada antes de enfileirar).
  if (!msg.dedupeKey || meta.whatsapp?.waitlistOfferDedupeKey !== msg.dedupeKey) return;

  if (msg.status === 'SENT') {
    const sentAt = msg.sentAt ?? new Date();
    const ttlMinutes = parseTtlMinutes((msg.metadata as any)?.ttlMinutes, DEFAULT_WAITLIST_OFFER_TTL_MINUTES);
    const expiresAtIso = getOfferExpiresAtIso(sentAt.toISOString(), ttlMinutes);
    const statePhone = normalizePhoneDigits(extractDigitsFromJid(r?.jid) || msg.toPhone);
    try {
      if (statePhone) await setWaitlistOfferConversationState({ companyId: msg.companyId, phone: statePhone, entryId, expiresAtIso });
    } catch {
      // ignore
    }
    await prisma.agendaWaitlistEntry.update({
      where: { id: entryId },
      data: {
        metadata: {
          ...meta.root,
          offer: { ...((meta.root as any)?.offer || {}), createdAt: sentAt.toISOString(), expiresAt: expiresAtIso, ttlMinutes },
          whatsapp: {
            ...meta.whatsapp,
            waitlistOfferSentAt: sentAt.toISOString(),
            waitlistOfferOutboxId: msg.id,
            waitlistOfferLastProvider: r?.provider,
            waitlistOfferLastMessageId: r?.messageId,
            waitlistOfferLastReason: undefined,
            waitlistOfferLastTo: String(r?.to || msg.toPhone),
            waitlistOfferLastJid: String(r?.jid || ''),
            waitlistOfferLastToPhone: statePhone || undefined,
          },
        } as any,
      },
      select: { id: true },
    });
    return;
  }

  // FAILED / EXPIRED / CANCELLED: a pessoa nunca recebeu a oferta. Pula ela neste horário e
  // oferece ao próximo da lista agora (tryOffer recusa horário que já passou).
  if (entry.status !== 'OFFERED') return;
  const offer = ((meta.root as any)?.offer || {}) as { startsAt?: string; serviceKey?: string | null; professionalKey?: string | null };
  const slotIso = String(offer.startsAt || '');
  if (!(await releaseOfferSlot(entryId, slotIso, msg.lastError || r?.reason || 'send_failed'))) return;
  await tryOfferFreedBookingSlotToWaitlist({
    companyId: msg.companyId,
    startsAt: new Date(slotIso),
    serviceKey: offer.serviceKey ?? null,
    professionalKey: offer.professionalKey ?? null,
  });
}
