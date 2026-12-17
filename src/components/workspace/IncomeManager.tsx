import React, { useMemo, useState } from "react";
import { CheckCircle2, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { formatINR, getTodayDateString } from "../../lib/financeAnalytics";
import { IncomeRecord, SCHEMA_CONSTRAINTS } from "../../types/finance";

interface IncomeManagerProps {
  incomes: IncomeRecord[];
  onAddIncome: (payload: {
    source: string;
    amount: number;
    date: string;
    description: string;
  }) => Promise<void>;
  onUpdateIncome: (
    id: string,
    payload: { source: string; amount: number; date: string; description: string }
  ) => Promise<void>;
  onDeleteIncome: (id: string) => Promise<void>;
}

export const IncomeManager: React.FC<IncomeManagerProps> = ({
  incomes,
  onAddIncome,
  onUpdateIncome,
  onDeleteIncome,
}) => {
  const [source, setSource] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(getTodayDateString());
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const filteredIncomes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return incomes;
    return incomes.filter(
      (i) =>
        i.source.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.date.includes(q)
    );
  }, [incomes, searchTerm]);

  const totalFiltered = useMemo(
    () => filteredIncomes.reduce((acc, i) => acc + i.amount, 0),
    [filteredIncomes]
  );

  const resetForm = () => {
    setSource("");
    setAmount("");
    setDate(getTodayDateString());
    setDescription("");
    setEditingId(null);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);
    const num = Number(amount);
    if (!source.trim()) {
      setFormError("Please enter an income source.");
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
        source: source.trim(),
        amount: num,
        date,
        description: description.trim(),
      };
      if (editingId) {
        await onUpdateIncome(editingId, payload);
        setSuccessMsg(`Income "${payload.source}" updated.`);
      } else {
        await onAddIncome(payload);
        setSuccessMsg(`Income "${payload.source}" (${formatINR(num)}) saved.`);
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save income record.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (item: IncomeRecord) => {
    setFormError(null);
    setSuccessMsg(null);
    setDeletingId(item.id);
    try {
      await onDeleteIncome(item.id);
      if (editingId === item.id) {
        resetForm();
      }
      setSuccessMsg(`Income "${item.source}" deleted.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to delete income record.");
    } finally {
      setDeletingId(null);
    }
  };

  const startEdit = (item: IncomeRecord) => {
    setEditingId(item.id);
    setSource(item.source);
    setAmount(String(item.amount));
    setDate(item.date);
    setDescription(item.description);
    setFormError(null);
    setSuccessMsg(null);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Form */}
      <div className="lg:col-span-4 rounded-2xl bg-white border border-slate-200 p-6 h-fit">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-bold text-slate-900 text-base">
            {editingId ? "Edit Income Record" : "Add Income"}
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
              Income Source
            </label>
            <input
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              maxLength={SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH}
              placeholder="e.g., Monthly Allowance, Stipend, Freelance"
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
                placeholder="5000"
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

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Description (Optional)
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={SCHEMA_CONSTRAINTS.MAX_NOTES_LENGTH}
              placeholder="Notes about this income source"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-violet-600 resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? "Saving..." : editingId ? "Save Changes" : "Record Income"}</span>
          </button>
        </form>
      </div>

      {/* History Table */}
      <div className="lg:col-span-8 rounded-2xl bg-white border border-slate-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display font-bold text-slate-900 text-base">Income History</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {filteredIncomes.length} records · Total{" "}
              <span className="font-mono tabular-nums font-semibold text-emerald-700">
                {formatINR(totalFiltered)}
              </span>
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search income source..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-violet-600"
            />
          </div>
        </div>

        {filteredIncomes.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 pr-4">Source</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredIncomes.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 pr-4">
                      <p className="font-semibold text-slate-900">{item.source}</p>
                      {item.description && (
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                          {item.description}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {item.date}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                      +{formatINR(item.amount)}
                    </td>
                    <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        aria-label={`Edit ${item.source}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-violet-700 hover:bg-violet-50 transition-colors mr-1"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={() => handleDelete(item)}
                        aria-label={`Delete ${item.source}`}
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
            {incomes.length === 0
              ? "No income entries recorded yet. Add your stipend, allowance, or salary on the left."
              : "No income records match your search."}
          </div>
        )}
      </div>
    </div>
  );
};
