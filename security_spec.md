# Facegram Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity Integrity**: Every user profile (`/users/{userId}`) and private PII record (`/users/{userId}/private/account`) can only be created or modified by the verified authenticated user whose `request.auth.uid == userId`.
2. **Atomic Username Uniqueness**: Creating `/users/{userId}` requires atomically creating `/usernames/{username}` in the same write batch with matching `uid`.
3. **Private Account Enforcement**: Posts owned by a user with `author_is_private == true` cannot be listed via public `/posts` queries; they can only be fetched individually when the requester is the author or has an accepted `/follows/{viewer}__{author}` document (`is_accepted == true`).
4. **Follow State Integrity**: Creating a `/follows/{follower}__{following}` edge enforces `follower_uid == request.auth.uid`, `follower_uid != following_uid`, target user existence, and `is_accepted == !targetUser.is_private`. Only `following_uid` can accept a pending request (`is_accepted: false -> true`).
5. **PII Isolation**: Email addresses are stored strictly in `/users/{userId}/private/account` and never in `/users/{userId}`.
6. **Temporal Integrity**: `created_at` and `updated_at` must equal `request.time` on creation, `created_at` is immutable, and `updated_at` must equal `request.time` on updates.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Write**: Create `/posts/p1` with `request.auth == null`.
2. **Unverified Email Write**: Create `/posts/p1` when `request.auth.token.email_verified == false`.
3. **UID Spoofing on Profile**: Create `/users/victim_uid` while signed in as `attacker_uid`.
4. **Shadow/Ghost Field Injection**: Create `/users/attacker_uid` with extra field `isAdmin: true`.
5. **PII Leak Read**: Read `/users/victim_uid/private/account` while signed in as `attacker_uid`.
6. **Self-Accepting Private Follow**: Create `/follows/attacker__privateUser` with `is_accepted: true` when `privateUser.is_private == true`.
7. **Follow Self**: Create `/follows/attacker__attacker`.
8. **Follower Accepting Own Request**: Update `/follows/attacker__privateUser` setting `is_accepted: true` while signed in as `attacker`.
9. **Private Post Scraping via List**: Query `/posts` without filtering out `author_is_private == true` or `author_uid == request.auth.uid`.
10. **Oversized Attachment / Resource Poisoning**: Create `/posts/p1` with `caption` > 1000 chars, or `attachments.size() > 4`, or document ID > 128 chars.
11. **Post Ownership Tampering**: Update `/posts/victim_post` changing `author_uid` or `caption` while signed in as `attacker`.
12. **Timestamp Forgery**: Create `/posts/p1` with `created_at` set to a client-chosen past timestamp instead of `request.time`.
