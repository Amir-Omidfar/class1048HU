// CommonJS-compatible TypeScript
import dotenv from "dotenv";
dotenv.config();

const { Pool } = require("pg");

// Online there is one address with everything in it; the DB_ settings are for your own computer
export const pool = new Pool(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        user: process.env.DB_USER,
        host: process.env.DB_HOST,
        database: process.env.DB_NAME,
        password: process.env.DB_PASSWORD,
        port: Number(process.env.DB_PORT) || 5432,
      }
);

// Neon closes unused connections. Without this the whole server would stop; the next query just opens a new one.
pool.on("error", (err: Error) => console.error("A database connection was closed:", err.message));
