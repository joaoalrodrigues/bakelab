import crypto from "node:crypto";

export type StorageProviderName = "inline" | "s3";

export interface StoreBakePhotoInput {
  dataOrUrl: string;
  userId: string;
  recipeId: string;
  bakeLogId?: string;
  photoIndex?: number;
}

export interface StoreBakePhotoResult {
  url: string;
  provider: StorageProviderName;
  key: string | null;
}

export interface PhotoStorageAdapter {
  readonly provider: StorageProviderName;
  store(input: StoreBakePhotoInput): Promise<StoreBakePhotoResult>;
  delete(url: string): Promise<void>;
}

export interface S3StorageConfig {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
}

export interface ParsedImageDataUrl {
  mimeType: string;
  extension: string;
  buffer: Buffer;
}

const DATA_URL_PATTERN =
  /^data:(image\/(png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/;

const MIME_TO_EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

function stripTrailingSlashes(value: string): string {
  return value.replace(/\/+$/, "");
}

function sanitizePathSegment(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, "_")
    .slice(0, 64);
  return cleaned || "item";
}

export type StorageEnv = Record<string, string | undefined>;

export function getActiveStorageProvider(
  env: StorageEnv = process.env
): StorageProviderName {
  const raw = env.STORAGE_PROVIDER?.trim().toLowerCase();
  if (raw === "s3") return "s3";
  return "inline";
}

export function resolveS3StorageConfig(
  env: StorageEnv = process.env
): S3StorageConfig | null {
  const endpoint = stripTrailingSlashes(env.S3_ENDPOINT?.trim() ?? "");
  const bucket = env.S3_BUCKET?.trim() ?? "";
  const region = env.S3_REGION?.trim() || "auto";
  const accessKeyId = env.S3_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY?.trim() ?? "";

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }

  const publicBaseUrl = stripTrailingSlashes(
    env.S3_PUBLIC_BASE_URL?.trim() || `${endpoint}/${bucket}`
  );

  return {
    endpoint,
    bucket,
    region,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl,
  };
}

export function parseImageDataUrl(dataUrl: string): ParsedImageDataUrl | null {
  const match = DATA_URL_PATTERN.exec(dataUrl.trim());
  if (!match) return null;

  const mimeType = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const extension = MIME_TO_EXTENSION[mimeType] ?? "jpg";
  const buffer = Buffer.from(match[3], "base64");
  if (buffer.length === 0) return null;

  return { mimeType, extension, buffer };
}

export function buildS3ObjectKey(
  input: Pick<
    StoreBakePhotoInput,
    "userId" | "recipeId" | "bakeLogId" | "photoIndex"
  >,
  extension: string,
  uniqueId: string = crypto.randomUUID()
): string {
  const userPart = sanitizePathSegment(input.userId);
  const recipePart = sanitizePathSegment(input.recipeId);
  const logPart = input.bakeLogId ? sanitizePathSegment(input.bakeLogId) : "log";
  const idxPart =
    typeof input.photoIndex === "number" && Number.isInteger(input.photoIndex)
      ? `-${input.photoIndex}`
      : "";
  const ext = extension.replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
  return `bake-logs/${userPart}/${recipePart}/${logPart}-${uniqueId}${idxPart}.${ext}`;
}

export function encodeS3Path(objectPath: string): string {
  return objectPath
    .split("/")
    .map((segment) =>
      encodeURIComponent(segment).replace(
        /[!'()*]/g,
        (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
      )
    )
    .join("/");
}

export function sha256Hex(payload: string | Buffer): string {
  return crypto.createHash("sha256").update(payload).digest("hex");
}

export function hmacSha256(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

export function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

export interface SignS3RequestInput {
  method: "PUT" | "DELETE" | "GET" | "HEAD";
  url: string;
  headers?: Record<string, string>;
  payloadHash: string;
  region: string;
  service?: string;
  accessKeyId: string;
  secretAccessKey: string;
  date?: Date;
}

export interface SignedS3Request {
  authorization: string;
  amzDate: string;
  payloadHash: string;
  canonicalRequest: string;
  stringToSign: string;
  headers: Record<string, string>;
}

export function signS3Request(input: SignS3RequestInput): SignedS3Request {
  const service = input.service ?? "s3";
  const parsedUrl = new URL(input.url);
  const { amzDate, dateStamp } = formatAmzDate(input.date ?? new Date());

  const normalizedHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(input.headers ?? {})) {
    normalizedHeaders[k.toLowerCase()] = v.trim().replace(/\s+/g, " ");
  }
  normalizedHeaders.host = parsedUrl.host;
  normalizedHeaders["x-amz-content-sha256"] = input.payloadHash;
  normalizedHeaders["x-amz-date"] = amzDate;

  const sortedHeaderKeys = Object.keys(normalizedHeaders).sort();
  const canonicalHeaders =
    sortedHeaderKeys.map((k) => `${k}:${normalizedHeaders[k]}`).join("\n") + "\n";
  const signedHeaders = sortedHeaderKeys.join(";");

  const canonicalUri = parsedUrl.pathname
    ? encodeS3Path(decodeURIComponent(parsedUrl.pathname))
    : "/";

  const queryEntries = Array.from(parsedUrl.searchParams.entries()).sort(
    ([aKey, aVal], [bKey, bVal]) =>
      aKey === bKey ? aVal.localeCompare(bVal) : aKey.localeCompare(bKey)
  );
  const canonicalQueryString = queryEntries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");

  const canonicalRequest = [
    input.method.toUpperCase(),
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    input.payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${input.region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${input.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, input.region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = hmacSha256(kSigning, stringToSign).toString("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${input.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    authorization,
    amzDate,
    payloadHash: input.payloadHash,
    canonicalRequest,
    stringToSign,
    headers: {
      ...normalizedHeaders,
      authorization,
    },
  };
}

export function extractS3KeyFromUrl(
  url: string,
  config: Pick<S3StorageConfig, "endpoint" | "bucket" | "publicBaseUrl">
): string | null {
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith("data:")) return null;

  const prefixes = [
    `${stripTrailingSlashes(config.publicBaseUrl)}/`,
    `${stripTrailingSlashes(config.endpoint)}/${config.bucket}/`,
  ];

  for (const prefix of prefixes) {
    if (trimmed.startsWith(prefix)) {
      const key = trimmed.slice(prefix.length).replace(/^\/+/, "");
      return key ? decodeURIComponent(key) : null;
    }
  }
  return null;
}

export function createInlineStorageAdapter(): PhotoStorageAdapter {
  return {
    provider: "inline",
    async store(input) {
      return {
        url: input.dataOrUrl.trim(),
        provider: "inline",
        key: null,
      };
    },
    async delete() {
      // Inline photos live in the database row and are deleted via cascade.
    },
  };
}

export function createS3StorageAdapter(
  config: S3StorageConfig,
  fetchImpl: typeof fetch = fetch
): PhotoStorageAdapter {
  return {
    provider: "s3",
    async store(input) {
      const trimmed = input.dataOrUrl.trim();
      const parsed = parseImageDataUrl(trimmed);
      if (!parsed) {
        // Already an external HTTP(S) URL; keep as-is without re-uploading.
        return {
          url: trimmed,
          provider: "s3",
          key: extractS3KeyFromUrl(trimmed, config),
        };
      }

      const key = buildS3ObjectKey(input, parsed.extension);
      const objectUrl = `${config.endpoint}/${config.bucket}/${encodeS3Path(key)}`;
      const payloadHash = sha256Hex(parsed.buffer);

      const signed = signS3Request({
        method: "PUT",
        url: objectUrl,
        headers: {
          "content-type": parsed.mimeType,
          "cache-control": "public, max-age=31536000, immutable",
        },
        payloadHash,
        region: config.region,
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      });

      const response = await fetchImpl(objectUrl, {
        method: "PUT",
        headers: {
          "content-type": parsed.mimeType,
          "cache-control": "public, max-age=31536000, immutable",
          "x-amz-content-sha256": signed.payloadHash,
          "x-amz-date": signed.amzDate,
          authorization: signed.authorization,
        },
        body: new Uint8Array(parsed.buffer),
      });

      if (!response.ok) {
        const bodyText = await response.text().catch(() => "");
        throw new Error(
          `S3 upload failed (${response.status} ${response.statusText}): ${bodyText.slice(0, 200)}`
        );
      }

      return {
        url: `${config.publicBaseUrl}/${encodeS3Path(key)}`,
        provider: "s3",
        key,
      };
    },

    async delete(url) {
      const key = extractS3KeyFromUrl(url, config);
      if (!key) return;

      const objectUrl = `${config.endpoint}/${config.bucket}/${encodeS3Path(key)}`;
      const payloadHash = sha256Hex("");

      const signed = signS3Request({
        method: "DELETE",
        url: objectUrl,
        payloadHash,
        region: config.region,
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      });

      const response = await fetchImpl(objectUrl, {
        method: "DELETE",
        headers: {
          "x-amz-content-sha256": signed.payloadHash,
          "x-amz-date": signed.amzDate,
          authorization: signed.authorization,
        },
      });

      if (!response.ok && response.status !== 404) {
        const bodyText = await response.text().catch(() => "");
        throw new Error(
          `S3 delete failed (${response.status} ${response.statusText}): ${bodyText.slice(0, 200)}`
        );
      }
    },
  };
}

export function getPhotoStorageAdapter(
  env: StorageEnv = process.env
): PhotoStorageAdapter {
  const provider = getActiveStorageProvider(env);
  if (provider === "s3") {
    const config = resolveS3StorageConfig(env);
    if (!config) {
      throw new Error(
        "STORAGE_PROVIDER is set to 's3', but S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY are required."
      );
    }
    return createS3StorageAdapter(config);
  }
  return createInlineStorageAdapter();
}

export async function storeBakePhoto(
  input: StoreBakePhotoInput,
  env: StorageEnv = process.env
): Promise<StoreBakePhotoResult> {
  return getPhotoStorageAdapter(env).store(input);
}

export async function deleteBakePhoto(
  url: string,
  env: StorageEnv = process.env
): Promise<void> {
  return getPhotoStorageAdapter(env).delete(url);
}
