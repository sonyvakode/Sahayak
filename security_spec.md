# Security Specification — SahayakSHG Firestore Rules (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Catch-All:** Every unmapped Firestore path rejects all reads and writes (`allow read, write: if false;`).
2. **Verified Identity:** Every write requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Owner & Master Gate Isolation:**
   - `/users/{userId}` is readable and writable only by `userId == request.auth.uid` or `isAdmin()`.
   - `/users/{userId}/datasets/{datasetId}` verifies parent `/users/{userId}` exists (`exists(...)`) and `ownerId == userId == request.auth.uid`.
   - `/users/{userId}/datasets/{datasetId}/rows/{rowId}` verifies parent dataset exists (`exists(...)`) and `datasetId` matches path `{datasetId}` and `ownerId == userId`.
   - `/users/{userId}/orders/{orderId}` verifies parent `/users/{userId}` exists and `ownerId == userId`.
4. **Privilege Escalation Guard:** Non-admin users cannot promote themselves via `/admins/{userId}` or alter `ownerId`/`uid`/`createdAt`.
5. **Terminal State Lock:** Once a `/users/{userId}/orders/{orderId}` reaches `status == 'completed'`, non-admin users cannot alter it back to an active status.
6. **Strict Schema & Bounded Arrays:** Every collection validates required keys, exact allowed keys (`hasOnly`), string length limits, ID regex (`^[a-zA-Z0-9_\\-]+$`), and server timestamps (`request.time`).

---

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Unauthenticated Read:** `getDoc('/users/u1')` with `auth = null` -> DENIED.
2. **Unverified Email Write:** `setDoc('/users/u1', validUser)` with `email_verified: false` -> DENIED.
3. **Cross-User PII Read:** `getDoc('/users/u2')` signed in as `u1` -> DENIED.
4. **Identity Spoofing on Create:** `setDoc('/users/u1/datasets/ds1', { ownerId: 'u2', ... })` signed in as `u1` -> DENIED.
5. **Ghost / Shadow Field Injection:** `setDoc('/users/u1', { ...validUser, isAdmin: true })` -> DENIED (`hasOnly` check).
6. **ID Poisoning (Oversized / Invalid Path ID):** `setDoc('/users/u1/datasets/' + 'a'.repeat(200), ...)` or `'bad/id$'` -> DENIED (`isValidId`).
7. **Orphan Subcollection Row:** `setDoc('/users/u1/datasets/missing_ds/rows/r1', validRow)` when parent dataset does not exist -> DENIED (`exists()` check).
8. **Dataset ID Mismatch:** `setDoc('/users/u1/datasets/ds1/rows/r1', { datasetId: 'ds2', ... })` -> DENIED.
9. **Client Timestamp Forgery:** `setDoc('/users/u1/orders/ord1', { ..., createdAt: '2020-01-01T00:00:00Z' })` -> DENIED (`request.time` check).
10. **Immutable Owner Tampering:** `updateDoc('/users/u1/orders/ord1', { ownerId: 'u2', updatedAt: serverTimestamp() })` -> DENIED.
11. **Terminal Order Reopen:** `updateDoc('/users/u1/orders/ord1', { status: 'in_progress', updatedAt: serverTimestamp() })` when `existing().status == 'completed'` -> DENIED.
12. **Unbounded Array / Resource Exhaustion:** `setDoc('/users/u1/datasets/ds1', { columns: Array(100).fill('col'), ... })` -> DENIED (`columns.size() <= 40`).
