import { eq, sql, and, or, desc, gt } from "drizzle-orm";
import { db } from "./db";
import { users, leaderboard, friendRequests, type User, type LeaderboardEntry, type FriendRequest } from "@shared/schema";
import { randomBytes } from "crypto";
import type { IStorage } from "./storageTypes";

function genFriendId(): string {
  return randomBytes(3).toString("hex").toUpperCase();
}

export class DbStorage implements IStorage {
  private get d() {
    if (!db) throw new Error("Database not configured");
    return db;
  }

  async createUser(data: { username: string; email: string; passwordHash: string }): Promise<User> {
    const [user] = await this.d.insert(users).values({
      username: data.username,
      email: data.email,
      passwordHash: data.passwordHash,
      friendId: genFriendId(),
    }).returning();
    return user;
  }
  async getUserById(id: number) {
    const [user] = await this.d.select().from(users).where(eq(users.id, id));
    return user;
  }
  async getUserByEmail(email: string) {
    const [user] = await this.d.select().from(users).where(eq(sql`lower(${users.email})`, email.toLowerCase()));
    return user;
  }
  async getUserByUsername(username: string) {
    const [user] = await this.d.select().from(users).where(eq(sql`lower(${users.username})`, username.toLowerCase()));
    return user;
  }
  async getUserByFriendId(fid: string) {
    const [user] = await this.d.select().from(users).where(eq(users.friendId, fid.toUpperCase()));
    return user;
  }
  async getUserByRememberToken(token: string) {
    const [user] = await this.d.select().from(users).where(eq(users.rememberToken, token));
    return user;
  }
  async updateUser(id: number, updates: Partial<User>): Promise<User> {
    const [user] = await this.d.update(users).set(updates).where(eq(users.id, id)).returning();
    if (!user) throw new Error("User not found");
    return user;
  }

  async addScore(entry: { name: string; score: number; level: number; userId?: number }): Promise<LeaderboardEntry> {
    if (entry.userId != null) {
      const [existing] = await this.d.select().from(leaderboard).where(eq(leaderboard.userId, entry.userId));
      if (existing) {
        if (entry.score > existing.score) {
          const [updated] = await this.d.update(leaderboard)
            .set({ score: entry.score, level: entry.level, name: entry.name, createdAt: new Date() })
            .where(eq(leaderboard.id, existing.id)).returning();
          return updated;
        }
        return existing;
      }
    }
    const [created] = await this.d.insert(leaderboard).values({
      name: entry.name, score: entry.score, level: entry.level, userId: entry.userId ?? null,
    }).returning();
    return created;
  }
  async getTopScores(limit = 20): Promise<LeaderboardEntry[]> {
    // One row per user already enforced by addScore; anonymous (userId null) rows all count separately.
    return this.d.select().from(leaderboard).orderBy(desc(leaderboard.score)).limit(limit);
  }
  async getRank(score: number): Promise<number> {
    const [{ count }] = await this.d.select({ count: sql<number>`count(*)::int` }).from(leaderboard).where(gt(leaderboard.score, score));
    return count + 1;
  }

  async sendFriendRequest(fromId: number, toId: number): Promise<FriendRequest> {
    const [existing] = await this.d.select().from(friendRequests).where(and(
      eq(friendRequests.fromId, fromId), eq(friendRequests.toId, toId), eq(friendRequests.status, "pending"),
    ));
    if (existing) return existing;
    const [created] = await this.d.insert(friendRequests).values({ fromId, toId, status: "pending" }).returning();
    return created;
  }
  async respondFriendRequest(requestId: number, status: "accepted" | "rejected"): Promise<FriendRequest> {
    const [updated] = await this.d.update(friendRequests).set({ status }).where(eq(friendRequests.id, requestId)).returning();
    if (!updated) throw new Error("Request not found");
    return updated;
  }
  async getFriendRequests(userId: number) {
    const reqs = await this.d.select().from(friendRequests).where(or(eq(friendRequests.toId, userId), eq(friendRequests.fromId, userId)));
    const ids = Array.from(new Set(reqs.flatMap(r => [r.fromId, r.toId])));
    const involved = ids.length ? await this.d.select().from(users).where(or(...ids.map(id => eq(users.id, id)))) : [];
    const byId = new Map(involved.map(u => [u.id, u]));
    return reqs.map(r => ({
      ...r,
      fromUser: byId.has(r.fromId) ? { id: r.fromId, username: byId.get(r.fromId)!.username, friendId: byId.get(r.fromId)!.friendId, level: byId.get(r.fromId)!.level } : {},
      toUser: byId.has(r.toId) ? { id: r.toId, username: byId.get(r.toId)!.username } : {},
    }));
  }
  async getFriends(userId: number): Promise<Partial<User>[]> {
    const accepted = await this.d.select().from(friendRequests).where(and(
      eq(friendRequests.status, "accepted"), or(eq(friendRequests.fromId, userId), eq(friendRequests.toId, userId)),
    ));
    const friendIds = accepted.map(r => r.fromId === userId ? r.toId : r.fromId);
    if (!friendIds.length) return [];
    const friends = await this.d.select().from(users).where(or(...friendIds.map(id => eq(users.id, id))));
    return friends.map(u => ({ id: u.id, username: u.username, friendId: u.friendId, level: u.level, highScore: u.highScore, totalGames: u.totalGames }));
  }
  async areFriends(a: number, b: number): Promise<boolean> {
    const [row] = await this.d.select().from(friendRequests).where(and(
      eq(friendRequests.status, "accepted"),
      or(and(eq(friendRequests.fromId, a), eq(friendRequests.toId, b)), and(eq(friendRequests.fromId, b), eq(friendRequests.toId, a))),
    ));
    return !!row;
  }
}
