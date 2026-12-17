import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Plus, ShieldAlert, Trash2, X } from "lucide-react";
import {
  formatINR,
  formatMonthLabel,
  getCategoryControlTip,
} from "../../lib/financeAnalytics";
import {
  CategoryBudgetRecord,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  ExpenseRecord,
} from "../../types/finance";

interface BudgetManagerProps {
  selectedMonth: string;
  monthlyLimit: number;
  expenses: ExpenseRecord[];
  budgets: CategoryBudgetRecord[];
  onUpdateMonthlyLimit: (limit: number) => Promise<void>;
  onSaveCategoryBudget: (payload: {
    category: ExpenseCategory;
    month: string;
    limitAmount: number;
  }) => Promise<void>;
  onDeleteCategoryBudget: (id: string) => Promise<void>;
}

export const BudgetManager: React.FC<BudgetManagerProps> = ({
  selectedMonth,
  monthlyLimit,
  expenses,
  budgets,
  onUpdateMonthlyLimit,
  onSaveCategoryBudget,
  onDeleteCategoryBudget,
}) => {
  const [globalLimitInput, setGlobalLimitInput] = useState(
    monthlyLimit > 0 ? String(monthlyLimit) : ""
  );
  const [savingGlobal, setSavingGlobal] = useState(false);

  const [category, setCategory] = useState<ExpenseCategory>("Food");
  const [categoryLimitInput, setCategoryLimitInput] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setGlobalLimitInput(monthlyLimit > 0 ? String(monthlyLimit) : "");
  }, [monthlyLimit]);

  const monthExpenses = useMemo(
    () => expenses.filter((e) => e.date.startsWith(selectedMonth)),
    [expenses, selectedMonth]
  );

  const totalSpent = useMemo(
    () => monthExpenses.reduce((acc, e) => acc + e.amount, 0),
    [monthExpenses]
  );

  const categorySpendMap = useMemo(() => {
    const map: Record<string, number> = {};
    monthExpenses.forEach((e) => {
      map[e.category] = (map[e.category] || 0) + e.amount;
    });
    return map;
  }, [monthExpenses]);

  const monthBudgets = useMemo(
    () => budgets.filter((b) => b.month === selectedMonth),
    [budgets, selectedMonth]
  );

  const globalPct = monthlyLimit > 0 ? Math.round((totalSpent / monthlyLimit) * 100) : 0;
  const remainingGlobalBudget = monthlyLimit - totalSpent;

  const handleSaveGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(globalLimitInput);
    if (!Number.isFinite(num) || num < 0) {
      setErrorMsg("Monthly spending limit must be zero or positive.");
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setSavingGlobal(true);
    try {
      await onUpdateMonthlyLimit(num);
      setSuccessMsg(`Monthly spending budget updated to ${formatINR(num)}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save monthly budget.");
    } finally {
      setSavingGlobal(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(categoryLimitInput);
    if (!Number.isFinite(num) || num <= 0) {
      setErrorMsg("Category budget limit must be greater than zero.");
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setSavingCategory(true);
    try {
      await onSaveCategoryBudget({
        category,
        month: selectedMonth,
        limitAmount: num,
      });
      setCategoryLimitInput("");
      setSuccessMsg(`${category} budget set to ${formatINR(num)} for ${formatMonthLabel(selectedMonth)}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save category budget.");
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (id: string, catName: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await onDeleteCategoryBudget(id);
      setSuccessMsg(`${catName} budget removed.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to remove category budget.");
    }
  };

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            aria-label="Dismiss success message"
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Overall Monthly Spending Limit */}
      <div className="rounded-2xl bg-white border border-slate-200 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex-1">
            <div className="flex items-center gap-3">
              <h2 className="font-display font-bold text-slate-900 text-lg">
                Monthly Spending Limit ({formatMonthLabel(selectedMonth)})
              </h2>
              {monthlyLimit > 0 && (
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold ${
                    globalPct > 100
                      ? "text-rose-700"
                      : globalPct >= 80
                      ? "text-amber-700"
                      : "text-emerald-700"
                  }`}
                >
                  {globalPct > 100 ? (
                    <>
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Budget Exceeded ({globalPct}%)</span>
                    </>
                  ) : globalPct >= 80 ? (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>80% Warning ({globalPct}%)</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>On Track ({globalPct}%)</span>
                    </>
                  )}
                </span>
              )}
            </div>
            <p className="text-sm text-slate-600 mt-1">
              Spent{" "}
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatINR(totalSpent)}
              </span>{" "}
              of{" "}
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatINR(monthlyLimit)}
              </span>
              {monthlyLimit > 0 && (
                <>
                  {" "}
                  ·{" "}
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      remainingGlobalBudget >= 0 ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {remainingGlobalBudget >= 0
                      ? `${formatINR(remainingGlobalBudget)} remaining budget`
                      : `Exceeded by ${formatINR(Math.abs(remainingGlobalBudget))}`}
                  </span>
                </>
              )}
            </p>
            <div className="mt-3 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  globalPct > 100
                    ? "bg-rose-600"
                    : globalPct >= 80
                    ? "bg-amber-500"
                    : "bg-violet-600"
                }`}
                style={{ width: `${Math.min(100, globalPct)}%` }}
              />
            </div>
            {globalPct >= 80 && (
              <p className="text-xs text-slate-600 mt-2.5">
                {globalPct > 100
                  ? `You are ${formatINR(totalSpent - monthlyLimit)} over your monthly limit. Pause non-essential Shopping and Food delivery for the rest of the month.`
                  : `You have reached ${globalPct}% of your monthly ceiling. Keep daily discretionary outflow under ${formatINR(Math.max(100, (monthlyLimit - totalSpent) / 7))} per day.`}
              </p>
            )}
          </div>

          <form onSubmit={handleSaveGlobal} className="flex items-end gap-2.5 shrink-0">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Update Limit (₹)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={globalLimitInput}
                onChange={(e) => setGlobalLimitInput(e.target.value)}
                className="w-40 px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-violet-600"
              />
            </div>
            <button
              type="submit"
              disabled={savingGlobal}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              {savingGlobal ? "Saving..." : "Save Limit"}
            </button>
          </form>
        </div>
      </div>

      {/* Category Budgets Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 rounded-2xl bg-white border border-slate-200 p-6 h-fit">
          <h3 className="font-display font-bold text-slate-900 text-base mb-1">
            Set Category Budget
          </h3>
          <p className="text-xs text-slate-500 mb-5">
            Assign or update a spending cap for {formatMonthLabel(selectedMonth)}.
          </p>

          <form onSubmit={handleSaveCategory} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:border-violet-600"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Monthly Cap (₹)
              </label>
              <input
                type="number"
                min="1"
                step="50"
                value={categoryLimitInput}
                onChange={(e) => setCategoryLimitInput(e.target.value)}
                placeholder="4000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-violet-600"
                required
              />
            </div>

            <button
              type="submit"
              disabled={savingCategory}
              className="w-full py-2.5 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{savingCategory ? "Saving..." : "Save Category Budget"}</span>
            </button>
          </form>
        </div>

        <div className="lg:col-span-8 rounded-2xl bg-white border border-slate-200 p-6">
          <h3 className="font-display font-bold text-slate-900 text-base mb-5">
            Category Budget Progress
          </h3>

          {monthBudgets.length > 0 ? (
            <div className="space-y-5">
              {monthBudgets.map((b) => {
                const spent = categorySpendMap[b.category] || 0;
                const pct = b.limitAmount > 0 ? Math.round((spent / b.limitAmount) * 100) : 0;
                const isExceeded = spent > b.limitAmount;
                const isWarning = !isExceeded && pct >= 80;
                const tip = getCategoryControlTip(b.category, spent, b.limitAmount);

                return (
                  <div
                    key={b.id}
                    className="pb-5 border-b border-slate-100 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-slate-900 text-sm">{b.category}</span>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold ${
                            isExceeded
                              ? "text-rose-700"
                              : isWarning
                              ? "text-amber-700"
                              : "text-emerald-700"
                          }`}
                        >
                          {isExceeded
                            ? "Exceeded"
                            : isWarning
                            ? "80% Warning"
                            : "Healthy"}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono tabular-nums text-slate-700">
                          {formatINR(spent)} / {formatINR(b.limitAmount)} ({pct}%) ·{" "}
                          <span
                            className={
                              isExceeded ? "text-rose-700 font-semibold" : "text-slate-600"
                            }
                          >
                            {isExceeded
                              ? `Over ${formatINR(spent - b.limitAmount)}`
                              : `${formatINR(b.limitAmount - spent)} left`}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(b.id, b.category)}
                          aria-label={`Remove ${b.category} budget`}
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isExceeded
                            ? "bg-rose-600"
                            : isWarning
                            ? "bg-amber-500"
                            : "bg-violet-600"
                        }`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>

                    <p className="text-xs text-slate-600 mt-2">{tip}</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-slate-500">
              No category budgets configured for {formatMonthLabel(selectedMonth)}. Add one on the
              left to enable 80% warning alerts.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
