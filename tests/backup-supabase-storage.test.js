"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");

const tempRoot = path.join(os.tmpdir(), "ils-storage-backup-fixture-" + process.pid);
process.env.BACKUP_STORAGE_DIR = tempRoot;
const { walkPrefix, safeFilePath } = require("../scripts/backup-supabase-storage");

test("listV2 exports root objects, nested folders, and cursor pages", async () => {
  const listingCalls = [];
  const pages = {
    "": [
      { data: { folders: [{ name: "nested" }], objects: [{ name: "root.txt", metadata: { mimetype: "text/plain" } }], hasNext: true, nextCursor: "page-2" } },
      { data: { folders: [], objects: [{ name: "second.txt", metadata: { mimetype: "text/plain" } }], hasNext: false } },
    ],
    nested: [
      { data: { folders: [], objects: [{ name: "inside.txt", metadata: { mimetype: "text/plain" } }], hasNext: false } },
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
          const page = (pages[key] || [])[index];
          return page || { data: { folders: [], objects: [], hasNext: false } };
        },
        async download(objectPath) {
          return { data: new Blob(["payload:" + objectPath]), error: null };
        },
      };
    },
  };

  const manifest = [];
  try {
    await walkPrefix(storage, "documents", "", manifest);
    assert.deepEqual(manifest.map((entry) => entry.path).sort(), ["nested/inside.txt", "root.txt", "second.txt"]);
    assert.equal(listingCalls.some((call) => call.cursor === "page-2"), true);
    const expectedBytes = ["payload:nested/inside.txt", "payload:root.txt", "payload:second.txt"]
      .reduce((sum, value) => sum + Buffer.byteLength(value), 0);
    assert.equal(manifest.reduce((sum, entry) => sum + entry.size_bytes, 0), expectedBytes);
    for (const entry of manifest) {
      const bytes = await fs.readFile(path.join(tempRoot, "documents", entry.backup_path));
      assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"), entry.sha256);
    }
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});

test("listV2 fails closed on invalid pagination metadata", async () => {
  const storage = {
    from() {
      return {
        async listV2() {
          return { data: { folders: [], objects: [], hasNext: true }, error: null };
        },
      };
    },
  };
  await assert.rejects(() => walkPrefix(storage, "documents", "", []), /without a cursor/);
});

test("Storage object paths cannot escape their bucket directory", () => {
  assert.throws(() => safeFilePath("documents", "../outside.txt"), /Unsafe Storage object path/);
  assert.throws(() => safeFilePath("documents", "folder/../../outside.txt"), /Unsafe Storage object path/);
  assert.throws(() => safeFilePath("../outside", "file.txt"), /Unsafe Storage bucket name/);
});
