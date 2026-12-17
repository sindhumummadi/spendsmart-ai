import React, { useMemo } from "react";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import { Download } from "lucide-react";
import "../../lib/chartSetup";
import { CATEGORY_COLORS } from "../../lib/chartSetup";
import {
  computeDashboardMetrics,
  downloadMonthlyReportCsv,
  formatINR,
  formatMonthLabel,
  getDailyBreakdown,
  getLastNMonthKeys,
  getWeeklyBreakdown,
} from "../../lib/financeAnalytics";
import {
  CategoryBudgetRecord,
  EXPENSE_CATEGORIES,
  ExpenseRecord,
  IncomeRecord,
  SavingsGoalRecord,
} from "../../types/finance";

interface ReportsAnalyticsProps {
  selectedMonth: string;
  monthlyLimit: number;
  incomes: IncomeRecord[];
  expenses: ExpenseRecord[];
  budgets: CategoryBudgetRecord[];
  goals: SavingsGoalRecord[];
}

export const ReportsAnalytics: React.FC<ReportsAnalyticsProps> = ({
  selectedMonth,
  monthlyLimit,
  incomes,
  expenses,
  budgets,
  goals,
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

  const dailyBreakdown = useMemo(
    () => getDailyBreakdown(expenses, selectedMonth),
    [expenses, selectedMonth]
  );

  const weeklyBreakdown = useMemo(
    () => getWeeklyBreakdown(expenses, selectedMonth),
    [expenses, selectedMonth]
  );

  const last6Months = useMemo(() => getLastNMonthKeys(6, selectedMonth), [selectedMonth]);

  const dailyStats = useMemo(() => {
    const activeDays = dailyBreakdown.filter((d) => d.total > 0);
    const peak = dailyBreakdown.reduce(
      (best, curr) => (curr.total > best.total ? curr : best),
      { dayLabel: "-", date: "", total: 0 }
    );
    const avgActiveDay =
      activeDays.length > 0
        ? Math.round(activeDays.reduce((s, d) => s + d.total, 0) / activeDays.length)
        : 0;
    return { activeDayCount: activeDays.length, peak, avgActiveDay };
  }, [dailyBreakdown]);

  const dailyChartData = useMemo(
    () => ({
      labels: dailyBreakdown.map((d) => d.dayLabel),
      datasets: [
        {
          label: "Daily Expenses (₹)",
          data: dailyBreakdown.map((d) => d.total),
          backgroundColor: "#0F172A",
          borderRadius: 4,
        },
      ],
    }),
    [dailyBreakdown]
  );

  const weeklyChartData = useMemo(
    () => ({
      labels: weeklyBreakdown.map((w) => w.label),
      datasets: [
        {
          label: "Weekly Expenses (₹)",
          data: weeklyBreakdown.map((w) => w.total),
          backgroundColor: "#7C3AED",
          borderRadius: 6,
        },
      ],
    }),
    [weeklyBreakdown]
  );

  const monthlyComparisonData = useMemo(() => {
    const incomeSeries = last6Months.map((m) =>
      incomes.filter((i) => i.date.startsWith(m)).reduce((acc, item) => acc + item.amount, 0)
    );
    const expenseSeries = last6Months.map((m) =>
      expenses.filter((e) => e.date.startsWith(m)).reduce((acc, item) => acc + item.amount, 0)
    );
    return {
      labels: last6Months.map(formatMonthLabel),
      datasets: [
        {
          label: "Income",
          data: incomeSeries,
          backgroundColor: "#0F172A",
          borderRadius: 6,
        },
        {
          label: "Expenses",
          data: expenseSeries,
          backgroundColor: "#7C3AED",
          borderRadius: 6,
        },
      ],
    };
  }, [last6Months, incomes, expenses]);

  const savingsTrendData = useMemo(() => {
    const savingsSeries = last6Months.map((m) => {
      const inc = incomes
        .filter((i) => i.date.startsWith(m))
        .reduce((acc, item) => acc + item.amount, 0);
      const exp = expenses
        .filter((e) => e.date.startsWith(m))
        .reduce((acc, item) => acc + item.amount, 0);
      return inc - exp;
    });
    return {
      labels: last6Months.map(formatMonthLabel),
      datasets: [
        {
          label: "Net Monthly Savings (₹)",
          data: savingsSeries,
          borderColor: "#10B981",
          backgroundColor: "rgba(16, 185, 129, 0.12)",
          fill: true,
          tension: 0.3,
          pointRadius: 4,
        },
      ],
    };
  }, [last6Months, incomes, expenses]);

  const categoryChartData = useMemo(() => {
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

  const categoryRows = useMemo(() => {
    return EXPENSE_CATEGORIES.map((cat) => {
      const curr = metrics.categoryTotals[cat] || 0;
      const prev = metrics.previousCategoryTotals[cat] || 0;
      const share =
        metrics.currentMonthExpense > 0
          ? Math.round((curr / metrics.currentMonthExpense) * 100)
          : 0;
      return { category: cat, curr, prev, share };
    }).sort((a, b) => b.curr - a.curr);
  }, [metrics]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-white border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-slate-900 text-lg">
            Financial Reports &amp; Analytics ({formatMonthLabel(selectedMonth)})
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Daily, weekly, and monthly spending reports, income vs. expense comparison, savings
            trajectory, and category breakdowns.
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadMonthlyReportCsv(selectedMonth, incomes, expenses)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Download Monthly CSV</span>
        </button>
      </div>

      {/* Daily Spending Report */}
      <div className="rounded-2xl bg-white border border-slate-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="font-display font-bold text-slate-900 text-base">
              Daily Spending Report ({formatMonthLabel(selectedMonth)})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Day-by-day expense totals across the selected month
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span>
              Active spend days:{" "}
              <strong className="font-mono tabular-nums text-slate-900">
                {dailyStats.activeDayCount}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Avg active day:{" "}
              <strong className="font-mono tabular-nums text-slate-900">
                {formatINR(dailyStats.avgActiveDay)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Peak day:{" "}
              <strong className="font-mono tabular-nums text-slate-900">
                {dailyStats.peak.total > 0
                  ? `${dailyStats.peak.date} (${formatINR(dailyStats.peak.total)})`
                  : "None"}
              </strong>
            </span>
          </div>
        </div>
        <div className="h-56">
          <Bar
            data={dailyChartData}
            options={{
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { display: false } },
              scales: {
                y: { beginAtZero: true, grid: { color: "rgba(148, 163, 184, 0.15)" } },
                x: { grid: { display: false } },
              },
            }}
          />
        </div>
      </div>

      {/* Weekly + Income vs Expense */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-6">
          <h3 className="font-display font-bold text-slate-900 text-base mb-1">
            Weekly Spending Report
          </h3>
          <p className="text-xs text-slate-500 mb-5">
            Week-by-week outflow in {formatMonthLabel(selectedMonth)}
          </p>
          <div className="h-64">
            <Bar
              data={weeklyChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                  y: { beginAtZero: true, grid: { color: "rgba(148, 163, 184, 0.15)" } },
                  x: { grid: { display: false } },
                },
              }}
            />
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6">
          <h3 className="font-display font-bold text-slate-900 text-base mb-1">
            Income vs. Expense Comparison
          </h3>
          <p className="text-xs text-slate-500 mb-5">Last 6 months side-by-side comparison</p>
          <div className="h-64">
            <Bar
              data={monthlyComparisonData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: "top", align: "end" } },
                scales: {
                  y: { beginAtZero: true, grid: { color: "rgba(148, 163, 184, 0.15)" } },
                  x: { grid: { display: false } },
                },
              }}
            />
          </div>
        </div>
      </div>

      {/* Savings Trend + Category Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6">
          <h3 className="font-display font-bold text-slate-900 text-base mb-1">
            Monthly Savings Trend
          </h3>
          <p className="text-xs text-slate-500 mb-5">
            Net retained cash flow (Income minus Expenses)
          </p>
          <div className="h-64">
            <Line
              data={savingsTrendData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                  y: { grid: { color: "rgba(148, 163, 184, 0.15)" } },
                  x: { grid: { display: false } },
                },
              }}
            />
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-6 flex flex-col">
          <h3 className="font-display font-bold text-slate-900 text-base mb-1">
            Category-wise Distribution
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Share of {formatMonthLabel(selectedMonth)} expenses
          </p>
          <div className="flex-1 min-h-[220px] flex items-center justify-center">
            {categoryChartData.labels.length > 0 ? (
              <div className="w-full h-56">
                <Doughnut
                  data={categoryChartData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: "60%",
                    plugins: { legend: { position: "right" } },
                  }}
                />
              </div>
            ) : (
              <p className="text-sm text-slate-500">No expenses logged in this month.</p>
            )}
          </div>
        </div>
      </div>

      {/* Category Table */}
      <div className="rounded-2xl bg-white border border-slate-200 p-6">
        <h3 className="font-display font-bold text-slate-900 text-base mb-4">
          Category-wise Expense Analysis
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-2.5 pr-4">Category</th>
                <th className="py-2.5 px-3 text-right">Current Month</th>
                <th className="py-2.5 px-3 text-right">Previous Month</th>
                <th className="py-2.5 pl-3 text-right">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {categoryRows.map((row) => (
                <tr key={row.category} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4 font-medium text-slate-900">{row.category}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatINR(row.curr)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                    {formatINR(row.prev)}
                  </td>
                  <td className="py-3 pl-3 text-right font-mono tabular-nums text-slate-700">
                    {row.share}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
