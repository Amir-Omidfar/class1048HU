import { Request } from "express";
import { localStorage } from "./local";
import { r2Storage } from "./r2";

/** Where the files of posts are kept. Files arrive in numbered parts, sent straight from the browser. */
export interface Storage {
  startUpload(key: string, contentType: string): Promise<string>;
  /** An address the browser can PUT one part to, for a limited time. */
  partUrl(req: Request, key: string, uploadId: string, part: number): Promise<string>;
  /** Joins the parts if together they have the expected size; otherwise returns false. */
  finishUpload(key: string, uploadId: string, size: number): Promise<boolean>;
  cancelUpload(key: string, uploadId: string): Promise<void>;
  /** An address the file can be opened from, for a limited time. `disposition` holds its name. */
  fileUrl(req: Request, key: string, contentType: string, disposition: string): Promise<string>;
  remove(key: string): Promise<void>;
}

export const PART_SIZE = 16 * 1024 * 1024;
export const UPLOAD_URL_SECONDS = 60 * 60;
export const FILE_URL_SECONDS = 6 * 60 * 60; // long enough to finish a class without reloading

function choose(): Storage {
  if (process.env.R2_BUCKET) return r2Storage();
  if (process.env.NODE_ENV === "production")
    throw new Error("Set the R2_ variables in production; recordings cannot be kept on the server's own disk");
  return localStorage;
}

let storage: Storage | undefined;
export const getStorage = () => (storage ??= choose());
