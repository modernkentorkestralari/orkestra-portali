# Security Specification — Modern Kent Orkestrası Portal

## 1. Data Invariants
1. **Admin Authority**: Only an authenticated Google user with `email_verified == true` and `email == 'modernkentorkestrasi@gmail.com'` (or an existing record in `/admins/{uid}`) may mutate `/catalog/main`, `/musicians/*`, `/concepts/*`, `/media/*`, or read/manage `/analytics/*`, `/visit_events/*`, and `/inquiries/*`.
2. **Public Catalog Visibility**: Hotel directors viewing the shared link can read `/catalog/main`, `/musicians/*`, `/concepts/*`, and `/media/*` without signing in. No private admin metrics or hotel inquiry PII are exposed on those public collections.
3. **PII Isolation**: `/inquiries/*` contains hotel contact emails and phone numbers; `get`, `list`, `update`, and `delete` are strictly locked to `isAdmin()`. Public visitors can only `create` an inquiry with `status == 'new'` and `createdAt == request.time`.
4. **Monotonic Counter Integrity**: Visitors can increment `/analytics/portal` (`totalClicks`, `posterClicks`, `mediaClicks`) by at most `+1` per write with `lastVisitedAt == request.time`, and can never decrement, reset, or read the aggregate analytics document.
5. **Path & Size Bounds**: Every document ID matches `^[a-zA-Z0-9_-]+$` and `<= 128` chars; every string and list enforces explicit `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Unverified Admin Email Spoof**: Auth token `{ email: "modernkentorkestrasi@gmail.com", email_verified: false }` attempting `update` on `/catalog/main`.
2. **Shadow Field Injection on Catalog**: Admin or attacker sending `{ ..., isAdmin: true }` in `/catalog/main`.
3. **Oversized String DoS on Musician**: Sending `bio` of 5,000 characters to `/musicians/m1`.
4. **ID Poisoning**: Attempting `create` at `/musicians/invalid$id!with*badchars` or >128 char ID.
5. **Client Timestamp Forgery on Inquiry**: Submitting `/inquiries/inq1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
6. **Pre-Approved Inquiry Status**: Submitting `/inquiries/inq1` as anonymous user with `status: "reviewed"` instead of `"new"`.
7. **Hotel Inquiry PII Scraping**: Unauthenticated user or non-admin user calling `get` or `list` on `/inquiries`.
8. **Analytics Counter Reset Attack**: Unauthenticated user setting `totalClicks: 0` on `/analytics/portal`.
9. **Analytics Counter Inflation Attack**: Unauthenticated user setting `totalClicks: existing + 99999` on `/analytics/portal`.
10. **Analytics Snooping**: Unauthenticated user calling `get` or `list` on `/analytics/portal` or `/visit_events`.
11. **Self-Assigned Admin Escalation**: Non-admin authenticated user attempting `create` on `/admins/{theirUid}`.
12. **Type Poisoning on Media**: Attempting to set `mediaType: "executable"` or `sortOrder: "one"` on `/media/vid1`.
