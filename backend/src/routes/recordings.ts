import { randomUUID } from "crypto";
import { NextFunction, Request, Response, Router } from "express";
import path from "path";
import { pool } from "../db";
import { requireMember, requireUser } from "../middleware/syncUser";
import { getStorage, PART_SIZE } from "../storage";

// Every file attached to a post: recordings, and since then also images and documents.
const router = Router();
router.use(requireUser);

const MB = 1024 ** 2;
// The type comes from this list, never from the browser, so an uploaded page can't pose as something else.
// SVG images are left out because they can contain scripts.
const TYPES: Record<string, string> = {
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".opus": "audio/ogg",
  ".wav": "audio/wav",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".txt": "text/plain; charset=utf-8",
};

function maxSize(contentType: string) {
  if (/^(audio|video)\//.test(contentType)) return 3 * 1024 * MB;
  return contentType.startsWith("image/") ? 20 * MB : 100 * MB;
}

/** Keeps the file's own name, and downloads what a browser cannot show. */
function disposition(contentType: string, fileName: string) {
  const shown = /^(audio|video|image)\/|^application\/pdf$/.test(contentType);
  const encoded = encodeURIComponent(fileName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${shown ? "inline" : "attachment"}; filename*=UTF-8''${encoded}`;
}

/** Removes files from storage. Failures are only logged: the rows are already gone. */
export async function removeFiles(rows: { storage_key: string; upload_id: string; ready: boolean }[]) {
  for (const r of rows) {
    try {
      if (r.ready) await getStorage().remove(r.storage_key);
      else await getStorage().cancelUpload(r.storage_key, r.upload_id);
    } catch (err) {
      console.error(`Could not remove ${r.storage_key} from storage:`, err);
    }
  }
}

/** The finished files of a post, with addresses that expire. Check access to the post first. */
export async function recordingsFor(req: Request, postId: number) {
  const { rows } = await pool.query(
    "SELECT id, storage_key, file_name, content_type, size::float8 AS size FROM recordings WHERE post_id = $1 AND ready ORDER BY id",
    [postId]
  );
  return Promise.all(
    rows.map(async ({ storage_key, ...r }: any) => ({
      ...r,
      url: await getStorage().fileUrl(req, storage_key, r.content_type, disposition(r.content_type, r.file_name)),
    }))
  );
}

// Loads the recording into res.locals.recording if it is on the viewer's own post
async function ownRecording(req: Request, res: Response, next: NextFunction) {
  if (!/^\d{1,9}$/.test(req.params.id)) return res.status(404).json({ error: "Not found" });
  try {
    const { rows } = await pool.query(
      `SELECT r.*, r.size::float8 AS size FROM recordings r JOIN posts p ON p.id = r.post_id
       WHERE r.id = $1 AND p.author_id = $2`,
      [req.params.id, res.locals.userId]
    );
    if (!rows.length) return res.status(404).json({ error: "Not found" });
    res.locals.recording = rows[0];
    next();
  } catch (err) {
    next(err);
  }
}

// Start an upload
router.post("/", requireMember, async (req: Request, res: Response) => {
  const { post_id, file_name, size } = req.body;
  if (typeof file_name !== "string" || !file_name || file_name.length > 255)
    return res.status(400).json({ error: "File name is required" });
  const extension = path.extname(file_name).toLowerCase();
  const contentType = TYPES[extension];
  if (!contentType) return res.status(400).json({ error: "This file type is not supported" });
  if (!Number.isInteger(size) || size < 1 || size > maxSize(contentType))
    return res.status(400).json({ error: "The file is empty or too large" });
  if (!Number.isInteger(post_id)) return res.status(400).json({ error: "Post is required" });

  try {
    const post = await pool.query("SELECT 1 FROM posts WHERE id = $1 AND author_id = $2", [post_id, res.locals.userId]);
    if (!post.rows.length) return res.status(403).json({ error: "Not authorized" });

    // Uploads that were abandoned, for example by closing the page
    const old = await pool.query(
      "DELETE FROM recordings WHERE NOT ready AND created_at < CURRENT_TIMESTAMP - INTERVAL '1 day' RETURNING *"
    );
    await removeFiles(old.rows);

    const key = randomUUID() + extension;
    const uploadId = await getStorage().startUpload(key, contentType);
    const { rows } = await pool.query(
      `INSERT INTO recordings (post_id, storage_key, upload_id, file_name, content_type, size)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [post_id, key, uploadId, file_name, contentType, size]
    );
    res.json({ id: rows[0].id, part_size: PART_SIZE });
  } catch (err: any) {
    console.error("Could not start upload:", err);
    res.status(500).json({ error: "Could not start the upload" });
  }
});

// Where to send one part
router.post("/:id/parts/:part", requireMember, ownRecording, async (req: Request, res: Response) => {
  const { recording } = res.locals;
  const part = Number(req.params.part);
  if (recording.ready) return res.status(409).json({ error: "Already uploaded" });
  if (!Number.isInteger(part) || part < 1 || part > Math.ceil(recording.size / PART_SIZE))
    return res.status(400).json({ error: "Invalid part" });
  try {
    res.json({ url: await getStorage().partUrl(req, recording.storage_key, recording.upload_id, part) });
  } catch (err: any) {
    console.error("Could not sign upload address:", err);
    res.status(500).json({ error: "Could not continue the upload" });
  }
});

// All parts have been sent
router.post("/:id/complete", requireMember, ownRecording, async (_req: Request, res: Response) => {
  const { recording } = res.locals;
  try {
    if (!recording.ready) {
      const complete = await getStorage().finishUpload(recording.storage_key, recording.upload_id, recording.size);
      if (!complete) return res.status(400).json({ error: "Some of the file is missing" });
      await pool.query("UPDATE recordings SET ready = true WHERE id = $1", [recording.id]);
    }
    res.json({ id: recording.id });
  } catch (err: any) {
    console.error("Could not finish upload:", err);
    res.status(500).json({ error: "Could not finish the upload" });
  }
});

// Delete a recording, or cancel its upload
router.delete("/:id", ownRecording, async (_req: Request, res: Response) => {
  const { recording } = res.locals;
  try {
    await pool.query("DELETE FROM recordings WHERE id = $1", [recording.id]);
    await removeFiles([recording]);
    res.json({ message: "File deleted" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
