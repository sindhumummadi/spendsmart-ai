import {
  AppNotification,
  CategoryBudgetRecord,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  ExpenseRecord,
  FinancialSnapshot,
  IncomeRecord,
  SavingsGoalRecord,
} from "../types/finance";

export function formatINR(value: number): string {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? "-" : "";
  return `${sign}₹${Math.abs(rounded).toLocaleString("en-IN")}`;
}

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function getPreviousMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (m === 1) {
    return `${y - 1}-12`;
  }
  return `${y}-${String(m - 1).padStart(2, "0")}`;
}

export function getLastNMonthKeys(count: number, anchorMonth = getCurrentMonthKey()): string[] {
  const keys: string[] = [];
  let cursor = anchorMonth;
  for (let i = 0; i < count; i++) {
    keys.unshift(cursor);
    cursor = getPreviousMonthKey(cursor);
  }
  return keys;
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  const date = new Date(Number(yStr), Number(mStr) - 1, 1);
  return date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
}

export function computeDashboardMetrics(
  incomes: IncomeRecord[],
  expenses: ExpenseRecord[],
  budgets: CategoryBudgetRecord[],
  goals: SavingsGoalRecord[],
  monthlyLimit: number,
  selectedMonth = getCurrentMonthKey()
) {
  const prevMonth = getPreviousMonthKey(selectedMonth);

  const totalIncomeAll = incomes.reduce((acc, item) => acc + item.amount, 0);
  const totalExpenseAll = expenses.reduce((acc, item) => acc + item.amount, 0);
  const remainingBalance = totalIncomeAll - totalExpenseAll;

  const monthIncomes = incomes.filter((i) => i.date.startsWith(selectedMonth));
  const monthExpenses = expenses.filter((e) => e.date.startsWith(selectedMonth));
  const prevMonthExpenses = expenses.filter((e) => e.date.startsWith(prevMonth));

  const currentMonthIncome = monthIncomes.reduce((acc, item) => acc + item.amount, 0);
  const currentMonthExpense = monthExpenses.reduce((acc, item) => acc + item.amount, 0);
  const prevMonthExpenseTotal = prevMonthExpenses.reduce((acc, item) => acc + item.amount, 0);
  const monthlySavings = currentMonthIncome - currentMonthExpense;

  const budgetUtilizationPct =
    monthlyLimit > 0 ? Math.round((currentMonthExpense / monthlyLimit) * 100) : 0;

  const categoryTotals: Record<string, number> = {};
  const previousCategoryTotals: Record<string, number> = {};
  EXPENSE_CATEGORIES.forEach((cat) => {
    categoryTotals[cat] = 0;
    previousCategoryTotals[cat] = 0;
  });

  monthExpenses.forEach((exp) => {
    categoryTotals[exp.category] = (categoryTotals[exp.category] || 0) + exp.amount;
  });
  prevMonthExpenses.forEach((exp) => {
    previousCategoryTotals[exp.category] = (previousCategoryTotals[exp.category] || 0) + exp.amount;
  });

  const activeBudgets = budgets.filter((b) => b.month === selectedMonth);
  const categoryBudgets = activeBudgets.map((b) => ({
    category: b.category,
    limitAmount: b.limitAmount,
    spent: categoryTotals[b.category] || 0,
  }));

  const averageTransaction =
    monthExpenses.length > 0 ? currentMonthExpense / monthExpenses.length : 0;

  const unusualExpenses =
    monthExpenses.length >= 3
      ? monthExpenses
          .filter((e) => e.amount >= Math.max(500, averageTransaction * 1.8))
          .sort((a, b) => b.amount - a.amount)
          .slice(0, 5)
      : [];

  // Weighted historical + burn-rate spending prediction
  const last4Months = getLastNMonthKeys(4, selectedMonth).slice(0, 3);
  const historicalTotals = last4Months
    .map((m) =>
      expenses.filter((e) => e.date.startsWith(m)).reduce((sum, item) => sum + item.amount, 0)
    )
    .filter((v) => v > 0);

  const now = new Date();
  const isCurrentRealMonth = selectedMonth === getCurrentMonthKey();
  const dayOfMonth = isCurrentRealMonth ? Math.max(1, now.getDate()) : 30;
  const daysInMonth = new Date(
    Number(selectedMonth.split("-")[0]),
    Number(selectedMonth.split("-")[1]),
    0
  ).getDate();
  const runRateProjection =
    currentMonthExpense > 0 ? Math.round((currentMonthExpense / dayOfMonth) * daysInMonth) : 0;

  let predictedNextMonthSpend = runRateProjection;
  if (historicalTotals.length > 0) {
    const histAvg =
      historicalTotals.reduce((acc, v) => acc + v, 0) / historicalTotals.length;
    predictedNextMonthSpend =
      runRateProjection > 0
        ? Math.round(histAvg * 0.55 + runRateProjection * 0.45)
        : Math.round(histAvg);
  }

  // Smart Expense Insights
  const insights: Array<{ title: string; detail: string; tone: "neutral" | "positive" | "caution" }> = [];

  const sortedCategories = Object.entries(categoryTotals)
    .filter(([, val]) => val > 0)
    .sort((a, b) => b[1] - a[1]);

  if (sortedCategories.length > 0 && currentMonthExpense > 0) {
    const [topCat, topVal] = sortedCategories[0];
    const pct = Math.round((topVal / currentMonthExpense) * 100);
    insights.push({
      title: `${topCat} leads monthly outflow`,
      detail: `${pct}% of your ${formatMonthLabel(selectedMonth)} expenses (${formatINR(topVal)}) went toward ${topCat}.`,
      tone: pct >= 45 ? "caution" : "neutral",
    });
  }

  if (monthExpenses.length >= 2) {
    let weekendSpend = 0;
    let weekdaySpend = 0;
    monthExpenses.forEach((e) => {
      const day = new Date(`${e.date}T00:00:00`).getDay();
      if (day === 0 || day === 6) weekendSpend += e.amount;
      else weekdaySpend += e.amount;
    });
    if (weekendSpend > weekdaySpend * 0.6 && weekendSpend > 0) {
      insights.push({
        title: "Higher weekend spending velocity",
        detail: `${formatINR(weekendSpend)} was spent on Saturdays & Sundays alone. Setting a weekend cap could protect your savings.`,
        tone: "caution",
      });
    } else if (currentMonthIncome > 0 && monthlySavings > 0) {
      const saveRate = Math.round((monthlySavings / currentMonthIncome) * 100);
      insights.push({
        title: `${saveRate}% monthly savings rate`,
        detail: `You are retaining ${formatINR(monthlySavings)} of your ${formatINR(currentMonthIncome)} monthly income.`,
        tone: "positive",
      });
    }
  }

  if (unusualExpenses.length > 0) {
    const outlier = unusualExpenses[0];
    insights.push({
      title: "Unusual single expense detected",
      detail: `"${outlier.name}" (${formatINR(outlier.amount)}) is significantly above your ${formatINR(averageTransaction)} transaction average.`,
      tone: "caution",
    });
  }

  // Notifications
  const notifications: AppNotification[] = [];
  if (monthlyLimit > 0) {
    if (currentMonthExpense > monthlyLimit) {
      notifications.push({
        id: `global-over-${selectedMonth}`,
        type: "danger",
        title: "Monthly spending limit exceeded",
        message: `You spent ${formatINR(currentMonthExpense)}, exceeding your ${formatINR(monthlyLimit)} limit by ${formatINR(currentMonthExpense - monthlyLimit)}.`,
        timestampLabel: formatMonthLabel(selectedMonth),
      });
    } else if (budgetUtilizationPct >= 80) {
      notifications.push({
        id: `global-warn-${selectedMonth}`,
        type: "warning",
        title: `Monthly budget at ${budgetUtilizationPct}%`,
        message: `You have ${formatINR(monthlyLimit - currentMonthExpense)} remaining under your ${formatINR(monthlyLimit)} monthly cap.`,
        timestampLabel: formatMonthLabel(selectedMonth),
      });
    }
  }

  categoryBudgets.forEach((cb) => {
    const pct = cb.limitAmount > 0 ? Math.round((cb.spent / cb.limitAmount) * 100) : 0;
    if (cb.spent > cb.limitAmount) {
      notifications.push({
        id: `cat-over-${cb.category}-${selectedMonth}`,
        type: "danger",
        title: `${cb.category} budget exceeded`,
        message: `Spent ${formatINR(cb.spent)} against a ${formatINR(cb.limitAmount)} ${cb.category} limit (${pct}%).`,
        timestampLabel: cb.category,
      });
    } else if (pct >= 80) {
      notifications.push({
        id: `cat-warn-${cb.category}-${selectedMonth}`,
        type: "warning",
        title: `${cb.category} at ${pct}% of limit`,
        message: `${formatINR(cb.limitAmount - cb.spent)} left in your ${cb.category} budget for ${formatMonthLabel(selectedMonth)}.`,
        timestampLabel: cb.category,
      });
    }
  });

  goals
    .filter((g) => g.status === "active")
    .forEach((g) => {
      const remaining = Math.max(0, g.targetAmount - g.currentAmount);
      const daysLeft = Math.ceil(
        (new Date(`${g.targetDate}T00:00:00`).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      );
      if (remaining > 0 && daysLeft <= 21) {
        notifications.push({
          id: `goal-due-${g.id}`,
          type: "goal",
          title: `Goal reminder: ${g.title}`,
          message:
            daysLeft >= 0
              ? `${formatINR(remaining)} left to reach your target with ${daysLeft} days remaining.`
              : `Target date passed — ${formatINR(remaining)} left to complete "${g.title}".`,
          timestampLabel: g.targetDate,
        });
      }
    });

  if (monthExpenses.length > 0 || monthIncomes.length > 0) {
    notifications.push({
      id: `summary-ready-${selectedMonth}`,
      type: "info",
      title: `${formatMonthLabel(selectedMonth)} financial summary ready`,
      message: `Logged ${monthIncomes.length} income and ${monthExpenses.length} expense entries. Net savings: ${formatINR(monthlySavings)}.`,
      timestampLabel: "Summary",
    });
  }

  const snapshot: FinancialSnapshot = {
    currentMonth: selectedMonth,
    previousMonth: prevMonth,
    monthlyLimit,
    totalIncomeAllTime: totalIncomeAll,
    totalExpensesAllTime: totalExpenseAll,
    currentIncome: currentMonthIncome,
    currentExpenses: currentMonthExpense,
    previousExpenses: prevMonthExpenseTotal,
    remainingBalance,
    monthlySavings,
    categoryTotals,
    previousCategoryTotals,
    categoryBudgets,
    topExpenses: [...monthExpenses]
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
      .map((e) => ({ name: e.name, amount: e.amount, category: e.category, date: e.date })),
    averageTransaction: Math.round(averageTransaction),
    unusualExpenses: unusualExpenses.map((e) => ({
      name: e.name,
      amount: e.amount,
      category: e.category,
      date: e.date,
    })),
    savingsGoals: goals.map((g) => ({
      title: g.title,
      targetAmount: g.targetAmount,
      currentAmount: g.currentAmount,
      targetDate: g.targetDate,
      status: g.status,
    })),
    predictedNextMonthSpend,
  };

  const remainingMonthlyBudget = monthlyLimit > 0 ? monthlyLimit - currentMonthExpense : 0;

  return {
    totalIncomeAll,
    totalExpenseAll,
    remainingBalance,
    remainingMonthlyBudget,
    currentMonthIncome,
    currentMonthExpense,
    prevMonthExpenseTotal,
    monthlySavings,
    budgetUtilizationPct,
    categoryTotals,
    previousCategoryTotals,
    categoryBudgets,
    averageTransaction,
    unusualExpenses,
    predictedNextMonthSpend,
    insights,
    notifications,
    snapshot,
  };
}

export function getDailyBreakdown(expenses: ExpenseRecord[], monthKey: string) {
  const [yStr, mStr] = monthKey.split("-");
  const daysInMonth = new Date(Number(yStr), Number(mStr), 0).getDate();
  const dailyTotals = Array.from({ length: daysInMonth }, (_, idx) => {
    const dayNum = String(idx + 1).padStart(2, "0");
    return {
      dayLabel: dayNum,
      date: `${monthKey}-${dayNum}`,
      total: 0,
    };
  });

  expenses
    .filter((e) => e.date.startsWith(monthKey))
    .forEach((e) => {
      const dayIdx = Number(e.date.split("-")[2]) - 1;
      if (dayIdx >= 0 && dayIdx < daysInMonth) {
        dailyTotals[dayIdx].total += e.amount;
      }
    });

  return dailyTotals;
}

export function isDuplicateIncome(
  incomes: IncomeRecord[],
  candidate: { source: string; amount: number; date: string },
  excludeId?: string
): boolean {
  const normalizedSource = candidate.source.trim().toLowerCase();
  return incomes.some(
    (item) =>
      item.id !== excludeId &&
      item.source.trim().toLowerCase() === normalizedSource &&
      Math.abs(item.amount - candidate.amount) < 0.001 &&
      item.date === candidate.date
  );
}

export function isDuplicateExpense(
  expenses: ExpenseRecord[],
  candidate: { name: string; amount: number; category: ExpenseCategory; date: string },
  excludeId?: string
): boolean {
  const normalizedName = candidate.name.trim().toLowerCase();
  return expenses.some(
    (item) =>
      item.id !== excludeId &&
      item.name.trim().toLowerCase() === normalizedName &&
      Math.abs(item.amount - candidate.amount) < 0.001 &&
      item.category === candidate.category &&
      item.date === candidate.date
  );
}

export function getWeeklyBreakdown(expenses: ExpenseRecord[], monthKey: string) {
  const weeks = [
    { label: "Week 1 (1–7)", total: 0 },
    { label: "Week 2 (8–14)", total: 0 },
    { label: "Week 3 (15–21)", total: 0 },
    { label: "Week 4 (22–31)", total: 0 },
  ];
  expenses
    .filter((e) => e.date.startsWith(monthKey))
    .forEach((e) => {
      const day = Number(e.date.split("-")[2]);
      if (day <= 7) weeks[0].total += e.amount;
      else if (day <= 14) weeks[1].total += e.amount;
      else if (day <= 21) weeks[2].total += e.amount;
      else weeks[3].total += e.amount;
    });
  return weeks;
}

export function getCategoryControlTip(category: ExpenseCategory, spent: number, limit: number): string {
  const ratio = limit > 0 ? spent / limit : 0;
  if (ratio < 0.8) {
    return "Spending velocity is balanced within your monthly allocation.";
  }
  switch (category) {
    case "Food":
      return "Try pre-planning weekday lunches or campus mess meals instead of delivery apps to cut 15–25%.";
    case "Transportation":
      return "Bundle errands and switch short solo rides to campus transit or metro passes.";
    case "Shopping":
      return "Apply a 48-hour wishlist rule before non-essential online checkouts.";
    case "Entertainment":
      return "Audit recurring subscriptions and split student-discounted group plans.";
    case "Education":
      return "Check university library digital reserves or shared semester textbook rentals first.";
    case "Bills":
      return "Review mobile data add-ons and auto-debit utilities for lower-tier student plans.";
    case "Healthcare":
      return "Use university health clinic benefits and generic pharmacy equivalents where appropriate.";
    default:
      return "Review smaller miscellaneous UPI transfers and cap impulse daily spending.";
  }
}

function escapeCsvCell(val: string | number): string {
  const str = String(val);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadMonthlyReportCsv(
  monthKey: string,
  incomes: IncomeRecord[],
  expenses: ExpenseRecord[]
) {
  const monthIncomes = incomes.filter((i) => i.date.startsWith(monthKey));
  const monthExpenses = expenses.filter((e) => e.date.startsWith(monthKey));

  const rows: Array<Array<string | number>> = [
    ["Type", "Date", "Title / Source", "Category", "Payment Method", "Amount (INR)", "Notes"],
  ];

  monthIncomes.forEach((inc) => {
    rows.push(["Income", inc.date, inc.source, "Income", "-", inc.amount, inc.description]);
  });

  monthExpenses.forEach((exp) => {
    rows.push([
      "Expense",
      exp.date,
      exp.name,
      exp.category,
      exp.paymentMethod,
      exp.amount,
      exp.notes,
    ]);
  });

  const csvContent = rows.map((row) => row.map(escapeCsvCell).join(",")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", `SpendSmart_Report_${monthKey}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
