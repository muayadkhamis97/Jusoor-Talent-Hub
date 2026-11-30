import { randomUUID } from "node:crypto";
import { Storage, type File } from "@google-cloud/storage";

const sidecarEndpoint = "http://127.0.0.1:1106";

const storage = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${sidecarEndpoint}/token`,
    type: "external_account",
    credential_source: {
      url: `${sidecarEndpoint}/credential`,
      format: { type: "json", subject_token_field_name: "access_token" },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
});

function privateObjectDir(): string {
  const dir = process.env.PRIVATE_OBJECT_DIR?.trim();
  if (!dir) throw new Error("Private object storage is not configured.");
  return dir.replace(/\/+$/, "");
}

function parseBucketObjectPath(path: string): { bucket: string; object: string } {
  const parts = path.replace(/^\/+/, "").split("/");
  const [bucket, ...objectParts] = parts;
  if (!bucket || objectParts.length === 0 || objectParts.some((part) => !part)) {
    throw new Error("Invalid private storage path.");
  }
  return { bucket, object: objectParts.join("/") };
}

export async function createPrivateCvUpload(): Promise<{ uploadUrl: string; objectPath: string }> {
  const id = randomUUID();
  const { bucket, object } = parseBucketObjectPath(`${privateObjectDir()}/jusoor-cvs/${id}`);
  const response = await fetch(`${sidecarEndpoint}/object-storage/signed-object-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      bucket_name: bucket,
      object_name: object,
      method: "PUT",
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Could not create upload URL (${response.status}).`);
  const result = await response.json() as { signed_url?: string };
  if (!result.signed_url) throw new Error("Storage returned no upload URL.");
  return { uploadUrl: result.signed_url, objectPath: `/objects/jusoor-cvs/${id}` };
}

export function getPrivateCvFile(objectPath: string): File {
  const match = /^\/objects\/jusoor-cvs\/([0-9a-f-]{36})$/i.exec(objectPath);
  if (!match) throw new Error("Invalid CV object path.");
  const { bucket, object } = parseBucketObjectPath(`${privateObjectDir()}/jusoor-cvs/${match[1]}`);
  return storage.bucket(bucket).file(object);
}
