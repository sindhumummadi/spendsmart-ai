# SpendSmart Firestore Security Specification

## 1. Data Invariants

1. **Strict Ownership & PII Isolation**: Every user document (`/users/{userId}`) and every subcollection document (`incomes`, `expenses`, `budgets`, `savingsGoals`) is strictly private to the authenticated, email-verified user whose `request.auth.uid == userId`. No cross-user reads or list queries are ever allowed.
2. **Parent Existence & Identity Integrity**: Subcollection documents (`incomes`, `expenses`, `budgets`, `savingsGoals`) require the parent `/users/{userId}` profile document to exist (`exists(...)`), and `incoming().userId` must strictly equal both `userId` and `request.auth.uid`.
3. **Strict Key & Size Governance**: Every document enforces exact `hasAll` and `hasOnly` key allowlists on creation and `affectedKeys().hasOnly(...)` on updates, preventing shadow fields (`isAdmin`, `role`) or unbounded string/payload injection.
4. **Numeric & Enum Integrity**: Amounts (`amount`, `limitAmount`, `targetAmount`) must be strictly positive numbers; `monthlyLimit` and `currentAmount` must be non-negative numbers. `category`, `paymentMethod`, and `status` are strictly enum-checked.
5. **Temporal & Terminal State Locking**: `createdAt` and `updatedAt` must equal `request.time` on creation, `createdAt` is immutable on update, `updatedAt == request.time` on update, and a completed `SavingsGoal` (`status == 'completed'`) cannot be mutated back to `'active'` or modified once finalized (must be deleted or a new goal created).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)

1. **Unauthenticated Read/Write**: Reading `/users/userA/expenses/exp1` with `request.auth == null`.
2. **Cross-User Read**: User B (`uid: "userB"`) reading `/users/userA/expenses/exp1`.
3. **Unverified Email Spoofing**: User A with `email_verified: false` creating `/users/userA/expenses/exp1`.
4. **Path ID Poisoning**: Creating `/users/userA/expenses/invalid$id!` with disallowed characters or >128 chars.
5. **Identity Spoofing on Create**: User A creating `/users/userA/incomes/inc1` with `userId: "userB"`.
6. **Shadow Field Injection**: Creating `/users/userA` with an extra field `role: "admin"` or `isPremium: true`.
7. **Orphaned Subcollection Write**: Creating `/users/userA/expenses/exp1` before `/users/userA` exists.
8. **Negative Expense Amount**: Creating `/users/userA/expenses/exp1` with `amount: -500`.
9. **Invalid Category Enum**: Creating `/users/userA/expenses/exp1` with `category: "Gambling"`.
10. **Client Timestamp Forgery**: Creating `/users/userA/incomes/inc1` with backdated `createdAt`.
11. **Immutable Owner Tampering**: Updating `/users/userA/expenses/exp1` to change `userId` or `createdAt`.
12. **Terminal State Re-opening**: Updating a `SavingsGoal` whose `existing().status == 'completed'` to `status: 'active'` or changing `targetAmount`.
