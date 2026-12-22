import assert from "node:assert/strict";
import {
  buildS3ObjectKey,
  createInlineStorageAdapter,
  createS3StorageAdapter,
  deleteBakePhoto,
  extractS3KeyFromUrl,
  getActiveStorageProvider,
  getPhotoStorageAdapter,
  parseImageDataUrl,
  resolveS3StorageConfig,
  sha256Hex,
  signS3Request,
  storeBakePhoto,
} from "../storage";

async function run() {
  // 1. Provider resolution defaults to inline (zero cost)
  assert.equal(getActiveStorageProvider({}), "inline");
  assert.equal(getActiveStorageProvider({ STORAGE_PROVIDER: "" }), "inline");
  assert.equal(
    getActiveStorageProvider({ STORAGE_PROVIDER: "inline" }),
    "inline"
  );
  assert.equal(getActiveStorageProvider({ STORAGE_PROVIDER: "S3" }), "s3");
  assert.equal(
    getActiveStorageProvider({ STORAGE_PROVIDER: "unknown" }),
    "inline"
  );

  // 2. S3 config resolution
  assert.equal(resolveS3StorageConfig({}), null);
  assert.equal(
    resolveS3StorageConfig({
      S3_ENDPOINT: "https://example.r2.cloudflarestorage.com",
      S3_BUCKET: "photos",
    }),
    null
  );

  const s3Config = resolveS3StorageConfig({
    S3_ENDPOINT: "https://acct.r2.cloudflarestorage.com/",
    S3_BUCKET: "fornolab-photos",
    S3_ACCESS_KEY_ID: "AKIA_TEST_KEY",
    S3_SECRET_ACCESS_KEY: "SECRET_TEST_KEY",
  });
  assert.ok(s3Config);
  assert.equal(s3Config.region, "auto");
  assert.equal(s3Config.endpoint, "https://acct.r2.cloudflarestorage.com");
  assert.equal(
    s3Config.publicBaseUrl,
    "https://acct.r2.cloudflarestorage.com/fornolab-photos"
  );

  const s3ConfigCustomCdn = resolveS3StorageConfig({
    S3_ENDPOINT: "https://acct.r2.cloudflarestorage.com",
    S3_BUCKET: "fornolab-photos",
    S3_REGION: "eu-north-1",
    S3_ACCESS_KEY_ID: "AKIA_TEST_KEY",
    S3_SECRET_ACCESS_KEY: "SECRET_TEST_KEY",
    S3_PUBLIC_BASE_URL: "https://cdn.fornolab.app/",
  });
  assert.ok(s3ConfigCustomCdn);
  assert.equal(s3ConfigCustomCdn.region, "eu-north-1");
  assert.equal(s3ConfigCustomCdn.publicBaseUrl, "https://cdn.fornolab.app");

  // 3. Throwing when STORAGE_PROVIDER=s3 but credentials are missing
  assert.throws(
    () => getPhotoStorageAdapter({ STORAGE_PROVIDER: "s3" }),
    /S3_ENDPOINT/
  );

  // 4. Inline adapter stores data URL directly with zero external calls
  const sampleDataUrl = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";
  const inlineAdapter = createInlineStorageAdapter();
  const storedInline = await inlineAdapter.store({
    dataOrUrl: sampleDataUrl,
    userId: "user-1",
    recipeId: "rec-1",
    bakeLogId: "log-1",
    photoIndex: 0,
  });
  assert.equal(storedInline.provider, "inline");
  assert.equal(storedInline.url, sampleDataUrl);
  assert.equal(storedInline.key, null);
  await inlineAdapter.delete(storedInline.url);

  // Top-level convenience helpers default to inline
  const storedViaHelper = await storeBakePhoto(
    {
      dataOrUrl: sampleDataUrl,
      userId: "user-1",
      recipeId: "rec-1",
    },
    {}
  );
  assert.equal(storedViaHelper.provider, "inline");
  assert.equal(storedViaHelper.url, sampleDataUrl);
  await deleteBakePhoto(storedViaHelper.url, {});

  // 5. Data URL parsing & key building
  const parsed = parseImageDataUrl(sampleDataUrl);
  assert.ok(parsed);
  assert.equal(parsed.mimeType, "image/webp");
  assert.equal(parsed.extension, "webp");
  assert.ok(parsed.buffer.length > 0);
  assert.equal(parseImageDataUrl("https://example.com/photo.jpg"), null);

  const objectKey = buildS3ObjectKey(
    {
      userId: "user_1",
      recipeId: "rec-2",
      bakeLogId: "log-3",
      photoIndex: 2,
    },
    "webp",
    "fixed-uuid"
  );
  assert.equal(objectKey, "bake-logs/user_1/rec-2/log-3-fixed-uuid-2.webp");

  // 6. Key extraction from public CDN URL and endpoint URL
  assert.equal(
    extractS3KeyFromUrl(
      "https://cdn.fornolab.app/bake-logs/user_1/rec-2/photo.webp",
      s3ConfigCustomCdn
    ),
    "bake-logs/user_1/rec-2/photo.webp"
  );
  assert.equal(
    extractS3KeyFromUrl(
      "https://acct.r2.cloudflarestorage.com/fornolab-photos/bake-logs/u/r/p.jpg",
      s3ConfigCustomCdn
    ),
    "bake-logs/u/r/p.jpg"
  );
  assert.equal(
    extractS3KeyFromUrl("https://other-host.com/photo.jpg", s3ConfigCustomCdn),
    null
  );
  assert.equal(extractS3KeyFromUrl(sampleDataUrl, s3ConfigCustomCdn), null);

  // 7. Deterministic AWS SigV4 signing (no network)
  const fixedDate = new Date("2026-06-15T12:30:00.000Z");
  const signedA = signS3Request({
    method: "PUT",
    url: "https://acct.r2.cloudflarestorage.com/fornolab-photos/bake-logs/u1/r1/test.webp",
    headers: { "content-type": "image/webp" },
    payloadHash: sha256Hex("hello"),
    region: "auto",
    accessKeyId: "AKIA_TEST_KEY",
    secretAccessKey: "SECRET_TEST_KEY",
    date: fixedDate,
  });
  const signedB = signS3Request({
    method: "PUT",
    url: "https://acct.r2.cloudflarestorage.com/fornolab-photos/bake-logs/u1/r1/test.webp",
    headers: { "Content-Type": "image/webp" },
    payloadHash: sha256Hex("hello"),
    region: "auto",
    accessKeyId: "AKIA_TEST_KEY",
    secretAccessKey: "SECRET_TEST_KEY",
    date: fixedDate,
  });

  assert.equal(signedA.amzDate, "20260615T123000Z");
  assert.equal(signedA.authorization, signedB.authorization);
  assert.ok(
    signedA.authorization.startsWith(
      "AWS4-HMAC-SHA256 Credential=AKIA_TEST_KEY/20260615/auto/s3/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature="
    )
  );
  assert.match(signedA.authorization, /Signature=[0-9a-f]{64}$/);

  // 8. S3 adapter store & delete using mocked fetch (zero network)
  const calls: Array<{ url: string; method: string; headers: Record<string, string> }> = [];
  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      method: init?.method ?? "GET",
      headers: (init?.headers as Record<string, string>) ?? {},
    });
    return new Response(null, { status: 200 });
  }) as typeof fetch;

  const s3Adapter = createS3StorageAdapter(s3ConfigCustomCdn, mockFetch);
  const s3Stored = await s3Adapter.store({
    dataOrUrl: sampleDataUrl,
    userId: "u1",
    recipeId: "r1",
    bakeLogId: "l1",
    photoIndex: 0,
  });

  assert.equal(s3Stored.provider, "s3");
  assert.ok(s3Stored.key?.startsWith("bake-logs/u1/r1/l1-"));
  assert.ok(s3Stored.url.startsWith("https://cdn.fornolab.app/bake-logs/u1/r1/"));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "PUT");
  assert.ok(calls[0].headers.authorization.startsWith("AWS4-HMAC-SHA256 "));

  // External HTTP URL passes through without PUT
  const passthrough = await s3Adapter.store({
    dataOrUrl: "https://images.example.com/bread.jpg",
    userId: "u1",
    recipeId: "r1",
  });
  assert.equal(passthrough.url, "https://images.example.com/bread.jpg");
  assert.equal(calls.length, 1);

  // Delete removes owned S3 object
  await s3Adapter.delete(s3Stored.url);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].method, "DELETE");

  // Delete ignores external URLs
  await s3Adapter.delete("https://images.example.com/bread.jpg");
  assert.equal(calls.length, 2);

  console.log("All storage adapter & SigV4 tests passed!");
}

run();
