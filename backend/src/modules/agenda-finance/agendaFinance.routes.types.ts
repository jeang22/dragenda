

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
export type LedgerRecurrence = {
  mode: 'single' | 'monthly' | 'installments';
  count?: number;
  amountMode?: 'per' | 'total';
};
export type ProductCommissionConfig = {
  mode: 'percent' | 'fixed';
  percent: number;
  fixedValue: number;
};
