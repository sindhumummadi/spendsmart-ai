import React, { useEffect, useMemo, useState } from "react";
import { signOut } from "firebase/auth";
import { Bell, Calendar, Menu, Sparkles } from "lucide-react";
import { AuthModal } from "./components/AuthModal";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { LandingPage } from "./components/LandingPage";
import { BudgetManager } from "./components/workspace/BudgetManager";
import { DashboardOverview } from "./components/workspace/DashboardOverview";
import { ExpenseManager } from "./components/workspace/ExpenseManager";
import { IncomeManager } from "./components/workspace/IncomeManager";
import { NotificationsPanel } from "./components/workspace/NotificationsPanel";
import { ReportsAnalytics } from "./components/workspace/ReportsAnalytics";
import { SavingsGoals } from "./components/workspace/SavingsGoals";
import { SidebarNav } from "./components/workspace/SidebarNav";
import { SpendSmartAI } from "./components/workspace/SpendSmartAI";
import { useFinanceData } from "./hooks/useFinanceData";
import { auth } from "./lib/firebase";
import { computeDashboardMetrics, getCurrentMonthKey } from "./lib/financeAnalytics";
import { ActiveWorkspaceTab } from "./types/finance";

const TAB_TITLES: Record<ActiveWorkspaceTab, string> = {
  dashboard: "Financial Dashboard",
  income: "Income Management",
  expenses: "Expense Management",
  budgets: "Budget Management",
  ai: "SpendSmart AI Assistant",
  reports: "Reports & Analytics",
  goals: "Savings Goal Tracker",
  notifications: "Notifications & Alerts",
};

function SpendSmartApp() {
  const {
    user,
    authReady,
    isVerified,
    profile,
    incomes,
    expenses,
    budgets,
    goals,
    dataLoading,
    refreshUser,
    updateMonthlyLimit,
    addIncome,
    updateIncome,
    deleteIncome,
    addExpense,
    updateExpense,
    deleteExpense,
    saveCategoryBudget,
    deleteCategoryBudget,
    addSavingsGoal,
    contributeToGoal,
    updateSavingsGoal,
    deleteSavingsGoal,
  } = useFinanceData();

  const [authModalMode, setAuthModalMode] = useState<"login" | "register" | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveWorkspaceTab>("dashboard");
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dismissedNotifications, setDismissedNotifications] = useState<string[]>([]);

  const monthlyLimit = profile?.monthlyLimit ?? 0;

  // Load persisted notification dismissals per authenticated user
  useEffect(() => {
    if (!user?.uid) {
      setDismissedNotifications([]);
      return;
    }
    try {
      const saved = localStorage.getItem(`spendsmart_dismissed_${user.uid}`);
      setDismissedNotifications(saved ? (JSON.parse(saved) as string[]) : []);
    } catch {
      setDismissedNotifications([]);
    }
  }, [user?.uid]);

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

  const unreadCount = useMemo(
    () => metrics.notifications.filter((n) => !dismissedNotifications.includes(n.id)).length,
    [metrics.notifications, dismissedNotifications]
  );

  const handleDismissNotification = (id: string) => {
    if (!user?.uid) return;
    const next = Array.from(new Set([...dismissedNotifications, id]));
    setDismissedNotifications(next);
    try {
      localStorage.setItem(`spendsmart_dismissed_${user.uid}`, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleRestoreNotifications = () => {
    if (!user?.uid) return;
    setDismissedNotifications([]);
    try {
      localStorage.removeItem(`spendsmart_dismissed_${user.uid}`);
    } catch {
      // Ignore storage quota errors
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B1120] flex items-center justify-center text-white">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 rounded-full border-2 border-violet-500 border-t-transparent animate-spin mx-auto" />
          <p className="text-sm text-slate-300">Loading SpendSmart...</p>
        </div>
      </div>
    );
  }

  // Show Landing Page + AuthModal if not signed in or email unverified
  if (!user || !isVerified) {
    const showVerificationModal = Boolean(user && !isVerified);
    return (
      <>
        <LandingPage onOpenAuth={(mode) => setAuthModalMode(mode)} />
        {(authModalMode !== null || showVerificationModal) && (
          <AuthModal
            initialMode={authModalMode || "login"}
            unverifiedUser={showVerificationModal ? user : null}
            onRefreshVerification={refreshUser}
            onClose={() => setAuthModalMode(null)}
          />
        )}
      </>
    );
  }

  const displayName = profile?.displayName || user.displayName || "Student";
  const displayEmail = profile?.email || user.email || "";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <SidebarNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        unreadNotifications={unreadCount}
        userName={displayName}
        userEmail={displayEmail}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSignOut={() => signOut(auth)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Workspace Top Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-8 py-3.5">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="font-display font-bold text-slate-900 text-lg sm:text-xl truncate">
                  {TAB_TITLES[activeTab]}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50">
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => {
                    if (e.target.value) setSelectedMonth(e.target.value);
                  }}
                  aria-label="Select reporting month"
                  className="bg-transparent text-xs font-mono font-medium text-slate-800 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setActiveTab("ai")}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ask AI</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("notifications")}
                aria-label="Open notifications"
                className="relative p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-violet-600 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-8">
          <div className="max-w-7xl mx-auto">
            {activeTab === "dashboard" && (
              <DashboardOverview
                selectedMonth={selectedMonth}
                monthlyLimit={monthlyLimit}
                incomes={incomes}
                expenses={expenses}
                budgets={budgets}
                goals={goals}
                dataLoading={dataLoading}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === "income" && (
              <IncomeManager
                incomes={incomes}
                onAddIncome={addIncome}
                onUpdateIncome={updateIncome}
                onDeleteIncome={deleteIncome}
              />
            )}

            {activeTab === "expenses" && (
              <ExpenseManager
                expenses={expenses}
                onAddExpense={addExpense}
                onUpdateExpense={updateExpense}
                onDeleteExpense={deleteExpense}
              />
            )}

            {activeTab === "budgets" && (
              <BudgetManager
                selectedMonth={selectedMonth}
                monthlyLimit={monthlyLimit}
                expenses={expenses}
                budgets={budgets}
                onUpdateMonthlyLimit={updateMonthlyLimit}
                onSaveCategoryBudget={saveCategoryBudget}
                onDeleteCategoryBudget={deleteCategoryBudget}
              />
            )}

            {activeTab === "ai" && (
              <SpendSmartAI
                selectedMonth={selectedMonth}
                monthlyLimit={monthlyLimit}
                incomes={incomes}
                expenses={expenses}
                budgets={budgets}
                goals={goals}
              />
            )}

            {activeTab === "reports" && (
              <ReportsAnalytics
                selectedMonth={selectedMonth}
                monthlyLimit={monthlyLimit}
                incomes={incomes}
                expenses={expenses}
                budgets={budgets}
                goals={goals}
              />
            )}

            {activeTab === "goals" && (
              <SavingsGoals
                goals={goals}
                onAddGoal={addSavingsGoal}
                onUpdateGoal={updateSavingsGoal}
                onContribute={contributeToGoal}
                onDeleteGoal={deleteSavingsGoal}
              />
            )}

            {activeTab === "notifications" && (
              <NotificationsPanel
                notifications={metrics.notifications}
                dismissedIds={dismissedNotifications}
                onDismiss={handleDismissNotification}
                onRestoreAll={handleRestoreNotifications}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SpendSmartApp />
    </ErrorBoundary>
  );
}
