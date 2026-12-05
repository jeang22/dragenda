import type { Router } from 'express';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, ensureAgendaCompany, canWrite, computeInstallmentAmounts, addMonthsClampedUtc, newId, upsertCompanySettingValue } from './agendaFinance.routes.shared';
import { ledgerCreateSchema, ledgerUpdateSchema } from './agendaFinance.routes.ledgerCreateSchema';
import { safeDate, getCompanySettingValue, LEDGER_KEY, normalizeLedgerList, ACCOUNTS_KEY, normalizeAccountsList } from './agendaFinance.routes.computeFinanceSummary';
import { LedgerRecurrence, LedgerEntry, AccountItem } from './agendaFinance.routes.types';
import { accountCreateSchema, accountUpdateSchema } from './agendaFinance.routes.accountCreateSchema';

export function registerFinance2Routes(router: Router) {
// POST /api/agenda/finance/ledger
router.post('/finance/ledger', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String((req.user as any)?.role || '').trim();
    if (!canWrite(role)) return res.status(403).json({ ok: false, message: 'Sem permissão.' });

    const input = ledgerCreateSchema.parse(req.body ?? {});
    const d = safeDate(input.date);
    if (!d) return res.status(400).json({ ok: false, message: 'Data inválida.' });

    const ledgerRaw = await getCompanySettingValue(companyId, LEDGER_KEY);
    const ledger = normalizeLedgerList(ledgerRaw);

    const recurrence: LedgerRecurrence = input.recurrence
      ? {
          mode: input.recurrence.mode,
          count: typeof input.recurrence.count === 'number' ? input.recurrence.count : undefined,
          amountMode: input.recurrence.amountMode === 'total' ? 'total' : input.recurrence.amountMode === 'per' ? 'per' : undefined,
        }
      : { mode: 'single' };

    const mode = recurrence.mode || 'single';
    const countRaw = typeof recurrence.count === 'number' ? recurrence.count : undefined;
    const count = Math.max(1, Math.min(60, countRaw ?? (mode === 'single' ? 1 : mode === 'installments' ? 2 : 12)));
    const amountMode: 'per' | 'total' = recurrence.amountMode === 'total' ? 'total' : 'per';

    const nowIso = new Date().toISOString();
    const createdByUserId = req.user?.id ? String(req.user.id) : null;
    const category = input.category ? String(input.category).trim() : null;

    const occurrences = mode === 'single' ? 1 : count;
    const amounts =
      mode === 'installments'
        ? computeInstallmentAmounts(input.amount, occurrences, amountMode)
        : Array.from({ length: occurrences }, () => input.amount);

    const entries: LedgerEntry[] = Array.from({ length: occurrences }).map((_, idx) => {
      const date = addMonthsClampedUtc(d, idx).toISOString();
      const desc =
        mode === 'installments' && occurrences > 1
          ? `${input.description} (parcela ${idx + 1}/${occurrences})`
          : input.description;
      return {
        id: newId(),
        date,
        type: input.type,
        amount: amounts[idx] ?? input.amount,
        description: desc,
        category,
        createdAt: nowIso,
        createdByUserId,
      };
    });

    const nextList = [...entries, ...ledger];
    await upsertCompanySettingValue(companyId, LEDGER_KEY, nextList);

    res.json({ ok: true, entry: entries[0], entries, count: entries.length });
  } catch (error) {
    next(error);
  }
});
// PUT /api/agenda/finance/ledger/:id
router.put('/finance/ledger/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String((req.user as any)?.role || '').trim();
    if (!canWrite(role)) return res.status(403).json({ ok: false, message: 'Sem permissão.' });

    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ ok: false, message: 'ID inválido.' });

    const input = ledgerUpdateSchema.parse(req.body ?? {});

    const ledgerRaw = await getCompanySettingValue(companyId, LEDGER_KEY);
    const ledger = normalizeLedgerList(ledgerRaw);

    const idx = ledger.findIndex((e) => e.id === id);
    if (idx < 0) return res.status(404).json({ ok: false, message: 'Transação não encontrada.' });

    const prev = ledger[idx];

    let nextDate = prev.date;
    if (typeof input.date === 'string') {
      const d = safeDate(input.date);
      if (!d) return res.status(400).json({ ok: false, message: 'Data inválida.' });
      nextDate = d.toISOString();
    }

    const next: LedgerEntry = {
      ...prev,
      date: nextDate,
      type: input.type ?? prev.type,
      amount: typeof input.amount === 'number' ? input.amount : prev.amount,
      description: typeof input.description === 'string' ? input.description : prev.description,
      category: typeof input.category === 'string' ? (String(input.category).trim() || null) : (prev.category ?? null),
    };

    const nextList = [...ledger];
    nextList[idx] = next;
    await upsertCompanySettingValue(companyId, LEDGER_KEY, nextList);

    res.json({ ok: true, entry: next });
  } catch (error) {
    next(error);
  }
});
// DELETE /api/agenda/finance/ledger/:id
router.delete('/finance/ledger/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String((req.user as any)?.role || '').trim();
    if (!canWrite(role)) return res.status(403).json({ ok: false, message: 'Sem permissão.' });

    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ ok: false, message: 'ID inválido.' });

    const ledgerRaw = await getCompanySettingValue(companyId, LEDGER_KEY);
    const ledger = normalizeLedgerList(ledgerRaw);
    const nextList = ledger.filter((e) => e.id !== id);

    await upsertCompanySettingValue(companyId, LEDGER_KEY, nextList);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});
// GET /api/agenda/finance/accounts
router.get('/finance/accounts', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const raw = await getCompanySettingValue(companyId, ACCOUNTS_KEY);
    const items = normalizeAccountsList(raw).sort((a, b) => a.name.localeCompare(b.name));
    res.json({ ok: true, total: items.length, items });
  } catch (error) {
    next(error);
  }
});
// POST /api/agenda/finance/accounts
router.post('/finance/accounts', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String((req.user as any)?.role || '').trim();
    if (!canWrite(role)) return res.status(403).json({ ok: false, message: 'Sem permissão.' });

    const input = accountCreateSchema.parse(req.body ?? {});

    const raw = await getCompanySettingValue(companyId, ACCOUNTS_KEY);
    const items = normalizeAccountsList(raw);

    const nowIso = new Date().toISOString();
    const account: AccountItem = {
      id: newId(),
      name: input.name,
      amount: input.amount,
      category: input.category ? String(input.category).trim() : null,
      active: typeof input.active === 'boolean' ? input.active : true,
      dayOfMonth: typeof input.dayOfMonth === 'number' ? input.dayOfMonth : null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const nextList = [account, ...items];
    await upsertCompanySettingValue(companyId, ACCOUNTS_KEY, nextList);

    res.json({ ok: true, account });
  } catch (error) {
    next(error);
  }
});
// PUT /api/agenda/finance/accounts/:id
router.put('/finance/accounts/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String((req.user as any)?.role || '').trim();
    if (!canWrite(role)) return res.status(403).json({ ok: false, message: 'Sem permissão.' });

    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ ok: false, message: 'ID inválido.' });

    const input = accountUpdateSchema.parse(req.body ?? {});

    const raw = await getCompanySettingValue(companyId, ACCOUNTS_KEY);
    const items = normalizeAccountsList(raw);
    const idx = items.findIndex((a) => a.id === id);
    if (idx < 0) return res.status(404).json({ ok: false, message: 'Conta não encontrada.' });

    const current = items[idx];
    const updated: AccountItem = {
      ...current,
      name: typeof input.name === 'string' ? input.name : current.name,
      amount: typeof input.amount === 'number' ? input.amount : current.amount,
      category: typeof input.category === 'string' ? String(input.category).trim() : current.category,
      active: typeof input.active === 'boolean' ? input.active : current.active,
      dayOfMonth: typeof input.dayOfMonth === 'number' ? input.dayOfMonth : current.dayOfMonth,
      updatedAt: new Date().toISOString(),
    };

    const nextList = items.slice();
    nextList[idx] = updated;

    await upsertCompanySettingValue(companyId, ACCOUNTS_KEY, nextList);
    res.json({ ok: true, account: updated });
  } catch (error) {
    next(error);
  }
});
// DELETE /api/agenda/finance/accounts/:id
router.delete('/finance/accounts/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String((req.user as any)?.role || '').trim();
    if (!canWrite(role)) return res.status(403).json({ ok: false, message: 'Sem permissão.' });

    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ ok: false, message: 'ID inválido.' });

    const raw = await getCompanySettingValue(companyId, ACCOUNTS_KEY);
    const items = normalizeAccountsList(raw);
    const nextList = items.filter((a) => a.id !== id);

    await upsertCompanySettingValue(companyId, ACCOUNTS_KEY, nextList);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});
}
