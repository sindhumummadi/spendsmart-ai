import React, { useMemo, useState } from "react";
import { CheckCircle2, Pencil, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { formatINR, getTodayDateString } from "../../lib/financeAnalytics";
import {
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  ExpenseRecord,
  PAYMENT_METHODS,
  PaymentMethod,
  SCHEMA_CONSTRAINTS,
} from "../../types/finance";

interface ExpenseManagerProps {
  expenses: ExpenseRecord[];
  onAddExpense: (payload: {
    name: string;
    amount: number;
    category: ExpenseCategory;
    paymentMethod: PaymentMethod;
    date: string;
    notes: string;
  }) => Promise<void>;
  onUpdateExpense: (
    id: string,
    payload: {
      name: string;
      amount: number;
      category: ExpenseCategory;
      paymentMethod: PaymentMethod;
      date: string;
      notes: string;
    }
  ) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
}

export const ExpenseManager: React.FC<ExpenseManagerProps> = ({
  expenses,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
}) => {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("Food");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("UPI");
  const [date, setDate] = useState(getTodayDateString());
  const [notes, setNotes] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCategory, setFilterCategory] = useState<string>("All");
  const [filterFromDate, setFilterFromDate] = useState("");
  const [filterToDate, setFilterToDate] = useState("");
  const [filterMinAmount, setFilterMinAmount] = useState("");
  const [filterMaxAmount, setFilterMaxAmount] = useState("");

  const filteredExpenses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const minAmt = filterMinAmount ? Number(filterMinAmount) : null;
    const maxAmt = filterMaxAmount ? Number(filterMaxAmount) : null;

    return expenses.filter((exp) => {
      if (filterCategory !== "All" && exp.category !== filterCategory) return false;
      if (filterFromDate && exp.date < filterFromDate) return false;
      if (filterToDate && exp.date > filterToDate) return false;
      if (minAmt !== null && Number.isFinite(minAmt) && exp.amount < minAmt) return false;
      if (maxAmt !== null && Number.isFinite(maxAmt) && exp.amount > maxAmt) return false;
      if (
        q &&
        !exp.name.toLowerCase().includes(q) &&
        !exp.notes.toLowerCase().includes(q) &&
        !exp.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    expenses,
    searchTerm,
    filterCategory,
    filterFromDate,
    filterToDate,
    filterMinAmount,
    filterMaxAmount,
  ]);

  const totalFiltered = useMemo(
    () => filteredExpenses.reduce((acc, e) => acc + e.amount, 0),
    [filteredExpenses]
  );

  const resetForm = () => {
    setName("");
    setAmount("");
    setCategory("Food");
    setPaymentMethod("UPI");
    setDate(getTodayDateString());
    setNotes("");
    setEditingId(null);
    setFormError(null);
  };

  const resetFilters = () => {
    setSearchTerm("");
    setFilterCategory("All");
    setFilterFromDate("");
    setFilterToDate("");
    setFilterMinAmount("");
    setFilterMaxAmount("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);
    const num = Number(amount);
    if (!name.trim()) {
      setFormError("Please enter an expense title.");
      return;
    }
    if (!Number.isFinite(num) || num <= 0) {
      setFormError("Please enter a valid positive amount.");
      return;
    }
    if (!SCHEMA_CONSTRAINTS.DATE_PATTERN.test(date)) {
      setFormError("Please select a valid date.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        amount: num,
        category,
        paymentMethod,
        date,
        notes: notes.trim(),
      };
      if (editingId) {
        await onUpdateExpense(editingId, payload);
        setSuccessMsg(`Expense "${payload.name}" updated.`);
      } else {
        await onAddExpense(payload);
        setSuccessMsg(`Expense "${payload.name}" (${formatINR(num)}) saved.`);
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save expense.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (item: ExpenseRecord) => {
    setFormError(null);
    setSuccessMsg(null);
    setDeletingId(item.id);
    try {
      await onDeleteExpense(item.id);
      if (editingId === item.id) {
        resetForm();
      }
      setSuccessMsg(`Expense "${item.name}" deleted.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to delete expense.");
    } finally {
      setDeletingId(null);
    }
  };

  const startEdit = (item: ExpenseRecord) => {
    setEditingId(item.id);
    setName(item.name);
    setAmount(String(item.amount));
    setCategory(item.category);
    setPaymentMethod(item.paymentMethod);
    setDate(item.date);
    setNotes(item.notes);
    setFormError(null);
    setSuccessMsg(null);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Add / Edit Expense Form */}
      <div className="lg:col-span-4 rounded-2xl bg-white border border-slate-200 p-6 h-fit">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-bold text-slate-900 text-base">
            {editingId ? "Edit Expense" : "Log Daily Expense"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
          )}
        </div>

        {formError && (
          <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-800">
            {formError}
          </div>
        )}

        {successMsg && (
          <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center justify-between gap-2">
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Expense Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH}
              placeholder="e.g., Campus Canteen Lunch, Metro Pass"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-violet-600"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Amount (₹)
              </label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="250"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-violet-600"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-violet-600"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:border-violet-600"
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
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:border-violet-600"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Description / Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={SCHEMA_CONSTRAINTS.MAX_NOTES_LENGTH}
              placeholder="Expense description or split details"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-violet-600 resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? "Saving..." : editingId ? "Update Expense" : "Add Expense"}</span>
          </button>
        </form>
      </div>

      {/* Filter & Ledger */}
      <div className="lg:col-span-8 rounded-2xl bg-white border border-slate-200 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-slate-900 text-base">Expense Ledger</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {filteredExpenses.length} of {expenses.length} expenses · Total{" "}
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatINR(totalFiltered)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 self-start sm:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Filters</span>
          </button>
        </div>

        {/* Multi-Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pb-4 border-b border-slate-100">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search name or notes..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-violet-600"
            />
          </div>

          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            aria-label="Filter by category"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 bg-white focus:outline-none focus:border-violet-600"
          >
            <option value="All">All Categories</option>
            {EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="0"
              value={filterMinAmount}
              onChange={(e) => setFilterMinAmount(e.target.value)}
              placeholder="Min ₹"
              aria-label="Minimum amount"
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-mono tabular-nums text-slate-900 focus:outline-none focus:border-violet-600"
            />
            <input
              type="number"
              min="0"
              value={filterMaxAmount}
              onChange={(e) => setFilterMaxAmount(e.target.value)}
              placeholder="Max ₹"
              aria-label="Maximum amount"
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-mono tabular-nums text-slate-900 focus:outline-none focus:border-violet-600"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 shrink-0">From</span>
              <input
                type="date"
                value={filterFromDate}
                onChange={(e) => setFilterFromDate(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-violet-600"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 shrink-0">To</span>
              <input
                type="date"
                value={filterToDate}
                onChange={(e) => setFilterToDate(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-violet-600"
              />
            </div>
          </div>
        </div>

        {filteredExpenses.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">Expense</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredExpenses.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 pr-4">
                      <p className="font-semibold text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {item.category} · {item.paymentMethod}
                        {item.notes ? ` · ${item.notes}` : ""}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {item.date}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      -{formatINR(item.amount)}
                    </td>
                    <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        aria-label={`Edit ${item.name}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-violet-700 hover:bg-violet-50 transition-colors mr-1"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={() => handleDelete(item)}
                        aria-label={`Delete ${item.name}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-40 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-12 text-center text-sm text-slate-500">
            {expenses.length === 0
              ? "No expenses logged yet. Add your first expense on the left."
              : "No expenses match the active filters."}
          </div>
        )}
      </div>
    </div>
  );
};
