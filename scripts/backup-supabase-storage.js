#!/usr/bin/env node
"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { createClient } = require("@supabase/supabase-js");

const root = path.resolve(process.env.BACKUP_STORAGE_DIR || "./backup/storage");

function safeFilePath(bucket, objectPath) {
  if (typeof bucket !== "string" || !bucket || bucket.includes("/") || bucket.includes("\\")) {
    throw new Error("Unsafe Storage bucket name.");
  }
  if (typeof objectPath !== "string" || !objectPath || objectPath.includes("\\") ||
      objectPath.split("/").some((part) => !part || part === "." || part === "..")) {
    throw new Error("Unsafe Storage object path.");
  }
  const bucketRoot = path.resolve(root, bucket);
  const target = path.resolve(bucketRoot, ...objectPath.split("/"));
  if (!target.startsWith(bucketRoot + path.sep)) throw new Error("Unsafe Storage object path.");
  return target;
}

async function downloadObject(storage, bucket, objectPath, mimeType, manifest) {
  const { data, error } = await storage.from(bucket).download(objectPath);
  if (error) throw new Error("Storage object download failed for " + bucket + "/" + objectPath + ": " + error.message);
  const bytes = Buffer.from(await data.arrayBuffer());
  const target = safeFilePath(bucket, objectPath);
  await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
  await fs.writeFile(target, bytes, { mode: 0o600 });
  manifest.push({
    bucket, path: objectPath, version_id: null, backup_path: objectPath,
    archived_at: null, is_delete_marker: false, is_versioned: false,
    mime_type: mimeType || null, size_bytes: bytes.length,
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
  });
}

async function walkPrefix(storage, bucket, prefix, manifest) {
  let cursor;
  do {
    const options = { prefix, limit: 100, sortBy: { column: "name", order: "asc" } };
    if (cursor) options.cursor = cursor;
    const { data, error } = await storage.from(bucket).listV2(options);
    if (error) throw new Error("Storage listing failed for bucket " + bucket + ": " + error.message);
    if (!data || !Array.isArray(data.objects) || !Array.isArray(data.folders)) {
      throw new Error("Unexpected Storage listV2 response shape.");
    }
    for (const folder of data.folders) {
      if (!folder || typeof folder.name !== "string" || folder.name.includes("\\") || folder.name === "." || folder.name === "..") {
        throw new Error("Invalid Storage folder entry.");
      }
      await walkPrefix(storage, bucket, prefix ? prefix + "/" + folder.name : folder.name, manifest);
    }
    for (const object of data.objects) {
      if (!object || typeof object.name !== "string" || object.name.includes("\\") || object.name === "." || object.name === "..") {
        throw new Error("Invalid Storage object entry.");
      }
      const objectPath = prefix ? prefix + "/" + object.name : object.name;
      await downloadObject(storage, bucket, objectPath, object.metadata && object.metadata.mimetype, manifest);
    }
    if (data.hasNext && !data.nextCursor) throw new Error("Storage pagination indicated another page without a cursor.");
    cursor = data.hasNext ? data.nextCursor : undefined;
  } while (cursor);
}

async function main() {
  const baseUrl = (process.env.SUPABASE_URL || "").replace(/\\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!/^https:\\/\\/[a-z0-9.-]+$/i.test(baseUrl) || !serviceKey) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  }
  await fs.mkdir(root, { recursive: true, mode: 0o700 });
  const storageClient = createClient(baseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: buckets, error: bucketError } = await storageClient.storage.listBuckets();
  if (bucketError) throw new Error("Storage bucket inventory failed: " + bucketError.message);
  if (!Array.isArray(buckets)) throw new Error("Unexpected Storage bucket listing response.");

  const storage = storageClient.storage;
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
    // The public JS listV2 reference documents objects/folders and cursor pagination,
    // but does not currently document version-history/delete-marker response fields.
    // Keep the explicit fail-closed guard until Supabase publishes a stable version API.
    if (bucket.versioning_status !== "DISABLED") {
      throw new Error("Unsupported or unknown Storage versioning state for bucket " + bucket.name + ".");
    }
    await walkPrefix(storage, bucket.name, "", manifest);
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

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write("STORAGE_BACKUP_FAILED: " + error.message + "\\n");
    process.exitCode = 1;
  });
}

module.exports = { main, safeFilePath, downloadObject, walkPrefix };
