# BARNHEM Security Specification

## 1. Data Invariants
1. A user document in `/users/{userId}` must have `userId == pin` where `pin` matches `^[0-9]{4}$` and `role` is strictly `'kid'` or `'staff'`. Listing `/users` is denied so PINs cannot be enumerated.
2. Every submission in `morning_checkins`, `supply_requests`, `health_logs`, `staff_attendance`, and `staff_leaves` must reference an existing `userId` in `/users/{userId}` and include server-validated `createdAt == request.time`.
3. Staff-only collections (`staff_attendance`, `staff_leaves`) and `system_settings` mutations must reference a `users` document with `role == 'staff'`.
4. All string fields enforce strict `.size()` bounds; base64 images are bounded to `<= 450000` characters to stay safely within Firestore's 1MB document limit.
5. `system_settings` only allows known document IDs (`config`, `theme_assets`).

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Shadow field injection on `/users/1234` (`isAdmin: true`).
2. Non-4-digit PIN on `/users/abc` (`pin: "abc"`).
3. Invalid role on `/users/9999` (`role: "superadmin"`).
4. Collection list scraping on `/users`.
5. Orphaned `morning_checkins` write with non-existent `userId: "0000"`.
6. Oversized `photoDataUrl` (> 450,000 chars) on `morning_checkins`.
7. Kid (`role: "kid"`) attempting to create a `staff_attendance` record.
8. Kid (`role: "kid"`) attempting to update `/system_settings/config`.
9. Client-spoofed `createdAt` timestamp (not equal to `request.time`).
10. Negative `estimatedPrice` or zero `quantity` on `supply_requests`.
11. Unrecognized document ID `/system_settings/arbitrary_doc`.
12. Ghost field injection on `/system_settings/config` update.
