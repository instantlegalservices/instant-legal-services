#!/usr/bin/env node
"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { createClient } = require("@supabase/supabase-js");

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

async function downloadVersion(storage, bucket, objectPath, versionId, mimeType, backupPath, archivedAt, isVersioned) {
  const { data, error } = await storage.from(bucket).download(objectPath, versionId ? { versionId } : {});
  if (error) throw new Error("Storage version download failed for " + bucket + "/" + objectPath + ": " + error.message);
  const bytes = Buffer.from(await data.arrayBuffer());
  const target = safeFilePath(bucket, backupPath);
  await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
  await fs.writeFile(target, bytes, { mode: 0o600 });
  return {
    bucket, path: objectPath, version_id: versionId || null, backup_path: backupPath,
    archived_at: archivedAt || null, is_delete_marker: false, is_versioned: Boolean(isVersioned),
    mime_type: mimeType || null, size_bytes: bytes.length,
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
  };
}

async function walkPrefix(storage, bucket, prefix, manifest) {
  let offset = 0;
  while (true) {
    const { data: items, error } = await storage.from(bucket).listV2({
      prefix, limit: 100, offset, sortBy: { column: "name", order: "asc" },
      noncurrentVersions: "include", deleteMarkers: "include",
    });
    if (error) throw new Error("Storage version listing failed for bucket " + bucket + ": " + error.message);
    if (!Array.isArray(items)) throw new Error("Unexpected Storage version listing response.");
    for (const item of items) {
      if (!item || typeof item.name !== "string" || item.name.includes("\\") || item.name === "." || item.name === "..") {
        throw new Error("Invalid Storage listing entry.");
      }
      const fullPath = prefix ? prefix + "/" + item.name : item.name;
      const isFolder = item.id === null && !item.version && !item.is_delete_marker && !item.isDeleteMarker;
      if (isFolder) {
        await walkPrefix(storage, bucket, fullPath, manifest);
        continue;
      }
      const versionId = item.version || null;
      const isDeleteMarker = Boolean(item.is_delete_marker || item.isDeleteMarker);
      const archivedAt = item.archived_at || item.archivedAt || null;
      const isVersioned = item.is_versioned ?? item.isVersioned;
      if (isDeleteMarker) {
        manifest.push({
          bucket, path: fullPath, version_id: versionId, backup_path: null,
          archived_at: archivedAt, is_delete_marker: true, is_versioned: Boolean(isVersioned),
          mime_type: null, size_bytes: 0, sha256: null,
        });
        continue;
      }
      const backupPath = versionId ? path.join(".versions", versionId, ...fullPath.split("/")) : fullPath;
      manifest.push(await downloadVersion(
        storage, bucket, fullPath, versionId, item.metadata && item.metadata.mimetype,
        backupPath, archivedAt, isVersioned
      ));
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

  const storage = createClient(baseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).storage;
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
    if (!["DISABLED", "ENABLED", "SUSPENDED"].includes(bucket.versioning_status)) {
      throw new Error("Unknown Storage versioning state for bucket " + bucket.name + ".");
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

main().catch((error) => {
  process.stderr.write("STORAGE_BACKUP_FAILED: " + error.message + "\n");
  process.exitCode = 1;
});
