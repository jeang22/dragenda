import { apiCall, type ApiCallOptions } from '@/utils/api';

export type FinanceSummary = {
  month: number;
  year: number;
  revenue: { gross: number; count: number; byProfessional: Record<string, number> };
  income: { manual: number; recurring?: number; total: number };
  expenses: {
    manual: number;
    recurring: number;
    fixedSalaries: number;
    commissionsProjected: number;
    total: number;
  };
  netProfit: number;
};

export type LedgerEntry = {
  id: string;
  date: string;
  type: 'income' | 'expense';
  amount: number;
  description: string;
  category?: string | null;
  createdAt: string;
  createdByUserId?: string | null;
};

export type LedgerRecurrenceInput = {
  mode: 'single' | 'monthly' | 'installments';
  count?: number;
  amountMode?: 'per' | 'total';
};

export type AccountItem = {
  id: string;
  name: string;
  amount: number;
  category?: string | null;
  active: boolean;
  dayOfMonth?: number | null;
  createdAt: string;
  updatedAt: string;
};

type ApiRuntimeOptions = Pick<ApiCallOptions, 'timeout' | 'retry' | 'maxRetries' | 'signal'>;

export async function getFinanceSummary(params: { month: number; year: number }, options?: ApiRuntimeOptions) {
  return apiCall<{ ok: boolean } & FinanceSummary>({
    endpoint: `/agenda/finance/summary?month=${encodeURIComponent(String(params.month))}&year=${encodeURIComponent(String(params.year))}`,
    method: 'GET',
    retry: true,
    ...(options || {}),
  });
}

export async function getFinanceMonthly(params: { year: number }, options?: ApiRuntimeOptions) {
  return apiCall<{ ok: boolean; year: number; items: Array<any> }>({
    endpoint: `/agenda/finance/monthly?year=${encodeURIComponent(String(params.year))}`,
    method: 'GET',
    retry: true,
    ...(options || {}),
  });
}

export async function listLedger(
  params: { month: number; year: number; type?: 'income' | 'expense' | 'all'; limit?: number; offset?: number },
  options?: ApiRuntimeOptions,
) {
  const type = params.type && params.type !== 'all' ? params.type : '';
  const limit = params.limit ?? 50;
  const offset = params.offset ?? 0;
  const q = new URLSearchParams({
    month: String(params.month),
    year: String(params.year),
    limit: String(limit),
    offset: String(offset),
  });
  if (type) q.set('type', type);

  return apiCall<{ ok: boolean; total: number; items: LedgerEntry[]; limit: number; offset: number }>({
    endpoint: `/agenda/finance/ledger?${q.toString()}`,
    method: 'GET',
    retry: true,
    ...(options || {}),
  });
}

export async function createLedgerEntry(input: {
  date: string;
  type: 'income' | 'expense';
  amount: number;
  description: string;
  category?: string;
  recurrence?: LedgerRecurrenceInput;
}) {
  return apiCall<{ ok: boolean; entry: LedgerEntry; entries?: LedgerEntry[]; count?: number }>({
    endpoint: '/agenda/finance/ledger',
    method: 'POST',
    data: input,
    retry: true,
  });
}

export async function deleteLedgerEntry(id: string) {
  return apiCall<{ ok: boolean }>({
    endpoint: `/agenda/finance/ledger/${encodeURIComponent(id)}`,
    method: 'DELETE',
    retry: true,
  });
}

export async function listAccounts() {
  return apiCall<{ ok: boolean; total: number; items: AccountItem[] }>({
    endpoint: '/agenda/finance/accounts',
    method: 'GET',
    retry: true,
  });
}

export async function createAccount(input: { name: string; amount: number; category?: string; active?: boolean; dayOfMonth?: number }) {
  return apiCall<{ ok: boolean; account: AccountItem }>({
    endpoint: '/agenda/finance/accounts',
    method: 'POST',
    data: input,
    retry: true,
  });
}

export async function updateAccount(id: string, input: Partial<{ name: string; amount: number; category?: string; active: boolean; dayOfMonth?: number }>) {
  return apiCall<{ ok: boolean; account: AccountItem }>({
    endpoint: `/agenda/finance/accounts/${encodeURIComponent(id)}`,
    method: 'PUT',
    data: input,
    retry: true,
  });
}

export async function deleteAccount(id: string) {
  return apiCall<{ ok: boolean }>({
    endpoint: `/agenda/finance/accounts/${encodeURIComponent(id)}`,
    method: 'DELETE',
    retry: true,
  });
}

export async function listIncomeAccounts() {
  return apiCall<{ ok: boolean; total: number; items: AccountItem[] }>({
    endpoint: '/agenda/finance/income-accounts',
    method: 'GET',
    retry: true,
  });
}

export async function createIncomeAccount(input: {
  name: string;
  amount: number;
  category?: string;
  active?: boolean;
  dayOfMonth?: number;
}) {
  return apiCall<{ ok: boolean; account: AccountItem }>({
    endpoint: '/agenda/finance/income-accounts',
    method: 'POST',
    data: input,
    retry: true,
  });
}

export async function updateIncomeAccount(
  id: string,
  input: Partial<{ name: string; amount: number; category?: string; active: boolean; dayOfMonth?: number }>,
) {
  return apiCall<{ ok: boolean; account: AccountItem }>({
    endpoint: `/agenda/finance/income-accounts/${encodeURIComponent(id)}`,
    method: 'PUT',
    data: input,
    retry: true,
  });
}

export async function deleteIncomeAccount(id: string) {
  return apiCall<{ ok: boolean }>({
    endpoint: `/agenda/finance/income-accounts/${encodeURIComponent(id)}`,
    method: 'DELETE',
    retry: true,
  });
}

export async function getFinanceDre(params: { month: number; year: number }) {
  return apiCall<{ ok: boolean } & {
    month: number;
    year: number;
    revenueGross: number;
    incomeManual: number;
    expensesManual: number;
    recurringExpenses: number;
    fixedSalaries: number;
    commissionsProjected: number;
    netProfit: number;
  }>({
    endpoint: `/agenda/finance/dre?month=${encodeURIComponent(String(params.month))}&year=${encodeURIComponent(String(params.year))}`,
    method: 'GET',
    retry: true,
  });
}
