# Firestore Security Specification — SIM Operasional, Keuangan & HRD Perusahaan

## 1. Data Invariants & Master Source of Truth

- **Master Gate (`Workspace`)**: Every corporate record belongs to `/workspaces/{workspaceId}`. Access to any subcollection requires verified Google authentication (`request.auth != null && request.auth.token.email_verified == true`) and membership/ownership on the parent workspace or global admin privilege (`batangnaulidengganbt@gmail.com` verified or `/admins/{uid}`).
- **Identity & Ownership Integrity**: Every subcollection document stores `ownerUid == request.auth.uid` on `create`. On `update`, `ownerUid` and `createdAt` are immutable (`incoming().ownerUid == existing().ownerUid && incoming().createdAt == existing().createdAt`).
- **Temporal Integrity**: `createdAt` must equal `request.time` on `create`. `updatedAt` must equal `request.time` on both `create` and `update`.
- **PII Isolation (Split Collection Strategy)**:
  - Employee directory (`/employees/{employeeId}`) contains only operational directory fields (`nik`, `nama`, `jabatan`, `divisi`, `statusKerja`, `pasFoto`).
  - Sensitive PII, payroll, and BPJS numbers (`email`, `noHp`, `gajiPokok`, BPJS card/KPJ numbers) live in `/employees/{employeeId}/private/{docId}` and are strictly readable/writable only by `isAdmin()` or `isWorkspaceOwner(workspaceId)`.
  - Leave request emails live in `/leaveRequests/{leaveId}/private/{docId}` with the same strict PII restriction.
  - Email notification audit logs (`/emailLogs/{logId}`) contain recipient addresses and are strictly restricted to `isAdmin()` or `isWorkspaceOwner(workspaceId)`.
- **Terminal State Locking**:
  - Petty cash requests reaching `'Ditutup / Disetujui'` or `'Ditolak'` cannot be modified afterward unless overridden by `isAdmin()`.
  - Leave requests reaching `'Disetujui'` or `'Ditolak'` cannot be modified afterward unless overridden by `isAdmin()`.
- **Strict String & Payload Bounds**:
  - Every `string` field has explicit `.size()` limits matching `firebase-blueprint.json` (image base64 strings capped at `450000` bytes; IDs capped at `128` chars matching `^[a-zA-Z0-9_\\-]+$`).
- **Query Enforcement (`allow list`)**:
  - No `get()` or `exists()` inside any `allow list` block.
  - Every `allow list` verifies `isSignedIn() && (resource.data.ownerUid == request.auth.uid || isBootstrappedAdmin())`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unauthenticated Write**: Creating `/workspaces/default-company/financialRecords/FIN-999` with `auth = null`.
2. **Unverified Email Spoof Attack**: Creating `/workspaces/default-company` with `email = "batangnaulidengganbt@gmail.com"` and `email_verified = false`.
3. **Shadow / Ghost Field Injection**: Creating `/workspaces/default-company/operationalActivities/OPS-99` with all valid fields plus an undeclared field `isApprovedBypass: true`.
4. **Identity Spoofing on Create**: Creating `/workspaces/default-company/weighbridgeRecords/TMB-99` while authenticated as `uid-attacker`, setting `ownerUid: "uid-victim"`.
5. **Immutable Field Tampering on Update**: Updating `/workspaces/default-company/operationalActivities/OPS-1` and attempting to mutate `ownerUid` or `createdAt`.
6. **Client-Forged Timestamp Attack**: Creating `/workspaces/default-company/journalEntries/JRN-99` with `createdAt` set to a client Date instead of `request.time`.
7. **ID Poisoning (Oversized / Invalid Regex Document ID)**: Creating `/workspaces/default-company/pettyCashRequests/invalid..id$$$...` (>128 chars or invalid characters).
8. **Denial-of-Wallet String Exhaustion**: Creating `/workspaces/default-company/financialRecords/FIN-BIG` with `deskripsi` of 500,000 characters (limit 500).
9. **State Shortcutting / Terminal State Override**: Non-admin user attempting to overwrite a Petty Cash request already in `'Ditutup / Disetujui'` back to `'Diajukan ke Finance'`.
10. **PII Blanket Read by Non-Owner**: Non-owner, non-admin workspace member attempting `get` on `/workspaces/default-company/employees/EMP-1/private/pii`.
11. **Orphaned Subcollection Write**: Creating `/workspaces/nonexistent-ws/attendanceRecords/ABS-99` when parent `/workspaces/nonexistent-ws` does not exist.
12. **Global Privilege Escalation**: Non-admin authenticated user attempting to write `/admins/uid-attacker` to grant themselves admin role.
