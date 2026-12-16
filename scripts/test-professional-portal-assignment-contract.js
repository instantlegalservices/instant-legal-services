"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");

const edge = fs.readFileSync("supabase/functions/professional-portal/index.ts", "utf8");
const portal = fs.readFileSync("portal.html", "utf8");

assert.match(edge, /async function loadAdvocateAssignments\(/,
  "professional portal must have a server-side assignment loader");
assert.match(edge, /String\(status\|\|""\)[\s\S]*?toLowerCase\(\)==="approved"[\s\S]*?String\(verificationStatus\|\|""\)[\s\S]*?toLowerCase\(\)==="approved"/,
  "assignment data must be withheld unless both advocate status and verification are approved");
assert.match(edge, /\.from\("advocate_assignments"\)[\s\S]*?\.select\("id,lead_id,status,assigned_at,client_can_see_contact"\)[\s\S]*?\.eq\("advocate_id",advocateId\)[\s\S]*?\.in\("status",\["Assigned","Active"\]\)/,
  "assignment lookup must be scoped to this advocate and active assignment states");
assert.match(edge, /\.from\("client_requirements"\)\s*\.select\("id,client_name,legal_matter,brief_requirement,state,district_city,status,priority,assigned_advocate_id,assigned_advocate,created_at"\)\s*\.in\("id",leadIds\)/,
  "client lookup must be limited to assigned lead IDs and preserve matter fields without mobile");
assert.match(edge, /assignment_id:assignment\.id[\s\S]*?client_can_see_contact:assignment\.client_can_see_contact===true[\s\S]*?client:lead/,
  "assignment response must preserve deployed metadata and full matter object shape");
assert.doesNotMatch(edge, /\.eq\("assigned_advocate_id",a\.id\)/,
  "multi-assignee rows must not be filtered by the single primary advocate pointer");
assert.match(edge, /const matters=await loadAdvocateAssignments\([\s\S]*?assignments:matters/,
  "advocate response must expose the assignments property expected by portal.html");
assert.match(portal, /Array\.isArray\(p\.assignments\)\?p\.assignments:\[\]/,
  "portal must continue consuming the established assignments response contract");
assert.match(portal, /c\.client_name[\s\S]*?c\.legal_matter[\s\S]*?c\.state[\s\S]*?c\.district_city[\s\S]*?c\.brief_requirement/,
  "returned assignment client fields must satisfy the existing portal renderer");
assert.match(portal, /if\(role==="assistant_associate"\)\{[\s\S]*?get_my_notification_center[\s\S]*?\}else\{\s*\/\/ The customer projection is not a professional notification source\.[\s\S]*?notifications=\[\];\s*\}/,
  "only the role-scoped Associate notification RPC may supply professional notifications");
assert.doesNotMatch(portal, /client\.from\("ils_notification_customer_projection"\)/,
  "professional portal must never query the customer-only notification projection");
assert.match(portal, /Notifications for this professional role are not enabled yet\./,
  "unsupported professional roles must receive a truthful unavailable state, not a misleading empty feed");

console.log("PROFESSIONAL_PORTAL_ASSIGNMENT_CONTRACT=PASS");
