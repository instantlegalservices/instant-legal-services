"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");

const path = "supabase/migrations/20261215010000_close_advocate_assignments_on_client_delete.sql";
const migration = fs.readFileSync(path, "utf8");

assert.match(migration, /to_regprocedure\('public\.ils_admin_delete_data\(text,text,uuid\)'\)/);
assert.match(migration, /Expected exactly one reviewed client deletion block/);
assert.match(migration, /update public\.advocate_assignments[\s\S]*?status = ''Cancelled''[\s\S]*?client_can_see_contact = false[\s\S]*?ended_at = coalesce\(ended_at, now\(\)\)/);
assert.match(migration, /where lead_id = v_id[\s\S]*?status in \(''Assigned'', ''Active''\)/);
assert.match(migration, /delete from public\.client_requirements where id=v_id/);
assert.ok(
  migration.indexOf("update public.advocate_assignments") <
  migration.indexOf("delete from public.client_requirements where id=v_id"),
  "active assignments must be closed before deleting the client matter"
);
assert.match(migration, /verified_client_deletions/);
assert.match(migration, /d\.entity_id ~ '\^\[0-9\]\+\$'/);
assert.match(migration, /NOT EXISTS \([\s\S]*?public\.client_requirements AS cr[\s\S]*?cr\.id = aa\.lead_id/);
assert.match(migration, /status IN \('Assigned', 'Active'\)/);
assert.match(migration, /status = 'Cancelled'[\s\S]*?client_can_see_contact = false[\s\S]*?ended_at = coalesce\(aa\.ended_at, d\.deleted_at\)/);
assert.match(migration, /Verified deleted client matters still have active orphan advocate assignments/);
assert.doesNotMatch(migration, /DELETE\s+FROM\s+public\.advocate_assignments/i);
assert.doesNotMatch(migration, /DROP\s+TABLE|TRUNCATE/i);

// Lifecycle model: assignment history remains, active access is closed, and
// already completed/reassigned history is not rewritten.
function closeAssignments(rows, leadId, endedAt) {
  return rows.map(row => row.lead_id === leadId && ["Assigned", "Active"].includes(row.status)
    ? { ...row, status: "Cancelled", client_can_see_contact: false, ended_at: row.ended_at || endedAt }
    : row
  );
}
const original = [
  { id: 9, lead_id: 14, status: "Assigned", client_can_see_contact: false, ended_at: null },
  { id: 10, lead_id: 14, status: "Reassigned", client_can_see_contact: false, ended_at: "2026-01-01" },
  { id: 11, lead_id: 14, status: "Completed", client_can_see_contact: false, ended_at: "2026-01-02" },
  { id: 12, lead_id: 15, status: "Active", client_can_see_contact: true, ended_at: null }
];
const closed = closeAssignments(original, 14, "2026-12-15T00:00:00Z");
assert.equal(closed.length, original.length, "assignment history must not be deleted");
assert.equal(closed[0].status, "Cancelled");
assert.equal(closed[0].client_can_see_contact, false);
assert.equal(closed[0].ended_at, "2026-12-15T00:00:00Z");
assert.equal(closed[1].status, "Reassigned");
assert.equal(closed[2].status, "Completed");
assert.equal(closed[3].status, "Active", "unrelated client assignments must remain unchanged");

console.log("CLIENT_DELETE_ADVOCATE_ASSIGNMENT_LIFECYCLE=PASS");
