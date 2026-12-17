import React, { useMemo, useState } from "react";
import { FileText, Send, Sparkles } from "lucide-react";
import { computeDashboardMetrics, formatINR, formatMonthLabel } from "../../lib/financeAnalytics";
import {
  CategoryBudgetRecord,
  ExpenseRecord,
  IncomeRecord,
  SavingsGoalRecord,
} from "../../types/finance";

interface SpendSmartAIProps {
  selectedMonth: string;
  monthlyLimit: number;
  incomes: IncomeRecord[];
  expenses: ExpenseRecord[];
  budgets: CategoryBudgetRecord[];
  goals: SavingsGoalRecord[];
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  source?: "gemini" | "fallback";
}

const PRESET_QUESTIONS = [
  "Where am I spending the most?",
  "How can I save ₹1,000 this month?",
  "Which category has the highest expenses?",
  "Am I following my monthly budget?",
];

export const SpendSmartAI: React.FC<SpendSmartAIProps> = ({
  selectedMonth,
  monthlyLimit,
  incomes,
  expenses,
  budgets,
  goals,
}) => {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [summarySource, setSummarySource] = useState<"gemini" | "fallback" | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [emblemFailed, setEmblemFailed] = useState(false);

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

  const runAnalysis = async (promptText: string, mode: "chat" | "summary") => {
    const res = await fetch("/api/ai/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: promptText,
        mode,
        snapshot: metrics.snapshot,
      }),
    });
    if (!res.ok) {
      throw new Error("Unable to reach SpendSmart AI service.");
    }
    return (await res.json()) as { reply: string; source: "gemini" | "fallback" };
  };

  const handleGenerateSummary = async () => {
    setSummaryLoading(true);
    try {
      const data = await runAnalysis(
        `Generate a monthly financial summary for ${selectedMonth}, compare it with ${metrics.snapshot.previousMonth}, flag unusual expenses, and recommend savings steps.`,
        "summary"
      );
      setSummaryText(data.reply);
      setSummarySource(data.source);
    } catch (err) {
      setSummaryText(
        err instanceof Error ? err.message : "Could not generate monthly summary right now."
      );
      setSummarySource("fallback");
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleAsk = async (textToAsk: string) => {
    const trimmed = textToAsk.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setQuestion("");
    setLoading(true);

    try {
      const data = await runAnalysis(trimmed, "chat");
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: data.reply,
          source: data.source,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content:
            err instanceof Error
              ? err.message
              : "SpendSmart AI encountered a temporary error. Please try again.",
          source: "fallback",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleAsk(question);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Column: Summary Generator + Live Snapshot Context */}
      <div className="lg:col-span-5 space-y-6">
        <div className="rounded-2xl bg-[#0B1120] text-white p-6">
          <div className="flex items-center gap-4 mb-5">
            <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-800 shrink-0 flex items-center justify-center">
              {!emblemFailed ? (
                <img
                  src="/src/assets/images/ai_assistant_emblem_1797511118714.jpg"
                  alt="SpendSmart AI emblem"
                  referrerPolicy="no-referrer"
                  onError={() => setEmblemFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Sparkles className="w-6 h-6 text-violet-400" />
              )}
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-white">SpendSmart AI</h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Personalized advisor grounded in your {formatMonthLabel(selectedMonth)} ledger
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 py-4 border-y border-white/10 text-xs mb-5">
            <div>
              <p className="text-slate-400">Month Income</p>
              <p className="font-mono tabular-nums font-semibold text-white text-sm mt-0.5">
                {formatINR(metrics.currentMonthIncome)}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Month Expenses</p>
              <p className="font-mono tabular-nums font-semibold text-white text-sm mt-0.5">
                {formatINR(metrics.currentMonthExpense)}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Available Balance</p>
              <p className="font-mono tabular-nums font-semibold text-emerald-300 text-sm mt-0.5">
                {formatINR(metrics.remainingBalance)}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Predicted Next</p>
              <p className="font-mono tabular-nums font-semibold text-violet-300 text-sm mt-0.5">
                {formatINR(metrics.predictedNextMonthSpend)}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={summaryLoading}
            onClick={handleGenerateSummary}
            className="w-full py-2.5 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2"
          >
            <FileText className="w-4 h-4" />
            <span>
              {summaryLoading
                ? "Analyzing Transactions..."
                : "Generate Monthly Financial Summary"}
            </span>
          </button>
        </div>

        {/* Summary Output Card */}
        {summaryText && (
          <div className="rounded-2xl bg-white border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display font-bold text-slate-900 text-sm">
                Monthly Financial Summary
              </h3>
              <span className="text-xs font-medium text-slate-500">
                {summarySource === "gemini" ? "Gemini AI" : "Rule-based analysis"}
              </span>
            </div>
            <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {summaryText}
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Interactive Q&A */}
      <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 flex flex-col min-h-[540px]">
        <div className="px-6 py-4 border-b border-slate-100">
          <h3 className="font-display font-bold text-slate-900 text-base">
            Ask SpendSmart AI
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Get answers about top spending categories, budget compliance, and realistic ways to
            save money.
          </p>
        </div>

        <div className="flex-1 p-6 overflow-y-auto space-y-4">
          {messages.length === 0 ? (
            <div className="space-y-4 py-4">
              <p className="text-sm text-slate-600">
                Try one of these financial questions or type your own below:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PRESET_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleAsk(q)}
                    className="text-left p-3.5 rounded-xl border border-slate-200 hover:border-violet-400 hover:bg-violet-50/40 text-sm font-medium text-slate-800 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                    msg.role === "user"
                      ? "bg-[#0B1120] text-white"
                      : "bg-slate-100 text-slate-800"
                  }`}
                >
                  {msg.content}
                  {msg.role === "assistant" && msg.source && (
                    <p className="mt-2 text-[11px] text-slate-500">
                      Source: {msg.source === "gemini" ? "Google Gemini" : "SpendSmart Rule Engine"}
                    </p>
                  )}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-600">
                Analyzing your financial snapshot...
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={handleFormSubmit}
          className="p-4 border-t border-slate-100 flex items-center gap-3"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask e.g. How can I save ₹1,000 this month?"
            maxLength={500}
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-violet-600"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors inline-flex items-center gap-2 shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>Ask</span>
          </button>
        </form>
      </div>
    </div>
  );
};
