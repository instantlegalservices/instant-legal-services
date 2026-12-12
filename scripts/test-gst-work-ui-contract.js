const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const files = process.argv.slice(2);
if (!files.length) throw new Error("Pass HTML/JS files to validate.");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "ils-inline-js-"));
try {
  for (const file of files) {
    if (path.extname(file).toLowerCase() === ".js") {
      execFileSync(process.execPath, ["--check", file], { stdio: "inherit" });
      continue;
    }
    const html = fs.readFileSync(file, "utf8");
    const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
      .map(match => match[1])
      .filter(source => source.trim());
    if (!scripts.length) throw new Error(`No inline scripts found in ${file}`);
    scripts.forEach((source, index) => {
      const jsFile = path.join(tempDir, `${path.basename(file)}-${index}.js`);
      fs.writeFileSync(jsFile, source, "utf8");
      execFileSync(process.execPath, ["--check", jsFile], { stdio: "inherit" });
    });
  }

  const admin = fs.readFileSync("admin.html", "utf8");
  const portal = fs.readFileSync("portal.html", "utf8");
  const customerPortal = fs.readFileSync("customer-portal.html", "utf8");
  const tools = fs.readFileSync("assets/ils-tools.js", "utf8");
  const core = fs.readFileSync("assets/ils-core.js", "utf8");
  const requiredAdmin = [
    "ils_admin_list_gst_work_candidates",
    "ils_admin_assign_gst_work",
    "ils_admin_review_gst_work",
    "ils_admin_create_gst_balance_order",
    "gstWorkCandidatesBody",
    "gstWorkAssignmentsBody",
    "approved_pending_balance"
  ];
  const requiredPortal = [
    "ils_gst_work_assignments",
    "ils_gst_professional_update_work",
    "gstWorkCard",
    "loadGstWorkAssignments",
    "balance_due_amount",
    "approved_pending_balance"
  ];
  const requiredCustomerPortal = [
    "data-pay-existing-order",
    "payExistingOrder",
    "Balance Payment",
    "window.ILS?.useClient?.(sb)"
  ];
  const requiredTools = [
    "async function payExistingOrder",
    '.eq("user_id",user.id)',
    "startRazorpay"
  ];
  const requiredCore = ["function useClient", "    useClient,"];

  for (const token of requiredAdmin) if (!admin.includes(token)) throw new Error(`Admin GST queue contract missing: ${token}`);
  for (const token of requiredPortal) if (!portal.includes(token)) throw new Error(`Professional GST work contract missing: ${token}`);
  for (const token of requiredCustomerPortal) if (!customerPortal.includes(token)) throw new Error(`Customer balance payment UI missing: ${token}`);
  for (const token of requiredTools) if (!tools.includes(token)) throw new Error(`Existing-order UPI payment contract missing: ${token}`);
  for (const token of requiredCore) if (!core.includes(token)) throw new Error(`Shared Supabase client contract missing: ${token}`);

  process.stdout.write("PASS: Admin, professional and customer portal JavaScript syntax + GST advance/balance payment UI contract.\n");
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
