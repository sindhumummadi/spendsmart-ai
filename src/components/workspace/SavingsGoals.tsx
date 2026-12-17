import React, { useState } from "react";
import { CheckCircle2, Pencil, PiggyBank, Plus, Trash2, X } from "lucide-react";
import { formatINR, getTodayDateString } from "../../lib/financeAnalytics";
import { SavingsGoalRecord, SCHEMA_CONSTRAINTS } from "../../types/finance";

interface SavingsGoalsProps {
  goals: SavingsGoalRecord[];
  onAddGoal: (payload: {
    title: string;
    targetAmount: number;
    currentAmount: number;
    targetDate: string;
  }) => Promise<void>;
  onUpdateGoal: (
    goal: SavingsGoalRecord,
    payload: {
      title: string;
      targetAmount: number;
      currentAmount: number;
      targetDate: string;
    }
  ) => Promise<void>;
  onContribute: (goal: SavingsGoalRecord, addAmount: number) => Promise<void>;
  onDeleteGoal: (id: string) => Promise<void>;
}

export const SavingsGoals: React.FC<SavingsGoalsProps> = ({
  goals,
  onAddGoal,
  onUpdateGoal,
  onContribute,
  onDeleteGoal,
}) => {
  const [title, setTitle] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [currentAmount, setCurrentAmount] = useState("0");
  const [targetDate, setTargetDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 60);
    return d.toISOString().slice(0, 10);
  });
  const [editingGoal, setEditingGoal] = useState<SavingsGoalRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [customAdd, setCustomAdd] = useState<Record<string, string>>({});

  const resetForm = () => {
    setTitle("");
    setTargetAmount("");
    setCurrentAmount("0");
    const d = new Date();
    d.setDate(d.getDate() + 60);
    setTargetDate(d.toISOString().slice(0, 10));
    setEditingGoal(null);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);

    const target = Number(targetAmount);
    const current = Number(currentAmount || 0);
    if (!title.trim()) {
      setFormError("Please enter a goal title.");
      return;
    }
    if (!Number.isFinite(target) || target <= 0) {
      setFormError("Target amount must be greater than zero.");
      return;
    }
    if (!Number.isFinite(current) || current < 0) {
      setFormError("Current saved amount cannot be negative.");
      return;
    }
    if (!SCHEMA_CONSTRAINTS.DATE_PATTERN.test(targetDate)) {
      setFormError("Please select a valid target date.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        targetAmount: target,
        currentAmount: current,
        targetDate,
      };
      if (editingGoal) {
        await onUpdateGoal(editingGoal, payload);
        setSuccessMsg(`Savings goal "${payload.title}" updated.`);
      } else {
        await onAddGoal(payload);
        setSuccessMsg(`Savings goal "${payload.title}" created.`);
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save goal.");
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (goal: SavingsGoalRecord) => {
    if (goal.status === "completed") return;
    setEditingGoal(goal);
    setTitle(goal.title);
    setTargetAmount(String(goal.targetAmount));
    setCurrentAmount(String(goal.currentAmount));
    setTargetDate(goal.targetDate);
    setFormError(null);
    setSuccessMsg(null);
  };

  const handleQuickContribute = async (goal: SavingsGoalRecord, amt: number) => {
    setFormError(null);
    setSuccessMsg(null);
    try {
      await onContribute(goal, amt);
      setSuccessMsg(`Added ${formatINR(amt)} toward "${goal.title}".`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to add contribution.");
    }
  };

  const handleCustomContribute = async (goal: SavingsGoalRecord) => {
    setFormError(null);
    setSuccessMsg(null);
    const val = Number(customAdd[goal.id]);
    if (!Number.isFinite(val) || val <= 0) {
      setFormError("Enter a positive amount to contribute to this goal.");
      return;
    }
    try {
      await onContribute(goal, val);
      setCustomAdd((prev) => ({ ...prev, [goal.id]: "" }));
      setSuccessMsg(`Added ${formatINR(val)} toward "${goal.title}".`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to add contribution.");
    }
  };

  const handleDelete = async (goal: SavingsGoalRecord) => {
    setFormError(null);
    setSuccessMsg(null);
    try {
      await onDeleteGoal(goal.id);
      if (editingGoal?.id === goal.id) resetForm();
      setSuccessMsg(`Goal "${goal.title}" deleted.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to delete goal.");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Create / Edit Goal Form */}
      <div className="lg:col-span-4 rounded-2xl bg-white border border-slate-200 p-6 h-fit">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-bold text-slate-900 text-base">
            {editingGoal ? "Edit Savings Goal" : "New Savings Goal"}
          </h2>
          {editingGoal && (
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
              Goal Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH}
              placeholder="e.g., Save ₹5,000 for a Laptop"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-violet-600"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Target (₹)
              </label>
              <input
                type="number"
                min="1"
                step="50"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="5000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-violet-600"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Saved So Far (₹)
              </label>
              <input
                type="number"
                min="0"
                step="50"
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
                placeholder="1000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-violet-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Target Date
            </label>
            <input
              type="date"
              min={getTodayDateString()}
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-violet-600"
              required
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? "Saving..." : editingGoal ? "Update Goal" : "Create Goal"}</span>
          </button>
        </form>
      </div>

      {/* Goals List */}
      <div className="lg:col-span-8 space-y-4">
        {goals.length > 0 ? (
          goals.map((goal) => {
            const pct =
              goal.targetAmount > 0
                ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
                : 0;
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
            const isCompleted = goal.status === "completed";

            return (
              <div
                key={goal.id}
                className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3 className="font-display font-bold text-slate-900 text-base">
                        {goal.title}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${
                          isCompleted ? "text-emerald-700" : "text-violet-700"
                        }`}
                      >
                        {isCompleted && <CheckCircle2 className="w-3.5 h-3.5" />}
                        <span>{isCompleted ? "Completed" : "In Progress"}</span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Target Date: <span className="font-mono">{goal.targetDate}</span> ·{" "}
                      {isCompleted
                        ? "Goal funded!"
                        : `${formatINR(remaining)} remaining to reach target`}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isCompleted && (
                      <button
                        type="button"
                        onClick={() => startEdit(goal)}
                        aria-label={`Edit ${goal.title}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-violet-700 hover:bg-violet-50 transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(goal)}
                      aria-label={`Delete ${goal.title}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {formatINR(goal.currentAmount)} / {formatINR(goal.targetAmount)}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-violet-700">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isCompleted ? "bg-emerald-600" : "bg-violet-600"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {!isCompleted && (
                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickContribute(goal, 500)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
                    >
                      +₹500
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickContribute(goal, 1000)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
                    >
                      +₹1,000
                    </button>
                    <div className="flex items-center gap-1.5 ml-auto">
                      <input
                        type="number"
                        min="1"
                        placeholder="Custom ₹"
                        value={customAdd[goal.id] || ""}
                        onChange={(e) =>
                          setCustomAdd((prev) => ({ ...prev, [goal.id]: e.target.value }))
                        }
                        className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono tabular-nums text-slate-900 focus:outline-none focus:border-violet-600"
                      />
                      <button
                        type="button"
                        onClick={() => handleCustomContribute(goal)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
                      >
                        Add Funds
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="rounded-2xl bg-white border border-slate-200 p-12 text-center">
            <PiggyBank className="w-10 h-10 text-violet-600 mx-auto mb-3" />
            <h3 className="font-display font-bold text-slate-900 text-base">
              No savings goals yet
            </h3>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Create your first savings target—such as saving ₹5,000 for a laptop or an emergency
              cushion—to track milestones automatically.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
