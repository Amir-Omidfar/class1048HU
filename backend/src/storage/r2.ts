import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListPartsCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { FILE_URL_SECONDS, Storage, UPLOAD_URL_SECONDS } from "./index";

/** Cloudflare R2, through its S3-compatible interface. The bucket stays private. */
export function r2Storage(): Storage {
  const env = (name: string) => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is missing from the backend settings`);
    return value;
  };
  const Bucket = env("R2_BUCKET");
  const client = new S3Client({
    region: "auto",
    endpoint: process.env.R2_ENDPOINT || `https://${env("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    credentials: { accessKeyId: env("R2_ACCESS_KEY_ID"), secretAccessKey: env("R2_SECRET_ACCESS_KEY") },
    // Otherwise signed addresses demand a checksum the browser does not send
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });

  return {
    async startUpload(Key, ContentType) {
      const { UploadId } = await client.send(new CreateMultipartUploadCommand({ Bucket, Key, ContentType }));
      return UploadId!;
    },
    partUrl: (_req, Key, UploadId, PartNumber) =>
      getSignedUrl(client, new UploadPartCommand({ Bucket, Key, UploadId, PartNumber }), {
        expiresIn: UPLOAD_URL_SECONDS,
      }),
    async finishUpload(Key, UploadId, size) {
      // One page holds 1000 parts, far more than the largest allowed file needs
      const { Parts = [] } = await client.send(new ListPartsCommand({ Bucket, Key, UploadId }));
      if (Parts.reduce((n, p) => n + (p.Size ?? 0), 0) !== size) return false;
      await client.send(
        new CompleteMultipartUploadCommand({
          Bucket,
          Key,
          UploadId,
          MultipartUpload: { Parts: Parts.map(({ PartNumber, ETag }) => ({ PartNumber, ETag })) },
        })
      );
      return true;
    },
    async cancelUpload(Key, UploadId) {
      await client.send(new AbortMultipartUploadCommand({ Bucket, Key, UploadId }));
    },
    fileUrl: (_req, Key, ResponseContentType, ResponseContentDisposition) =>
      getSignedUrl(client, new GetObjectCommand({ Bucket, Key, ResponseContentType, ResponseContentDisposition }), {
        expiresIn: FILE_URL_SECONDS,
      }),
    async remove(Key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key }));
    },
  };
}
