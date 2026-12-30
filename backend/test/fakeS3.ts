import { randomUUID } from "node:crypto";
import http from "node:http";
import { AddressInfo } from "node:net";

/** The few S3 calls that recordings use, kept in memory. Stands in for Cloudflare R2. */
export async function startFakeS3() {
  const uploads = new Map<string, Map<number, Buffer>>();
  const objects = new Map<string, Buffer>();
  const unsigned: string[] = [];
  const checksums: string[] = [];

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://s3");
    const query = url.searchParams;
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);
    const xml = (text: string) => {
      res.setHeader("content-type", "application/xml");
      res.end(`<?xml version="1.0"?>${text}`);
    };

    if (!query.has("X-Amz-Signature") && !req.headers.authorization?.startsWith("AWS4-HMAC")) {
      unsigned.push(`${req.method} ${url.pathname}`);
      return res.writeHead(403).end();
    }
    if ([...query.keys()].some((k) => /checksum/i.test(k))) checksums.push(req.url!); // browsers cannot send these

    const id = query.get("uploadId");
    if (req.method === "POST" && query.has("uploads")) {
      const uploadId = randomUUID();
      uploads.set(uploadId, new Map());
      return xml(`<InitiateMultipartUploadResult><UploadId>${uploadId}</UploadId></InitiateMultipartUploadResult>`);
    }
    if (id && !uploads.has(id)) return res.writeHead(404).end();
    if (req.method === "PUT" && id) {
      uploads.get(id)!.set(Number(query.get("partNumber")), body);
      return res.setHeader("etag", `"e${query.get("partNumber")}"`).end();
    }
    if (req.method === "GET" && id) {
      const parts = [...uploads.get(id)!].sort(([a], [b]) => a - b);
      return xml(
        `<ListPartsResult>${parts.map(([n, b]) => `<Part><PartNumber>${n}</PartNumber><ETag>"e${n}"</ETag><Size>${b.length}</Size></Part>`).join("")}</ListPartsResult>`
      );
    }
    if (req.method === "POST" && id) {
      const numbers = [...body.toString().matchAll(/<PartNumber>(\d+)/g)].map((m) => Number(m[1]));
      objects.set(url.pathname, Buffer.concat(numbers.map((n) => uploads.get(id)!.get(n)!)));
      uploads.delete(id);
      return xml(`<CompleteMultipartUploadResult><ETag>"x"</ETag></CompleteMultipartUploadResult>`);
    }
    if (req.method === "DELETE") {
      if (id) uploads.delete(id);
      else objects.delete(url.pathname);
      return res.writeHead(204).end();
    }
    const file = objects.get(url.pathname);
    if (!file) return res.writeHead(404).end();
    res.setHeader("content-disposition", query.get("response-content-disposition") || "");
    res.setHeader("content-type", query.get("response-content-type") || "").end(file);
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));

  return {
    env: {
      R2_BUCKET: "recordings",
      R2_ENDPOINT: `http://localhost:${(server.address() as AddressInfo).port}`,
      R2_ACCESS_KEY_ID: "key",
      R2_SECRET_ACCESS_KEY: "secret",
    },
    stored: () => uploads.size + objects.size,
    unsigned,
    checksums,
    stop: () => server.close(),
  };
}
