import React, { useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Bell,
  PiggyBank,
  ShieldCheck,
  Sparkles,
  Target,
  Wallet,
} from "lucide-react";

interface LandingPageProps {
  onOpenAuth: (mode: "login" | "register") => void;
  onQuickStart: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenAuth, onQuickStart }) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [aiImgFailed, setAiImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones only */}
      <header className="sticky top-0 z-30 bg-[#0B1120]/95 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 font-display"
          >
            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-white">
              <Wallet className="w-4 h-4" />
            </span>
            <span>SpendSmart</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a
              href="#features"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#ai-assistant"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              SpendSmart AI
            </a>
            <a
              href="#analytics"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Analytics
            </a>
            <a
              href="#goals"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Savings Goals
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth("register")}
              className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section
        id="top"
        className="relative overflow-hidden bg-gradient-to-b from-[#0B1120] via-[#0F172A] to-[#131C35] text-white"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 right-0 w-[620px] h-[620px] rounded-full bg-violet-600/15 blur-3xl"
        />

        <div className="max-w-7xl mx-auto px-6 pt-14 pb-16 lg:pt-20 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-violet-300 tracking-wide mb-4">
                Smart Expense &amp; Budget Management for Students and Everyday Earners
              </p>

              <h1
                className="font-display font-bold tracking-tight text-white leading-[1.1] mb-6"
                style={{
                  fontSize: "clamp(2.25rem, 4vw, 3.75rem)",
                  textWrap: "balance",
                }}
              >
                Take Control of Your Money, Build a Smarter Future.
              </h1>

              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl mb-8">
                Track daily expenses and income in seconds, protect your monthly budget with
                automatic 80% alerts, forecast upcoming spend, and get concrete savings guidance
                from SpendSmart AI.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onOpenAuth("register")}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth("login")}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Login
                </button>
              </div>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={onQuickStart}
                  className="text-xs font-medium text-slate-300 hover:text-white underline underline-offset-4 transition-colors"
                >
                  Or try SpendSmart instantly without an account →
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="w-full rounded-2xl overflow-hidden border border-white/10 bg-[#111936] flex items-center justify-center min-h-[280px]">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_fintech_illustration_1797511119204.jpg"
                    alt="SpendSmart financial dashboard illustration showing layered analytics cards and growth curve"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full p-10 bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#0B1120] flex flex-col items-center justify-center text-center">
                    <BarChart3 className="w-12 h-12 text-violet-400 mb-3" />
                    <p className="font-display font-semibold text-white text-lg">
                      SpendSmart Financial Workspace
                    </p>
                    <p className="text-sm text-slate-300 mt-1">
                      Real-time income, category budgets, and Gemini AI insights
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4-column summary strip below hero split */}
          <div className="mt-12 pt-8 border-t border-white/10 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-white">8 Categories</p>
              <p className="text-sm text-slate-400 mt-1">
                Food, Transport, Education, Bills &amp; more
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-white">80% Threshold</p>
              <p className="text-sm text-slate-400 mt-1">
                Proactive budget warning before overspending
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-white">SpendSmart AI</p>
              <p className="text-sm text-slate-400 mt-1">
                Gemini-powered Q&amp;A with live ledger fallback
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-white">1-Click CSV</p>
              <p className="text-sm text-slate-400 mt-1">
                Monthly Chart.js reports &amp; spreadsheet export
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Bento Grid */}
      <section id="features" className="py-20 px-6 bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="max-w-2xl mb-12">
            <p className="text-sm font-semibold text-violet-700 mb-2">Core Platform</p>
            <h2
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900"
              style={{ textWrap: "balance" }}
            >
              Everything needed to manage student and personal cash flow cleanly
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Marquee Card */}
            <div className="md:col-span-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-8 flex flex-col justify-between transition-colors hover:border-slate-300">
              <div>
                <div className="flex items-center justify-between mb-6">
                  <span className="text-xs font-mono font-medium text-slate-500">01. Ledger</span>
                  <Wallet className="w-5 h-5 text-violet-700" />
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 mb-3">
                  Unified Income &amp; Daily Expense Tracking
                </h3>
                <p className="text-slate-600 text-sm sm:text-base leading-relaxed max-w-xl">
                  Record stipends, allowances, and freelance earnings alongside every UPI, card, or
                  cash expense. Search and filter transactions instantly by category, date range,
                  or amount—every dashboard metric recalculates in real time.
                </p>
              </div>
              <div className="mt-8 pt-5 border-t border-slate-200 flex flex-wrap gap-6 text-xs font-medium text-slate-600">
                <span>Instant Balance Sync</span>
                <span aria-hidden="true">·</span>
                <span>Multi-Filter Search</span>
                <span aria-hidden="true">·</span>
                <span>Private Per-User Cloud Storage</span>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-8 flex flex-col justify-between transition-colors hover:border-slate-300">
              <div>
                <div className="flex items-center justify-between mb-6">
                  <span className="text-xs font-mono font-medium text-slate-500">02. Guardrails</span>
                  <Target className="w-5 h-5 text-violet-700" />
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 mb-3">
                  Category Budgets &amp; 80% Warnings
                </h3>
                <p className="text-slate-600 text-sm leading-relaxed">
                  Set an overall monthly ceiling and per-category caps. Visual progress bars flag
                  80% caution zones and exceeded limits with tailored spending-cut recommendations.
                </p>
              </div>
              <div className="mt-8 pt-5 border-t border-slate-200 text-xs font-medium text-slate-600">
                Monthly &amp; Category Caps
              </div>
            </div>

            <div
              id="analytics"
              className="rounded-2xl border border-slate-200 bg-white p-8 flex flex-col justify-between transition-colors hover:border-slate-300"
            >
              <div>
                <div className="flex items-center justify-between mb-6">
                  <span className="text-xs font-mono font-medium text-slate-500">03. Analytics</span>
                  <BarChart3 className="w-5 h-5 text-violet-700" />
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 mb-3">
                  Interactive Chart.js Reports &amp; Prediction
                </h3>
                <p className="text-slate-600 text-sm leading-relaxed">
                  Inspect weekly spend, monthly income vs. expenses, savings trends, and projected
                  next-month expenses. Download clean monthly CSV reports in one click.
                </p>
              </div>
              <div className="mt-8 pt-5 border-t border-slate-200 text-xs font-medium text-slate-600">
                Forecasting &amp; CSV Export
              </div>
            </div>

            <div
              id="goals"
              className="md:col-span-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-8 flex flex-col justify-between transition-colors hover:border-slate-300"
            >
              <div>
                <div className="flex items-center justify-between mb-6">
                  <span className="text-xs font-mono font-medium text-slate-500">04. Milestones</span>
                  <PiggyBank className="w-5 h-5 text-violet-700" />
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 mb-3">
                  Savings Goal Tracker &amp; Smart Notifications
                </h3>
                <p className="text-slate-600 text-sm sm:text-base leading-relaxed max-w-xl">
                  Create targeted savings goals—like saving ₹5,000 for a laptop upgrade or an
                  emergency fund—contribute increments anytime, and receive timely reminders along
                  with budget alerts in your notification feed.
                </p>
              </div>
              <div className="mt-8 pt-5 border-t border-slate-200 flex flex-wrap gap-6 text-xs font-medium text-slate-600">
                <span>Goal Progress Bars</span>
                <span aria-hidden="true">·</span>
                <span>Target Date Reminders</span>
                <span aria-hidden="true">·</span>
                <span>Overspending Alerts</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SpendSmart AI Spotlight */}
      <section id="ai-assistant" className="py-20 px-6 bg-slate-50 border-t border-slate-200">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <div className="rounded-2xl overflow-hidden border border-slate-200 bg-[#0F172A] aspect-square max-w-md mx-auto">
              {!aiImgFailed ? (
                <img
                  src="/src/assets/images/ai_assistant_emblem_1797511118714.jpg"
                  alt="SpendSmart AI geometric financial prism emblem"
                  referrerPolicy="no-referrer"
                  onError={() => setAiImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-white">
                  <Sparkles className="w-12 h-12 text-violet-400 mb-3" />
                  <p className="font-display font-semibold text-lg">SpendSmart AI</p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <p className="text-sm font-semibold text-violet-700 mb-2">SpendSmart AI Assistant</p>
            <h2
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 mb-4"
              style={{ textWrap: "balance" }}
            >
              Ask plain questions about your real spending habits
            </h2>
            <p className="text-slate-600 text-base leading-relaxed mb-8 max-w-2xl">
              Powered by Google Gemini through a secure server integration—with a built-in
              rule-based financial engine fallback—SpendSmart AI reads your actual monthly cash
              flow to spot unusual expenses, compare month-over-month trends, and build actionable
              savings plans.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
              {[
                "Where am I spending the most?",
                "How can I save ₹1,000 this month?",
                "Which category has the highest expenses?",
                "Am I following my monthly budget?",
              ].map((promptText) => (
                <div
                  key={promptText}
                  className="rounded-xl bg-white border border-slate-200 px-4 py-3.5 text-sm font-medium text-slate-800 flex items-center gap-3"
                >
                  <Sparkles className="w-4 h-4 text-violet-600 shrink-0" />
                  <span>{promptText}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-6 text-sm text-slate-600">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Private per-account data isolation</span>
              </div>
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-violet-600" />
                <span>Always-on analytical fallback</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-[#0B1120] text-slate-400 py-10 px-6 mt-auto border-t border-white/10">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-2 text-white font-display font-semibold">
            <Wallet className="w-4 h-4 text-violet-400" />
            <span>SpendSmart</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#ai-assistant" className="hover:text-white transition-colors">
              SpendSmart AI
            </a>
            <a href="#analytics" className="hover:text-white transition-colors">
              Analytics
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth("login")}
              className="hover:text-white transition-colors"
            >
              Login
            </button>
          </div>
          <p className="text-xs text-slate-500">
            © {new Date().getFullYear()} SpendSmart. Smart personal finance management.
          </p>
        </div>
      </footer>
    </div>
  );
};
