import assert from "node:assert/strict";
import {
  computeDashboardMetrics,
  formatINR,
  getDailyBreakdown,
  getWeeklyBreakdown,
  isDuplicateExpense,
  isDuplicateIncome,
} from "../src/lib/financeAnalytics";
import {
  CategoryBudgetRecord,
  ExpenseRecord,
  IncomeRecord,
  SavingsGoalRecord,
} from "../src/types/finance";

async function runTests() {
  const month = "2026-12";

  // 1. Exact prompt scenario: Income ₹3,000, Expense ₹500 => Available Balance ₹2,500
  let incomes: IncomeRecord[] = [
    {
      id: "inc-1",
      userId: "user-1",
      source: "Freelance Stipend",
      amount: 3000,
      date: "2026-12-05",
      description: "Design milestone",
    },
  ];
  let expenses: ExpenseRecord[] = [
    {
      id: "exp-1",
      userId: "user-1",
      name: "Lunch & Snacks",
      amount: 500,
      category: "Food",
      paymentMethod: "UPI",
      date: "2026-12-06",
      notes: "Campus meal",
    },
  ];
  const budgets: CategoryBudgetRecord[] = [
    {
      id: "2026-12_Food",
      userId: "user-1",
      category: "Food",
      month,
      limitAmount: 1000,
    },
  ];
  const goals: SavingsGoalRecord[] = [
    {
      id: "goal-1",
      userId: "user-1",
      title: "Laptop Fund",
      targetAmount: 5000,
      currentAmount: 2000,
      targetDate: "2027-02-01",
      status: "active",
    },
  ];

  const m1 = computeDashboardMetrics(incomes, expenses, budgets, goals, 2000, month);
  assert.equal(m1.totalIncomeAll, 3000, "Total Income must equal ₹3,000");
  assert.equal(m1.totalExpenseAll, 500, "Total Expenses must equal ₹500");
  assert.equal(m1.remainingBalance, 2500, "Available Balance must equal ₹2,500");
  assert.equal(m1.monthlySavings, 2500, "Monthly Savings must equal ₹2,500");
  assert.equal(m1.remainingMonthlyBudget, 1500, "Remaining monthly budget must equal ₹1,500");
  assert.equal(m1.budgetUtilizationPct, 25, "Budget utilization must equal 25%");
  assert.equal(formatINR(m1.remainingBalance), "₹2,500");

  // 2. Duplicate prevention checks
  assert.equal(
    isDuplicateIncome(incomes, { source: " freelance stipend ", amount: 3000, date: "2026-12-05" }),
    true,
    "Duplicate income must be detected"
  );
  assert.equal(
    isDuplicateIncome(
      incomes,
      { source: "Freelance Stipend", amount: 3000, date: "2026-12-05" },
      "inc-1"
    ),
    false,
    "Editing same income record must not flag itself as duplicate"
  );
  assert.equal(
    isDuplicateExpense(expenses, {
      name: "lunch & snacks",
      amount: 500,
      category: "Food",
      date: "2026-12-06",
    }),
    true,
    "Duplicate expense must be detected"
  );

  // 3. Edit Income & Add Expense synchronization + 80% / >100% Budget Alerts
  incomes = [{ ...incomes[0], amount: 4000 }];
  expenses = [
    ...expenses,
    {
      id: "exp-2",
      userId: "user-1",
      name: "Dinner Outing",
      amount: 1400,
      category: "Food",
      paymentMethod: "UPI",
      date: "2026-12-10",
      notes: "Group dinner",
    },
  ];
  const m2 = computeDashboardMetrics(incomes, expenses, budgets, goals, 2000, month);
  assert.equal(m2.totalIncomeAll, 4000);
  assert.equal(m2.totalExpenseAll, 1900);
  assert.equal(m2.remainingBalance, 2100);
  assert.equal(m2.budgetUtilizationPct, 95, "95% should trigger 80% warning alert");
  assert.ok(
    m2.notifications.some((n) => n.id === "global-warn-2026-12"),
    "Monthly 80% warning notification must be generated"
  );
  assert.ok(
    m2.notifications.some((n) => n.id === "cat-over-Food-2026-12"),
    "Food category exceeded notification must be generated (1900 > 1000)"
  );

  // 4. Delete Income & Expense synchronization
  incomes = [];
  expenses = [expenses[0]];
  const m3 = computeDashboardMetrics(incomes, expenses, budgets, goals, 2000, month);
  assert.equal(m3.totalIncomeAll, 0);
  assert.equal(m3.totalExpenseAll, 500);
  assert.equal(m3.remainingBalance, -500);

  // 5. Daily & Weekly reports accuracy
  const daily = getDailyBreakdown(
    [
      {
        id: "exp-a",
        userId: "user-1",
        name: "Coffee",
        amount: 150,
        category: "Food",
        paymentMethod: "UPI",
        date: "2026-12-06",
        notes: "",
      },
      {
        id: "exp-b",
        userId: "user-1",
        name: "Bus",
        amount: 50,
        category: "Transportation",
        paymentMethod: "Cash",
        date: "2026-12-06",
        notes: "",
      },
    ],
    month
  );
  assert.equal(daily.length, 31, "December must have 31 days in daily report");
  assert.equal(daily[5].total, 200, "2026-12-06 daily total must equal ₹200");

  const weekly = getWeeklyBreakdown(
    [
      {
        id: "exp-a",
        userId: "user-1",
        name: "Coffee",
        amount: 150,
        category: "Food",
        paymentMethod: "UPI",
        date: "2026-12-06",
        notes: "",
      },
      {
        id: "exp-c",
        userId: "user-1",
        name: "Books",
        amount: 800,
        category: "Education",
        paymentMethod: "Debit Card",
        date: "2026-12-16",
        notes: "",
      },
    ],
    month
  );
  assert.equal(weekly[0].total, 150, "Week 1 total must equal ₹150");
  assert.equal(weekly[2].total, 800, "Week 3 total must equal ₹800");

  // 6. Live Server & AI API verification
  const healthRes = await fetch("http://127.0.0.1:3000/api/health");
  assert.equal(healthRes.status, 200, "/api/health must return 200");

  const aiRes = await fetch("http://127.0.0.1:3000/api/ai/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question: "Where am I spending the most?",
      mode: "chat",
      snapshot: m1.snapshot,
    }),
  });
  assert.equal(aiRes.status, 200, "/api/ai/analyze must return 200");
  const aiBody = (await aiRes.json()) as { reply: string; source: string };
  assert.ok(aiBody.reply.length > 20, "AI response must be non-empty");
  assert.ok(
    aiBody.reply.includes("Food") || aiBody.reply.includes("500"),
    "AI response must reference actual Food / ₹500 data"
  );

  // 7. Universal Email Auth & Server Ledger Persistence + Cross-User Isolation
  const unauthLedger = await fetch("http://127.0.0.1:3000/api/ledger");
  assert.equal(unauthLedger.status, 401, "Unauthenticated /api/ledger must return 401");

  const testEmailA = `verify_a_${Date.now()}@example.com`;
  const testEmailB = `verify_b_${Date.now()}@example.com`;

  const regARes = await fetch("http://127.0.0.1:3000/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Requested-With": "SpendSmart-Web" },
    body: JSON.stringify({
      displayName: "Verify User A",
      email: testEmailA,
      password: "Password123!",
    }),
  });
  assert.equal(regARes.status, 201, "Email registration must succeed with 201");
  const regABody = (await regARes.json()) as { user: { uid: string }; token: string };
  assert.ok(regABody.token.length > 20, "Session token must be issued");

  // Duplicate email registration must return 409
  const dupRegRes = await fetch("http://127.0.0.1:3000/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Requested-With": "SpendSmart-Web" },
    body: JSON.stringify({
      displayName: "Verify User A2",
      email: testEmailA,
      password: "Password123!",
    }),
  });
  assert.equal(dupRegRes.status, 409, "Duplicate email registration must return 409");

  // Wrong password login -> 401, correct password login -> 200
  const badLogin = await fetch("http://127.0.0.1:3000/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Requested-With": "SpendSmart-Web" },
    body: JSON.stringify({ email: testEmailA, password: "WrongPassword" }),
  });
  assert.equal(badLogin.status, 401, "Wrong password must return 401");

  const goodLogin = await fetch("http://127.0.0.1:3000/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Requested-With": "SpendSmart-Web" },
    body: JSON.stringify({ email: testEmailA, password: "Password123!" }),
  });
  assert.equal(goodLogin.status, 200, "Valid email/password login must return 200");
  const loginBody = (await goodLogin.json()) as { token: string };
  const headersA = {
    "Content-Type": "application/json",
    "X-Requested-With": "SpendSmart-Web",
    Authorization: `Bearer ${loginBody.token}`,
  };

  // Add Income (₹3,000) & duplicate guard
  const addIncRes = await fetch("http://127.0.0.1:3000/api/ledger/incomes", {
    method: "POST",
    headers: headersA,
    body: JSON.stringify({
      source: "Stipend",
      amount: 3000,
      date: "2026-12-05",
      description: "Test income",
    }),
  });
  assert.equal(addIncRes.status, 201, "Creating income must return 201");
  const incData = (await addIncRes.json()) as { income: { id: string } };

  const dupIncRes = await fetch("http://127.0.0.1:3000/api/ledger/incomes", {
    method: "POST",
    headers: headersA,
    body: JSON.stringify({
      source: "Stipend",
      amount: 3000,
      date: "2026-12-05",
      description: "Test income",
    }),
  });
  assert.equal(dupIncRes.status, 409, "Server must reject duplicate income with 409");

  // Add Expense (₹500) & duplicate guard
  const addExpRes = await fetch("http://127.0.0.1:3000/api/ledger/expenses", {
    method: "POST",
    headers: headersA,
    body: JSON.stringify({
      name: "Lunch",
      amount: 500,
      category: "Food",
      paymentMethod: "UPI",
      date: "2026-12-06",
      notes: "Test expense",
    }),
  });
  assert.equal(addExpRes.status, 201, "Creating expense must return 201");
  const expData = (await addExpRes.json()) as { expense: { id: string } };

  // Fetch User A ledger & verify balance math
  const ledgerARes = await fetch("http://127.0.0.1:3000/api/ledger", { headers: headersA });
  assert.equal(ledgerARes.status, 200);
  const ledgerABody = (await ledgerARes.json()) as {
    incomes: Array<{ amount: number }>;
    expenses: Array<{ amount: number }>;
  };
  assert.equal(ledgerABody.incomes.length, 1);
  assert.equal(ledgerABody.expenses.length, 1);
  assert.equal(ledgerABody.incomes[0].amount - ledgerABody.expenses[0].amount, 2500);

  // Cross-user isolation: Register User B & verify cannot see or delete User A records
  const regBRes = await fetch("http://127.0.0.1:3000/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Requested-With": "SpendSmart-Web" },
    body: JSON.stringify({
      displayName: "Verify User B",
      email: testEmailB,
      password: "Password123!",
    }),
  });
  assert.equal(regBRes.status, 201);
  const regBBody = (await regBRes.json()) as { token: string };
  const headersB = {
    "Content-Type": "application/json",
    "X-Requested-With": "SpendSmart-Web",
    Authorization: `Bearer ${regBBody.token}`,
  };

  const ledgerBRes = await fetch("http://127.0.0.1:3000/api/ledger", { headers: headersB });
  const ledgerBBody = (await ledgerBRes.json()) as { incomes: unknown[]; expenses: unknown[] };
  assert.equal(ledgerBBody.incomes.length, 0, "User B must not see User A incomes");
  assert.equal(ledgerBBody.expenses.length, 0, "User B must not see User A expenses");

  const crossDelInc = await fetch(`http://127.0.0.1:3000/api/ledger/incomes/${incData.income.id}`, {
    method: "DELETE",
    headers: headersB,
  });
  assert.equal(crossDelInc.status, 404, "User B must not be able to delete User A income");

  const crossDelExp = await fetch(`http://127.0.0.1:3000/api/ledger/expenses/${expData.expense.id}`, {
    method: "DELETE",
    headers: headersB,
  });
  assert.equal(crossDelExp.status, 404, "User B must not be able to delete User A expense");

  // Clean up User A records via API
  const delIncRes = await fetch(`http://127.0.0.1:3000/api/ledger/incomes/${incData.income.id}`, {
    method: "DELETE",
    headers: headersA,
  });
  assert.equal(delIncRes.status, 200);
  const delExpRes = await fetch(`http://127.0.0.1:3000/api/ledger/expenses/${expData.expense.id}`, {
    method: "DELETE",
    headers: headersA,
  });
  assert.equal(delExpRes.status, 200);

  console.log(
    "ALL SPENDSMART VERIFICATION TESTS PASSED (source=" + aiBody.source + ", auth+ledger=OK)"
  );
}

runTests().catch((err) => {
  console.error("TEST FAILURE:", err);
  process.exit(1);
});
