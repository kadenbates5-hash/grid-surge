import type { User, LeaderboardEntry, FriendRequest } from "@shared/schema";

export interface IStorage {
  // Users
  createUser(data: { username: string; email: string; passwordHash: string }): Promise<User>;
  getUserById(id: number): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  getUserByFriendId(friendId: string): Promise<User | undefined>;
  getUserByRememberToken(token: string): Promise<User | undefined>;
  updateUser(id: number, updates: Partial<User>): Promise<User>;

  // Leaderboard
  addScore(entry: { name: string; score: number; level: number; userId?: number }): Promise<LeaderboardEntry>;
  getTopScores(limit?: number): Promise<LeaderboardEntry[]>;
  getRank(score: number): Promise<number>;

  // Friends
  sendFriendRequest(fromId: number, toId: number): Promise<FriendRequest>;
  respondFriendRequest(requestId: number, status: "accepted" | "rejected"): Promise<FriendRequest>;
  getFriendRequests(userId: number): Promise<(FriendRequest & { fromUser: Partial<User>; toUser: Partial<User> })[]>;
  getFriends(userId: number): Promise<Partial<User>[]>;
  areFriends(a: number, b: number): Promise<boolean>;
}
