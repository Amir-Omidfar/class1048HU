import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "crypto";
import { Request, Response, Router } from "express";
import fs from "fs";
import path from "path";
import { pipeline } from "stream/promises";
import { FILE_URL_SECONDS, PART_SIZE, Storage, UPLOAD_URL_SECONDS } from "./index";

// Keeps files in backend/uploads while developing. The addresses are signed
// and expire, like the ones from R2, but only until the server restarts.
const ROOT = process.env.UPLOADS_DIR || path.join(__dirname, "../../uploads");
const secret = randomBytes(32);

const filePath = (key: string) => path.join(ROOT, "files", key);
const partsPath = (uploadId: string) => path.join(ROOT, "parts", uploadId);

const sign = (text: string) => createHmac("sha256", secret).update(text).digest("hex");

function signedUrl(req: Request, method: string, urlPath: string, extra: string, seconds: number) {
  const expires = Date.now() + seconds * 1000;
  const sig = sign([method, urlPath, extra, expires].join("\n"));
  return `${req.protocol}://${req.get("host")}/files${urlPath}?${new URLSearchParams({ extra, expires: String(expires), sig })}`;
}

function isSigned(req: Request) {
  const { extra, expires, sig } = req.query;
  if (typeof extra !== "string" || typeof expires !== "string" || typeof sig !== "string") return false;
  const method = req.method === "HEAD" ? "GET" : req.method;
  const expected = Buffer.from(sign([method, req.path, extra, expires].join("\n")));
  const given = Buffer.from(sig);
  return given.length === expected.length && timingSafeEqual(given, expected) && Date.now() < Number(expires);
}

export const localStorage: Storage = {
  async startUpload() {
    const uploadId = randomUUID();
    await fs.promises.mkdir(partsPath(uploadId), { recursive: true });
    return uploadId;
  },
  partUrl: async (req, _key, uploadId, part) => signedUrl(req, "PUT", `/${uploadId}/${part}`, "", UPLOAD_URL_SECONDS),
  async finishUpload(key, uploadId, size) {
    const dir = partsPath(uploadId);
    const parts = (await fs.promises.readdir(dir)).filter((f) => /^\d+$/.test(f)).sort((a, b) => Number(a) - Number(b));
    const sizes = await Promise.all(parts.map(async (p) => (await fs.promises.stat(path.join(dir, p))).size));
    if (sizes.reduce((a, b) => a + b, 0) !== size) return false;

    await fs.promises.mkdir(path.dirname(filePath(key)), { recursive: true });
    for (const [i, part] of parts.entries()) {
      await pipeline(
        fs.createReadStream(path.join(dir, part)),
        fs.createWriteStream(filePath(key), { flags: i === 0 ? "w" : "a" })
      );
    }
    await fs.promises.rm(dir, { recursive: true, force: true });
    return true;
  },
  cancelUpload: (_key, uploadId) => fs.promises.rm(partsPath(uploadId), { recursive: true, force: true }),
  fileUrl: async (req, key, contentType, disposition) =>
    signedUrl(req, "GET", `/${key}`, `${contentType}\n${disposition}`, FILE_URL_SECONDS),
  remove: (key) => fs.promises.rm(filePath(key), { force: true }),
};

export const localFiles = Router();

localFiles.put("/:uploadId/:part", async (req: Request, res: Response) => {
  if (!isSigned(req)) return res.status(403).json({ error: "Forbidden" });
  const target = path.join(partsPath(req.params.uploadId), req.params.part);
  const partial = `${target}.partial`; // a dropped connection never leaves half a part behind
  let received = 0;
  req.on("data", (chunk) => {
    received += chunk.length;
    if (received > PART_SIZE) req.destroy();
  });
  try {
    await pipeline(req, fs.createWriteStream(partial));
    await fs.promises.rename(partial, target);
    res.status(200).end();
  } catch {
    await fs.promises.rm(partial, { force: true });
    if (!res.headersSent) res.status(400).end();
  }
});

localFiles.get("/:key", (req: Request, res: Response) => {
  if (!isSigned(req)) return res.status(403).json({ error: "Forbidden" });
  const [type, disposition] = String(req.query.extra).split("\n");
  res.sendFile(filePath(req.params.key), {
    headers: { "Content-Type": type, "Content-Disposition": disposition, "X-Content-Type-Options": "nosniff" },
  }, (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
});
