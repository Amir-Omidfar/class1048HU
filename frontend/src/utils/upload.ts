import type { AxiosInstance } from "axios";

export interface Recording {
  id: number;
  file_name: string;
  content_type: string;
  size: number;
  url: string;
}

export const RECORDING_TYPES = [".mp4", ".m4v", ".mov", ".webm", ".mp3", ".m4a", ".aac", ".ogg", ".opus", ".wav"];
export const MAX_RECORDING_BYTES = 3 * 1024 ** 3; // the backend has the same limit

const PARALLEL = 3;
const RETRY_WAITS_MS = [1000, 4000, 10000];

/** Sends one part. XMLHttpRequest, because fetch cannot report upload progress. */
function putPart(url: string, body: Blob, onProgress: (sent: number) => void, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    signal.addEventListener("abort", abort);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed: ${xhr.status}`)));
    xhr.onerror = () => reject(new Error("Connection lost"));
    xhr.onabort = () => reject(new Error("Cancelled"));
    xhr.onloadend = () => signal.removeEventListener("abort", abort);
    xhr.open("PUT", url);
    xhr.send(body);
  });
}

/** Uploads a file in parts straight to storage; a part that fails is tried again on its own. */
export async function uploadRecording(
  api: AxiosInstance,
  postId: number,
  file: File,
  onProgress: (fraction: number) => void,
  cancelled: AbortSignal
) {
  // Stops every part at once, whether the user cancels or one part fails for good
  const stop = new AbortController();
  const { signal } = stop;
  const onCancel = () => stop.abort();
  cancelled.addEventListener("abort", onCancel);

  const { data } = await api.post("/recordings", { post_id: postId, file_name: file.name, size: file.size });
  const { id, part_size: partSize } = data;
  const partCount = Math.ceil(file.size / partSize);
  const sent: number[] = Array(partCount).fill(0);
  const report = (i: number, bytes: number) => {
    sent[i] = bytes;
    onProgress(Math.min(1, sent.reduce((a, b) => a + b, 0) / file.size));
  };

  async function sendPart(i: number) {
    const blob = file.slice(i * partSize, (i + 1) * partSize);
    for (let attempt = 0; ; attempt++) {
      if (signal.aborted) throw new Error("Cancelled");
      try {
        const res = await api.post(`/recordings/${id}/parts/${i + 1}`);
        await putPart(res.data.url, blob, (bytes) => report(i, bytes), signal);
        return report(i, blob.size);
      } catch (err) {
        report(i, 0);
        if (signal.aborted || attempt >= RETRY_WAITS_MS.length) throw err;
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, RETRY_WAITS_MS[attempt]);
          signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
        });
      }
    }
  }

  try {
    let next = 0;
    const worker = async () => {
      while (next < partCount && !signal.aborted) await sendPart(next++);
    };
    if (cancelled.aborted) stop.abort();
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    if (signal.aborted) throw new Error("Cancelled");
    await api.post(`/recordings/${id}/complete`);
  } catch (err) {
    stop.abort();
    api.delete(`/recordings/${id}`).catch(() => {}); // the backend also clears abandoned uploads
    throw err;
  } finally {
    cancelled.removeEventListener("abort", onCancel);
  }
}
