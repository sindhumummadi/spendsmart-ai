import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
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
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [incomes, setIncomes] = useState<IncomeRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [budgets, setBudgets] = useState<CategoryBudgetRecord[]>([]);
  const [goals, setGoals] = useState<SavingsGoalRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [asyncError, setAsyncError] = useState<Error | null>(null);

  // Throw Firestore errors cleanly to React ErrorBoundary
  if (asyncError) {
    throw asyncError;
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setIncomes([]);
        setExpenses([]);
        setBudgets([]);
        setGoals([]);
        setDataLoading(false);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;
  const isVerified = Boolean(user?.emailVerified);

  // Bootstrap user profile and subscribe to real-time collections
  useEffect(() => {
    if (!authReady || !uid || !user || !isVerified) return;

    let cancelled = false;
    setDataLoading(true);

    const userDocRef = doc(db, "users", uid);

    const ensureProfile = async () => {
      try {
        const snap = await getDoc(userDocRef);
        if (!snap.exists() && !cancelled) {
          const fallbackName = sanitizeString(
            user.displayName || user.email?.split("@")[0] || "Student",
            SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH,
            "Student"
          );
          const safeEmail = sanitizeString(
            user.email || "user@spendsmart.app",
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
        const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<IncomeRecord, "id">) }));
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
        const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExpenseRecord, "id">) }));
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
  }, [authReady, uid, user, isVerified]);

  const refreshUser = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    setUser({ ...auth.currentUser } as User);
  }, []);

  const ensureUserProfileDoc = useCallback(async () => {
    if (!uid || !user) return;
    const userDocRef = doc(db, "users", uid);
    const snap = await getDoc(userDocRef);
    if (!snap.exists()) {
      const fallbackName = sanitizeString(
        user.displayName || user.email?.split("@")[0] || "User",
        SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH,
        "User"
      );
      const safeEmail = sanitizeString(
        user.email || "user@spendsmart.app",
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
  }, [uid, user]);

  const updateMonthlyLimit = useCallback(
    async (monthlyLimit: number) => {
      if (!uid) return;
      const path = `users/${uid}`;
      try {
        await ensureUserProfileDoc();
        await updateDoc(doc(db, "users", uid), {
          monthlyLimit: clampAmount(monthlyLimit, 0),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, ensureUserProfileDoc]
  );

  const addIncome = useCallback(
    async (payload: { source: string; amount: number; date: string; description: string }) => {
      if (!uid) return;
      const cleanSource = sanitizeString(
        payload.source,
        SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH,
        "Income"
      );
      const cleanAmount = clampAmount(payload.amount, 1);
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

      const path = `users/${uid}/incomes`;
      try {
        await ensureUserProfileDoc();
        await addDoc(collection(db, path), {
          userId: uid,
          source: cleanSource,
          amount: cleanAmount,
          date: payload.date,
          description: sanitizeString(payload.description, SCHEMA_CONSTRAINTS.MAX_NOTES_LENGTH, ""),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [uid, incomes, ensureUserProfileDoc]
  );

  const updateIncome = useCallback(
    async (
      id: string,
      payload: { source: string; amount: number; date: string; description: string }
    ) => {
      if (!uid) return;
      const cleanSource = sanitizeString(
        payload.source,
        SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH,
        "Income"
      );
      const cleanAmount = clampAmount(payload.amount, 1);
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

      const path = `users/${uid}/incomes/${id}`;
      try {
        await updateDoc(doc(db, `users/${uid}/incomes`, id), {
          source: cleanSource,
          amount: cleanAmount,
          date: payload.date,
          description: sanitizeString(payload.description, SCHEMA_CONSTRAINTS.MAX_NOTES_LENGTH, ""),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, incomes]
  );

  const deleteIncome = useCallback(
    async (id: string) => {
      if (!uid) return;
      const path = `users/${uid}/incomes/${id}`;
      try {
        await deleteDoc(doc(db, `users/${uid}/incomes`, id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid]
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
      if (!uid) return;
      const cleanName = sanitizeString(payload.name, SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH, "Expense");
      const cleanAmount = clampAmount(payload.amount, 1);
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

      const path = `users/${uid}/expenses`;
      try {
        await ensureUserProfileDoc();
        await addDoc(collection(db, path), {
          userId: uid,
          name: cleanName,
          amount: cleanAmount,
          category: payload.category,
          paymentMethod: payload.paymentMethod,
          date: payload.date,
          notes: sanitizeString(payload.notes, SCHEMA_CONSTRAINTS.MAX_NOTES_LENGTH, ""),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [uid, expenses, ensureUserProfileDoc]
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
      if (!uid) return;
      const cleanName = sanitizeString(payload.name, SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH, "Expense");
      const cleanAmount = clampAmount(payload.amount, 1);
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

      const path = `users/${uid}/expenses/${id}`;
      try {
        await updateDoc(doc(db, `users/${uid}/expenses`, id), {
          name: cleanName,
          amount: cleanAmount,
          category: payload.category,
          paymentMethod: payload.paymentMethod,
          date: payload.date,
          notes: sanitizeString(payload.notes, SCHEMA_CONSTRAINTS.MAX_NOTES_LENGTH, ""),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, expenses]
  );

  const deleteExpense = useCallback(
    async (id: string) => {
      if (!uid) return;
      const path = `users/${uid}/expenses/${id}`;
      try {
        await deleteDoc(doc(db, `users/${uid}/expenses`, id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  const saveCategoryBudget = useCallback(
    async (payload: { category: ExpenseCategory; month: string; limitAmount: number }) => {
      if (!uid) return;
      const docId = `${payload.month}_${payload.category.replace(/\s+/g, "_")}`;
      const path = `users/${uid}/budgets/${docId}`;
      const existing = budgets.find((b) => b.id === docId);
      try {
        await ensureUserProfileDoc();
        if (existing) {
          await updateDoc(doc(db, `users/${uid}/budgets`, docId), {
            category: payload.category,
            month: payload.month,
            limitAmount: clampAmount(payload.limitAmount, 1),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, `users/${uid}/budgets`, docId), {
            userId: uid,
            category: payload.category,
            month: payload.month,
            limitAmount: clampAmount(payload.limitAmount, 1),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [uid, budgets, ensureUserProfileDoc]
  );

  const deleteCategoryBudget = useCallback(
    async (id: string) => {
      if (!uid) return;
      const path = `users/${uid}/budgets/${id}`;
      try {
        await deleteDoc(doc(db, `users/${uid}/budgets`, id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  const addSavingsGoal = useCallback(
    async (payload: {
      title: string;
      targetAmount: number;
      currentAmount: number;
      targetDate: string;
    }) => {
      if (!uid) return;
      const path = `users/${uid}/savingsGoals`;
      const target = clampAmount(payload.targetAmount, 1);
      const current = clampAmount(payload.currentAmount, 0);
      const status = current >= target ? "completed" : "active";
      try {
        await ensureUserProfileDoc();
        await addDoc(collection(db, path), {
          userId: uid,
          title: sanitizeString(payload.title, SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH, "Savings Goal"),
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
    },
    [uid, ensureUserProfileDoc]
  );

  const contributeToGoal = useCallback(
    async (goal: SavingsGoalRecord, addAmount: number) => {
      if (!uid || goal.status === "completed") return;
      const path = `users/${uid}/savingsGoals/${goal.id}`;
      const nextAmount = clampAmount(goal.currentAmount + addAmount, 0);
      const nextStatus = nextAmount >= goal.targetAmount ? "completed" : "active";
      try {
        await updateDoc(doc(db, `users/${uid}/savingsGoals`, goal.id), {
          currentAmount: nextAmount,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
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
      if (!uid || goal.status === "completed") return;
      const path = `users/${uid}/savingsGoals/${goal.id}`;
      const target = clampAmount(payload.targetAmount, 1);
      const current = clampAmount(payload.currentAmount, 0);
      const nextStatus = current >= target ? "completed" : "active";
      try {
        await updateDoc(doc(db, `users/${uid}/savingsGoals`, goal.id), {
          title: sanitizeString(payload.title, SCHEMA_CONSTRAINTS.MAX_NAME_LENGTH, "Savings Goal"),
          targetAmount: target,
          currentAmount: current,
          targetDate: payload.targetDate,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const deleteSavingsGoal = useCallback(
    async (id: string) => {
      if (!uid) return;
      const path = `users/${uid}/savingsGoals/${id}`;
      try {
        await deleteDoc(doc(db, `users/${uid}/savingsGoals`, id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  return {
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
  };
}
