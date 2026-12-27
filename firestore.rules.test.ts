// Firestore Security Rules Test Plan (Manual / Emulator Reference)
// Covers positive & negative cases for /onlineRooms/{roomId} and /onlineRooms/{roomId}/players/{playerId}.
//
// Test Matrix:
// 1. Unauthenticated read/write to /onlineRooms/{roomId} -> DENIED
// 2. Authenticated unverified user write to /onlineRooms/{roomId} -> DENIED
// 3. Verified user creates valid OPEN room with hostUid == auth.uid, createdAt/updatedAt == request.time -> ALLOWED
// 4. Verified user creates room with spoofed hostUid != auth.uid -> DENIED
// 5. Verified user creates room with extra unknown field (e.g. email) -> DENIED (hasOnly)
// 6. Non-host updates room status -> DENIED
// 7. Host closes own room (only status & updatedAt changed, updatedAt == request.time) -> ALLOWED
// 8. Host mutates roomId/roomCode/hostUid/createdAt -> DENIED
// 9. List rooms query filtered by status == 'OPEN' -> ALLOWED
// 10. Verified user creates own player doc inside OPEN room with playerId == uid == auth.uid -> ALLOWED
// 11. Verified user writes player doc inside CLOSED room -> DENIED
// 12. Verified user spoofs another playerId != auth.uid -> DENIED
// 13. Verified user updates own player doc with out-of-range x (e.g. 999999) or invalid heroId -> DENIED
// 14. Verified user updates own player doc with spoofed past/future updatedAt -> DENIED
// 15. Verified user deletes another player's doc -> DENIED
// 16. Verified user deletes own player doc -> ALLOWED
// 17. Read/write to any unknown collection /test/foo -> DENIED (default deny)
export {};
