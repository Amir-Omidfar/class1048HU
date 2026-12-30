import assert from "node:assert/strict";
import { ChildProcess, spawn, spawnSync } from "node:child_process";
import { createSign, generateKeyPairSync } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import { AddressInfo, createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import dotenv from "dotenv";

const { Client } = require("pg");

export const BACKEND = path.join(__dirname, "..");
// Only the connection comes from .env. The database is always a separate one, see databaseName().
const env = { ...dotenv.config({ path: path.join(BACKEND, ".env"), processEnv: {} }).parsed, ...process.env };
const connection = {
  host: env.DB_HOST || "127.0.0.1",
  port: Number(env.DB_PORT) || 5432,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
};

const databaseName = (name: string) => `class1048_test_${name}`;

export async function connect(database: string) {
  const db = new Client({ ...connection, database });
  await db.connect();
  return db;
}

async function dropDatabase(name: string) {
  const admin = await connect("postgres");
  try {
    await admin.query(`DROP DATABASE IF EXISTS ${databaseName(name)} WITH (FORCE)`);
  } finally {
    await admin.end();
  }
}

/** Creates an empty database for one test file, replacing what an interrupted run left behind. */
export async function createDatabase(name: string) {
  assert.match(name, /^[a-z0-9_]+$/);
  await dropDatabase(name);
  const admin = await connect("postgres");
  try {
    await admin.query(`CREATE DATABASE ${databaseName(name)}`);
  } catch (err: any) {
    if (err.code === "42501")
      throw new Error(`Allow ${connection.user} to create test databases: ALTER USER ${connection.user} CREATEDB;`);
    throw err;
  } finally {
    await admin.end();
  }
  return { name: databaseName(name), drop: () => dropDatabase(name) };
}

const dbEnv = (database: string) => ({
  DATABASE_URL: "", // tests must never reach a live database set in .env
  SITE_URL: "",
  DB_HOST: connection.host,
  DB_PORT: String(connection.port),
  DB_USER: connection.user || "",
  DB_PASSWORD: connection.password || "",
  DB_NAME: database,
});

const TS_NODE = ["--require", "ts-node/register/transpile-only"];

/** Runs `npm run migrate` against a test database. */
export function migrate(database: string) {
  const run = spawnSync(process.execPath, [...TS_NODE, "src/migrate.ts"], {
    cwd: BACKEND,
    env: { ...process.env, ...dbEnv(database) },
    encoding: "utf8",
  });
  return { code: run.status, output: run.stdout + run.stderr };
}

export function migrateInBackground(database: string) {
  return new Promise<number | null>((resolve) =>
    spawn(process.execPath, [...TS_NODE, "src/migrate.ts"], {
      cwd: BACKEND,
      env: { ...process.env, ...dbEnv(database) },
      stdio: "ignore",
    }).on("exit", resolve)
  );
}

// Below the ports the system hands out itself, and different for each test process, so nothing takes one in between
let nextPort = 20_000 + (process.pid % 1000) * 10;

export async function freePort(): Promise<number> {
  const port = nextPort++;
  const free = await new Promise<boolean>((resolve) => {
    const probe = createServer().once("error", () => resolve(false));
    probe.listen(port, () => probe.close(() => resolve(true)));
  });
  return free ? port : freePort();
}

/** Stands in for Clerk: signs tokens the backend accepts and answers its requests for names. */
export async function startFakeClerk() {
  const keys = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const names = new Map<string, [string, string]>();

  const server = http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://clerk");
    const ids = url.searchParams.getAll("user_id").flatMap((id) => id.split(","));
    res.setHeader("content-type", "application/json");
    if (url.pathname.endsWith("/count"))
      return res.end(JSON.stringify({ object: "total_count", total_count: ids.length }));
    res.end(
      JSON.stringify(
        ids.filter((id) => names.has(id)).map((id) => ({
          id,
          object: "user",
          first_name: names.get(id)![0],
          last_name: names.get(id)![1],
          username: null,
          primary_email_address_id: "e",
          email_addresses: [{ id: "e", object: "email_address", email_address: `${id}@private.test`, linked_to: [] }],
          phone_numbers: [],
          web3_wallets: [],
          external_accounts: [],
          saml_accounts: [],
          public_metadata: {},
          private_metadata: {},
          unsafe_metadata: {},
        }))
      )
    );
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));

  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return {
    names,
    env: {
      CLERK_API_URL: `http://localhost:${(server.address() as AddressInfo).port}`,
      CLERK_JWT_KEY: keys.publicKey,
      CLERK_SECRET_KEY: "sk_test_fake",
      CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from("fake.clerk.accounts.dev$").toString("base64")}`,
      CLERK_TELEMETRY_DISABLED: "1",
    },
    token(user: string, seconds = 3600, site?: string) {
      const now = Math.floor(Date.now() / 1000);
      const payload = { sub: user, sid: `sess_${user}`, iss: "https://fake.clerk.accounts.dev", iat: now - 60, nbf: now - 60, exp: now + seconds, ...(site && { azp: site }) };
      const text = `${encode({ alg: "RS256", typ: "JWT", kid: "ins_test" })}.${encode(payload)}`;
      return `${text}.${createSign("RSA-SHA256").update(text).sign(keys.privateKey, "base64url")}`;
    },
    stop: () => server.close(),
  };
}

export type Role = "guest" | "member" | "editor" | "admin";

/** The real backend, with its own database, uploads folder and stand-in for Clerk. */
export async function startSite(
  name: string,
  options: { port?: number; env?: Record<string, string>; live?: boolean } = {}
) {
  const database = await createDatabase(name);
  const migrated = migrate(database.name);
  assert.equal(migrated.code, 0, migrated.output);

  const clerk = await startFakeClerk();
  const uploads = fs.mkdtempSync(path.join(os.tmpdir(), "class1048-"));
  const port = options.port ?? (await freePort());
  const url = `http://localhost:${port}`;
  const { user, password, host, port: dbPort } = connection;
  // `live` runs the built files with the kind of settings the host has
  const liveEnv = {
    NODE_ENV: "production",
    DATABASE_URL: `postgresql://${encodeURIComponent(user || "")}:${encodeURIComponent(password || "")}@${host}:${dbPort}/${database.name}`,
    DB_NAME: "not_used",
  };
  const server: ChildProcess = spawn(process.execPath, options.live ? ["dist/index.js"] : [...TS_NODE, "src/index.ts"], {
    cwd: BACKEND,
    // R2_BUCKET is emptied so that tests can never reach a real bucket set in .env
    env: { ...process.env, NODE_ENV: "test", R2_BUCKET: "", ...dbEnv(database.name), ...clerk.env, UPLOADS_DIR: uploads, PORT: String(port), ...(options.live && liveEnv), ...options.env },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let errors = "";
  server.stderr!.on("data", (d) => (errors += d));
  const db = await connect(database.name);

  async function stop() {
    if (server.exitCode === null) {
      const exited = new Promise((resolve) => server.once("exit", resolve));
      server.kill();
      await exited;
    }
    clerk.stop();
    await db.end();
    await database.drop();
    fs.rmSync(uploads, { recursive: true, force: true });
  }

  for (let i = 0; ; i++) {
    if (await fetch(`${url}/sections`).then((r) => r.ok, () => false)) break;
    if (server.exitCode !== null || i > 150) {
      await stop();
      throw new Error(`The backend did not start:\n${errors}`);
    }
    await new Promise((r) => setTimeout(r, 200));
  }

  /** Sends a request and checks the status. `user` is null when signed out. */
  async function call(status: number, user: string | null, method: string, route: string, body?: unknown): Promise<any> {
    const res = await fetch(url + route, {
      method,
      redirect: "manual",
      headers: { "content-type": "application/json", ...(user && { authorization: `Bearer ${clerk.token(user)}` }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    assert.equal(res.status, status, `${method} ${route} as ${user}: ${text.slice(0, 300)}`);
    return JSON.parse(text);
  }

  /** Signs someone in for the first time and gives them a role. Returns their id. */
  async function addUser(user: string, role: Role, firstName?: string, lastName = "Test"): Promise<number> {
    if (firstName) clerk.names.set(user, [firstName, lastName]);
    const { id } = await call(200, user, "GET", "/users/me");
    await db.query("UPDATE users SET role = $1 WHERE id = $2", [role, id]);
    return id;
  }

  return { url, db, clerk, uploads, call, addUser, stop, errors: () => errors };
}

export type Site = Awaited<ReturnType<typeof startSite>>;

export const POST = { title: "A post", content_html: "<p>Some words</p>", tags: ["tag"], language: "en", section_id: 1 };
