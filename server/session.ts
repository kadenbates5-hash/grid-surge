import session from "express-session";
import MemoryStoreFactory from "memorystore";
import connectPgSimple from "connect-pg-simple";
import { hasDatabase, pool } from "./db";

const MemoryStore = MemoryStoreFactory(session);
const PgStore = connectPgSimple(session);

// Sessions must persist somewhere every server instance can see, since serverless deployments
// don't keep in-process memory between invocations. Use Postgres whenever it's configured;
// memorystore is only safe for local dev without a database.
export function createSessionMiddleware() {
  const store = hasDatabase
    ? new PgStore({ pool: pool!, createTableIfMissing: true, tableName: "session" })
    : new MemoryStore({ checkPeriod: 86400000 });

  return session({
    secret: process.env.SESSION_SECRET || process.env.JWT_SECRET || "gridsurge_secret_kjb_2026",
    resave: false,
    saveUninitialized: false,
    store,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 30 * 24 * 60 * 60 * 1000,
    },
  });
}
