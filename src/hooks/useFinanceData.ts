import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged, signOut as firebaseSignOut, User } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../lib/firebase";
import { isDuplicateExpense, isDuplicateIncome } from "../lib/financeAnalytics";
import {
  CategoryBudgetRecord,
  ExpenseCategory,
  ExpenseRecord,
  IncomeRecord,
  PaymentMethod,
  SavingsGoalRecord,
  SCHEMA_CONSTRAINTS,
  UserProfile,
} from "../types/finance";

export type AuthMode = "none" | "firebase" | "server" | "guest";

const GUEST_ACTIVE_KEY = "spendsmart_guest_active";
const GUEST_DATA_KEY = "spendsmart_guest_ledger_v1";

interface GuestLedgerStore {
  monthlyLimit: number;
  incomes: IncomeRecord[];
  expenses: ExpenseRecord[];
  budgets: CategoryBudgetRecord[];
  goals: SavingsGoalRecord[];
}

function readGuestLedger(): GuestLedgerStore {
  try {
    const raw = localStorage.getItem(GUEST_DATA_KEY);
    if (!raw) {
      return { monthlyLimit: 0, incomes: [], expenses: [], budgets: [], goals: [] };
    }
    const parsed = JSON.parse(raw) as Partial<GuestLedgerStore>;
    return {
      monthlyLimit: typeof parsed.monthlyLimit === "number" ? parsed.monthlyLimit : 0,
      incomes: Array.isArray(parsed.incomes) ? parsed.incomes : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
    };
  } catch {
    return { monthlyLimit: 0, incomes: [], expenses: [], budgets: [], goals: [] };
  }
}

function writeGuestLedger(data: GuestLedgerStore): void {
  localStorage.setItem(GUEST_DATA_KEY, JSON.stringify(data));
}

function sanitizeString(val: string, maxLen: number, fallback = ""): string {
  const trimmed = (val || "").trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function clampAmount(val: number, min = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.min(SCHEMA_CONSTRAINTS.MAX_AMOUNT, Math.max(min, Math.round(num * 100) / 100));
}

export function useFinanceData() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseReady, setFirebaseReady] = useState(false);

  const [serverUser, setServerUser] = useState<UserProfile | null>(null);
  const [serverToken, setServerToken] = useState<string | null>(null);
  const [serverReady, setServerReady] = useState(false);

  const [isGuest, setIsGuest] = useState<boolean>(() => {
    try {
      return localStorage.getItem(GUEST_ACTIVE_KEY) === "true";
    } catch {
      return false;
    }
  });

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [incomes, setIncomes] = useState<IncomeRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [budgets, setBudgets] = useState<CategoryBudgetRecord[]>([]);
  const [goals, setGoals] = useState<SavingsGoalRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [asyncError, setAsyncError] = useState<Error | null>(null);

  if (asyncError) {
    throw asyncError;
  }

  // 1. Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setFirebaseReady(true);
    });
    return unsub;
  }, []);

  // 2. Check existing server session cookie
  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((data: { user?: UserProfile | null }) => {
        if (!active) return;
        setServerUser(data.user || null);
        setServerReady(true);
      })
      .catch(() => {
        if (!active) return;
        setServerReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const authReady = firebaseReady && serverReady;
  const firebaseVerified = Boolean(firebaseUser && firebaseUser.emailVerified);

  let authMode: AuthMode = "none";
  if (firebaseVerified) {
    authMode = "firebase";
  } else if (serverUser) {
    authMode = "server";
  } else if (isGuest) {
    authMode = "guest";
  }

  const serverFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const headers = new Headers(options.headers || {});
      headers.set("Content-Type", "application/json");
      headers.set("X-Requested-With", "SpendSmart-Web");
      if (serverToken) {
        headers.set("Authorization", `Bearer ${serverToken}`);
      }
      const res = await fetch(url, {
        ...options,
        headers,
        credentials: "include",
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      return json;
    },
    [serverToken]
  );

  // Sync ledger when authMode changes
  useEffect(() => {
    if (!authReady) return;

    if (authMode === "none") {
      setProfile(null);
      setIncomes([]);
      setExpenses([]);
      setBudgets([]);
      setGoals([]);
      setDataLoading(false);
      return;
    }

    if (authMode === "guest") {
      const guestData = readGuestLedger();
      setProfile({
        uid: "guest",
        displayName: "Guest User",
        email: "Saved locally in this browser",
        monthlyLimit: guestData.monthlyLimit,
      });
      setIncomes([...guestData.incomes].sort((a, b) => b.date.localeCompare(a.date)));
      setExpenses([...guestData.expenses].sort((a, b) => b.date.localeCompare(a.date)));
      setBudgets(guestData.budgets);
      setGoals([...guestData.goals].sort((a, b) => a.targetDate.localeCompare(b.targetDate)));
      setDataLoading(false);
      return;
    }

    if (authMode === "server") {
      let cancelled = false;
      setDataLoading(true);
      serverFetch("/api/ledger")
        .then((data) => {
          if (cancelled) return;
          const typed = data as {
            profile: UserProfile;
            incomes: IncomeRecord[];
            expenses: ExpenseRecord[];
            budgets: CategoryBudgetRecord[];
            goals: SavingsGoalRecord[];
          };
          setProfile(typed.profile);
          setIncomes(typed.incomes || []);
          setExpenses(typed.expenses || []);
          setBudgets(typed.budgets || []);
          setGoals(typed.goals || []);
        })
        .catch((err) => {
          if (!cancelled) {
            console.error("Failed to load server ledger:", err);
          }
        })
        .finally(() => {
          if (!cancelled) setDataLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }

    // authMode === "firebase"
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    let cancelled = false;
    setDataLoading(true);

    const userDocRef = doc(db, "users", uid);
    const ensureProfile = async () => {
      try {
        const snap = await getDoc(userDocRef);
        if (!snap.exists() && !cancelled) {
          const fallbackName = sanitizeString(
            firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "User",
            SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH,
            "User"
          );
          const safeEmail = sanitizeString(
            firebaseUser.email || "user@spendsmart.app",
            SCHEMA_CONSTRAINTS.MAX_EMAIL_LENGTH,
            "user@spendsmart.app"
          );
          await setDoc(userDocRef, {
            uid,
            displayName: fallbackName,
            email: safeEmail,
            monthlyLimit: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        if (!cancelled) {
          try {
            handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
          } catch (wrapped) {
            setAsyncError(wrapped as Error);
          }
        }
      }
    };

    ensureProfile();

    const unsubProfile = onSnapshot(
      userDocRef,
      (docSnap) => {
        if (docSnap.exists()) {
          setProfile(docSnap.data() as UserProfile);
        }
        setDataLoading(false);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        } catch (wrapped) {
          setAsyncError(wrapped as Error);
        }
      }
    );

    const incomesPath = `users/${uid}/incomes`;
    const unsubIncomes = onSnapshot(
      query(collection(db, incomesPath), where("userId", "==", uid), limit(250)),
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<IncomeRecord, "id">),
        }));
        rows.sort((a, b) => b.date.localeCompare(a.date));
        setIncomes(rows);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, incomesPath);
        } catch (wrapped) {
          setAsyncError(wrapped as Error);
        }
      }
    );

    const expensesPath = `users/${uid}/expenses`;
    const unsubExpenses = onSnapshot(
      query(collection(db, expensesPath), where("userId", "==", uid), limit(500)),
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ExpenseRecord, "id">),
        }));
        rows.sort((a, b) => b.date.localeCompare(a.date));
        setExpenses(rows);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, expensesPath);
        } catch (wrapped) {
          setAsyncError(wrapped as Error);
        }
      }
    );

    const budgetsPath = `users/${uid}/budgets`;
    const unsubBudgets = onSnapshot(
      query(collection(db, budgetsPath), where("userId", "==", uid), limit(100)),
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CategoryBudgetRecord, "id">),
        }));
        setBudgets(rows);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, budgetsPath);
        } catch (wrapped) {
          setAsyncError(wrapped as Error);
        }
      }
    );

    const goalsPath = `users/${uid}/savingsGoals`;
    const unsubGoals = onSnapshot(
      query(collection(db, goalsPath), where("userId", "==", uid), limit(50)),
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SavingsGoalRecord, "id">),
        }));
        rows.sort((a, b) => a.targetDate.localeCompare(b.targetDate));
        setGoals(rows);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, goalsPath);
        } catch (wrapped) {
          setAsyncError(wrapped as Error);
        }
      }
    );

    return () => {
      cancelled = true;
      unsubProfile();
      unsubIncomes();
      unsubExpenses();
      unsubBudgets();
      unsubGoals();
    };
  }, [authReady, authMode, firebaseUser, serverFetch]);

  // Auth Actions
  const registerWithEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
      const data = (await serverFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ displayName, email, password }),
      })) as { user: UserProfile; token: string };
      localStorage.removeItem(GUEST_ACTIVE_KEY);
      setIsGuest(false);
      setServerToken(data.token);
      setServerUser(data.user);
    },
    [serverFetch]
  );

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      const data = (await serverFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      })) as { user: UserProfile; token: string };
      localStorage.removeItem(GUEST_ACTIVE_KEY);
      setIsGuest(false);
      setServerToken(data.token);
      setServerUser(data.user);
    },
    [serverFetch]
  );

  const continueAsGuest = useCallback(() => {
    localStorage.setItem(GUEST_ACTIVE_KEY, "true");
    setIsGuest(true);
  }, []);

  const signOutAll = useCallback(async () => {
    localStorage.removeItem(GUEST_ACTIVE_KEY);
    setIsGuest(false);
    setServerToken(null);
    setServerUser(null);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "X-Requested-With": "SpendSmart-Web" },
        credentials: "include",
      });
    } catch {
      // ignore network error on logout
    }
    if (auth.currentUser) {
      await firebaseSignOut(auth);
    }
  }, []);

  const fbUid = firebaseUser?.uid ?? null;

  const ensureFirebaseUserDoc = useCallback(async () => {
    if (!fbUid || !firebaseUser) return;
    const userDocRef = doc(db, "users", fbUid);
    const snap = await getDoc(userDocRef);
    if (!snap.exists()) {
      const fallbackName = sanitizeString(
        firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "User",
        SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH,
        "User"
      );
      const safeEmail = sanitizeString(
        firebaseUser.email || "user@spendsmart.app",
        SCHEMA_CONSTRAINTS.MAX_EMAIL_LENGTH,
        "user@spendsmart.app"
      );
      await setDoc(userDocRef, {
        uid: fbUid,
        displayName: fallbackName,
        email: safeEmail,
        monthlyLimit: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }, [fbUid, firebaseUser]);

  // Ledger Mutations
  const updateMonthlyLimit = useCallback(
    async (monthlyLimit: number) => {
      const cleanLimit = clampAmount(monthlyLimit, 0);
      if (authMode === "guest") {
        const store = readGuestLedger();
        store.monthlyLimit = cleanLimit;
        writeGuestLedger(store);
        setProfile((prev) => (prev ? { ...prev, monthlyLimit: cleanLimit } : prev));
        return;
      }
      if (authMode === "server") {
        const data = (await serverFetch("/api/ledger/profile", {
          method: "PATCH",
          body: JSON.stringify({ monthlyLimit: cleanLimit }),
        })) as { profile: UserProfile };
        setProfile(data.profile);
        return;
      }
      if (authMode === "firebase" && fbUid) {
        const path = `users/${fbUid}`;
        try {
          await ensureFirebaseUserDoc();
          await updateDoc(doc(db, "users", fbUid), {
            monthlyLimit: cleanLimit,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
    },
    [authMode, fbUid, ensureFirebaseUserDoc, serverFetch]
  );

  const addIncome = useCallback(
    async (payload: { source: string; amount: number; date: string; description: string }) => {
      const cleanSource = sanitizeString(
        payload.source,
        SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH,
        "Income"
      );
      const cleanAmount = clampAmount(payload.amount, 1);
      const cleanDesc = sanitizeString(payload.description, SCHEMA_CONSTRAINTS.MAX_NOTES_LENGTH, "");

      if (
        isDuplicateIncome(incomes, {
          source: cleanSource,
          amount: cleanAmount,
          date: payload.date,
        })
      ) {
        throw new Error(
          "Duplicate income prevented: an entry with the same source, amount, and date already exists."
        );
      }

      if (authMode === "guest") {
        const store = readGuestLedger();
        const record: IncomeRecord = {
          id: `inc_${crypto.randomUUID()}`,
          userId: "guest",
          source: cleanSource,
          amount: cleanAmount,
          date: payload.date,
          description: cleanDesc,
        };
        store.incomes.push(record);
        writeGuestLedger(store);
        setIncomes([...store.incomes].sort((a, b) => b.date.localeCompare(a.date)));
        return;
      }

      if (authMode === "server") {
        const data = (await serverFetch("/api/ledger/incomes", {
          method: "POST",
          body: JSON.stringify({
            source: cleanSource,
            amount: cleanAmount,
            date: payload.date,
            description: cleanDesc,
          }),
        })) as { income: IncomeRecord };
        setIncomes((prev) =>
          [data.income, ...prev].sort((a, b) => b.date.localeCompare(a.date))
        );
        return;
      }

      if (authMode === "firebase" && fbUid) {
        const path = `users/${fbUid}/incomes`;
        try {
          await ensureFirebaseUserDoc();
          await addDoc(collection(db, path), {
            userId: fbUid,
            source: cleanSource,
            amount: cleanAmount,
            date: payload.date,
            description: cleanDesc,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }
    },
    [authMode, fbUid, incomes, ensureFirebaseUserDoc, serverFetch]
  );

  const updateIncome = useCallback(
    async (
      id: string,
      payload: { source: string; amount: number; date: string; description: string }
    ) => {
      const cleanSource = sanitizeString(
        payload.source,
        SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH,
        "Income"
      );
      const cleanAmount = clampAmount(payload.amount, 1);
      const cleanDesc = sanitizeString(payload.description, SCHEMA_CONSTRAINTS.MAX_NOTES_LENGTH, "");

      if (
        isDuplicateIncome(
          incomes,
          { source: cleanSource, amount: cleanAmount, date: payload.date },
          id
        )
      ) {
        throw new Error(
          "Duplicate income prevented: another entry already has the same source, amount, and date."
        );
      }

      if (authMode === "guest") {
        const store = readGuestLedger();
        store.incomes = store.incomes.map((item) =>
          item.id === id
            ? {
                ...item,
                source: cleanSource,
                amount: cleanAmount,
                date: payload.date,
                description: cleanDesc,
              }
            : item
        );
        writeGuestLedger(store);
        setIncomes([...store.incomes].sort((a, b) => b.date.localeCompare(a.date)));
        return;
      }

      if (authMode === "server") {
        const data = (await serverFetch(`/api/ledger/incomes/${id}`, {
          method: "PUT",
          body: JSON.stringify({
            source: cleanSource,
            amount: cleanAmount,
            date: payload.date,
            description: cleanDesc,
          }),
        })) as { income: IncomeRecord };
        setIncomes((prev) =>
          prev
            .map((item) => (item.id === id ? data.income : item))
            .sort((a, b) => b.date.localeCompare(a.date))
        );
        return;
      }

      if (authMode === "firebase" && fbUid) {
        const path = `users/${fbUid}/incomes/${id}`;
        try {
          await updateDoc(doc(db, `users/${fbUid}/incomes`, id), {
            source: cleanSource,
            amount: cleanAmount,
            date: payload.date,
            description: cleanDesc,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
    },
    [authMode, fbUid, incomes, serverFetch]
  );

  const deleteIncome = useCallback(
    async (id: string) => {
      if (authMode === "guest") {
        const store = readGuestLedger();
        store.incomes = store.incomes.filter((i) => i.id !== id);
        writeGuestLedger(store);
        setIncomes([...store.incomes].sort((a, b) => b.date.localeCompare(a.date)));
        return;
      }
      if (authMode === "server") {
        await serverFetch(`/api/ledger/incomes/${id}`, { method: "DELETE" });
        setIncomes((prev) => prev.filter((i) => i.id !== id));
        return;
      }
      if (authMode === "firebase" && fbUid) {
        const path = `users/${fbUid}/incomes/${id}`;
        try {
          await deleteDoc(doc(db, `users/${fbUid}/incomes`, id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }
    },
    [authMode, fbUid, serverFetch]
  );

  const addExpense = useCallback(
    async (payload: {
      name: string;
      amount: number;
      category: ExpenseCategory;
      paymentMethod: PaymentMethod;
      date: string;
      notes: string;
    }) => {
      const cleanName = sanitizeString(payload.name, SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH, "Expense");
      const cleanAmount = clampAmount(payload.amount, 1);
      const cleanNotes = sanitizeString(payload.notes, SCHEMA_CONSTRAINTS.MAX_NOTES_LENGTH, "");

      if (
        isDuplicateExpense(expenses, {
          name: cleanName,
          amount: cleanAmount,
          category: payload.category,
          date: payload.date,
        })
      ) {
        throw new Error(
          "Duplicate expense prevented: an entry with the same name, category, amount, and date already exists."
        );
      }

      if (authMode === "guest") {
        const store = readGuestLedger();
        const record: ExpenseRecord = {
          id: `exp_${crypto.randomUUID()}`,
          userId: "guest",
          name: cleanName,
          amount: cleanAmount,
          category: payload.category,
          paymentMethod: payload.paymentMethod,
          date: payload.date,
          notes: cleanNotes,
        };
        store.expenses.push(record);
        writeGuestLedger(store);
        setExpenses([...store.expenses].sort((a, b) => b.date.localeCompare(a.date)));
        return;
      }

      if (authMode === "server") {
        const data = (await serverFetch("/api/ledger/expenses", {
          method: "POST",
          body: JSON.stringify({
            name: cleanName,
            amount: cleanAmount,
            category: payload.category,
            paymentMethod: payload.paymentMethod,
            date: payload.date,
            notes: cleanNotes,
          }),
        })) as { expense: ExpenseRecord };
        setExpenses((prev) =>
          [data.expense, ...prev].sort((a, b) => b.date.localeCompare(a.date))
        );
        return;
      }

      if (authMode === "firebase" && fbUid) {
        const path = `users/${fbUid}/expenses`;
        try {
          await ensureFirebaseUserDoc();
          await addDoc(collection(db, path), {
            userId: fbUid,
            name: cleanName,
            amount: cleanAmount,
            category: payload.category,
            paymentMethod: payload.paymentMethod,
            date: payload.date,
            notes: cleanNotes,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }
    },
    [authMode, fbUid, expenses, ensureFirebaseUserDoc, serverFetch]
  );

  const updateExpense = useCallback(
    async (
      id: string,
      payload: {
        name: string;
        amount: number;
        category: ExpenseCategory;
        paymentMethod: PaymentMethod;
        date: string;
        notes: string;
      }
    ) => {
      const cleanName = sanitizeString(payload.name, SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH, "Expense");
      const cleanAmount = clampAmount(payload.amount, 1);
      const cleanNotes = sanitizeString(payload.notes, SCHEMA_CONSTRAINTS.MAX_NOTES_LENGTH, "");

      if (
        isDuplicateExpense(
          expenses,
          {
            name: cleanName,
            amount: cleanAmount,
            category: payload.category,
            date: payload.date,
          },
          id
        )
      ) {
        throw new Error(
          "Duplicate expense prevented: another entry already has the same name, category, amount, and date."
        );
      }

      if (authMode === "guest") {
        const store = readGuestLedger();
        store.expenses = store.expenses.map((item) =>
          item.id === id
            ? {
                ...item,
                name: cleanName,
                amount: cleanAmount,
                category: payload.category,
                paymentMethod: payload.paymentMethod,
                date: payload.date,
                notes: cleanNotes,
              }
            : item
        );
        writeGuestLedger(store);
        setExpenses([...store.expenses].sort((a, b) => b.date.localeCompare(a.date)));
        return;
      }

      if (authMode === "server") {
        const data = (await serverFetch(`/api/ledger/expenses/${id}`, {
          method: "PUT",
          body: JSON.stringify({
            name: cleanName,
            amount: cleanAmount,
            category: payload.category,
            paymentMethod: payload.paymentMethod,
            date: payload.date,
            notes: cleanNotes,
          }),
        })) as { expense: ExpenseRecord };
        setExpenses((prev) =>
          prev
            .map((item) => (item.id === id ? data.expense : item))
            .sort((a, b) => b.date.localeCompare(a.date))
        );
        return;
      }

      if (authMode === "firebase" && fbUid) {
        const path = `users/${fbUid}/expenses/${id}`;
        try {
          await updateDoc(doc(db, `users/${fbUid}/expenses`, id), {
            name: cleanName,
            amount: cleanAmount,
            category: payload.category,
            paymentMethod: payload.paymentMethod,
            date: payload.date,
            notes: cleanNotes,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
    },
    [authMode, fbUid, expenses, serverFetch]
  );

  const deleteExpense = useCallback(
    async (id: string) => {
      if (authMode === "guest") {
        const store = readGuestLedger();
        store.expenses = store.expenses.filter((e) => e.id !== id);
        writeGuestLedger(store);
        setExpenses([...store.expenses].sort((a, b) => b.date.localeCompare(a.date)));
        return;
      }
      if (authMode === "server") {
        await serverFetch(`/api/ledger/expenses/${id}`, { method: "DELETE" });
        setExpenses((prev) => prev.filter((e) => e.id !== id));
        return;
      }
      if (authMode === "firebase" && fbUid) {
        const path = `users/${fbUid}/expenses/${id}`;
        try {
          await deleteDoc(doc(db, `users/${fbUid}/expenses`, id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }
    },
    [authMode, fbUid, serverFetch]
  );

  const saveCategoryBudget = useCallback(
    async (payload: { category: ExpenseCategory; month: string; limitAmount: number }) => {
      const docId = `${payload.month}_${payload.category.replace(/\s+/g, "_")}`;
      const cleanLimit = clampAmount(payload.limitAmount, 1);

      if (authMode === "guest") {
        const store = readGuestLedger();
        const exists = store.budgets.some((b) => b.id === docId);
        if (exists) {
          store.budgets = store.budgets.map((b) =>
            b.id === docId ? { ...b, limitAmount: cleanLimit } : b
          );
        } else {
          store.budgets.push({
            id: docId,
            userId: "guest",
            category: payload.category,
            month: payload.month,
            limitAmount: cleanLimit,
          });
        }
        writeGuestLedger(store);
        setBudgets([...store.budgets]);
        return;
      }

      if (authMode === "server") {
        const data = (await serverFetch("/api/ledger/budgets", {
          method: "PUT",
          body: JSON.stringify({
            category: payload.category,
            month: payload.month,
            limitAmount: cleanLimit,
          }),
        })) as { budget: CategoryBudgetRecord };
        setBudgets((prev) => {
          const exists = prev.some((b) => b.id === data.budget.id);
          return exists
            ? prev.map((b) => (b.id === data.budget.id ? data.budget : b))
            : [...prev, data.budget];
        });
        return;
      }

      if (authMode === "firebase" && fbUid) {
        const path = `users/${fbUid}/budgets/${docId}`;
        const existing = budgets.find((b) => b.id === docId);
        try {
          await ensureFirebaseUserDoc();
          if (existing) {
            await updateDoc(doc(db, `users/${fbUid}/budgets`, docId), {
              category: payload.category,
              month: payload.month,
              limitAmount: cleanLimit,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(doc(db, `users/${fbUid}/budgets`, docId), {
              userId: fbUid,
              category: payload.category,
              month: payload.month,
              limitAmount: cleanLimit,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      }
    },
    [authMode, fbUid, budgets, ensureFirebaseUserDoc, serverFetch]
  );

  const deleteCategoryBudget = useCallback(
    async (id: string) => {
      if (authMode === "guest") {
        const store = readGuestLedger();
        store.budgets = store.budgets.filter((b) => b.id !== id);
        writeGuestLedger(store);
        setBudgets([...store.budgets]);
        return;
      }
      if (authMode === "server") {
        await serverFetch(`/api/ledger/budgets/${id}`, { method: "DELETE" });
        setBudgets((prev) => prev.filter((b) => b.id !== id));
        return;
      }
      if (authMode === "firebase" && fbUid) {
        const path = `users/${fbUid}/budgets/${id}`;
        try {
          await deleteDoc(doc(db, `users/${fbUid}/budgets`, id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }
    },
    [authMode, fbUid, serverFetch]
  );

  const addSavingsGoal = useCallback(
    async (payload: {
      title: string;
      targetAmount: number;
      currentAmount: number;
      targetDate: string;
    }) => {
      const cleanTitle = sanitizeString(
        payload.title,
        SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH,
        "Savings Goal"
      );
      const target = clampAmount(payload.targetAmount, 1);
      const current = clampAmount(payload.currentAmount, 0);
      const status: "active" | "completed" = current >= target ? "completed" : "active";

      if (authMode === "guest") {
        const store = readGuestLedger();
        store.goals.push({
          id: `goal_${crypto.randomUUID()}`,
          userId: "guest",
          title: cleanTitle,
          targetAmount: target,
          currentAmount: current,
          targetDate: payload.targetDate,
          status,
        });
        writeGuestLedger(store);
        setGoals([...store.goals].sort((a, b) => a.targetDate.localeCompare(b.targetDate)));
        return;
      }

      if (authMode === "server") {
        const data = (await serverFetch("/api/ledger/goals", {
          method: "POST",
          body: JSON.stringify({
            title: cleanTitle,
            targetAmount: target,
            currentAmount: current,
            targetDate: payload.targetDate,
          }),
        })) as { goal: SavingsGoalRecord };
        setGoals((prev) =>
          [...prev, data.goal].sort((a, b) => a.targetDate.localeCompare(b.targetDate))
        );
        return;
      }

      if (authMode === "firebase" && fbUid) {
        const path = `users/${fbUid}/savingsGoals`;
        try {
          await ensureFirebaseUserDoc();
          await addDoc(collection(db, path), {
            userId: fbUid,
            title: cleanTitle,
            targetAmount: target,
            currentAmount: current,
            targetDate: payload.targetDate,
            status,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }
    },
    [authMode, fbUid, ensureFirebaseUserDoc, serverFetch]
  );

  const contributeToGoal = useCallback(
    async (goal: SavingsGoalRecord, addAmount: number) => {
      if (goal.status === "completed") return;
      const nextAmount = clampAmount(goal.currentAmount + addAmount, 0);
      const nextStatus: "active" | "completed" =
        nextAmount >= goal.targetAmount ? "completed" : "active";

      if (authMode === "guest") {
        const store = readGuestLedger();
        store.goals = store.goals.map((g) =>
          g.id === goal.id ? { ...g, currentAmount: nextAmount, status: nextStatus } : g
        );
        writeGuestLedger(store);
        setGoals([...store.goals].sort((a, b) => a.targetDate.localeCompare(b.targetDate)));
        return;
      }

      if (authMode === "server") {
        const data = (await serverFetch(`/api/ledger/goals/${goal.id}/contribute`, {
          method: "POST",
          body: JSON.stringify({ addAmount }),
        })) as { goal: SavingsGoalRecord };
        setGoals((prev) =>
          prev
            .map((g) => (g.id === goal.id ? data.goal : g))
            .sort((a, b) => a.targetDate.localeCompare(b.targetDate))
        );
        return;
      }

      if (authMode === "firebase" && fbUid) {
        const path = `users/${fbUid}/savingsGoals/${goal.id}`;
        try {
          await updateDoc(doc(db, `users/${fbUid}/savingsGoals`, goal.id), {
            currentAmount: nextAmount,
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
    },
    [authMode, fbUid, serverFetch]
  );

  const updateSavingsGoal = useCallback(
    async (
      goal: SavingsGoalRecord,
      payload: {
        title: string;
        targetAmount: number;
        currentAmount: number;
        targetDate: string;
      }
    ) => {
      if (goal.status === "completed") return;
      const cleanTitle = sanitizeString(
        payload.title,
        SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH,
        "Savings Goal"
      );
      const target = clampAmount(payload.targetAmount, 1);
      const current = clampAmount(payload.currentAmount, 0);
      const nextStatus: "active" | "completed" = current >= target ? "completed" : "active";

      if (authMode === "guest") {
        const store = readGuestLedger();
        store.goals = store.goals.map((g) =>
          g.id === goal.id
            ? {
                ...g,
                title: cleanTitle,
                targetAmount: target,
                currentAmount: current,
                targetDate: payload.targetDate,
                status: nextStatus,
              }
            : g
        );
        writeGuestLedger(store);
        setGoals([...store.goals].sort((a, b) => a.targetDate.localeCompare(b.targetDate)));
        return;
      }

      if (authMode === "server") {
        const data = (await serverFetch(`/api/ledger/goals/${goal.id}`, {
          method: "PUT",
          body: JSON.stringify({
            title: cleanTitle,
            targetAmount: target,
            currentAmount: current,
            targetDate: payload.targetDate,
          }),
        })) as { goal: SavingsGoalRecord };
        setGoals((prev) =>
          prev
            .map((g) => (g.id === goal.id ? data.goal : g))
            .sort((a, b) => a.targetDate.localeCompare(b.targetDate))
        );
        return;
      }

      if (authMode === "firebase" && fbUid) {
        const path = `users/${fbUid}/savingsGoals/${goal.id}`;
        try {
          await updateDoc(doc(db, `users/${fbUid}/savingsGoals`, goal.id), {
            title: cleanTitle,
            targetAmount: target,
            currentAmount: current,
            targetDate: payload.targetDate,
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
    },
    [authMode, fbUid, serverFetch]
  );

  const deleteSavingsGoal = useCallback(
    async (id: string) => {
      if (authMode === "guest") {
        const store = readGuestLedger();
        store.goals = store.goals.filter((g) => g.id !== id);
        writeGuestLedger(store);
        setGoals([...store.goals].sort((a, b) => a.targetDate.localeCompare(b.targetDate)));
        return;
      }
      if (authMode === "server") {
        await serverFetch(`/api/ledger/goals/${id}`, { method: "DELETE" });
        setGoals((prev) => prev.filter((g) => g.id !== id));
        return;
      }
      if (authMode === "firebase" && fbUid) {
        const path = `users/${fbUid}/savingsGoals/${id}`;
        try {
          await deleteDoc(doc(db, `users/${fbUid}/savingsGoals`, id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }
    },
    [authMode, fbUid, serverFetch]
  );

  return {
    authReady,
    authMode,
    profile,
    incomes,
    expenses,
    budgets,
    goals,
    dataLoading,
    registerWithEmail,
    loginWithEmail,
    continueAsGuest,
    signOutAll,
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
  };
}
