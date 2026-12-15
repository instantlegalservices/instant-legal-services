"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { createClient } = require("@supabase/supabase-js");

const root = path.resolve(process.env.BACKUP_STORAGE_DIR || "./backup/storage");

function safeFilePath(bucket, objectPath) {
  if (typeof bucket !== "string" || !bucket || bucket === "." || bucket === ".." || bucket.includes("/") || bucket.includes("\\")) {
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

function normalizeVersion(entry) {
  if (!entry || typeof entry !== "object" || typeof entry.name !== "string" || !entry.name ||
      entry.name.includes("/") || entry.name.includes("\\") || entry.name === "." || entry.name === "..") {
    throw new Error("Invalid Storage object entry.");
  }
  const versionId = entry.version == null ? null : String(entry.version);
  if (versionId !== null && (!versionId || !/^[A-Za-z0-9_-]+$/.test(versionId))) {
    throw new Error("Invalid Storage version identifier.");
  }
  const isDeleteMarker = entry.is_delete_marker === true;
  const archivedAt = entry.archived_at == null ? null : String(entry.archived_at);
  const isVersioned = entry.is_versioned === true;
  const metadata = entry.metadata && typeof entry.metadata === "object" ? entry.metadata : {};
  return { name: entry.name, versionId, isDeleteMarker, archivedAt, isVersioned, mimeType: metadata.mimetype || null };
}

function backupPathFor(bucket, objectPath, versionId) {
  if (!versionId) return objectPath;
  const digest = crypto.createHash("sha256").update(bucket + "\0" + objectPath + "\0" + versionId).digest("hex");
  return ".ils-versions/" + digest;
}

async function downloadObject(storage, bucket, objectPath, version, manifest) {
  const options = version.versionId ? { versionId: version.versionId } : undefined;
  const { data, error } = await storage.from(bucket).download(objectPath, options);
  if (error) throw new Error("Storage object download failed for " + bucket + "/" + objectPath + ": " + error.message);
  if (!data) throw new Error("Storage returned no bytes for " + bucket + "/" + objectPath + ".");
  const bytes = Buffer.from(await data.arrayBuffer());
  const backupPath = backupPathFor(bucket, objectPath, version.versionId);
  const target = safeFilePath(bucket, backupPath);
  await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
  await fs.writeFile(target, bytes, { mode: 0o600 });
  manifest.push({
    bucket, path: objectPath, version_id: version.versionId, backup_path: backupPath,
    archived_at: version.archivedAt, is_delete_marker: false, is_versioned: version.isVersioned,
    mime_type: version.mimeType, size_bytes: bytes.length,
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
  });
}

function recordDeleteMarker(bucket, objectPath, version, manifest) {
  if (!version.versionId) throw new Error("Storage delete marker is missing its version identifier.");
  manifest.push({
    bucket, path: objectPath, version_id: version.versionId, backup_path: null,
    archived_at: version.archivedAt, is_delete_marker: true, is_versioned: version.isVersioned,
    mime_type: null, size_bytes: 0, sha256: null,
  });
}

async function walkPrefix(storage, bucket, prefix, manifest) {
  let cursor;
  do {
    const options = {
      prefix, limit: 100, sortBy: { column: "name", order: "asc" },
      noncurrentVersions: "include", deleteMarkers: "include",
    };
    if (cursor) options.cursor = cursor;
    const { data, error } = await storage.from(bucket).listV2(options);
    if (error) throw new Error("Storage listing failed for bucket " + bucket + ": " + error.message);
    if (!data || !Array.isArray(data.objects) || !Array.isArray(data.folders)) {
      throw new Error("Unexpected Storage listV2 response shape.");
    }
    for (const folder of data.folders) {
      if (!folder || typeof folder.name !== "string" || folder.name.includes("/") || folder.name.includes("\\") || folder.name === "." || folder.name === "..") {
        throw new Error("Invalid Storage folder entry.");
      }
      await walkPrefix(storage, bucket, prefix ? prefix + "/" + folder.name : folder.name, manifest);
    }
    for (const object of data.objects) {
      const version = normalizeVersion(object);
      const objectPath = prefix ? prefix + "/" + version.name : version.name;
      if (version.isDeleteMarker) recordDeleteMarker(bucket, objectPath, version, manifest);
      else await downloadObject(storage, bucket, objectPath, version, manifest);
    }
    if (data.hasNext && !data.nextCursor) throw new Error("Storage pagination indicated another page without a cursor.");
    cursor = data.hasNext ? data.nextCursor : undefined;
  } while (cursor);
}

function normalizeBucket(bucket) {
  if (!bucket || typeof bucket.name !== "string" || !bucket.name ||
      bucket.name === "." || bucket.name === ".." || bucket.name.includes("/") || bucket.name.includes("\\")) {
    throw new Error("Invalid Storage bucket entry.");
  }
  const versioningStatus = bucket.versioning_status || "UNKNOWN";
  if (!["DISABLED", "ENABLED", "SUSPENDED"].includes(versioningStatus)) {
    throw new Error("Unsupported or unknown Storage versioning state for bucket " + bucket.name + ".");
  }
  return {
    id: bucket.id || null, name: bucket.name, public: Boolean(bucket.public),
    versioning_status: versioningStatus,
    file_size_limit: bucket.file_size_limit ?? null,
    allowed_mime_types: Array.isArray(bucket.allowed_mime_types) ? bucket.allowed_mime_types : null,
    created_at: bucket.created_at || null, updated_at: bucket.updated_at || null,
  };
}

async function main() {
  const baseUrl = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(baseUrl) || !serviceKey) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  }
  await fs.mkdir(root, { recursive: true, mode: 0o700 });
  const storageClient = createClient(baseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: buckets, error: bucketError } = await storageClient.storage.listBuckets();
  if (bucketError) throw new Error("Storage bucket inventory failed: " + bucketError.message);
  if (!Array.isArray(buckets)) throw new Error("Unexpected Storage bucket listing response.");

  const bucketInventory = buckets.map(normalizeBucket).sort((a, b) => a.name.localeCompare(b.name));

  const manifest = [];
  for (const bucket of bucketInventory) await walkPrefix(storageClient.storage, bucket.name, "", manifest);

  manifest.sort((a, b) => (a.bucket + "/" + a.path + "/" + (a.version_id || "")).localeCompare(b.bucket + "/" + b.path + "/" + (b.version_id || "")));
  const byteEntries = manifest.filter((item) => !item.is_delete_marker);
  const inventory = {
    format_version: 3, created_at: new Date().toISOString(),
    bucket_count: bucketInventory.length,
    object_version_count: manifest.length,
    object_bytes_count: byteEntries.length,
    delete_marker_count: manifest.filter((item) => item.is_delete_marker).length,
    total_bytes: byteEntries.reduce((sum, item) => sum + item.size_bytes, 0),
    bucket_versioning_statuses: bucketInventory.map(({ name, versioning_status }) => ({ name, versioning_status })),
    buckets: bucketInventory, objects: manifest,
  };
  await fs.writeFile(path.join(root, "manifest.json"), JSON.stringify(inventory, null, 2), { mode: 0o600 });
  process.stdout.write(
    "STORAGE_BACKUP_PASS buckets=" + bucketInventory.length +
    " object_versions=" + manifest.length + " delete_markers=" + inventory.delete_marker_count +
    " bytes=" + inventory.total_bytes + "\n"
  );
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write("STORAGE_BACKUP_FAILED: " + error.message + "\n");
    process.exitCode = 1;
  });
}

module.exports = { main, safeFilePath, normalizeVersion, normalizeBucket, backupPathFor, downloadObject, recordDeleteMarker, walkPrefix };
