import type { Router } from 'express';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, ensureAgendaCompany, parseMonthYear, parseYear, canWrite, newId, upsertCompanySettingValue } from './agendaFinance.routes.shared';
import { computeFinanceSummary, getCompanySettingValue, ATTENDANCES_KEY, LEDGER_KEY, normalizeLedgerList, ACCOUNTS_KEY, normalizeAccountsList, INCOME_ACCOUNTS_KEY, PROFESSIONALS_KEY, toNumber, safeDate, inMonth } from './agendaFinance.routes.computeFinanceSummary';
import { accountCreateSchema, accountUpdateSchema } from './agendaFinance.routes.accountCreateSchema';
import { AccountItem } from './agendaFinance.routes.types';

export function registerFinanceRoutes(router: Router) {
// GET /api/agenda/finance/summary
router.get('/finance/summary', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const { month, year } = parseMonthYear(req.query);

    const summary = await computeFinanceSummary(companyId, month, year);
    res.json({ ok: true, ...summary });
  } catch (error) {
    next(error);
  }
});
// GET /api/agenda/finance/monthly
router.get('/finance/monthly', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const year = parseYear(req.query);

    const attendancesRaw = await getCompanySettingValue(companyId, ATTENDANCES_KEY);
    const attendances = Array.isArray(attendancesRaw) ? attendancesRaw : [];

    const ledgerRaw = await getCompanySettingValue(companyId, LEDGER_KEY);
    const ledger = normalizeLedgerList(ledgerRaw);

    const accountsRaw = await getCompanySettingValue(companyId, ACCOUNTS_KEY);
    const accounts = normalizeAccountsList(accountsRaw);
    const recurringExpensesMonthly = accounts.filter((a) => a.active).reduce((sum, a) => sum + a.amount, 0);

    const incomeAccountsRaw = await getCompanySettingValue(companyId, INCOME_ACCOUNTS_KEY);
    const incomeAccounts = normalizeAccountsList(incomeAccountsRaw);
    const recurringIncomeMonthly = incomeAccounts.filter((a) => a.active).reduce((sum, a) => sum + a.amount, 0);

    const professionalsRaw = await getCompanySettingValue(companyId, PROFESSIONALS_KEY);
    const professionals = Array.isArray(professionalsRaw) ? professionalsRaw : [];
    const fixedSalariesMonthly = professionals
      .filter((p: any) => (typeof p?.active === 'boolean' ? p.active : true) !== false)
      .filter((p: any) => p?.contractType === 'fixed_salary' || p?.contractType === 'commission_plus_fixed')
      .map((p: any) => toNumber(p?.fixedSalaryMonthly))
      .filter((v: any) => v > 0)
      .reduce((a: number, b: number) => a + b, 0);

    const items = Array.from({ length: 12 }).map((_, idx) => {
      const month = idx + 1;
      let revenueGross = 0;
      for (const a of attendances as any[]) {
        const status = String(a?.status || '').trim().toLowerCase();
        if (status && status !== 'closed') continue;
        const startedAt = safeDate(a?.startedAt);
        if (!startedAt || !inMonth(startedAt, month, year)) continue;
        const total = Math.max(0, toNumber(a?.total));
        if (total <= 0) continue;
        revenueGross += total;
      }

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

      const totalIncome = revenueGross + incomeManual + recurringIncomeMonthly;
      const totalExpenses = expensesManual + recurringExpensesMonthly + fixedSalariesMonthly;
      return {
        month,
        year,
        revenueGross,
        incomeManual,
        recurringIncome: recurringIncomeMonthly,
        expensesManual,
        recurringExpenses: recurringExpensesMonthly,
        fixedSalaries: fixedSalariesMonthly,
        net: totalIncome - totalExpenses,
      };
    });

    res.json({ ok: true, year, items });
  } catch (error) {
    next(error);
  }
});
// GET /api/agenda/finance/income-accounts
router.get('/finance/income-accounts', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const raw = await getCompanySettingValue(companyId, INCOME_ACCOUNTS_KEY);
    const items = normalizeAccountsList(raw).sort((a, b) => a.name.localeCompare(b.name));
    res.json({ ok: true, total: items.length, items });
  } catch (error) {
    next(error);
  }
});
// POST /api/agenda/finance/income-accounts
router.post('/finance/income-accounts', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String((req.user as any)?.role || '').trim();
    if (!canWrite(role)) return res.status(403).json({ ok: false, message: 'Sem permissão.' });

    const input = accountCreateSchema.parse(req.body ?? {});

    const raw = await getCompanySettingValue(companyId, INCOME_ACCOUNTS_KEY);
    const items = normalizeAccountsList(raw);

    const account: AccountItem = {
      id: newId(),
      name: input.name,
      amount: input.amount,
      category: input.category ? String(input.category).trim() : null,
      active: typeof input.active === 'boolean' ? input.active : true,
      dayOfMonth: typeof input.dayOfMonth === 'number' ? input.dayOfMonth : null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const nextList = [account, ...items];
    await upsertCompanySettingValue(companyId, INCOME_ACCOUNTS_KEY, nextList);

    res.json({ ok: true, account });
  } catch (error) {
    next(error);
  }
});
// PUT /api/agenda/finance/income-accounts/:id
router.put('/finance/income-accounts/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String((req.user as any)?.role || '').trim();
    if (!canWrite(role)) return res.status(403).json({ ok: false, message: 'Sem permissão.' });

    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ ok: false, message: 'ID inválido.' });

    const input = accountUpdateSchema.parse(req.body ?? {});

    const raw = await getCompanySettingValue(companyId, INCOME_ACCOUNTS_KEY);
    const items = normalizeAccountsList(raw);

    const idx = items.findIndex((a) => a.id === id);
    if (idx < 0) return res.status(404).json({ ok: false, message: 'Conta não encontrada.' });

    const prev = items[idx];
    const next: AccountItem = {
      ...prev,
      name: typeof input.name === 'string' ? input.name.trim() || prev.name : prev.name,
      amount: typeof input.amount === 'number' ? input.amount : prev.amount,
      category: typeof input.category === 'string' ? (String(input.category).trim() || null) : (prev.category ?? null),
      active: typeof input.active === 'boolean' ? input.active : prev.active,
      dayOfMonth: typeof input.dayOfMonth === 'number' ? input.dayOfMonth : prev.dayOfMonth ?? null,
      updatedAt: new Date().toISOString(),
    };

    const nextList = [...items];
    nextList[idx] = next;
    await upsertCompanySettingValue(companyId, INCOME_ACCOUNTS_KEY, nextList);

    res.json({ ok: true, account: next });
  } catch (error) {
    next(error);
  }
});
// DELETE /api/agenda/finance/income-accounts/:id
router.delete('/finance/income-accounts/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String((req.user as any)?.role || '').trim();
    if (!canWrite(role)) return res.status(403).json({ ok: false, message: 'Sem permissão.' });

    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ ok: false, message: 'ID inválido.' });

    const raw = await getCompanySettingValue(companyId, INCOME_ACCOUNTS_KEY);
    const items = normalizeAccountsList(raw);

    const nextList = items.filter((a) => a.id !== id);
    await upsertCompanySettingValue(companyId, INCOME_ACCOUNTS_KEY, nextList);

    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});
// GET /api/agenda/finance/ledger
router.get('/finance/ledger', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const { month, year } = parseMonthYear(req.query);
    const type = String(req.query.type || '').trim();
    const take = Math.min(Math.max(Number(req.query.limit || 50) || 50, 1), 200);
    const skip = Math.max(Number(req.query.offset || 0) || 0, 0);

    const ledgerRaw = await getCompanySettingValue(companyId, LEDGER_KEY);
    const ledger = normalizeLedgerList(ledgerRaw)
      .filter((e) => {
        const d = safeDate(e.date);
        return d ? inMonth(d, month, year) : false;
      })
      .filter((e) => (type === 'income' || type === 'expense' ? e.type === type : true))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));

    const total = ledger.length;
    const items = ledger.slice(skip, skip + take);

    res.json({ ok: true, month, year, total, items, limit: take, offset: skip });
  } catch (error) {
    next(error);
  }
});
}
