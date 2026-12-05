import { prisma } from '../../infra/prisma';
import { AccountItem, LedgerEntry, ProductCommissionConfig } from './agendaFinance.routes.types';

export const ATTENDANCES_KEY = 'agenda_attendances';
export const PROFESSIONALS_KEY = 'agenda_professionals';
export const STOCK_PRODUCTS_KEY = 'agenda_stock_products';
export const LEDGER_KEY = 'agenda_financial_ledger';
export const ACCOUNTS_KEY = 'agenda_financial_accounts';
export const INCOME_ACCOUNTS_KEY = 'agenda_financial_income_accounts';
export async function getCompanySettingValue(companyId: string, settingKey: string): Promise<any> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey } },
    select: { configValue: true },
  });
  return row?.configValue;
}
export function inMonth(d: Date, month: number, year: number) {
  return d.getFullYear() === year && d.getMonth() + 1 === month;
}
export function toNumber(v: any) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
export function normalizeLedgerList(raw: any): LedgerEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((e: any) => {
      const id = String(e?.id || '').trim();
      const date = String(e?.date || '').trim();
      const type = e?.type === 'income' ? 'income' : e?.type === 'expense' ? 'expense' : null;
      const amount = toNumber(e?.amount);
      const description = String(e?.description || '').trim();
      if (!id || !date || !type || !description || amount <= 0) return null;
      const createdAt = String(e?.createdAt || date || new Date().toISOString());
      const category = e?.category != null ? String(e.category).trim() : null;
      const createdByUserId = e?.createdByUserId != null ? String(e.createdByUserId).trim() : null;
      return {
        id,
        date,
        type,
        amount,
        description,
        category: category || null,
        createdAt,
        createdByUserId,
      } satisfies LedgerEntry;
    })
    .filter(Boolean) as LedgerEntry[];
}
export function normalizeAccountsList(raw: any): AccountItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((a: any) => {
      const id = String(a?.id || '').trim();
      const name = String(a?.name || '').trim();
      const amount = toNumber(a?.amount);
      if (!id || !name || amount <= 0) return null;
      const active = typeof a?.active === 'boolean' ? a.active : true;
      const category = a?.category != null ? String(a.category).trim() : null;
      const dayOfMonth = a?.dayOfMonth != null ? Number(a.dayOfMonth) : null;
      const createdAt = String(a?.createdAt || new Date().toISOString());
      const updatedAt = String(a?.updatedAt || createdAt);
      return {
        id,
        name,
        amount,
        category: category || null,
        active,
        dayOfMonth: dayOfMonth && Number.isFinite(dayOfMonth) ? dayOfMonth : null,
        createdAt,
        updatedAt,
      } satisfies AccountItem;
    })
    .filter(Boolean) as AccountItem[];
}
export function safeDate(raw: any) {
  const d = new Date(String(raw || '').trim());
  return Number.isNaN(d.getTime()) ? null : d;
}
export function computeCommissionForAttendance(attTotal: number, pro: any): number {
  const contractType = String(pro?.contractType || '').trim();
  const percent = toNumber(pro?.commissionPercent);
  const fixed = toNumber(pro?.commissionFixedValue);

  if (contractType === 'commission_percent') {
    return Math.max(0, (attTotal * Math.max(0, percent)) / 100) + (fixed > 0 ? fixed : 0);
  }
  if (contractType === 'commission_plus_fixed') {
    return Math.max(0, (attTotal * Math.max(0, percent)) / 100) + (fixed > 0 ? fixed : 0);
  }
  return fixed > 0 && contractType === 'commission_fixed' ? fixed : 0;
}
export function getProductCommissionConfig(rawProduct: any): ProductCommissionConfig {
  const percent = Math.max(
    0,
    toNumber(
      rawProduct?.barberCommissionPercent ??
        rawProduct?.commissionPercentBarber ??
        rawProduct?.productCommissionPercent ??
        rawProduct?.commissionPercent,
    ),
  );

  const fixedValue = Math.max(
    0,
    toNumber(
      rawProduct?.barberCommissionFixedValue ??
        rawProduct?.commissionFixedValueBarber ??
        rawProduct?.productCommissionFixedValue,
    ),
  );

  const rawMode = String(rawProduct?.barberCommissionMode ?? rawProduct?.commissionModeBarber ?? rawProduct?.productCommissionMode ?? '').trim().toLowerCase();
  const mode: 'percent' | 'fixed' = rawMode === 'fixed' || (!rawMode && fixedValue > 0 && percent <= 0) ? 'fixed' : 'percent';

  return { mode, percent, fixedValue };
}
export function getAttendanceServiceProductsGross(attendance: any) {
  const baseService = attendance?.baseService && typeof attendance.baseService === 'object' ? attendance.baseService : null;
  const baseServiceTotal = baseService
    ? Math.max(0, toNumber(baseService?.unitPrice)) * Math.max(1, Math.round(toNumber(baseService?.quantity) || 1))
    : 0;

  const extraServices = Array.isArray(attendance?.extraServices) ? attendance.extraServices : [];
  const extraServicesTotal = extraServices.reduce((sum: number, line: any) => {
    const unitPrice = Math.max(0, toNumber(line?.unitPrice));
    const quantity = Math.max(1, Math.round(toNumber(line?.quantity) || 1));
    return sum + unitPrice * quantity;
  }, 0);

  const extraProducts = Array.isArray(attendance?.extraProducts) ? attendance.extraProducts : [];
  const productsTotal = extraProducts.reduce((sum: number, line: any) => {
    const unitPrice = Math.max(0, toNumber(line?.unitPrice));
    const quantity = Math.max(1, Math.round(toNumber(line?.quantity) || 1));
    return sum + unitPrice * quantity;
  }, 0);

  return {
    servicesGross: Math.max(0, baseServiceTotal + extraServicesTotal),
    productsGross: Math.max(0, productsTotal),
    productsLines: extraProducts,
  };
}
export async function computeFinanceSummary(companyId: string, month: number, year: number) {
  const attendancesRaw = await getCompanySettingValue(companyId, ATTENDANCES_KEY);
  const attendances = Array.isArray(attendancesRaw) ? attendancesRaw : [];

  const professionalsRaw = await getCompanySettingValue(companyId, PROFESSIONALS_KEY);
  const professionals = Array.isArray(professionalsRaw) ? professionalsRaw : [];

  const stockProductsRaw = await getCompanySettingValue(companyId, STOCK_PRODUCTS_KEY);
  const stockProducts = Array.isArray(stockProductsRaw) ? stockProductsRaw : [];
  const productCommissionById = new Map<string, ProductCommissionConfig>();
  for (const p of stockProducts as any[]) {
    const id = String(p?.id || '').trim();
    if (!id) continue;
    productCommissionById.set(id, getProductCommissionConfig(p));
  }

  const proById = new Map<string, any>();
  for (const p of professionals) {
    const id = String((p as any)?.id || '').trim();
    if (id) proById.set(id, p);
  }

  let revenueGross = 0;
  let revenueCount = 0;
  const revenueByProfessional: Record<string, number> = {};
  let commissionsProjected = 0;

  for (const a of attendances as any[]) {
    const status = String(a?.status || '').trim().toLowerCase();
    if (status && status !== 'closed') continue;

    const startedAt = safeDate(a?.startedAt);
    if (!startedAt || !inMonth(startedAt, month, year)) continue;

    const total = Math.max(0, toNumber(a?.total));
    if (total <= 0) continue;

    revenueGross += total;
    revenueCount += 1;

    const professionalKey = String(a?.professionalKey || '').trim();
    if (professionalKey) {
      revenueByProfessional[professionalKey] = (revenueByProfessional[professionalKey] || 0) + total;
      const pro = proById.get(professionalKey);
      if (pro) {
        const { servicesGross, productsGross, productsLines } = getAttendanceServiceProductsGross(a);
        const grossLines = servicesGross + productsGross;
        const allocationFactor = grossLines > 0 ? total / grossLines : 1;

        const servicesCommissionBase = servicesGross > 0 ? servicesGross * allocationFactor : total;
        const serviceCommission = computeCommissionForAttendance(Math.max(0, servicesCommissionBase), pro);

        const productCommission = productsLines.reduce((sum: number, line: any) => {
          const unitPrice = Math.max(0, toNumber(line?.unitPrice));
          const quantity = Math.max(1, Math.round(toNumber(line?.quantity) || 1));
          const lineTotal = unitPrice * quantity;
          if (lineTotal <= 0) return sum;

          const fallbackCfg = productCommissionById.get(String(line?.productId || '').trim()) || { mode: 'percent' as const, percent: 0, fixedValue: 0 };
          const linePercent = Math.max(0, toNumber(line?.barberCommissionPercent ?? line?.commissionPercentBarber ?? line?.productCommissionPercent ?? fallbackCfg.percent));
          const lineFixedValue = Math.max(0, toNumber(line?.barberCommissionFixedValue ?? line?.commissionFixedValueBarber ?? line?.productCommissionFixedValue ?? fallbackCfg.fixedValue));
          const rawMode = String(line?.barberCommissionMode ?? line?.commissionModeBarber ?? line?.productCommissionMode ?? fallbackCfg.mode).trim().toLowerCase();
          const lineMode: 'percent' | 'fixed' = rawMode === 'fixed' || (!rawMode && lineFixedValue > 0 && linePercent <= 0) ? 'fixed' : 'percent';

          if (lineMode === 'fixed') {
            if (lineFixedValue <= 0) return sum;
            return sum + lineFixedValue * quantity;
          }

          if (linePercent <= 0) return sum;
          const netLineTotal = lineTotal * allocationFactor;
          return sum + (netLineTotal * linePercent) / 100;
        }, 0);

        commissionsProjected += Math.max(0, serviceCommission) + Math.max(0, productCommission);
      }
    }
  }

  const ledgerRaw = await getCompanySettingValue(companyId, LEDGER_KEY);
  const ledger = normalizeLedgerList(ledgerRaw);

  const incomeManual = ledger
    .filter((e) => e.type === 'income')
    .filter((e) => {
      const d = safeDate(e.date);
      return d ? inMonth(d, month, year) : false;
    })
    .reduce((sum, e) => sum + e.amount, 0);

  const expensesManual = ledger
    .filter((e) => e.type === 'expense')
    .filter((e) => {
      const d = safeDate(e.date);
      return d ? inMonth(d, month, year) : false;
    })
    .reduce((sum, e) => sum + e.amount, 0);

  const accountsRaw = await getCompanySettingValue(companyId, ACCOUNTS_KEY);
  const accounts = normalizeAccountsList(accountsRaw);
  const recurringExpenses = accounts.filter((a) => a.active).reduce((sum, a) => sum + a.amount, 0);

  const incomeAccountsRaw = await getCompanySettingValue(companyId, INCOME_ACCOUNTS_KEY);
  const incomeAccounts = normalizeAccountsList(incomeAccountsRaw);
  const recurringIncome = incomeAccounts.filter((a) => a.active).reduce((sum, a) => sum + a.amount, 0);

  const fixedSalaries = professionals
    .filter((p: any) => (typeof p?.active === 'boolean' ? p.active : true) !== false)
    .filter((p: any) => p?.contractType === 'fixed_salary' || p?.contractType === 'commission_plus_fixed')
    .map((p: any) => toNumber(p?.fixedSalaryMonthly))
    .filter((v: any) => v > 0)
    .reduce((a: number, b: number) => a + b, 0);

  const totalIncome = revenueGross + incomeManual + recurringIncome;
  const totalExpenses = expensesManual + recurringExpenses + fixedSalaries + commissionsProjected;
  const netProfit = totalIncome - totalExpenses;

  return {
    month,
    year,
    revenue: {
      gross: revenueGross,
      count: revenueCount,
      byProfessional: revenueByProfessional,
    },
    expenses: {
      manual: expensesManual,
      recurring: recurringExpenses,
      fixedSalaries,
      commissionsProjected,
      total: totalExpenses,
    },
    income: {
      manual: incomeManual,
      recurring: recurringIncome,
      total: totalIncome,
    },
    netProfit,
  };
}
