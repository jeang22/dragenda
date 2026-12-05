import type { Router } from 'express';
import { idempotencyMiddleware } from '../../middlewares/idempotency';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, ensureAgendaCompany, canWrite, finishSchema, getSettingArray, ATTENDANCES_KEY, normalizePhoneForCouponCompare, isMissingTableError } from './agendaAttendance.routes.shared';
import { listRelationalAttendances } from './agendaAttendance.routes.attendanceRowToRecord';
import { normalizeAttendances, toNumber } from './agendaAttendance.routes.normalizeAttendances';
import { listBarberServices, listStockProducts } from '../agenda-config/barberRelationalCatalog.service';
import { AttendanceServiceLine, AttendanceProductLine, AttendanceRecord } from './agendaAttendance.routes.types';
import { prisma } from '../../infra/prisma';
import { runDbTransaction } from '../../infra/dbRetry';
import { Prisma } from '@prisma/client';
import { consumeAgendaStockForService, applyAgendaStockSale } from '../agenda-stock/agendaStock';
import { SERIALIZABLE_MAX_ATTEMPTS } from './agendaAttendance.routes.withSerializableRetry';
import { appLogger } from '../../infra/logger';
import { sendReviewLinkWhatsApp } from '../agenda-whatsapp-automation/agendaWhatsAppAutomation.service';
import { getLoyaltyCardForPhone, getLoyaltySettings, redeemLoyaltyInTx } from '../agenda-loyalty/loyalty.service';
import { computeFinishDiscount, type LoyaltySettings } from '../agenda-loyalty/loyalty';
import { isCouponValidOn } from '../agenda-weak-day/weakDay';
import { dayKeyInAppTimeZone } from '../agenda-retention/returnProfiles.service';

export function registerAttendances2Routes(router: Router) {
// POST /api/agenda/attendances/finish
router.post('/attendances/finish', idempotencyMiddleware('agenda.attendance.finish'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const payload = finishSchema.parse(req.body ?? {});

    let attendances = await listRelationalAttendances(companyId);
    if (!attendances.length) {
      attendances = normalizeAttendances(await getSettingArray(companyId, ATTENDANCES_KEY));
    }
    const idx = attendances.findIndex((a) => a.id === payload.attendanceId);
    if (idx === -1) return res.status(404).json({ success: false, message: 'Atendimento não encontrado.' });
    const current = attendances[idx];
    if (current.status !== 'open') {
      return res.status(409).json({ success: false, message: 'Atendimento já encerrado.' });
    }

    const [services, products] = await Promise.all([listBarberServices(companyId), listStockProducts(companyId)]);

    const serviceById = new Map<string, any>();
    for (const s of services) {
      const id = String(s?.id || '').trim();
      if (id) serviceById.set(id, s);
    }

    const productById = new Map<string, any>();
    for (const p of products) {
      const id = String(p?.id || '').trim();
      if (id) productById.set(id, p);
    }

    const extraServices: AttendanceServiceLine[] = payload.extraServices
      .map((l) => {
        const serviceKey = String(l.serviceKey || '').trim();
        const qty = Math.max(1, Math.round(Number(l.quantity || 1)));
        const s = serviceById.get(serviceKey);
        const name = s ? String(s?.name || serviceKey) : serviceKey;
        const unitPrice = s ? Math.max(0, toNumber(s?.price, 0)) : 0;
        return { serviceKey, name, unitPrice, quantity: qty };
      })
      .filter((l) => !!l.serviceKey);

    const extraProducts: AttendanceProductLine[] = payload.extraProducts
      .map((l) => {
        const productId = String(l.productId || '').trim();
        const qty = Math.max(1, Math.round(Number(l.quantity || 1)));
        const p = productById.get(productId);
        const name = p ? String(p?.name || productId) : productId;
        const unitPrice = p ? Math.max(0, toNumber(p?.salePrice ?? p?.price, 0)) : 0;
        const barberCommissionPercent = p ? Math.max(0, toNumber(p?.barberCommissionPercent ?? p?.commissionPercentBarber ?? p?.productCommissionPercent, 0)) : 0;
        const barberCommissionFixedValue = p ? Math.max(0, toNumber(p?.barberCommissionFixedValue ?? p?.commissionFixedValueBarber ?? p?.productCommissionFixedValue, 0)) : 0;
        const rawMode = String(p?.barberCommissionMode ?? p?.commissionModeBarber ?? p?.productCommissionMode ?? '').trim().toLowerCase();
        const barberCommissionMode: 'percent' | 'fixed' = rawMode === 'fixed' || (!rawMode && barberCommissionFixedValue > 0 && barberCommissionPercent <= 0) ? 'fixed' : 'percent';

        return { productId, name, unitPrice, quantity: qty, barberCommissionMode, barberCommissionPercent, barberCommissionFixedValue };
      })
      .filter((l) => !!l.productId);

    const baseServiceKey = payload.baseServiceKey != null ? String(payload.baseServiceKey).trim() : '';
    const resolvedBaseService: AttendanceServiceLine | null = (() => {
      if (!baseServiceKey) return current.baseService || null;
      const s = serviceById.get(baseServiceKey);
      if (s) {
        return {
          serviceKey: baseServiceKey,
          name: String(s?.name || baseServiceKey),
          unitPrice: Math.max(0, toNumber(s?.price, 0)),
          quantity: current.baseService?.quantity || 1,
        };
      }
      return { serviceKey: baseServiceKey, name: baseServiceKey, unitPrice: 0, quantity: current.baseService?.quantity || 1 };
    })();

    const baseTotal = resolvedBaseService ? resolvedBaseService.unitPrice * resolvedBaseService.quantity : 0;
    const servicesTotal = extraServices.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
    const productsTotal = extraProducts.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
    const total = Math.max(0, Number((baseTotal + servicesTotal + productsTotal).toFixed(2)));

    // Coupon (optional)
    const rawCouponCode = payload.couponCode != null ? String(payload.couponCode).trim() : '';
    const couponCode = rawCouponCode
      ? rawCouponCode
          .toUpperCase()
          .replace(/\s+/g, '')
          .replace(/[^A-Z0-9_-]+/g, '')
      : '';

    let discountPercent: number | null = null;
    let discountAmount = 0;

    // Cartão fidelidade (opcional): valida antes do cupom para não gastar cupom num fechamento que vai falhar.
    let loyalty: { settings: LoyaltySettings; phone: string; rewardPrice: number } | null = null;
    if (payload.useLoyaltyReward) {
      const settings = await getLoyaltySettings(companyId);
      const reward = settings.rewardServiceKey ? serviceById.get(settings.rewardServiceKey) : null;
      if (!settings.enabled || !reward) {
        return res.status(409).json({ success: false, message: 'Cartão fidelidade desligado ou sem serviço de recompensa.' });
      }
      if (baseTotal <= 0) {
        return res.status(409).json({ success: false, message: 'Escolha o serviço do atendimento para usar o cartão fidelidade.' });
      }
      if (couponCode && !settings.allowCouponWithLoyalty) {
        return res.status(409).json({ success: false, message: 'Cupom não vale junto com o cartão fidelidade.' });
      }
      const card = await getLoyaltyCardForPhone(companyId, current.phone, undefined, settings);
      if (!card) return res.status(409).json({ success: false, message: 'Atendimento sem telefone: não dá para usar o cartão fidelidade.' });
      if (!card.available) return res.status(409).json({ success: false, message: 'Cartão fidelidade ainda não está completo.' });
      loyalty = { settings, phone: card.phone, rewardPrice: Math.max(0, toNumber(reward?.price, 0)) };
    }

    if (couponCode) {
      const coupon = await (prisma as any).agendaDiscountCoupon.findFirst({
        where: { companyId, code: couponCode, active: true },
        select: { id: true, kind: true, percent: true, maxRedemptions: true, metadata: true },
      });

      if (!coupon) {
        return res.status(404).json({ success: false, message: 'Cupom inválido.' });
      }

      const boundPhoneRaw = coupon?.metadata && typeof coupon.metadata === 'object' ? (coupon.metadata as any).boundPhone : null;
      const boundPhone = normalizePhoneForCouponCompare(boundPhoneRaw || '');
      const currentPhoneDigits = normalizePhoneForCouponCompare(current.phone || '');
      if (boundPhone && currentPhoneDigits && boundPhone !== currentPhoneDigits) {
        if (!payload.forceCouponPhoneMismatch) {
          return res.status(409).json({ success: false, message: 'Cupom vinculado a outro telefone.' });
        }
      }

      // Cupom de dia fraco: só vale na data do atendimento.
      const attendanceDayKey = dayKeyInAppTimeZone(new Date(current.scheduledAt || current.startedAt));
      if (!isCouponValidOn(coupon.metadata, attendanceDayKey)) {
        const [, m, d] = String((coupon.metadata as any).validDate).split('-');
        return res.status(409).json({ success: false, message: `Cupom válido só no dia ${d}/${m}.` });
      }

      const used = await (prisma as any).agendaCouponRedemption.count({ where: { companyId, couponId: coupon.id } });
      if (coupon.maxRedemptions != null && used >= coupon.maxRedemptions) {
        return res.status(409).json({ success: false, message: 'Cupom esgotado.' });
      }

      const percent = coupon.kind === 'PERCENT' ? Math.max(0, Math.min(95, Number(coupon.percent || 0))) : 0;
      discountPercent = percent;

      await (prisma as any).agendaCouponRedemption.create({
        data: {
          companyId,
          couponId: coupon.id,
          phone: current.phone || null,
          attendanceId: current.id,
        },
        select: { id: true },
      });
    }

    const priced = computeFinishDiscount({ total, baseTotal, rewardPrice: loyalty ? loyalty.rewardPrice : null, couponPercent: discountPercent ?? 0 });
    discountAmount = Number((priced.loyaltyDiscount + priced.couponDiscount).toFixed(2));
    const totalAfterDiscount = priced.totalAfter;

    const endedAt = new Date().toISOString();

    const nextCurrent: AttendanceRecord = {
      ...current,
      status: 'closed',
      endedAt,
      baseService: resolvedBaseService,
      extraServices,
      extraProducts,
      total: totalAfterDiscount,
      // Persist coupon info in metadata to avoid breaking old consumers.
      metadata: {
        ...((current as any).metadata || {}),
        baseServiceOverride:
          baseServiceKey && baseServiceKey !== String(current.baseService?.serviceKey || '').trim()
            ? {
                from: current.baseService || null,
                to: resolvedBaseService,
                changedAt: endedAt,
              }
            : null,
        discount: loyalty
          ? {
              type: 'loyalty' as const,
              couponCode,
              discountPercent,
              discountAmount,
              totalBeforeDiscount: total,
              loyaltyDiscountAmount: priced.loyaltyDiscount,
              couponDiscountAmount: priced.couponDiscount,
              rewardServiceKey: loyalty.settings.rewardServiceKey!,
              stampsUsed: loyalty.settings.stampsRequired,
            }
          : couponCode
          ? {
              couponCode,
              discountPercent,
              discountAmount,
              totalBeforeDiscount: total,
            }
          : null,
      },
    };

    // Estoque: baixa consumíveis apenas dos serviços extras + registra venda de produtos (best-effort)
    try {
      await runDbTransaction('agenda_attendance_finish', async (tx) => {
        // Revalida e gasta os carimbos na mesma transação (Serializable): se o resto falhar, o resgate some junto.
        if (loyalty) {
          await redeemLoyaltyInTx(tx, { companyId, phone: loyalty.phone, attendanceId: current.id, settings: loyalty.settings });
        }
        try {
          const updatedAttendance = await tx.$queryRaw<Array<{ id: string }>>`
            UPDATE agenda_attendances
               SET status = 'closed',
                   ended_at = ${new Date(endedAt)},
                   total = ${totalAfterDiscount},
                   metadata = ${JSON.stringify(nextCurrent.metadata || {})}::jsonb,
                   version = version + 1,
                   updated_at = now()
             WHERE company_id = ${companyId}
               AND legacy_id = ${current.id}
               AND status = 'open'
             RETURNING id
          `;
          if (!updatedAttendance.length) {
            const err = new Error('Atendimento já encerrado.');
            (err as any).statusCode = 409;
            throw err;
          }

          await tx.$executeRaw`DELETE FROM attendance_services WHERE attendance_id = ${updatedAttendance[0].id}::uuid`;
          await tx.$executeRaw`DELETE FROM attendance_products WHERE attendance_id = ${updatedAttendance[0].id}::uuid`;

          const serviceLines = [
            ...(resolvedBaseService ? [{ ...resolvedBaseService, lineType: 'base' }] : []),
            ...extraServices.map((s) => ({ ...s, lineType: 'extra' })),
          ];
          for (const l of serviceLines) {
            await tx.$executeRaw`
              INSERT INTO attendance_services (company_id, attendance_id, service_key, name, unit_price, quantity, line_type)
              VALUES (${companyId}, ${updatedAttendance[0].id}::uuid, ${l.serviceKey}, ${l.name}, ${l.unitPrice}, ${l.quantity}, ${l.lineType})
            `;
          }

          for (const p of extraProducts) {
            const product = await tx.$queryRaw<Array<{ id: string }>>`
              SELECT id FROM stock_products WHERE company_id = ${companyId} AND legacy_id = ${p.productId} LIMIT 1
            `;
            await tx.$executeRaw`
              INSERT INTO attendance_products (company_id, attendance_id, product_id, legacy_product_id, name, unit_price, quantity)
              VALUES (
                ${companyId},
                ${updatedAttendance[0].id}::uuid,
                ${product[0]?.id ? Prisma.sql`${product[0].id}::uuid` : Prisma.sql`NULL`},
                ${p.productId},
                ${p.name},
                ${p.unitPrice},
                ${p.quantity}
              )
            `;
          }
        } catch (err) {
          if (!isMissingTableError(err)) throw err;
        }

        for (const l of extraServices) {
          // consome somente serviços extras (o base já foi consumido no check-in)
          await consumeAgendaStockForService(tx, {
            companyId,
            serviceKey: l.serviceKey,
            meta: { origin: 'attendance_finish', attendanceId: current.id, bookingId: current.bookingId },
          });
        }

        if (extraProducts.length > 0) {
          await applyAgendaStockSale(tx, {
            companyId,
            items: extraProducts.map((p) => ({ productId: p.productId, quantity: p.quantity })),
            meta: { origin: 'attendance_finish', attendanceId: current.id, bookingId: current.bookingId },
          });
        }
      }, { companyId, isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxAttempts: SERIALIZABLE_MAX_ATTEMPTS });
    } catch (e) {
      if (String((e as any)?.code || '') === 'AGENDA_STOCK_INSUFFICIENT') {
        return res.status(409).json({
          success: false,
          message: 'Estoque insuficiente para finalizar o atendimento.',
          productId: (e as any)?.productId || null,
        });
      }
      if (Number((e as any)?.statusCode || 0) === 409) {
        return res.status(409).json({ success: false, message: String((e as any)?.message || 'Conflito ao finalizar atendimento.') });
      }
      appLogger.warn('Agenda stock update failed (attendance finish).', e);
      throw e;
    }

    // WhatsApp: envia solicitação de avaliação (best-effort)
    try {
      await sendReviewLinkWhatsApp(companyId, current.bookingId);
    } catch (e) {
      appLogger.warn('[agenda-whatsapp-reviewLink] send failed', {
        companyId,
        bookingId: current.bookingId,
        err: e instanceof Error ? e.message : String(e),
      });
    }

    res.json({ success: true, attendance: nextCurrent });
  } catch (error) {
    next(error);
  }
});
}
