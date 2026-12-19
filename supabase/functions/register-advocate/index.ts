import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

function clean(value: unknown): string {
  return String(value ?? "").trim();
}
const MAX_PROFILE_PHOTO_BYTES = 2 * 1024 * 1024;
const MAX_REGISTRATION_BODY_BYTES = 3 * 1024 * 1024;

async function readJsonBodyLimited(req: Request): Promise<Record<string, unknown> | null> {
  const declaredLength = Number(req.headers.get("content-length") || 0);
  if (declaredLength > MAX_REGISTRATION_BODY_BYTES || !req.body) return null;
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REGISTRATION_BODY_BYTES) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch { return null; }
}

function decodeBase64Photo(value: string): Uint8Array | null {
  const normalized = value.replace(/^data:[^;]+;base64,/i, "").replace(/\s/g, "");
  const maxEncodedLength = 4 * Math.ceil(MAX_PROFILE_PHOTO_BYTES / 3);
  if (!normalized || normalized.length > maxEncodedLength || !/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) return null;
  try {
    const binary = atob(normalized);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function validImageSignature(bytes: Uint8Array, contentType: string): boolean {
  if (contentType === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (contentType === "image/png") return bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((v, i) => bytes[i] === v);
  if (contentType === "image/webp") return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === "RIFF" && String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
  return false;
}

async function enqueuePhotoCleanup(admin: ReturnType<typeof createClient>, path: string) {
  try {
  const { error } = await admin.rpc("ils_enqueue_storage_cleanup", {
    p_items: [{ bucket: "advocate-photo-pending", path }],
    p_entity_type: "advocate_registration_attempt",
    p_entity_id: crypto.randomUUID(),
    p_actor_user_id: null,
  });
  if (error) console.error("register-advocate photo cleanup enqueue failed");
  } catch (_) { console.error("register-advocate photo cleanup enqueue failed"); }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ ok: false, message: "Only POST requests are allowed.", code: "METHOD_NOT_ALLOWED" });
  }

  let body: Record<string, unknown> = {};
  let createdUserId: string | null = null;
  let uploadedPhotoPath: string | null = null;
  let admin: ReturnType<typeof createClient> | null = null;
  let registrationSucceeded = false;

  try {
    const parsedBody = await readJsonBodyLimited(req);
    if (!parsedBody) {
      return json({ ok: false, message: "Registration request is invalid or exceeds the allowed size.", code: "INVALID_REQUEST_BODY" }, 413);
    }
    body = parsedBody;

    const advocateName = clean(body.advocate_name);
    const email = clean(body.email).toLowerCase();
    const mobile = clean(body.mobile);
    const enrollmentNumber = clean(body.enrollment_number);
    const enrollmentYear = Number(body.enrollment_year);
    const stateBarCouncil = clean(body.state_bar_council);
    const practiceState = clean(body.practice_state);
    const district = clean(body.district);
    const courtName = clean(body.court_name);
    const yearsOfPractice = Number(body.years_of_practice);
    const password = String(body.password ?? "");
    const undertakingAccepted = body.undertaking_accepted === true;
    const undertakingSignedName = clean(body.undertaking_signed_name);
    const photoDataBase64 = clean(body.photo_data_base64);
    const photoContentType = clean(body.photo_content_type).toLowerCase();
    const photoExtension = clean(body.photo_extension).toLowerCase();

    const missing: string[] = [];
    if (!advocateName) missing.push("advocate name");
    if (!email) missing.push("email");
    if (!mobile) missing.push("mobile");
    if (!enrollmentNumber) missing.push("enrollment number");
    if (!clean(body.enrollment_year)) missing.push("enrollment year");
    if (!stateBarCouncil) missing.push("state bar council");
    if (!practiceState) missing.push("practising state");
    if (!courtName) missing.push("court / jurisdiction");
    if (!clean(body.primary_practice_area)) missing.push("practice area");
    if (!clean(body.years_of_practice)) missing.push("years of practice");
    if (!password) missing.push("password");
    if (!photoDataBase64) missing.push("profile photo");
    if (!undertakingAccepted) missing.push("ILS undertaking acceptance");
    if (!undertakingSignedName) missing.push("undertaking signature");

    if (missing.length) {
      return json({
        ok: false,
        message: `Please complete: ${missing.join(", ")}.`,
        code: "VALIDATION_ERROR",
      });
    }

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return json({ ok: false, message: "Valid professional email is required.", code: "INVALID_EMAIL" });
    }

    if (!/^[0-9]{10}$/.test(mobile)) {
      return json({ ok: false, message: "Valid 10 digit mobile number is required.", code: "INVALID_MOBILE" });
    }

    if (!Number.isInteger(enrollmentYear) || enrollmentYear < 1950 || enrollmentYear > new Date().getFullYear()) {
      return json({ ok: false, message: "Valid enrollment year is required.", code: "INVALID_ENROLLMENT_YEAR" });
    }

    if (!Number.isFinite(yearsOfPractice) || yearsOfPractice < 0 || yearsOfPractice > 80) {
      return json({ ok: false, message: "Valid years of practice is required.", code: "INVALID_EXPERIENCE" });
    }

    if (password.length < 8) {
      return json({ ok: false, message: "Password must contain at least 8 characters.", code: "INVALID_PASSWORD" });
    }

    if (undertakingSignedName.toLowerCase() !== advocateName.toLowerCase()) {
      return json({ ok: false, message: "Undertaking signature must match the advocate's full name.", code: "SIGNATURE_MISMATCH" });
    }

    const allowedPhotoExtensions: Record<string, string[]> = {
      "image/jpeg": ["jpg", "jpeg"],
      "image/png": ["png"],
      "image/webp": ["webp"],
    };
    const photoBytes = decodeBase64Photo(photoDataBase64);
    if (!photoBytes || photoBytes.byteLength <= 0 || photoBytes.byteLength > MAX_PROFILE_PHOTO_BYTES) {
      return json({ ok: false, message: "Profile photo must be a valid JPG, PNG or WebP file no larger than 2 MB.", code: "INVALID_PHOTO" });
    }
    if (!allowedPhotoExtensions[photoContentType] || !allowedPhotoExtensions[photoContentType].includes(photoExtension)) {
      return json({ ok: false, message: "Profile photo format does not match its content type.", code: "INVALID_PHOTO_FORMAT" });
    }
    if (!validImageSignature(photoBytes, photoContentType)) {
      return json({ ok: false, message: "Profile photo content does not match its selected image type.", code: "INVALID_PHOTO_SIGNATURE" });
    }

    // District is intentionally optional for High Court / Supreme Court registrations.
    // Local courts still require a district on the client side and will be stored as district — court.
    const selectedCourts = Array.isArray(body.court_selections)
      ? body.court_selections.map(clean).filter(Boolean)
      : [];

    const higherCourtOnly = selectedCourts.length > 0 && selectedCourts.every((court) =>
      ["High Court", "Supreme Court of India"].includes(court)
    );

    if (!district && !higherCourtOnly) {
      return json({
        ok: false,
        message: "Please select your district for the selected local court.",
        code: "DISTRICT_REQUIRED",
      });
    }

    const url = Deno.env.get("SUPABASE_URL");
    const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!url || !serviceRole) {
      console.error("register-advocate: required Supabase environment variables are missing");
      return json({ ok: false, message: "Registration service is temporarily unavailable. Please try again later.", code: "SERVICE_CONFIG_ERROR" });
    }

    admin = createClient(url, serviceRole, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Store the validated photo server-side. This avoids mobile-browser Storage
    // preflight/network failures and keeps pending uploads behind the service role.
    const safePhotoExtension = photoExtension === "jpeg" ? "jpg" : photoExtension;
    const photoPath = `pending/${crypto.randomUUID()}.${safePhotoExtension}`;
    const { error: photoUploadError } = await admin.storage
      .from("advocate-photo-pending")
      .upload(photoPath, photoBytes, {
        cacheControl: "3600",
        upsert: false,
        contentType: photoContentType,
      });
    if (photoUploadError) {
      console.error("register-advocate server-side photo upload failed");
      return json({ ok: false, message: "Profile photo could not be uploaded. Please try again.", code: "PHOTO_UPLOAD_ERROR" }, 502);
    }
    // Queue cleanup only after Storage confirms the object was created.
    uploadedPhotoPath = photoPath;

    const { data: existing, error: existingError } = await admin
      .from("advocate_registrations")
      .select("id")
      .ilike("email", email)
      .limit(1);

    if (existingError) {
      console.error("register-advocate existing-registration lookup:", existingError);
      return json({ ok: false, message: "Unable to verify this email right now. Please try again.", code: "REGISTRATION_LOOKUP_ERROR" });
    }

    if ((existing ?? []).length > 0) {
      return json({
        ok: false,
        message: "An advocate registration already exists for this email address.",
        code: "DUPLICATE_REGISTRATION",
      });
    }

    const { data: users, error: usersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });

    if (usersError) {
      console.error("register-advocate auth user lookup:", usersError);
      return json({ ok: false, message: "Unable to verify the login account right now. Please try again.", code: "AUTH_LOOKUP_ERROR" });
    }

    const emailExists = (users?.users ?? []).some(
      (user) => clean(user.email).toLowerCase() === email
    );

    if (emailExists) {
      return json({
        ok: false,
        message: "This email is already registered for a login account. Please use another email address.",
        code: "DUPLICATE_AUTH_EMAIL",
      });
    }

    const { data: created, error: authError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        role: "advocate",
        advocate_name: advocateName,
        registration_pending: true,
      },
    });

    if (authError || !created?.user) {
      console.error("register-advocate create auth user:", authError);
      return json({
        ok: false,
        message: authError?.message || "Unable to create secure login account. Please try again.",
        code: "AUTH_CREATE_ERROR",
      });
    }

    createdUserId = created.user.id;

    const districtCourt = district
      ? `${district} — ${courtName}`
      : `Higher Court — ${courtName}`;

    const practiceAreas = Array.isArray(body.practice_areas)
      ? body.practice_areas.map(clean).filter(Boolean).slice(0, 4)
      : clean(body.primary_practice_area)
          .split("|")
          .map((value) => value.trim())
          .filter(Boolean)
          .slice(0, 4);

    if (practiceAreas.length === 0) {
      await admin.auth.admin.deleteUser(createdUserId);
      createdUserId = null;
      return json({ ok: false, message: "Please select at least one practice area.", code: "PRACTICE_AREA_REQUIRED" });
    }

    const { data: inserted, error: insertError } = await admin
      .from("advocate_registrations")
      .insert([{
        advocate_name: advocateName,
        mobile,
        email,
        enrollment_number: enrollmentNumber,
        enrollment_year: enrollmentYear,
        state_bar_council: stateBarCouncil,
        practice_state: practiceState,
        district_court: districtCourt,
        primary_practice_area: practiceAreas.join(" | "),
        years_of_practice: yearsOfPractice,
        status: "Pending",
        verification_status: "Pending",
        public_profile: false,
        admin_notes: `ILS professional ethics undertaking accepted on ${new Date().toISOString()}`,
        photo_url: null,
        photo_storage_path: photoPath,
        auth_user_id: createdUserId,
        undertaking_accepted: true,
        undertaking_signed_name: undertakingSignedName,
        undertaking_signed_at: new Date().toISOString(),
      }])
      .select("id")
      .single();

    if (insertError || !inserted?.id) {
      console.error("register-advocate registration insert:", insertError);
      if (createdUserId) {
        await admin.auth.admin.deleteUser(createdUserId).catch((cleanupError) => {
          console.error("register-advocate auth cleanup:", cleanupError);
        });
        createdUserId = null;
      }

      return json({
        ok: false,
        message: insertError?.message || "Unable to save the advocate registration. Please try again.",
        code: "REGISTRATION_INSERT_ERROR",
      });
    }

    registrationSucceeded = true;
    return json({
      ok: true,
      advocate_id: inserted.id,
      message: "Registration submitted successfully. Your profile and photo are pending admin verification.",
    });
  } catch (error) {
    console.error("register-advocate unexpected error:", error);

    if (admin && createdUserId) {
      await admin.auth.admin.deleteUser(createdUserId).catch((cleanupError) => {
        console.error("register-advocate unexpected auth cleanup:", cleanupError);
      });
    }

    return json({
      ok: false,
      message: "Registration could not be completed right now. Please try again.",
      code: "REGISTRATION_SERVICE_ERROR",
    });
  } finally {
    if (!registrationSucceeded && admin && uploadedPhotoPath) {
      await enqueuePhotoCleanup(admin, uploadedPhotoPath);
    }
  }
});