import "dotenv/config";
import express, { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { createAuthAndLedgerRouter } from "./server/authLedger";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const geminiKey = process.env.GEMINI_API_KEY?.trim();
const ai = geminiKey
  ? new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    })
  : null;

interface FinancialSnapshot {
  currentMonth: string;
  previousMonth: string;
  monthlyLimit: number;
  totalIncomeAllTime?: number;
  totalExpensesAllTime?: number;
  currentIncome: number;
  currentExpenses: number;
  previousExpenses: number;
  remainingBalance: number;
  monthlySavings: number;
  categoryTotals: Record<string, number>;
  previousCategoryTotals: Record<string, number>;
  categoryBudgets: Array<{ category: string; limitAmount: number; spent: number }>;
  topExpenses: Array<{ name: string; amount: number; category: string; date: string }>;
  averageTransaction: number;
  unusualExpenses: Array<{ name: string; amount: number; category: string; date: string }>;
  savingsGoals: Array<{ title: string; targetAmount: number; currentAmount: number; targetDate: string; status: string }>;
  predictedNextMonthSpend: number;
}

function formatINR(value: number): string {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

function buildRuleBasedAnalysis(
  question: string,
  mode: "chat" | "summary",
  snapshot: FinancialSnapshot
): string {
  const q = (question || "").toLowerCase();
  const entries = Object.entries(snapshot.categoryTotals).sort((a, b) => b[1] - a[1]);
  const topCategory = entries[0];
  const secondCategory = entries[1];
  const utilizationPct =
    snapshot.monthlyLimit > 0
      ? Math.round((snapshot.currentExpenses / snapshot.monthlyLimit) * 100)
      : 0;
  const momDelta = snapshot.currentExpenses - snapshot.previousExpenses;
  const momPct =
    snapshot.previousExpenses > 0
      ? Math.round((momDelta / snapshot.previousExpenses) * 100)
      : 0;

  const overBudgets = snapshot.categoryBudgets.filter((b) => b.spent > b.limitAmount);
  const warningBudgets = snapshot.categoryBudgets.filter(
    (b) => b.spent <= b.limitAmount && b.limitAmount > 0 && b.spent / b.limitAmount >= 0.8
  );

  if (snapshot.currentExpenses === 0 && snapshot.currentIncome === 0) {
    if ((snapshot.totalIncomeAllTime || 0) > 0 || (snapshot.totalExpensesAllTime || 0) > 0) {
      return [
        `No transactions are logged for ${snapshot.currentMonth} yet.`,
        `Across all saved months, your Total Income is ${formatINR(snapshot.totalIncomeAllTime || 0)}, Total Expenses are ${formatINR(snapshot.totalExpensesAllTime || 0)}, and Available Balance is ${formatINR(snapshot.remainingBalance)}.`,
        "Switch the month selector to a month with transactions or add new entries for this month to generate category insights.",
      ].join("\n\n");
    }
    return [
      "No transactions are logged in your ledger yet.",
      "",
      "1. Add your income in the Income tab.",
      "2. Log your daily expenses across Food, Transportation, Education, and other categories.",
      "3. Set a monthly spending budget in Budgets so SpendSmart AI can monitor your pace and build a personalized savings plan.",
    ].join("\n");
  }

  if (mode === "summary") {
    const lines: string[] = [];
    lines.push(`Monthly Financial Summary (${snapshot.currentMonth})`);
    lines.push(
      `• Cash Flow: You earned ${formatINR(snapshot.currentIncome)} and spent ${formatINR(snapshot.currentExpenses)}, leaving a net monthly savings of ${formatINR(snapshot.monthlySavings)}.`
    );
    if (topCategory) {
      const share =
        snapshot.currentExpenses > 0
          ? Math.round((topCategory[1] / snapshot.currentExpenses) * 100)
          : 0;
      lines.push(
        `• Highest Spending Category: ${topCategory[0]} at ${formatINR(topCategory[1])} (${share}% of monthly expenses).`
      );
    }
    if (snapshot.previousExpenses > 0) {
      const direction = momDelta >= 0 ? "higher" : "lower";
      lines.push(
        `• Month-over-Month Trend: Spending is ${Math.abs(momPct)}% ${direction} (${formatINR(Math.abs(momDelta))}) compared to ${snapshot.previousMonth} (${formatINR(snapshot.previousExpenses)}).`
      );
    }
    if (snapshot.monthlyLimit > 0) {
      lines.push(
        `• Budget Adherence: You have used ${utilizationPct}% of your ${formatINR(snapshot.monthlyLimit)} monthly spending limit.`
      );
    }
    if (overBudgets.length > 0) {
      lines.push(
        `• Exceeded Category Budgets: ${overBudgets.map((b) => `${b.category} (${formatINR(b.spent)} / ${formatINR(b.limitAmount)})`).join(", ")}.`
      );
    } else if (warningBudgets.length > 0) {
      lines.push(
        `• Approaching Limit (80%+): ${warningBudgets.map((b) => `${b.category} at ${Math.round((b.spent / b.limitAmount) * 100)}%`).join(", ")}.`
      );
    }
    if (snapshot.unusualExpenses.length > 0) {
      const topSpike = snapshot.unusualExpenses[0];
      lines.push(
        `• Notable Outlier Expense: "${topSpike.name}" (${formatINR(topSpike.amount)} in ${topSpike.category}) is well above your average transaction of ${formatINR(snapshot.averageTransaction)}.`
      );
    }
    const discretionaryCut = topCategory ? Math.max(500, Math.round(topCategory[1] * 0.15)) : 1000;
    lines.push(
      `• Recommended Next Step: Trimming ${topCategory ? topCategory[0] : "discretionary"} spending by 15% (~${formatINR(discretionaryCut)}) will keep your next month forecast near ${formatINR(Math.max(0, snapshot.predictedNextMonthSpend - discretionaryCut))}.`
    );
    return lines.join("\n");
  }

  if (q.includes("most") || q.includes("highest") || q.includes("where")) {
    if (!topCategory) {
      return "You have not recorded any expenses for the current month yet.";
    }
    const share = Math.round((topCategory[1] / Math.max(1, snapshot.currentExpenses)) * 100);
    const parts = [
      `Your highest expense category this month is **${topCategory[0]}** at **${formatINR(topCategory[1])}** (${share}% of your ${formatINR(snapshot.currentExpenses)} total spending).`,
    ];
    if (secondCategory) {
      parts.push(
        `Your second largest category is **${secondCategory[0]}** at **${formatINR(secondCategory[1])}**.`
      );
    }
    if (snapshot.topExpenses.length > 0) {
      const topItems = snapshot.topExpenses
        .slice(0, 3)
        .map((e) => `${e.name} (${formatINR(e.amount)} · ${e.category})`)
        .join(", ");
      parts.push(`Top individual expenses: ${topItems}.`);
    }
    return parts.join("\n\n");
  }

  if (q.includes("save") || q.includes("1000") || q.includes("1,000") || q.includes("cut")) {
    const targetMatch = q.match(/(\d[\d,]*)/);
    const targetSavings = targetMatch ? Number(targetMatch[1].replace(/,/g, "")) || 1000 : 1000;
    const discretionaryCategories = ["Food", "Entertainment", "Shopping", "Others"];
    const cuts = entries
      .filter(([cat]) => discretionaryCategories.includes(cat))
      .slice(0, 3);
    const activePool = cuts.length > 0 ? cuts : entries.slice(0, 3);

    const lines = [
      `Here is a concrete plan to save **${formatINR(targetSavings)}** this month based on your actual spending:`,
    ];
    let allocated = 0;
    activePool.forEach(([cat, spent], idx) => {
      const portion =
        idx === activePool.length - 1
          ? Math.max(200, targetSavings - allocated)
          : Math.round((targetSavings * 0.45) / 50) * 50;
      allocated += portion;
      const pct = spent > 0 ? Math.min(40, Math.round((portion / spent) * 100)) : 15;
      lines.push(
        `• **${cat}** (currently ${formatINR(spent)}): Reduce by ~${pct}% to free up **${formatINR(portion)}** (e.g., batch-cook meals or cap impulse UPI checkouts).`
      );
    });
    if (snapshot.unusualExpenses.length > 0) {
      lines.push(
        `• Pause repeat one-off spikes like "${snapshot.unusualExpenses[0].name}" (${formatINR(snapshot.unusualExpenses[0].amount)}), which alone exceeds your average expense (${formatINR(snapshot.averageTransaction)}).`
      );
    }
    return lines.join("\n");
  }

  if (q.includes("budget") || q.includes("limit") || q.includes("following") || q.includes("track")) {
    const lines: string[] = [];
    if (snapshot.monthlyLimit > 0) {
      const statusText =
        utilizationPct > 100
          ? "You have exceeded your overall monthly limit."
          : utilizationPct >= 80
          ? "You are in the 80%+ caution zone."
          : "You are currently within your overall monthly budget.";
      lines.push(
        `${statusText} You have spent **${formatINR(snapshot.currentExpenses)}** out of **${formatINR(snapshot.monthlyLimit)}** (${utilizationPct}%).`
      );
    } else {
      lines.push(
        `You haven't set an overall monthly limit yet. Current spending is **${formatINR(snapshot.currentExpenses)}**.`
      );
    }
    if (overBudgets.length > 0) {
      lines.push(
        `Exceeded categories: ${overBudgets.map((b) => `${b.category} (${formatINR(b.spent)} vs ${formatINR(b.limitAmount)})`).join(", ")}.`
      );
    }
    if (warningBudgets.length > 0) {
      lines.push(
        `Near 80% warning: ${warningBudgets.map((b) => `${b.category} (${formatINR(b.spent)} / ${formatINR(b.limitAmount)})`).join(", ")}.`
      );
    }
    if (overBudgets.length === 0 && warningBudgets.length === 0 && snapshot.categoryBudgets.length > 0) {
      lines.push("All configured category budgets are currently below the 80% alert threshold.");
    }
    return lines.join("\n\n");
  }

  if (q.includes("compare") || q.includes("previous") || q.includes("last month")) {
    if (snapshot.previousExpenses === 0) {
      return `You spent **${formatINR(snapshot.currentExpenses)}** in ${snapshot.currentMonth}. No expenses were recorded in ${snapshot.previousMonth} to compare against yet.`;
    }
    const dir = momDelta >= 0 ? "more" : "less";
    return `In ${snapshot.currentMonth}, you spent **${formatINR(snapshot.currentExpenses)}** compared to **${formatINR(snapshot.previousExpenses)}** in ${snapshot.previousMonth} — that is **${formatINR(Math.abs(momDelta))} (${Math.abs(momPct)}%) ${dir}** than last month.`;
  }

  // General financial assistant response
  return buildRuleBasedAnalysis("", "summary", snapshot);
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "1mb" }));

  app.use("/api", createAuthAndLedgerRouter(__dirname));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, geminiConfigured: Boolean(ai) });
  });

  app.post("/api/ai/analyze", async (req: Request, res: Response) => {
    const body = req.body as {
      question?: string;
      mode?: "chat" | "summary";
      snapshot?: FinancialSnapshot;
    };

    if (!body || !body.snapshot) {
      res.status(400).json({ error: "Missing financial snapshot payload." });
      return;
    }

    const mode = body.mode === "summary" ? "summary" : "chat";
    const question =
      typeof body.question === "string" && body.question.trim().length > 0
        ? body.question.trim().slice(0, 500)
        : "Give me a clear monthly financial summary and top savings recommendations.";

    const snapshot = body.snapshot;

    if (!ai) {
      const reply = buildRuleBasedAnalysis(question, mode, snapshot);
      res.json({ reply, source: "fallback" });
      return;
    }

    try {
      const systemInstruction = [
        "You are SpendSmart AI, a sharp, practical personal finance coach for college students and everyday earners.",
        "Always use Indian Rupees (₹) when referencing monetary values from the user's ledger.",
        "Ground every insight strictly in the provided financial snapshot numbers. Never invent, guess, or fabricate transactions, categories, or balances not present in the JSON snapshot. If a value is 0, state ₹0 honestly.",
        "Keep answers concise, structured with clean bullet points, actionable, and easy to scan in under 15 seconds.",
        "If spending is high in discretionary categories (Food, Entertainment, Shopping), suggest specific realistic cuts based on actual amounts.",
        "Compare current month vs previous month spending when previous month data is present.",
        "Highlight any category at >= 80% budget utilization or over budget.",
      ].join(" ");

      const promptInput = [
        `Mode: ${mode === "summary" ? "Monthly Financial Summary & Recommendations" : "Interactive Financial Q&A"}`,
        `User Question: ${question}`,
        "",
        "User Financial Snapshot (JSON):",
        JSON.stringify(snapshot, null, 2),
      ].join("\n");

      const geminiCall = ai.interactions.create({
        model: "gemini-4-hydrogen",
        system_instruction: systemInstruction,
        input: promptInput,
        generation_config: {
          thinking_level: "low",
        },
        store: false,
      });

      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("Gemini API request timed out")), 8000);
      });

      const interaction = await Promise.race([geminiCall, timeoutPromise]);

      const text = interaction.output_text?.trim();
      if (!text) {
        const reply = buildRuleBasedAnalysis(question, mode, snapshot);
        res.json({ reply, source: "fallback" });
        return;
      }

      res.json({ reply: text, source: "gemini" });
    } catch (error) {
      console.error("Gemini API error, using rule-based analysis fallback:", error);
      const reply = buildRuleBasedAnalysis(question, mode, snapshot);
      res.json({ reply, source: "fallback" });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SpendSmart server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
