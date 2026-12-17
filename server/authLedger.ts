import crypto from "crypto";
import express, { NextFunction, Request, Response, Router } from "express";
import fs from "fs";
import path from "path";

const VALID_CATEGORIES = new Set([
  "Food",
  "Transportation",
  "Education",
  "Shopping",
  "Entertainment",
  "Healthcare",
  "Bills",
  "Others",
]);

const VALID_PAYMENT_METHODS = new Set([
  "UPI",
  "Debit Card",
  "Credit Card",
  "Cash",
  "Net Banking",
  "Wallet",
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_REGEX = /^\d{4}-\d{2}$/;
const MAX_AMOUNT = 100_000_000;
const SESSION_COOKIE_NAME = "spendsmart_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString("hex");

export interface StoredUser {
  id: string;
  displayName: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  monthlyLimit: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoredIncome {
  id: string;
  userId: string;
  source: string;
  amount: number;
  date: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredExpense {
  id: string;
  userId: string;
  name: string;
  amount: number;
  category: string;
  paymentMethod: string;
  date: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredBudget {
  id: string;
  userId: string;
  category: string;
  month: string;
  limitAmount: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoredGoal {
  id: string;
  userId: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
  status: "active" | "completed";
  createdAt: string;
  updatedAt: string;
}

interface StoreSchema {
  users: StoredUser[];
  incomes: StoredIncome[];
  expenses: StoredExpense[];
  budgets: StoredBudget[];
  goals: StoredGoal[];
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

function getStorePath(baseDir: string): string {
  const dataDir = path.resolve(baseDir, ".spendsmart-data");
  const storePath = path.resolve(dataDir, "store.json");
  if (!storePath.startsWith(dataDir + path.sep)) {
    throw new Error("Invalid store path configuration");
  }
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return storePath;
}

function readStore(storePath: string): StoreSchema {
  if (!fs.existsSync(storePath)) {
    return { users: [], incomes: [], expenses: [], budgets: [], goals: [] };
  }
  try {
    const raw = fs.readFileSync(storePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoreSchema>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      incomes: Array.isArray(parsed.incomes) ? parsed.incomes : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
    };
  } catch {
    return { users: [], incomes: [], expenses: [], budgets: [], goals: [] };
  }
}

function writeStore(storePath: string, data: StoreSchema): void {
  const tmpPath = `${storePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpPath, storePath);
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, "hex");
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function signSessionToken(userId: string): string {
  const payload = {
    uid: userId,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): { uid: string } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as {
      uid?: string;
      exp?: number;
    };
    if (!parsed.uid || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    return { uid: parsed.uid };
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  cookieHeader.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  });
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const proto = req.get("x-forwarded-proto") || "";
  return req.secure || proto.split(",")[0].trim() === "https";
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

function clearSessionCookie(req: Request, res: Response): void {
  const parts = [`${SESSION_COOKIE_NAME}=`, "Path=/", "HttpOnly", "Max-Age=0"];
  if (isHttpsRequest(req)) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

function isSameOriginMutation(req: Request): boolean {
  if (req.get("x-requested-with") === "SpendSmart-Web") return true;
  const origin = req.get("origin");
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = (req.get("x-forwarded-host") || req.get("host") || "").split(",")[0].trim();
    return Boolean(forwardedHost && originHost === forwardedHost);
  } catch {
    return false;
  }
}

function sanitizeStr(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

function clampPosAmount(val: unknown): number | null {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0 || num > MAX_AMOUNT) return null;
  return Math.round(num * 100) / 100;
}

function clampNonNegAmount(val: unknown): number | null {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0 || num > MAX_AMOUNT) return null;
  return Math.round(num * 100) / 100;
}

function toPublicUser(u: StoredUser) {
  return {
    uid: u.id,
    displayName: u.displayName,
    email: u.email,
    monthlyLimit: u.monthlyLimit,
  };
}

export function createAuthAndLedgerRouter(baseDir: string): Router {
  const router = express.Router();
  const storePath = getStorePath(baseDir);

  const extractSessionUser = (req: Request): { user: StoredUser | null; viaCookie: boolean } => {
    const authHeader = req.get("authorization");
    let token = "";
    let viaCookie = false;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    } else {
      const cookies = parseCookies(req.headers.cookie);
      token = cookies[SESSION_COOKIE_NAME] || "";
      viaCookie = Boolean(token);
    }
    if (!token) return { user: null, viaCookie: false };
    const verified = verifySessionToken(token);
    if (!verified) return { user: null, viaCookie };
    const store = readStore(storePath);
    const user = store.users.find((u) => u.id === verified.uid) || null;
    return { user, viaCookie };
  };

  const requireSession = (req: AuthedRequest, res: Response, next: NextFunction) => {
    const { user, viaCookie } = extractSessionUser(req);
    if (!user) {
      res.status(401).json({ error: "Please sign in to access your financial ledger." });
      return;
    }
    if (
      viaCookie &&
      ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) &&
      !isSameOriginMutation(req)
    ) {
      res.status(403).json({ error: "Blocked cross-origin mutation request." });
      return;
    }
    req.authUser = user;
    next();
  };

  // --- Auth Routes ---

  router.get("/auth/me", (req: Request, res: Response) => {
    const { user } = extractSessionUser(req);
    res.json({ user: user ? toPublicUser(user) : null });
  });

  router.post("/auth/register", (req: Request, res: Response) => {
    const displayName = sanitizeStr(req.body?.displayName, 80);
    const email = sanitizeStr(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (displayName.length < 2) {
      res.status(400).json({ error: "Please enter your name (at least 2 characters)." });
      return;
    }
    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: "Password must be between 6 and 128 characters." });
      return;
    }

    const store = readStore(storePath);
    if (store.users.some((u) => u.email === email)) {
      res.status(409).json({
        error: "An account with this email already exists. Switch to Login instead.",
      });
      return;
    }

    const now = new Date().toISOString();
    const { salt, hash } = hashPassword(password);
    const newUser: StoredUser = {
      id: `usr_${crypto.randomUUID()}`,
      displayName,
      email,
      passwordSalt: salt,
      passwordHash: hash,
      monthlyLimit: 0,
      createdAt: now,
      updatedAt: now,
    };

    store.users.push(newUser);
    writeStore(storePath, store);

    const token = signSessionToken(newUser.id);
    setSessionCookie(req, res, token);
    res.status(201).json({ user: toPublicUser(newUser), token });
  });

  router.post("/auth/login", (req: Request, res: Response) => {
    const email = sanitizeStr(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!EMAIL_REGEX.test(email) || !password) {
      res.status(400).json({ error: "Please enter a valid email and password." });
      return;
    }

    const store = readStore(storePath);
    const user = store.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    const token = signSessionToken(user.id);
    setSessionCookie(req, res, token);
    res.json({ user: toPublicUser(user), token });
  });

  router.post("/auth/logout", (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // --- Protected Ledger Routes ---

  router.get("/ledger", requireSession, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.id;
    const store = readStore(storePath);
    const incomes = store.incomes
      .filter((i) => i.userId === uid)
      .sort((a, b) => b.date.localeCompare(a.date));
    const expenses = store.expenses
      .filter((e) => e.userId === uid)
      .sort((a, b) => b.date.localeCompare(a.date));
    const budgets = store.budgets.filter((b) => b.userId === uid);
    const goals = store.goals
      .filter((g) => g.userId === uid)
      .sort((a, b) => a.targetDate.localeCompare(b.targetDate));

    res.json({
      profile: toPublicUser(req.authUser!),
      incomes,
      expenses,
      budgets,
      goals,
    });
  });

  router.patch("/ledger/profile", requireSession, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.id;
    const monthlyLimit = clampNonNegAmount(req.body?.monthlyLimit);
    if (monthlyLimit === null) {
      res.status(400).json({ error: "Monthly limit must be zero or a positive number." });
      return;
    }
    const store = readStore(storePath);
    const idx = store.users.findIndex((u) => u.id === uid);
    if (idx === -1) {
      res.status(404).json({ error: "Account not found." });
      return;
    }
    store.users[idx] = {
      ...store.users[idx],
      monthlyLimit,
      updatedAt: new Date().toISOString(),
    };
    writeStore(storePath, store);
    res.json({ profile: toPublicUser(store.users[idx]) });
  });

  // Incomes
  router.post("/ledger/incomes", requireSession, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.id;
    const source = sanitizeStr(req.body?.source, 80);
    const amount = clampPosAmount(req.body?.amount);
    const date = sanitizeStr(req.body?.date, 10);
    const description = sanitizeStr(req.body?.description, 300);

    if (!source) {
      res.status(400).json({ error: "Please enter an income source." });
      return;
    }
    if (amount === null) {
      res.status(400).json({ error: "Please enter a valid positive amount." });
      return;
    }
    if (!DATE_REGEX.test(date)) {
      res.status(400).json({ error: "Please select a valid date (YYYY-MM-DD)." });
      return;
    }

    const store = readStore(storePath);
    const dup = store.incomes.some(
      (i) =>
        i.userId === uid &&
        i.source.trim().toLowerCase() === source.toLowerCase() &&
        Math.abs(i.amount - amount) < 0.001 &&
        i.date === date
    );
    if (dup) {
      res.status(409).json({
        error:
          "Duplicate income prevented: an entry with the same source, amount, and date already exists.",
      });
      return;
    }

    const now = new Date().toISOString();
    const record: StoredIncome = {
      id: `inc_${crypto.randomUUID()}`,
      userId: uid,
      source,
      amount,
      date,
      description,
      createdAt: now,
      updatedAt: now,
    };
    store.incomes.push(record);
    writeStore(storePath, store);
    res.status(201).json({ income: record });
  });

  router.put("/ledger/incomes/:id", requireSession, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.id;
    const id = req.params.id;
    const source = sanitizeStr(req.body?.source, 80);
    const amount = clampPosAmount(req.body?.amount);
    const date = sanitizeStr(req.body?.date, 10);
    const description = sanitizeStr(req.body?.description, 300);

    if (!source || amount === null || !DATE_REGEX.test(date)) {
      res.status(400).json({ error: "Invalid income fields." });
      return;
    }

    const store = readStore(storePath);
    const idx = store.incomes.findIndex((i) => i.id === id && i.userId === uid);
    if (idx === -1) {
      res.status(404).json({ error: "Income record not found." });
      return;
    }
    const dup = store.incomes.some(
      (i) =>
        i.userId === uid &&
        i.id !== id &&
        i.source.trim().toLowerCase() === source.toLowerCase() &&
        Math.abs(i.amount - amount) < 0.001 &&
        i.date === date
    );
    if (dup) {
      res.status(409).json({
        error:
          "Duplicate income prevented: another entry already has the same source, amount, and date.",
      });
      return;
    }

    store.incomes[idx] = {
      ...store.incomes[idx],
      source,
      amount,
      date,
      description,
      updatedAt: new Date().toISOString(),
    };
    writeStore(storePath, store);
    res.json({ income: store.incomes[idx] });
  });

  router.delete("/ledger/incomes/:id", requireSession, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.id;
    const id = req.params.id;
    const store = readStore(storePath);
    const before = store.incomes.length;
    store.incomes = store.incomes.filter((i) => !(i.id === id && i.userId === uid));
    if (store.incomes.length === before) {
      res.status(404).json({ error: "Income record not found." });
      return;
    }
    writeStore(storePath, store);
    res.json({ ok: true });
  });

  // Expenses
  router.post("/ledger/expenses", requireSession, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.id;
    const name = sanitizeStr(req.body?.name, 80);
    const amount = clampPosAmount(req.body?.amount);
    const category = sanitizeStr(req.body?.category, 40);
    const paymentMethod = sanitizeStr(req.body?.paymentMethod, 40);
    const date = sanitizeStr(req.body?.date, 10);
    const notes = sanitizeStr(req.body?.notes, 300);

    if (!name || amount === null || !DATE_REGEX.test(date)) {
      res.status(400).json({ error: "Please provide valid expense title, amount, and date." });
      return;
    }
    if (!VALID_CATEGORIES.has(category)) {
      res.status(400).json({ error: "Invalid expense category." });
      return;
    }
    if (!VALID_PAYMENT_METHODS.has(paymentMethod)) {
      res.status(400).json({ error: "Invalid payment method." });
      return;
    }

    const store = readStore(storePath);
    const dup = store.expenses.some(
      (e) =>
        e.userId === uid &&
        e.name.trim().toLowerCase() === name.toLowerCase() &&
        Math.abs(e.amount - amount) < 0.001 &&
        e.category === category &&
        e.date === date
    );
    if (dup) {
      res.status(409).json({
        error:
          "Duplicate expense prevented: an entry with the same name, category, amount, and date already exists.",
      });
      return;
    }

    const now = new Date().toISOString();
    const record: StoredExpense = {
      id: `exp_${crypto.randomUUID()}`,
      userId: uid,
      name,
      amount,
      category,
      paymentMethod,
      date,
      notes,
      createdAt: now,
      updatedAt: now,
    };
    store.expenses.push(record);
    writeStore(storePath, store);
    res.status(201).json({ expense: record });
  });

  router.put("/ledger/expenses/:id", requireSession, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.id;
    const id = req.params.id;
    const name = sanitizeStr(req.body?.name, 80);
    const amount = clampPosAmount(req.body?.amount);
    const category = sanitizeStr(req.body?.category, 40);
    const paymentMethod = sanitizeStr(req.body?.paymentMethod, 40);
    const date = sanitizeStr(req.body?.date, 10);
    const notes = sanitizeStr(req.body?.notes, 300);

    if (
      !name ||
      amount === null ||
      !DATE_REGEX.test(date) ||
      !VALID_CATEGORIES.has(category) ||
      !VALID_PAYMENT_METHODS.has(paymentMethod)
    ) {
      res.status(400).json({ error: "Invalid expense fields." });
      return;
    }

    const store = readStore(storePath);
    const idx = store.expenses.findIndex((e) => e.id === id && e.userId === uid);
    if (idx === -1) {
      res.status(404).json({ error: "Expense record not found." });
      return;
    }
    const dup = store.expenses.some(
      (e) =>
        e.userId === uid &&
        e.id !== id &&
        e.name.trim().toLowerCase() === name.toLowerCase() &&
        Math.abs(e.amount - amount) < 0.001 &&
        e.category === category &&
        e.date === date
    );
    if (dup) {
      res.status(409).json({
        error:
          "Duplicate expense prevented: another entry already has the same name, category, amount, and date.",
      });
      return;
    }

    store.expenses[idx] = {
      ...store.expenses[idx],
      name,
      amount,
      category,
      paymentMethod,
      date,
      notes,
      updatedAt: new Date().toISOString(),
    };
    writeStore(storePath, store);
    res.json({ expense: store.expenses[idx] });
  });

  router.delete("/ledger/expenses/:id", requireSession, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.id;
    const id = req.params.id;
    const store = readStore(storePath);
    const before = store.expenses.length;
    store.expenses = store.expenses.filter((e) => !(e.id === id && e.userId === uid));
    if (store.expenses.length === before) {
      res.status(404).json({ error: "Expense record not found." });
      return;
    }
    writeStore(storePath, store);
    res.json({ ok: true });
  });

  // Budgets
  router.put("/ledger/budgets", requireSession, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.id;
    const category = sanitizeStr(req.body?.category, 40);
    const month = sanitizeStr(req.body?.month, 7);
    const limitAmount = clampPosAmount(req.body?.limitAmount);

    if (!VALID_CATEGORIES.has(category) || !MONTH_REGEX.test(month) || limitAmount === null) {
      res.status(400).json({ error: "Invalid budget category, month, or limit amount." });
      return;
    }

    const docId = `${month}_${category.replace(/\s+/g, "_")}`;
    const store = readStore(storePath);
    const now = new Date().toISOString();
    const idx = store.budgets.findIndex((b) => b.id === docId && b.userId === uid);
    if (idx >= 0) {
      store.budgets[idx] = {
        ...store.budgets[idx],
        limitAmount,
        updatedAt: now,
      };
      writeStore(storePath, store);
      res.json({ budget: store.budgets[idx] });
      return;
    }

    const record: StoredBudget = {
      id: docId,
      userId: uid,
      category,
      month,
      limitAmount,
      createdAt: now,
      updatedAt: now,
    };
    store.budgets.push(record);
    writeStore(storePath, store);
    res.status(201).json({ budget: record });
  });

  router.delete("/ledger/budgets/:id", requireSession, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.id;
    const id = req.params.id;
    const store = readStore(storePath);
    const before = store.budgets.length;
    store.budgets = store.budgets.filter((b) => !(b.id === id && b.userId === uid));
    if (store.budgets.length === before) {
      res.status(404).json({ error: "Budget not found." });
      return;
    }
    writeStore(storePath, store);
    res.json({ ok: true });
  });

  // Savings Goals
  router.post("/ledger/goals", requireSession, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.id;
    const title = sanitizeStr(req.body?.title, 80);
    const targetAmount = clampPosAmount(req.body?.targetAmount);
    const currentAmount = clampNonNegAmount(req.body?.currentAmount ?? 0);
    const targetDate = sanitizeStr(req.body?.targetDate, 10);

    if (!title || targetAmount === null || currentAmount === null || !DATE_REGEX.test(targetDate)) {
      res.status(400).json({ error: "Invalid savings goal fields." });
      return;
    }

    const now = new Date().toISOString();
    const record: StoredGoal = {
      id: `goal_${crypto.randomUUID()}`,
      userId: uid,
      title,
      targetAmount,
      currentAmount,
      targetDate,
      status: currentAmount >= targetAmount ? "completed" : "active",
      createdAt: now,
      updatedAt: now,
    };

    const store = readStore(storePath);
    store.goals.push(record);
    writeStore(storePath, store);
    res.status(201).json({ goal: record });
  });

  router.put("/ledger/goals/:id", requireSession, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.id;
    const id = req.params.id;
    const title = sanitizeStr(req.body?.title, 80);
    const targetAmount = clampPosAmount(req.body?.targetAmount);
    const currentAmount = clampNonNegAmount(req.body?.currentAmount ?? 0);
    const targetDate = sanitizeStr(req.body?.targetDate, 10);

    if (!title || targetAmount === null || currentAmount === null || !DATE_REGEX.test(targetDate)) {
      res.status(400).json({ error: "Invalid savings goal fields." });
      return;
    }

    const store = readStore(storePath);
    const idx = store.goals.findIndex((g) => g.id === id && g.userId === uid);
    if (idx === -1) {
      res.status(404).json({ error: "Savings goal not found." });
      return;
    }
    if (store.goals[idx].status === "completed") {
      res.status(400).json({ error: "Completed savings goals cannot be modified." });
      return;
    }

    store.goals[idx] = {
      ...store.goals[idx],
      title,
      targetAmount,
      currentAmount,
      targetDate,
      status: currentAmount >= targetAmount ? "completed" : "active",
      updatedAt: new Date().toISOString(),
    };
    writeStore(storePath, store);
    res.json({ goal: store.goals[idx] });
  });

  router.post(
    "/ledger/goals/:id/contribute",
    requireSession,
    (req: AuthedRequest, res: Response) => {
      const uid = req.authUser!.id;
      const id = req.params.id;
      const addAmount = clampPosAmount(req.body?.addAmount);
      if (addAmount === null) {
        res.status(400).json({ error: "Contribution must be a positive amount." });
        return;
      }

      const store = readStore(storePath);
      const idx = store.goals.findIndex((g) => g.id === id && g.userId === uid);
      if (idx === -1) {
        res.status(404).json({ error: "Savings goal not found." });
        return;
      }
      if (store.goals[idx].status === "completed") {
        res.status(400).json({ error: "Goal is already completed." });
        return;
      }

      const nextAmount = Math.min(
        MAX_AMOUNT,
        Math.round((store.goals[idx].currentAmount + addAmount) * 100) / 100
      );
      store.goals[idx] = {
        ...store.goals[idx],
        currentAmount: nextAmount,
        status: nextAmount >= store.goals[idx].targetAmount ? "completed" : "active",
        updatedAt: new Date().toISOString(),
      };
      writeStore(storePath, store);
      res.json({ goal: store.goals[idx] });
    }
  );

  router.delete("/ledger/goals/:id", requireSession, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.id;
    const id = req.params.id;
    const store = readStore(storePath);
    const before = store.goals.length;
    store.goals = store.goals.filter((g) => !(g.id === id && g.userId === uid));
    if (store.goals.length === before) {
      res.status(404).json({ error: "Savings goal not found." });
      return;
    }
    writeStore(storePath, store);
    res.json({ ok: true });
  });

  return router;
}
