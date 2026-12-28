// npm run migrate
import { pool } from "./db";
import { migrate } from "./migrations";

migrate(console.log)
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
