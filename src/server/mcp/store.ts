import type { Db } from "mongodb";
import { useMongo } from "@/lib/database/useMongo";
import { AUTH_METHODS, config, digest, type Provider, SCOPE } from "./config";

interface Client {
  _id: string;
  provider: Provider;
  method: typeof AUTH_METHODS[number];
  secretHash?: string;
}

interface Grant {
  _id: string;
  provider: Provider;
  clientId: string;
  resource: string;
  scope: string;
  expiresAt: Date;
  // Pending browser authorization -> single-use code -> rotating tokens.
  browserHash?: string;
  state?: string;
  challenge?: string;
  username?: string;
  sessionId?: string;
  codeHash?: string;
  accessHash?: string;
  accessUntil?: Date;
  refreshHash?: string;
}

export const clients = (db: Db) => db.collection<Client>("mcp_clients");
export const grants = (db: Db) => db.collection<Grant>("mcp_grants");
let indexes: Promise<unknown> | undefined;

export async function database() {
  const db = (await useMongo()).db("college_db");
  indexes ??= grants(db).createIndexes([
    { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
    { key: { browserHash: 1 }, unique: true, sparse: true },
    { key: { codeHash: 1 }, unique: true, sparse: true },
    { key: { accessHash: 1 }, unique: true, sparse: true },
    { key: { refreshHash: 1 }, unique: true, sparse: true },
    { key: { username: 1, provider: 1 } },
  ]).catch(error => { indexes = undefined; throw error; });
  await indexes;
  return db;
}

// Check the original portal session on every use, including token rotation.
// No offline authorization when Mongo is unavailable.
export async function active(db: Db, grant: Grant) {
  if (!grant.username || !grant.sessionId || grant.scope !== SCOPE ||
      grant.resource !== config().resource || grant.expiresAt <= new Date()) return false;
  const { username, sessionId } = grant;
  const opts = { projection: { _id: 1 } };
  const [session, blocked, student] = await Promise.all([
    db.collection("auth_sessions").findOne({
      username, sessionId, connectorRequest: grant._id, revokedAt: null,
    }, opts),
    db.collection("blocked").findOne({ username }, opts),
    db.collection("users").findOne({ username }, opts),
  ]);
  return !!session && !!student && !blocked;
}

export async function studentFor(req: Request) {
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(req.headers.get("authorization") || "")?.[1];
  if (!token) return null;
  const db = await database();
  const grant = await grants(db).findOne({
    accessHash: digest(token), accessUntil: { $gt: new Date() },
  });
  return grant && await active(db, grant) ? grant.username : null;
}
