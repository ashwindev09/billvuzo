# Billvuz Firestore Security Specification

## 1. Core Data Invariants
1. **Strict Tenant Isolation**: Every record under `/workspaces/{workspaceId}/*` must carry `ownerId == workspaceId` and is only readable/writable by that exact authenticated owner or a verified platform admin (for workspace `settings`).
2. **Verified Identity**: Write operations require `request.auth != null && request.auth.token.email_verified == true` so spoofed or unverified accounts cannot mutate ledgers.
3. **No Privilege Escalation**: Regular users cannot create or modify `/admins/{uid}`, cannot set `role: 'admin'` on their own `/userProfiles/{uid}`, and cannot clear `isSuspended`.
4. **Immutable Ownership & Temporal Integrity**: `ownerId` and `createdAt` cannot change on update; `createdAt` (on create) and `updatedAt` must equal `request.time`.
5. **Bounded Payloads**: Every string enforces a `.size()` limit; line-item arrays (`items`) on sales and purchases are strictly bounded (`1 <= size <= 50`) with map elements validated.
6. **Terminal State Protection**: Cancelled/refunded sales and cancelled purchases cannot be reopened by non-admin users.
7. **Server-Side List Enforcement**: Every `allow list` verifies `resource.data.ownerId == request.auth.uid` (or `workspaceId == request.auth.uid`) or `isAdmin()`.

## 2. Dirty Dozen Adversarial Payloads
1. **Cross-Tenant Read**: User B attempts `get` on `/workspaces/userA/sales/inv1`. -> `PERMISSION_DENIED`.
2. **Cross-Tenant Write**: User B attempts `create` on `/workspaces/userA/products/p1` with `ownerId: userB`. -> `PERMISSION_DENIED`.
3. **Self-Promoted Admin**: User A attempts `create` on `/userProfiles/userA` with `role: 'admin'`. -> `PERMISSION_DENIED`.
4. **Self-Unsuspend**: Suspended User A attempts `update` on `/userProfiles/userA` setting `isSuspended: false`. -> `PERMISSION_DENIED`.
5. **Shadow Ghost Field**: User A attempts `create` on `/workspaces/userA/categories/c1` with extra `isVerified: true`. -> `PERMISSION_DENIED`.
6. **ID Poisoning**: User A attempts `create` on `/workspaces/userA/products/<200-char-invalid-id>`. -> `PERMISSION_DENIED`.
7. **Value Poisoning**: User A attempts `update` on `/workspaces/userA/products/p1` setting `sellingPrice: -50` or `name: <5000-chars>`. -> `PERMISSION_DENIED`.
8. **Spoofed Admin Email**: Unverified user (`email_verified: false`) with email matching admin attempts `list` on `/userProfiles`. -> `PERMISSION_DENIED`.
9. **Timestamp Forgery**: User A creates a sale with client `createdAt` in 1999 instead of `serverTimestamp()`. -> `PERMISSION_DENIED`.
10. **Immortal Owner Swap**: User A updates a client document changing `ownerId` to `userB`. -> `PERMISSION_DENIED`.
11. **Terminal State Bypass**: User A updates a `cancelled` invoice back to `paid`. -> `PERMISSION_DENIED`.
12. **Unbounded Array Bomb**: User A creates a sale with 120 line items (`items.size() > 50`). -> `PERMISSION_DENIED`.
