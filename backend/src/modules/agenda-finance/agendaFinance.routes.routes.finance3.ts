import type { Router } from 'express';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, ensureAgendaCompany, parseMonthYear } from './agendaFinance.routes.shared';
import { computeFinanceSummary } from './agendaFinance.routes.computeFinanceSummary';

export function registerFinance3Routes(router: Router) {
// GET /api/agenda/finance/dre
router.get('/finance/dre', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const { month, year } = parseMonthYear(req.query);

    const summary = await computeFinanceSummary(companyId, month, year);
    res.json({
      ok: true,
      month,
      year,
      revenueGross: summary.revenue.gross,
      incomeManual: summary.income.manual,
      expensesManual: summary.expenses.manual,
      recurringExpenses: summary.expenses.recurring,
      fixedSalaries: summary.expenses.fixedSalaries,
      commissionsProjected: summary.expenses.commissionsProjected,
      netProfit: summary.netProfit,
    });
  } catch (error) {
    next(error);
  }
});
}
