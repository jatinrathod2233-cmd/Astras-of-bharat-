# Security Specification — Astras of Bharata Online Multiplayer

## 1. Threat Model & Assets
- **Assets**:
  - `onlineRooms/{roomId}`: Room metadata (code, display name, host UID, status, maxPlayers).
  - `onlineRooms/{roomId}/players/{playerId}`: Live 3D player avatar state (position, yaw, hero, HP, aura).
- **Privacy (Zero PII)**:
  - No email addresses, phone numbers, real addresses, or OAuth tokens are stored in Firestore.
  - Only sanitized display name, chosen hero preset, and world transform are written.
- **Threats**:
  - Unauthenticated scraping or spam writes.
  - One player spoofing, overwriting, or deleting another player's avatar document.
  - A non-host closing or deleting someone else's room.
  - Unbounded coordinates/strings/payloads causing client crashes or quota exhaustion.
  - Timestamp spoofing (forging `updatedAt` far in the future to persist ghost avatars).
  - Cross-room injection or writing into `CLOSED` rooms.

## 2. Core Invariants (Eight Pillars)
1. **Default Deny**: Catch-all `match /{document=**} { allow read, write: if false; }` at top.
2. **Authentication**: All reads and writes require `isSignedIn()` (`request.auth != null && request.auth.uid is string`), supporting both Google Sign-In and Gmail/Password accounts seamlessly.
3. **ID & Path Integrity**: `isValidId()` rejects invalid characters, dots, and oversized IDs; `roomId` and `playerId` must match document fields.
4. **Ownership**:
   - Only `hostUid == request.auth.uid` can update or delete an `OnlineRoom`.
   - Only `playerId == request.auth.uid && uid == request.auth.uid` can create, update, or delete their `OnlinePlayer` document.
5. **Action-Based Updates**:
   - `OnlineRoom` updates only allow `['status', 'updatedAt']` (`hostUid`, `roomId`, `roomCode`, `createdAt`, `maxPlayers` immutable).
   - `OnlinePlayer` updates only allow mutable gameplay fields (`playerId`, `uid`, `roomId` immutable).
6. **Parent Gate & Active State**:
   - Player reads/writes require the parent room to exist and (for writes) have `status == 'OPEN'`.
7. **Schema & Bounds Validation**:
   - Standalone `isValidOnlineRoom()` and `isValidOnlinePlayer()` enforce strict `hasAll`, `hasOnly`, exact types, string length caps, hero/mount/status enums, and numeric coordinate/speed/HP bounds.
8. **Server Timestamp Integrity**:
   - `createdAt == request.time` and `updatedAt == request.time` enforced on create; `updatedAt == request.time` enforced on update.
9. **Resource-Restricted List Queries**:
   - `onlineRooms` list requires `resource.data.status == 'OPEN' || resource.data.hostUid == request.auth.uid`.
   - `players` list requires `resource.data.roomId == roomId`.
