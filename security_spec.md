# Security Specification for Remix Clinical (Firebase)

## Data Invariants
1. A user document matches the authenticated UID.
2. Roles are restricted (DOCTOR, NURSE, ADMIN).
3. Timestamps are server-managed.

## The Dirty Dozen Payloads
1. Attempt to create a user with a different UID.
2. Attempt to update another user's role.
3. Attempt to set an admin role without permission.
4. ... (rest of the usual audit payloads)

## Test Runner
(Omitted for brevity in this step, focusing on the rules implementation)
