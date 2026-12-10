# Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **StudentRecord (`/students/{docId}`)**:
   - `docId` must be a valid alphanumeric/underscore/hyphen ID (`<= 128` chars).
   - Direct Firestore `get` and `list` from unauthenticated or non-admin clients are strictly forbidden to prevent bypassing server-side rate-limiters and brute-force code enumeration. Student views are served exclusively as single-student filtered DTOs via hardened server routes.
   - `get`, `create`, `update`, and `delete` are restricted strictly to the verified teacher admin (`mo7amedrabee99@gmail.com` with `email_verified == true`) adhering to `isValidStudentRecord` and immutable `id`.
2. **PlatformConfig (`/config/{configId}`)**:
   - `configId` must pass `isValidId(configId)`.
   - All reads (`get`, `list`) and mutations (`create`, `update`) are restricted strictly to `isAdmin()` so external `spreadsheetId` and `spreadsheetUrl` secrets are never exposed publicly; `delete` is forbidden.
3. **ScheduleStageDoc (`/schedules/{stageId}`)**:
   - `stageId` must pass `isValidId(stageId)`.
   - `get`, `create`, and `update` are restricted strictly to `isAdmin()` (keeping `spreadsheetId` private); `list` and `delete` are forbidden.
4. **BoardArchiveDoc (`/boards/{gradeSlug}`)**:
   - `gradeSlug` must pass `isValidId(gradeSlug)`.
   - `get`, `create`, and `update` are restricted strictly to `isAdmin()` (keeping `spreadsheetId` private and preventing unauthenticated bypass of student-code board gating); `list` and `delete` are forbidden.

## 2. The "Dirty Dozen" Payloads
1. **Shadow Field Injection on `/students/primary_401`**: `{ id: "401", name: "طالب", grade: "الرابع الابتدائي", group: "مجموعة 1", note: "", scores: [], updatedAt: "2026-11-06T00:00:00Z", isAdmin: true }` -> Rejected by `hasOnly`.
2. **Unverified Admin Email Spoof**: Auth token with `email: "mo7amedrabee99@gmail.com"` and `email_verified: false` attempting write or read -> Rejected by `request.auth.token.email_verified == true`.
3. **Oversized Student Name (>200 chars)**: `name` with 500 characters -> Rejected by `data.name.size() <= 200`.
4. **Oversized Teacher Note (>1000 chars)**: `note` with 2000 characters -> Rejected by `data.note.size() <= 1000`.
5. **Unbounded Scores Array (>30 items)**: `scores` array with 50 items -> Rejected by `data.scores.size() <= 30`.
6. **Unauthorized Anonymous Config Extraction**: Unauthenticated client calling `getDoc(doc(db, 'config', 'sheets'))` -> Rejected by `allow get: if isValidId(configId) && isAdmin()`.
7. **Unauthorized Student Direct Lookup / Enumeration**: Unauthenticated client probing `getDoc(doc(db, 'students', 'g4_primary_401'))` or `getDocs(collection(db, 'students'))` -> Rejected by `isAdmin()` & `allow list: if false`.
8. **Malformed Document ID Poisoning**: Document ID with spaces or >128 chars -> Rejected by `isValidId(docId)`.
9. **Missing Required Field on Student Create**: Omitting `grade` -> Rejected by `hasAll`.
10. **Wrong Type on Scores Field**: Passing `scores: "not-an-array"` -> Rejected by `data.scores is list`.
11. **Oversized Spreadsheet URL (>500 chars)** on `/config/sheets`: Rejected by `data.spreadsheetUrl.size() <= 500`.
12. **Unauthorized Board/Schedule Direct Read**: Non-admin authenticated or anonymous user probing `/boards/g4_primary` or `/schedules/primary` -> Rejected by `isAdmin()`.
