import http from "node:http";
import { startSite } from "./helpers";

// The backend for the browser tests in frontend/e2e. Tests use the second address to sign people in.
const PORT = 55103;
const CONTROL_PORT = 55104;

async function main() {
  const site = await startSite("e2e", { port: PORT });
  await site.addUser("admin", "admin", "Ada");

  const control = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://control");
    const user = url.searchParams.get("user")!;
    try {
      const id = await site.addUser(user, url.searchParams.get("role") as any, url.searchParams.get("name")!);
      res.end(JSON.stringify({ user, id, token: site.clerk.token(user) }));
    } catch (err: any) {
      res.writeHead(500).end(err.message);
    }
  });
  control.listen(CONTROL_PORT);

  const stop = async () => {
    control.close();
    await site.stop();
    process.exit(0);
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
