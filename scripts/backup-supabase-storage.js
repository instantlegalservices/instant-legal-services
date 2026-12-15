#!/usr/bin/env node
"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const baseUrl = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const root = path.resolve(process.env.BACKUP_STORAGE_DIR || "./backup/storage");

if (!/^https:\/\/[a-z0-9.-]+$/i.test(baseUrl) || !serviceKey) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
}

const headers = {
  apikey: serviceKey,
  Authorization: "Bearer " + serviceKey,
};

async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...headers, ...(options.headers || {}) } });
  if (!response.ok) {
    throw new Error("Supabase Storage API failed with HTTP " + response.status + ".");
  }
  return response;
}

function safeFilePath(bucket, objectPath) {
  const target = path.resolve(root, bucket, ...objectPath.split("/"));
  if (!target.startsWith(root + path.sep)) throw new Error("Unsafe Storage object path.");
  return target;
}

function encodedObjectPath(value) {
  return value.split("/").map(encodeURIComponent).join("/");
}

async function listPage(bucket, prefix, offset) {
  const response = await api(baseUrl + "/storage/v1/object/list/" + encodeURIComponent(bucket), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      prefix,
      limit: 100,
      offset,
      sortBy: { column: "name", order: "asc" },
    }),
  });
  return response.json();
}

async function downloadObject(bucket, objectPath, mimeType) {
  const response = await api(
    baseUrl + "/storage/v1/object/authenticated/" +
    encodeURIComponent(bucket) + "/" + encodedObjectPath(objectPath)
  );
  const bytes = Buffer.from(await response.arrayBuffer());
  const target = safeFilePath(bucket, objectPath);
  await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
  await fs.writeFile(target, bytes, { mode: 0o600 });
  return {
    bucket,
    path: objectPath,
    mime_type: mimeType || null,
    size_bytes: bytes.length,
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
  };
}

async function walkPrefix(bucket, prefix, manifest) {
  let offset = 0;
  while (true) {
    const items = await listPage(bucket, prefix, offset);
    if (!Array.isArray(items)) throw new Error("Unexpected Storage listing response.");
    for (const item of items) {
      if (!item || typeof item.name !== "string" || item.name.includes("\\") || item.name === "." || item.name === "..") {
        throw new Error("Invalid Storage listing entry.");
      }
      const fullPath = prefix ? prefix + "/" + item.name : item.name;
      const isFolder = item.id === null;
      if (isFolder) {
        await walkPrefix(bucket, fullPath, manifest);
      } else {
        manifest.push(await downloadObject(bucket, fullPath, item.metadata && item.metadata.mimetype));
      }
    }
    if (items.length < 100) break;
    offset += items.length;
  }
}

async function main() {
  await fs.mkdir(root, { recursive: true, mode: 0o700 });
  const bucketResponse = await api(baseUrl + "/storage/v1/bucket");
  const buckets = await bucketResponse.json();
  if (!Array.isArray(buckets)) throw new Error("Unexpected Storage bucket listing response.");

  const manifest = [];
  const bucketInventory = buckets.map((bucket) => {
    if (!bucket || typeof bucket.name !== "string" || !bucket.name) {
      throw new Error("Invalid Storage bucket entry.");
    }
    // Preserve recovery-relevant bucket settings without credentials or signed URLs.
    return {
      id: bucket.id || null,
      name: bucket.name,
      public: Boolean(bucket.public),
      versioning_status: bucket.versioning_status || "UNKNOWN",
      file_size_limit: bucket.file_size_limit ?? null,
      allowed_mime_types: Array.isArray(bucket.allowed_mime_types) ? bucket.allowed_mime_types : null,
      created_at: bucket.created_at || null,
      updated_at: bucket.updated_at || null,
    };
  }).sort((a, b) => a.name.localeCompare(b.name));

  for (const bucket of bucketInventory) {
    // Current-object listing/download does not include archived versions or delete markers.
    // Fail closed rather than silently claiming a complete backup for versioned buckets.
    if (bucket.versioning_status !== "DISABLED") {
      throw new Error(
        "Unsupported Storage versioning state for bucket " + bucket.name +
        ": " + bucket.versioning_status +
        ". Version-history export must be implemented and verified before backup."
      );
    }
    await walkPrefix(bucket.name, "", manifest);
  }

  manifest.sort((a, b) => (a.bucket + "/" + a.path).localeCompare(b.bucket + "/" + b.path));
  const totalBytes = manifest.reduce((sum, item) => sum + item.size_bytes, 0);
  const inventory = {
    format_version: 2,
    created_at: new Date().toISOString(),
    bucket_count: bucketInventory.length,
    object_count: manifest.length,
    total_bytes: totalBytes,
    buckets: bucketInventory,
    objects: manifest,
  };
  await fs.writeFile(
    path.join(root, "manifest.json"),
    JSON.stringify(inventory, null, 2),
    { mode: 0o600 }
  );
  process.stdout.write(
    "STORAGE_BACKUP_PASS buckets=" + bucketInventory.length +
    " objects=" + manifest.length + " bytes=" + totalBytes + "\n"
  );
}

main().catch((error) => {
  process.stderr.write("STORAGE_BACKUP_FAILED: " + error.message + "\n");
  process.exitCode = 1;
});
