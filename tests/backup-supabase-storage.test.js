"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");

const tempRoot = path.join(os.tmpdir(), "ils-storage-backup-fixture-" + process.pid);
process.env.BACKUP_STORAGE_DIR = tempRoot;
const { walkPrefix, safeFilePath, normalizeVersion, normalizeBucket, backupPathFor, recordDeleteMarker } = require("../scripts/backup-supabase-storage");

test("listV2 exports current objects, archived versions, delete markers and cursor pages", async () => {
  const listingCalls = [];
  const downloads = [];
  const pages = {
    "": [
      { data: {
        folders: [{ name: "nested" }],
        objects: [
          { name: "root.txt", version: "root-current", archived_at: null, is_versioned: true, metadata: { mimetype: "text/plain" } },
          { name: "root.txt", version: "root-old", archived_at: "2026-12-01T00:00:00Z", is_versioned: true, metadata: { mimetype: "text/plain" } },
          { name: "deleted.txt", version: "delete-marker-1", archived_at: null, is_delete_marker: true, is_versioned: true },
        ],
        hasNext: true, nextCursor: "page-2",
      } },
      { data: {
        folders: [],
        objects: [{ name: "legacy.txt", version: null, metadata: { mimetype: "text/plain" } }],
        hasNext: false,
      } },
    ],
    "nested/": [
      { data: { folders: [], objects: [
        { name: "inside.txt", version: "nested-version-1", archived_at: null, is_versioned: true, metadata: { mimetype: "text/plain" } },
      ], hasNext: false } },
    ],
  };
  const offsets = new Map();
  const storage = {
    from(bucket) {
      assert.equal(bucket, "documents");
      return {
        async listV2(options) {
          listingCalls.push({ ...options });
          const key = options.prefix || "";
          const index = offsets.get(key) || 0;
          offsets.set(key, index + 1);
          return pages[key]?.[index] || { data: { folders: [], objects: [], hasNext: false } };
        },
        async download(objectPath, options) {
          downloads.push({ objectPath, options });
          return { data: new Blob(["payload:" + objectPath + ":" + (options?.versionId || "current")]), error: null };
        },
      };
    },
  };

  const manifest = [];
  try {
    await walkPrefix(storage, "documents", "", manifest);
    assert.equal(listingCalls.every((call) => call.noncurrentVersions === "include" && call.deleteMarkers === "include"), true);
    assert.equal(listingCalls.some((call) => call.cursor === "page-2"), true);
    assert.equal(listingCalls.some((call) => call.prefix === "nested/"), true);
    assert.equal(listingCalls.every((call) => !("sortBy" in call)), true);
    assert.equal(manifest.length, 5);
    assert.equal(manifest.filter((entry) => entry.is_delete_marker).length, 1);
    assert.equal(downloads.length, 4);
    assert.equal(downloads.some((call) => call.options?.versionId === "root-old"), true);

    const rootVersions = manifest.filter((entry) => entry.path === "root.txt");
    assert.equal(rootVersions.length, 2);
    assert.notEqual(rootVersions[0].backup_path, rootVersions[1].backup_path);
    assert.equal(rootVersions.every((entry) => entry.backup_path.startsWith(".ils-versions/")), true);

    for (const entry of manifest.filter((item) => !item.is_delete_marker)) {
      const bytes = await fs.readFile(path.join(tempRoot, "documents", entry.backup_path));
      assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"), entry.sha256);
      assert.equal(entry.size_bytes, bytes.length);
    }
    const marker = manifest.find((entry) => entry.is_delete_marker);
    assert.equal(marker.backup_path, null);
    assert.equal(marker.sha256, null);
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});

test("listV2 fails closed on invalid pagination metadata", async () => {
  const storage = { from: () => ({ listV2: async () => ({ data: { folders: [], objects: [], hasNext: true }, error: null }) }) };
  await assert.rejects(() => walkPrefix(storage, "documents", "", []), /without a cursor/);
});

test("version metadata rejects unsafe names and malformed version identifiers", () => {
  assert.throws(() => normalizeVersion({ name: "../escape.txt" }), /Invalid Storage object entry/);
  assert.throws(() => normalizeVersion({ name: "file.txt", version: "../bad" }), /Invalid Storage version identifier/);
  assert.throws(() => recordDeleteMarker("documents", "deleted.txt", { versionId: null }, []), /missing its version identifier/);
});

test("version backup paths are deterministic, unique per version and traversal-safe", () => {
  const first = backupPathFor("documents", "report.pdf", "version-1");
  const second = backupPathFor("documents", "report.pdf", "version-2");
  assert.notEqual(first, second);
  assert.equal(first, backupPathFor("documents", "report.pdf", "version-1"));
  assert.equal(first.startsWith(".ils-versions/"), true);
  assert.throws(() => safeFilePath("documents", "../outside.txt"), /Unsafe Storage object path/);
  assert.throws(() => safeFilePath("documents", "folder/../../outside.txt"), /Unsafe Storage object path/);
  assert.throws(() => safeFilePath("../outside", "file.txt"), /Unsafe Storage bucket name/);
  assert.throws(() => safeFilePath("..", "file.txt"), /Unsafe Storage bucket name/);
});

test("listV2 rejects folder names containing path separators", async () => {
  const storage = { from: () => ({ listV2: async () => ({
    data: { folders: [{ name: "../escape" }], objects: [], hasNext: false }, error: null,
  }) }) };
  await assert.rejects(() => walkPrefix(storage, "documents", "", []), /Invalid Storage folder entry/);
});

test("bucket versioning status accepts supported states and rejects unknown state", () => {
  for (const versioning_status of ["DISABLED", "ENABLED", "SUSPENDED"]) {
    assert.equal(normalizeBucket({ name: "documents", versioning_status }).versioning_status, versioning_status);
  }
  assert.throws(() => normalizeBucket({ name: "documents" }), /unknown Storage versioning state/);
  assert.throws(() => normalizeBucket({ name: "..", versioning_status: "DISABLED" }), /Invalid Storage bucket entry/);
});
