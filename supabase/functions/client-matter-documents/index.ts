import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const BUCKET = "client-matter-documents";
const MAX_FILE_SIZE = 15 * 1024 * 1024;
const ALLOWED_DOCUMENT_TYPES: Record<string, { mime: string; acceptedMimeTypes: string[] }> = {
  pdf: { mime: "application/pdf", acceptedMimeTypes: ["application/pdf", "application/octet-stream"] },
  jpg: { mime: "image/jpeg", acceptedMimeTypes: ["image/jpeg", "application/octet-stream"] },
  jpeg: { mime: "image/jpeg", acceptedMimeTypes: ["image/jpeg", "application/octet-stream"] },
  png: { mime: "image/png", acceptedMimeTypes: ["image/png", "application/octet-stream"] },
  doc: { mime: "application/msword", acceptedMimeTypes: ["application/msword", "application/octet-stream"] },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", acceptedMimeTypes: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/zip", "application/octet-stream"] }
};

function hasDocxPackage(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const minimumEndRecord = 22;
  const searchStart = Math.max(0, bytes.length - 65557);
  let endRecordOffset = -1;
  for (let offset = bytes.length - minimumEndRecord; offset >= searchStart; offset--) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      endRecordOffset = offset;
      break;
    }
  }
  if (endRecordOffset < 0) return false;
  const entryCount = view.getUint16(endRecordOffset + 10, true);
  const centralDirectorySize = view.getUint32(endRecordOffset + 12, true);
  const centralDirectoryOffset = view.getUint32(endRecordOffset + 16, true);
  if (centralDirectoryOffset + centralDirectorySize > endRecordOffset) return false;

  const requiredEntries = new Set(["[Content_Types].xml", "word/document.xml"]);
  let offset = centralDirectoryOffset;
  for (let index = 0; index < entryCount; index++) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) return false;
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localHeaderOffset = view.getUint32(offset + 42, true);
    const nextOffset = offset + 46 + nameLength + extraLength + commentLength;
    if (nextOffset > centralDirectoryOffset + centralDirectorySize || localHeaderOffset + 30 > bytes.length) return false;
    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) return false;
    const entryName = new TextDecoder().decode(bytes.slice(offset + 46, offset + 46 + nameLength));
    requiredEntries.delete(entryName);
    offset = nextOffset;
  }
  return requiredEntries.size === 0 && offset === centralDirectoryOffset + centralDirectorySize;
}

async function validateDocumentFile(file: File): Promise<string | null> {
  const extension = file.name.split(".").pop()?.toLowerCase() || "";
  const expected = ALLOWED_DOCUMENT_TYPES[extension];
  if (!expected) return null;
  if (file.type && !expected.acceptedMimeTypes.includes(file.type.toLowerCase())) return null;

  const bytes = new Uint8Array(await file.slice(0, extension === "docx" ? file.size : 16).arrayBuffer());
  const startsWith = (...signature: number[]) => signature.every((value, index) => bytes[index] === value);
  let signatureValid = false;

  if (extension === "pdf") {
    signatureValid = new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-";
  } else if (extension === "jpg" || extension === "jpeg") {
    signatureValid = startsWith(0xff, 0xd8, 0xff);
  } else if (extension === "png") {
    signatureValid = startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  } else if (extension === "doc") {
    signatureValid = startsWith(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
  } else if (extension === "docx") {
    signatureValid = startsWith(0x50, 0x4b, 0x03, 0x04) && hasDocxPackage(bytes);
  }

  return signatureValid ? expected.mime : null;
}
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
function json(data: any, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
async function getAuthUser(req: Request) {
  const h = req.headers.get("Authorization");
  if (!h) return null;
  const token = h.replace("Bearer ", "").trim();
  if (!token) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  return error || !data.user ? null : data.user;
}
async function getClientByAccess(accessToken: string, mobile: string) {
  const { data, error } = await supabaseAdmin.from("client_requirements")
    .select("id, client_name, assigned_advocate_id, client_access_expires_at")
    .eq("client_access_token", accessToken).eq("mobile", mobile).limit(1).maybeSingle();
  if (error || !data) return null;
  const expiresAt = data.client_access_expires_at ? Date.parse(data.client_access_expires_at) : Number.NaN;
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return null;
  return data;
}
async function getClientById(clientId: number) {
  const { data, error } = await supabaseAdmin.from("client_requirements")
    .select("id, client_name, assigned_advocate_id").eq("id", clientId).maybeSingle();
  return error || !data ? null : data;
}
async function isClientOwner(userId: string, clientId: number) {
  if (!userId || !Number.isSafeInteger(clientId) || clientId < 1) return false;
  const profile = await supabaseAdmin.from("customer_profiles")
    .select("id").eq("user_id", userId).eq("client_requirement_id", clientId)
    .eq("status", "active").limit(1);
  if (profile.error) return false;
  if (profile.data?.length) return true;
  const request = await supabaseAdmin.from("service_requests")
    .select("id").eq("user_id", userId).eq("client_requirement_id", clientId).limit(1);
  if (request.error) return false;
  return !!request.data?.length;
}

async function isAdmin(user: any) {
  if (!user?.id) return false;
  const { data, error } = await supabaseAdmin.from("ils_admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  return !error && !!data;
}
function escapeLikePattern(value: string) {
  // PostgREST forwards this as a SQL LIKE pattern; escape metacharacters so an
  // email containing %, _ or \ is compared literally rather than as a wildcard.
  return value.replace(/[\\%_]/g, "\\$&");
}

async function getAssignedAdvocate(user: any, clientId: number) {
  if (!user?.id) return null;

  // Bind the authenticated Supabase identity first. Email fallback is allowed
  // only for legacy registrations that have not yet been linked to an auth user.
  const selectProfile = () => supabaseAdmin.from("advocate_registrations")
    .select("id, advocate_name, email, auth_user_id, status, verification_status");

  let { data: advocate, error: advocateError } = await selectProfile()
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (advocateError) return null;

  // A linked but unapproved/suspended profile must not fall through to a
  // different legacy row that happens to share the same email address.
  if (advocate) {
    const approved = String(advocate.status || "").trim().toLowerCase() === "approved"
      && String(advocate.verification_status || "").trim().toLowerCase() === "approved";
    if (!approved) return null;
  } else if (user.email) {
    const legacy = await selectProfile()
      .is("auth_user_id", null)
      .ilike("email", escapeLikePattern(String(user.email).trim()))
      .ilike("status", "Approved")
      .ilike("verification_status", "Approved")
      .maybeSingle();
    if (legacy.error) return null;
    advocate = legacy.data;
  }

  if (!advocate) return null;

  const { data: assignment, error: assignmentError } = await supabaseAdmin.from("advocate_assignments")
    .select("id")
    .eq("lead_id", clientId)
    .eq("advocate_id", advocate.id)
    .in("status", ["Assigned", "Active"])
    .maybeSingle();

  if (assignmentError || !assignment) return null;
  return advocate;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    if (req.method !== "POST") return json({ ok: false, message: "POST request required" }, 405);
    const contentType = req.headers.get("content-type") || "";
    let action = "", clientId: number | null = null, accessToken = "", mobile = "", documentId: number | null = null, file: File | null = null;
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      action = String(form.get("action") || "");
      clientId = form.get("client_id") ? Number(form.get("client_id")) : null;
      accessToken = String(form.get("access_token") || "");
      mobile = String(form.get("mobile") || "");
      const f = form.get("file");
      if (f instanceof File) file = f;
    } else {
      const body = await req.json();
      action = String(body.action || "");
      clientId = body.client_id ? Number(body.client_id) : null;
      accessToken = String(body.access_token || "");
      mobile = String(body.mobile || "");
      documentId = body.document_id ? Number(body.document_id) : null;
    }
    const user = await getAuthUser(req);
    let targetClient: any = null;
    if (accessToken && mobile) {
      targetClient = await getClientByAccess(accessToken, mobile);
      if (!targetClient) return json({ ok: false, message: "Invalid or expired client access." }, 403);
    }
    if (!targetClient && clientId) {
      targetClient = await getClientById(clientId);
      if (!targetClient) return json({ ok: false, message: "Client matter not found." }, 404);
    }
    if (!targetClient) return json({ ok: false, message: "Client matter could not be identified." }, 400);
    const adminAccess = await isAdmin(user);
    const assignedAdvocate = await getAssignedAdvocate(user, targetClient.id);
    const advocateAccess = !!assignedAdvocate;
    const clientAccess = !!(accessToken && mobile);
    const authenticatedClientAccess = !!(user?.id && await isClientOwner(user.id, targetClient.id));
    if (!adminAccess && !advocateAccess && !clientAccess && !authenticatedClientAccess) return json({ ok: false, message: "You are not authorized for this matter." }, 403);

    if (action === "list") {
      const { data, error } = await supabaseAdmin.from("client_matter_documents")
        .select("id, lead_id, file_name, storage_path, uploaded_by_role, uploaded_by_name, mime_type, file_size, client_visible, created_at")
        .eq("lead_id", targetClient.id).order("created_at", { ascending: false });
      if (error) return json({ ok: false, message: error.message }, 500);
      const visibleDocuments = (clientAccess || authenticatedClientAccess) ? (data || []).filter((d) => d.client_visible === true) : (data || []);
      const documents = await Promise.all(visibleDocuments.map(async (doc) => {
        const { data: signed, error: signedError } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(doc.storage_path, 300);
        return { id: doc.id, lead_id: doc.lead_id, file_name: doc.file_name, uploaded_by_role: doc.uploaded_by_role, uploaded_by_name: doc.uploaded_by_name, mime_type: doc.mime_type, file_size: doc.file_size, client_visible: doc.client_visible, created_at: doc.created_at, signed_url: signedError ? null : signed?.signedUrl || null };
      }));
      return json({ ok: true, documents });
    }

    if (action === "upload") {
      if (!file) return json({ ok: false, message: "Please select a document." }, 400);
      if (file.size > MAX_FILE_SIZE) return json({ ok: false, message: "Maximum file size is 15 MB." }, 400);
      if (file.size <= 0) return json({ ok: false, message: "Invalid empty file." }, 400);
      const validatedMimeType = await validateDocumentFile(file);
      if (!validatedMimeType) return json({ ok: false, message: "Unsupported or invalid document. Upload a valid PDF, JPG, JPEG, PNG, DOC or DOCX file." }, 415);
      let uploaderRole = "client", uploaderName = targetClient.client_name || "Client";
      if (adminAccess) { uploaderRole = "admin"; uploaderName = "Instant Legal Services"; }
      else if (advocateAccess) {
        uploaderRole = "advocate";
        uploaderName = assignedAdvocate?.advocate_name || "Assigned Advocate";
      }
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 150);
      const storagePath = `${targetClient.id}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabaseAdmin.storage.from(BUCKET).upload(storagePath, await file.arrayBuffer(), { contentType: validatedMimeType, upsert: false });
      if (uploadError) return json({ ok: false, message: "Storage upload failed: " + uploadError.message }, 500);
      const { data: inserted, error: dbError } = await supabaseAdmin.from("client_matter_documents").insert({ lead_id: targetClient.id, file_name: file.name, storage_path: storagePath, uploaded_by_role: uploaderRole, uploaded_by_name: uploaderName, mime_type: validatedMimeType, file_size: file.size, client_visible: true }).select("id").single();
      if (dbError) {
        let cleanupErrorMessage: string | null = null;
        try {
          const { error: cleanupError } = await supabaseAdmin.storage.from(BUCKET).remove([storagePath]);
          if (cleanupError) cleanupErrorMessage = cleanupError.message;
        } catch (cleanupError) {
          cleanupErrorMessage = cleanupError instanceof Error ? cleanupError.message : "Unknown Storage cleanup error";
        }
        if (cleanupErrorMessage) {
          console.error("Client matter document cleanup failed after database insert error", {
            clientId: targetClient.id,
            cleanupError: cleanupErrorMessage
          });
          return json({
            ok: false,
            message: "Document record failed and temporary file cleanup could not be confirmed. Please contact support."
          }, 500);
        }
        return json({ ok: false, message: "Document record failed: " + dbError.message }, 500);
      }
      return json({ ok: true, message: "Document uploaded successfully.", document_id: inserted.id });
    }

    if (action === "download") {
      if (!documentId) return json({ ok: false, message: "Document ID required." }, 400);
      const { data: document, error } = await supabaseAdmin.from("client_matter_documents")
        .select("id, lead_id, file_name, storage_path, client_visible").eq("id", documentId).maybeSingle();
      if (error || !document) return json({ ok: false, message: "Document not found." }, 404);
      if ((clientAccess || authenticatedClientAccess) && document.client_visible !== true) return json({ ok: false, message: "This document is not available to the client." }, 403);
      if (document.lead_id !== targetClient.id) return json({ ok: false, message: "Document does not belong to this matter." }, 403);
      const { data: signed, error: signedError } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(document.storage_path, 300);
      if (signedError || !signed?.signedUrl) return json({ ok: false, message: "Unable to create secure document link." }, 500);
      return json({ ok: true, file_name: document.file_name, signed_url: signed.signedUrl });
    }
    return json({ ok: false, message: "Unknown action." }, 400);
  } catch (error) {
    console.error(error);
    return json({ ok: false, message: error?.message || "Unexpected server error." }, 500);
  }
});
