import React, { useMemo } from "react";
import { Bar, Doughnut } from "react-chartjs-2";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import "../../lib/chartSetup";
import { CATEGORY_COLORS } from "../../lib/chartSetup";
import {
  computeDashboardMetrics,
  formatINR,
  formatMonthLabel,
  getLastNMonthKeys,
} from "../../lib/financeAnalytics";
import {
  ActiveWorkspaceTab,
  CategoryBudgetRecord,
  EXPENSE_CATEGORIES,
  ExpenseRecord,
  IncomeRecord,
  SavingsGoalRecord,
} from "../../types/finance";

interface DashboardOverviewProps {
  selectedMonth: string;
  monthlyLimit: number;
  incomes: IncomeRecord[];
  expenses: ExpenseRecord[];
  budgets: CategoryBudgetRecord[];
  goals: SavingsGoalRecord[];
  dataLoading: boolean;
  onNavigate: (tab: ActiveWorkspaceTab) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  selectedMonth,
  monthlyLimit,
  incomes,
  expenses,
  budgets,
  goals,
  dataLoading,
  onNavigate,
}) => {

  const metrics = useMemo(
    () =>
      computeDashboardMetrics(
        incomes,
        expenses,
        budgets,
        goals,
        monthlyLimit,
        selectedMonth
      ),
    [incomes, expenses, budgets, goals, monthlyLimit, selectedMonth]
  );

  const last6Months = useMemo(() => getLastNMonthKeys(6, selectedMonth), [selectedMonth]);

  const monthlyBarData = useMemo(() => {
    const expenseSeries = last6Months.map((m) =>
      expenses.filter((e) => e.date.startsWith(m)).reduce((acc, item) => acc + item.amount, 0)
    );
    const incomeSeries = last6Months.map((m) =>
      incomes.filter((i) => i.date.startsWith(m)).reduce((acc, item) => acc + item.amount, 0)
    );
    return {
      labels: last6Months.map(formatMonthLabel),
      datasets: [
        {
          label: "Income",
          data: incomeSeries,
          backgroundColor: "#0F172A",
          borderRadius: 6,
          barPercentage: 0.72,
        },
        {
          label: "Expenses",
          data: expenseSeries,
          backgroundColor: "#7C3AED",
          borderRadius: 6,
          barPercentage: 0.72,
        },
      ],
    };
  }, [last6Months, expenses, incomes]);

  const categoryDoughnutData = useMemo(() => {
    const activeCats = EXPENSE_CATEGORIES.filter((cat) => (metrics.categoryTotals[cat] || 0) > 0);
    return {
      labels: activeCats,
      datasets: [
        {
          data: activeCats.map((cat) => metrics.categoryTotals[cat]),
          backgroundColor: activeCats.map((cat) => CATEGORY_COLORS[cat]),
          borderWidth: 2,
          borderColor: "#FFFFFF",
        },
      ],
    };
  }, [metrics.categoryTotals]);

  const recentTransactions = useMemo(() => {
    const combined = [
      ...incomes.map((i) => ({
        id: `inc-${i.id}`,
        kind: "income" as const,
        title: i.source,
        meta: "Income",
        date: i.date,
        amount: i.amount,
      })),
      ...expenses.map((e) => ({
        id: `exp-${e.id}`,
        kind: "expense" as const,
        title: e.name,
        meta: `${e.category} · ${e.paymentMethod}`,
        date: e.date,
        amount: e.amount,
      })),
    ];
    return combined.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
  }, [incomes, expenses]);

  if (dataLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-slate-200/70" />
          ))}
        </div>
        <div className="h-80 rounded-2xl bg-slate-200/70" />
      </div>
    );
  }

  const isEmpty = incomes.length === 0 && expenses.length === 0;

  return (
    <div className="space-y-6">
      {isEmpty && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-slate-900 text-lg">
              Your financial ledger is ready
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Add your first real income or expense transaction. Every dashboard figure, chart,
              budget guardrail, and AI insight updates automatically from your saved records.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate("income")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Income</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("expenses")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Expense</span>
            </button>
          </div>
        </div>
      )}

      {/* 5 Core KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <p className="text-xs font-medium text-slate-500">Total Income</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(metrics.totalIncomeAll)}
          </p>
          <p className="mt-1 text-xs text-emerald-700 font-medium">
            {formatINR(metrics.currentMonthIncome)} in {formatMonthLabel(selectedMonth)}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <p className="text-xs font-medium text-slate-500">Total Expenses</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(metrics.totalExpenseAll)}
          </p>
          <p className="mt-1 text-xs text-slate-600 font-medium">
            {formatINR(metrics.currentMonthExpense)} in {formatMonthLabel(selectedMonth)}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <p className="text-xs font-medium text-slate-500">Available Balance</p>
          <p
            className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
              metrics.remainingBalance >= 0 ? "text-slate-900" : "text-rose-700"
            }`}
          >
            {formatINR(metrics.remainingBalance)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Total Income − Total Expenses</p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <p className="text-xs font-medium text-slate-500">Monthly Savings</p>
          <p
            className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
              metrics.monthlySavings >= 0 ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {formatINR(metrics.monthlySavings)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{formatMonthLabel(selectedMonth)} net</p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Budget Utilization</p>
            {monthlyLimit > 0 ? (
              <span
                className={`text-xs font-semibold ${
                  metrics.budgetUtilizationPct > 100
                    ? "text-rose-700"
                    : metrics.budgetUtilizationPct >= 80
                    ? "text-amber-700"
                    : "text-emerald-700"
                }`}
              >
                {metrics.budgetUtilizationPct > 100
                  ? "Exceeded"
                  : metrics.budgetUtilizationPct >= 80
                  ? "80% Alert"
                  : "On Track"}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate("budgets")}
                className="text-xs font-semibold text-violet-700 hover:text-violet-900"
              >
                Set Budget →
              </button>
            )}
          </div>
          {monthlyLimit > 0 ? (
            <>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {metrics.budgetUtilizationPct}%
              </p>
              <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    metrics.budgetUtilizationPct > 100
                      ? "bg-rose-600"
                      : metrics.budgetUtilizationPct >= 80
                      ? "bg-amber-500"
                      : "bg-violet-600"
                  }`}
                  style={{ width: `${Math.min(100, metrics.budgetUtilizationPct)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-500">
                {metrics.remainingMonthlyBudget >= 0
                  ? `${formatINR(metrics.remainingMonthlyBudget)} remaining`
                  : `Over by ${formatINR(Math.abs(metrics.remainingMonthlyBudget))}`}
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-400">
                Not Set
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Configure a monthly cap in Budgets
              </p>
            </>
          )}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display font-bold text-slate-900 text-base">
                Monthly Income vs. Expenses
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">6-month cash flow trajectory</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("reports")}
              className="text-xs font-semibold text-violet-700 hover:text-violet-900 whitespace-nowrap"
            >
              Full Reports →
            </button>
          </div>
          <div className="h-68">
            <Bar
              data={monthlyBarData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { position: "top", align: "end" },
                },
                scales: {
                  y: {
                    beginAtZero: true,
                    grid: { color: "rgba(148, 163, 184, 0.15)" },
                  },
                  x: {
                    grid: { display: false },
                  },
                },
              }}
            />
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-6 flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display font-bold text-slate-900 text-base">
                Category-wise Spending
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {formatMonthLabel(selectedMonth)} distribution
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums font-semibold text-slate-700">
              {formatINR(metrics.currentMonthExpense)}
            </span>
          </div>
          <div className="flex-1 min-h-[240px] flex items-center justify-center">
            {categoryDoughnutData.labels.length > 0 ? (
              <div className="w-full h-60">
                <Doughnut
                  data={categoryDoughnutData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: "62%",
                    plugins: {
                      legend: { position: "right" },
                    },
                  }}
                />
              </div>
            ) : (
              <p className="text-sm text-slate-500 text-center">
                No expenses recorded for {formatMonthLabel(selectedMonth)} yet.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Spending Prediction + Smart Insights + Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-6">
          {/* Spending Prediction */}
          <div className="rounded-2xl bg-gradient-to-br from-[#0B1120] to-[#17203A] text-white p-6">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-violet-300">
                Next Month Spending Forecast
              </span>
              <TrendingUp className="w-4 h-4 text-violet-300" />
            </div>
            <p className="text-3xl font-bold font-mono tabular-nums">
              {formatINR(metrics.predictedNextMonthSpend)}
            </p>
            <p className="text-xs text-slate-300 mt-2 leading-relaxed">
              Estimated from your historical monthly average and current-month daily burn rate.
            </p>
            <button
              type="button"
              onClick={() => onNavigate("ai")}
              className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-violet-300 hover:text-white transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask SpendSmart AI how to lower this →</span>
            </button>
          </div>

          {/* Smart Expense Insights */}
          <div className="rounded-2xl bg-white border border-slate-200 p-6">
            <h3 className="font-display font-bold text-slate-900 text-base mb-4">
              Smart Expense Insights
            </h3>
            {metrics.insights.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {metrics.insights.map((insight, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">{insight.title}</p>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          insight.tone === "caution"
                            ? "text-amber-700"
                            : insight.tone === "positive"
                            ? "text-emerald-700"
                            : "text-slate-500"
                        }`}
                      >
                        {insight.tone === "caution"
                          ? "Attention"
                          : insight.tone === "positive"
                          ? "Healthy"
                          : "Pattern"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {insight.detail}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                Log at least 2–3 transactions this month to surface spending habit insights.
              </p>
            )}
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display font-bold text-slate-900 text-base">
                Recent Transactions
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">Latest income and expense activity</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate("income")}
                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
              >
                + Income
              </button>
              <button
                type="button"
                onClick={() => onNavigate("expenses")}
                className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white whitespace-nowrap"
              >
                + Expense
              </button>
            </div>
          </div>

          {recentTransactions.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        tx.kind === "income"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-violet-50 text-violet-700"
                      }`}
                    >
                      {tx.kind === "income" ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{tx.title}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {tx.meta} · {tx.date}
                      </p>
                    </div>
                  </div>
                  <p
                    className={`text-sm font-mono tabular-nums font-semibold shrink-0 ${
                      tx.kind === "income" ? "text-emerald-700" : "text-slate-900"
                    }`}
                  >
                    {tx.kind === "income" ? "+" : "-"}
                    {formatINR(tx.amount)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-slate-500">
              No recent transactions yet. Add an income or expense entry to get started.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
