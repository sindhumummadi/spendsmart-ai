export const EXPENSE_CATEGORIES = [
  "Food",
  "Transportation",
  "Education",
  "Shopping",
  "Entertainment",
  "Healthcare",
  "Bills",
  "Others",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const PAYMENT_METHODS = [
  "UPI",
  "Debit Card",
  "Credit Card",
  "Cash",
  "Net Banking",
  "Wallet",
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

// Synchronized verbatim with firebase-blueprint.json constraints
export const SCHEMA_CONSTRAINTS = {
  MAX_ID_LENGTH: 128,
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  MAX_NAME_LENGTH: 80,
  MAX_EMAIL_LENGTH: 120,
  MAX_NOTES_LENGTH: 300,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  MONTH_PATTERN: /^\d{4}-\d{2}$/,
  MAX_AMOUNT: 100000000,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  monthlyLimit: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IncomeRecord {
  id: string;
  userId: string;
  source: string;
  amount: number;
  date: string; // YYYY-MM-DD
  description: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExpenseRecord {
  id: string;
  userId: string;
  name: string;
  amount: number;
  category: ExpenseCategory;
  paymentMethod: PaymentMethod;
  date: string; // YYYY-MM-DD
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CategoryBudgetRecord {
  id: string;
  userId: string;
  category: ExpenseCategory;
  month: string; // YYYY-MM
  limitAmount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavingsGoalRecord {
  id: string;
  userId: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string; // YYYY-MM-DD
  status: "active" | "completed";
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppNotification {
  id: string;
  type: "warning" | "danger" | "info" | "goal";
  title: string;
  message: string;
  timestampLabel: string;
}

export interface FinancialSnapshot {
  currentMonth: string;
  previousMonth: string;
  monthlyLimit: number;
  totalIncomeAllTime: number;
  totalExpensesAllTime: number;
  currentIncome: number;
  currentExpenses: number;
  previousExpenses: number;
  remainingBalance: number;
  monthlySavings: number;
  categoryTotals: Record<string, number>;
  previousCategoryTotals: Record<string, number>;
  categoryBudgets: Array<{ category: string; limitAmount: number; spent: number }>;
  topExpenses: Array<{ name: string; amount: number; category: string; date: string }>;
  averageTransaction: number;
  unusualExpenses: Array<{ name: string; amount: number; category: string; date: string }>;
  savingsGoals: Array<{
    title: string;
    targetAmount: number;
    currentAmount: number;
    targetDate: string;
    status: string;
  }>;
  predictedNextMonthSpend: number;
}

export type ActiveWorkspaceTab =
  | "dashboard"
  | "income"
  | "expenses"
  | "budgets"
  | "ai"
  | "reports"
  | "goals"
  | "notifications";
