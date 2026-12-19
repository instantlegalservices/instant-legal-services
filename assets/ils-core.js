window.ILS = (() => {
  const SUPABASE_URL = window.ILS_SUPABASE_URL || "https://odqebkdzkjfxzyzbrndt.supabase.co";
  const SUPABASE_KEY = window.ILS_SUPABASE_KEY || "sb_publishable_D5eFcgWFELtnym0K74inYg_BGn7rRUi";

  const esc = (v) =>
    String(v ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    }[c]));

  const split = (v) => {
    if (Array.isArray(v)) {
      return v
        .map(x => String(x ?? "").trim())
        .filter(Boolean);
    }

    return String(v || "")
      .split(/\s*\|\s*|\s*;\s*|\n/)
      .map(x => x.trim())
      .filter(Boolean);
  };

  const formatDate = (v) => {
    if (!v) return "Date not available";

    const d = new Date(
      String(v).includes("T") ? v : `${v}T00:00:00`
    );

    return Number.isNaN(d.getTime())
      ? String(v)
      : d.toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric"
        });
  };

  /*
    Parse combined district/court information safely.

    Supported examples:
    District: Bareilly | Court: District & Sessions Court
    District: Bareilly | Court: District Court
    Bareilly | District & Sessions Court
    Bareilly
  */
  const parseDistrictCourt = (value) => {

    const raw = String(value || "").trim();

    if (!raw) {
      return {
        district: "",
        court: ""
      };
    }

    let district = "";
    let court = "";

    const districtMatch = raw.match(
      /(?:^|\|)\s*District\s*:\s*([^|]+)/i
    );

    const courtMatch = raw.match(
      /(?:^|\|)\s*Court\s*:\s*([^|]+)/i
    );

    if (districtMatch) {
      district = districtMatch[1].trim();
    }

    if (courtMatch) {
      court = courtMatch[1].trim();
    }

    /*
      If explicit labels were not found,
      retain the original value rather than
      inventing or incorrectly splitting data.
    */
    if (!district && !court) {

      const parts = raw
        .split(/\s*\|\s*/)
        .map(x => x.trim())
        .filter(Boolean);

      if (parts.length >= 2) {
        district = parts[0];
        court = parts.slice(1).join(" | ");
      } else {
        district = raw;
      }
    }

    return {
      district,
      court
    };
  };

  let client = null;

  function ready() {
    return client;
  }

  // Allow pages that already created the authenticated Supabase client to share
  // it with ILS tools instead of creating a second refresh/session manager.
  function useClient(clientInstance) {
    if (!clientInstance) throw new Error("A Supabase client instance is required.");
    client = clientInstance;
    return client;
  }

  function goSearch(q) {
    const el = document.querySelector("#globalSearch");

    if (el) {
      el.value = q || "";
      el.focus();
    }
  }

  async function init() {

    if (!document.querySelector("script[data-ils-i18n]")) {
      const s = document.createElement("script");
      s.src = "/assets/ils-i18n.js?v=20260927-ui2";
      s.dataset.ilsI18n = "1";
      document.head.appendChild(s);
    }

    if (window.supabase && !client) {

      client = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY,
        {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        }
      );

      /* Share the canonical ILS client with modules that consume
         the existing window.supabaseClient contract. */
      window.supabaseClient = client;
    }

    document.querySelectorAll("[data-menu]").forEach((b) => {

      if (b.dataset.ilsBound) return;

      b.dataset.ilsBound = "1";

      b.addEventListener("click", () => {

        document
          .querySelector(".navlinks")
          ?.classList.toggle("open");

      });

    });

    document.querySelectorAll(".navlinks a").forEach((a) => {

      if (a.dataset.ilsBound) return;

      a.dataset.ilsBound = "1";

      a.addEventListener("click", () => {

        document
          .querySelector(".navlinks")
          ?.classList.remove("open");

      });

    });

    return client;
  }

  /* =========================================================
     ADVOCATES
     ========================================================= */

  async function advocates({
    limit = 12,
    featured = false,
    q = "",
    state = "",
    area = "",
    id = ""
  } = {}) {

    if (!client) await init();

    if (!client) return [];

    let query = client
      .from("ils_public_advocate_directory")
      .select(`
        id,
        advocate_name,
        photo_url,
        profile_photo_url,
        enrollment_number,
        state_bar_council,
        practice_state,
        district_court,
        primary_practice_area,
        years_of_practice,
        verification_status,
        status,
        public_profile,
        created_at,
        professional_type
      `);

    if (id) {
      query = query.eq("id", String(id));
    }

    const safeQ = String(q || "")
      .replace(/[,%()]/g, " ")
      .trim();

    if (safeQ) {

      query = query.or(
        `advocate_name.ilike.%${safeQ}%,` +
        `practice_state.ilike.%${safeQ}%,` +
        `district_court.ilike.%${safeQ}%,` +
        `primary_practice_area.ilike.%${safeQ}%`
      );

    }

    if (state) {

      query = query.ilike(
        "practice_state",
        `%${String(state).replace(/[%]/g, "")}%`
      );

    }

    if (area) {

      query = query.ilike(
        "primary_practice_area",
        `%${String(area).replace(/[%]/g, "")}%`
      );

    }

    const fetchLimit = featured
      ? Math.max(8, limit * 2)
      : limit;

    const { data, error } = await query
      .order("created_at", {
        ascending: false
      })
      .limit(fetchLimit);

    if (error) {

      console.error(
        "ILS Advocate Error:",
        error
      );

      return [];
    }

    let rows = data || [];

    const { data: photoRows, error: photoRowsError } = await client.rpc(
      "ils_public_profile_photo_paths",
      { p_profile_ids: rows.map(row => Number(row.id)) }
    );
    if (!photoRowsError && Array.isArray(photoRows)) {
      const photoPaths = new Map(photoRows.map(item => [String(item.profile_id), item.photo_storage_path]));
      rows = await Promise.all(rows.map(async row => {
        const path = photoPaths.get(String(row.id));
        if (path && !row.photo_url && !row.profile_photo_url) {
          const photoBucket = row.professional_type === "advocate" && path.startsWith("approved/")
            ? "advocate-photo"
            : "advocate-photo-pending";
          const { data: signed, error: signedError } = await client.storage
            .from(photoBucket)
            .createSignedUrl(path, 3600);
          if (!signedError && signed?.signedUrl) row.photo_url = signed.signedUrl;
        }
        return row;
      }));
    }

    if (featured && rows.length > limit) {

      rows = rows
        .sort(() => Math.random() - 0.5)
        .slice(0, limit);

    }

    return rows;
  }

  /* =========================================================
     JUDGMENTS
     ========================================================= */

  async function judgments({
    limit = 20,
    q = "",
    court = "",
    category = "",
    id = "",
    summaryOnly = false
  } = {}) {

    if (!client) await init();

    if (!client) return [];

    const listColumns = `
      id,
      case_title,
      case_number,
      court_type,
      court_name,
      judgment_date,
      primary_category,
      short_summary,
      legal_principle,
      statutes_and_sections,
      official_source_url,
      source_pdf_url
    `;

    const detailColumns = `
      id,
      case_title,
      case_number,
      court_type,
      court_name,
      judgment_date,
      primary_category,
      short_summary,
      detailed_summary,
      key_legal_issues,
      legal_principle,
      statutes_and_sections,
      important_precedents,
      final_decision,
      practical_significance,
      keywords,
      official_source_url,
      source_pdf_url,
      summary_status,
      is_latest,
      is_featured,
      is_verified,
      created_at,
      updated_at,
      search_text
    `;

    let query = client
      .from("judgments")
      .select(summaryOnly && !id ? listColumns : detailColumns)
      .eq("is_verified", true)
      .eq("summary_status", "completed");

    /* Direct judgment lookup */

    if (id) {
      query = query.eq("id", id);
    }

    /* Court filter */

    if (court) {

      const safeCourt = String(court)
        .replace(/[,%()]/g, " ")
        .trim();

      if (safeCourt) {

        query = query.or(
          `court_name.ilike.%${safeCourt}%,` +
          `court_type.ilike.%${safeCourt}%`
        );

      }
    }

    /* Category filter */

    if (category) {

      const safeCategory = String(category)
        .replace(/[%]/g, "")
        .trim();

      if (safeCategory) {

        query = query.ilike(
          "primary_category",
          `%${safeCategory}%`
        );

      }
    }

    /* Search */

    if (q) {

      const safeQ = String(q)
        .replace(/[,%()]/g, " ")
        .trim();

      if (safeQ) {

        /*
          IMPORTANT:
          keywords is JSONB.
          Therefore DO NOT use keywords.ilike.

          Search is performed against normal text columns
          and search_text.
        */

        query = query.or(
          `case_title.ilike.%${safeQ}%,` +
          `case_number.ilike.%${safeQ}%,` +
          `primary_category.ilike.%${safeQ}%,` +
          `court_name.ilike.%${safeQ}%,` +
          `court_type.ilike.%${safeQ}%,` +
          `short_summary.ilike.%${safeQ}%,` +
          `legal_principle.ilike.%${safeQ}%,` +
          `statutes_and_sections.ilike.%${safeQ}%,` +
          `search_text.ilike.%${safeQ}%`
        );

      }
    }

    query = query
      .order("judgment_date", {
        ascending: false,
        nullsFirst: false
      })
      .order("created_at", {
        ascending: false
      })
      .limit(id ? 1 : limit);

    const { data, error } = await query;

    if (error) {

      console.error(
        "ILS Judgment Error:",
        error
      );

      return [];
    }

    return data || [];
  }

  /* =========================================================
     CLIENT REQUIREMENT
     ========================================================= */

  async function submitRequirement(payload) {

    if (!client) await init();

    if (!client) {
      throw new Error(
        "Service connection unavailable."
      );
    }

    const lead = {
      client_name:
        String(payload.name || "").trim(),

      mobile:
        String(payload.mobile || "").trim(),

      state:
        payload.state,

      district_city:
        String(payload.city || "").trim(),

      legal_matter:
        payload.matter,

      brief_requirement:
        String(payload.brief || "").trim().slice(0, 3000)
    };

    const checkoutIntentId = String(payload.checkout_intent_id || "").trim();
    if (checkoutIntentId) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(checkoutIntentId)) {
        throw new Error("Invalid enquiry checkout intent.");
      }
      lead.checkout_intent_id = checkoutIntentId;
      lead["Souce"] = "Website — Universal Service Form";
    }

    const { error } = await client
      .from("client_requirements")
      .insert([lead]);

    if (error) {
      const duplicateIntent = error.code === "23505" && checkoutIntentId &&
        (String(error.message || "") + " " + String(error.details || ""))
          .includes("client_requirements_checkout_intent_id_uidx");
      if (duplicateIntent) return;
      throw error;
    }
  }

  /* =========================================================
     AI
     ========================================================= */

  async function ai(
    question,
    context = "",
    mode = "public"
  ) {

    if (!client) await init();

    if (!client) {

      return {
        ok: false,
        message:
          "AI connection unavailable."
      };

    }

    try {

      const { data, error } =
        await client.functions.invoke(
          "ils-ai-assistant",
          {
            body: {
              question,
              context,
              mode
            }
          }
        );

      if (error || !data?.ok) {

        return {
          ok: false,
          message:
            data?.message ||
            error?.message ||
            "AI service is not configured yet."
        };

      }

      return data;

    } catch (e) {

      return {
        ok: false,
        message:
          e.message ||
          "AI service unavailable."
      };

    }
  }

  /* =========================================================
     RELATED LAW SECTIONS
     ========================================================= */

  const SECTION_LINKS = [

    [
      /\bBNS\s*(?:Act\s*)?115\b/i,
      "BNS 115",
      "sections/bns-115.html"
    ],

    [
      /\bBNS\s*(?:Act\s*)?318\b/i,
      "BNS 318",
      "sections/bns-318.html"
    ],

    [
      /\bBNSS\s*173\b/i,
      "BNSS 173",
      "sections/bnss-173.html"
    ],

    [
      /\bBNSS\s*187\b/i,
      "BNSS 187",
      "sections/bnss-187.html"
    ],

    [
      /\bBNSS\s*479\b/i,
      "BNSS 479",
      "sections/bnss-479.html"
    ],

    [
      /\bBNSS\s*480\b/i,
      "BNSS 480",
      "sections/bnss-480.html"
    ],

    [
      /\bBNSS\s*482\b/i,
      "BNSS 482",
      "sections/bnss-482.html"
    ],

    [
      /\bBSA\s*63\b/i,
      "BSA 63",
      "sections/bsa-63.html"
    ],

    [
      /\bNDPS\s*(?:Act\s*)?20\b/i,
      "NDPS 20",
      "sections/ndps-20.html"
    ],

    [
      /\bNDPS\s*(?:Act\s*)?37\b/i,
      "NDPS 37",
      "sections/ndps-37.html"
    ],

    [
      /\bNI\s*Act\s*(?:Section\s*)?138\b|\bNegotiable\s+Instruments\s+Act\s*(?:Section\s*)?138\b/i,
      "NI Act 138",
      "sections/ni-138.html"
    ],

    [
      /\bHMA\s*(?:1955\s*)?(?:Section\s*)?13\b|\bHindu\s+Marriage\s+Act\s*(?:Section\s*)?13\b/i,
      "HMA 13",
      "sections/hma-13.html"
    ],

    [
      /\bDV\s*Act\s*(?:2005\s*)?(?:Section\s*)?12\b|\bDomestic\s+Violence\s+Act\s*(?:Section\s*)?12\b/i,
      "DV Act 12",
      "sections/dv-12.html"
    ],

    [
      /\bCPC\s*(?:1908\s*)?(?:Section\s*)?115\b/i,
      "CPC 115 (UP)",
      "sections/cpc-115-up.html"
    ]

  ];

  function relatedSections(text) {

    const t = String(text || "");

    const seen = new Set();
    const out = [];

    for (
      const [rx, label, url]
      of SECTION_LINKS
    ) {

      if (
        rx.test(t) &&
        !seen.has(url)
      ) {

        seen.add(url);

        out.push({
          label,
          url
        });

      }
    }

    return out;
  }

  function sectionLinksHTML(
    text,
    base = ""
  ) {

    return relatedSections(text)
      .map(
        x =>
          `<a class="chip section-link" href="${base}${x.url}">
            ${esc(x.label)}
          </a>`
      )
      .join("");
  }

  /* =========================================================
     SEARCH INTENT
     ========================================================= */

  function searchIntentHTML(q = "") {

    const query =
      String(q || "").trim();

    const hi = query
      ? `हिंदी में खोजें: ${esc(query)}`
      : "हिंदी में कानून, धारा, निर्णय या विषय खोजें";

    const en = query
      ? `Search in English: ${esc(query)}`
      : "Search in English for a law, section, judgment or legal topic";

    return `
      <div
        class="ils-search-intent"
        aria-label="Bilingual legal search intent"
      >
        <span>${hi}</span>
        <span>${en}</span>
      </div>
    `;
  }

  /* =========================================================
     ADVOCATE PROFILE
     ========================================================= */

  function profileHTML(a) {

    const photo =
      a.photo_url ||
      a.profile_photo_url ||
      "";

    const areas =
      split(a.primary_practice_area);

    const location =
      parseDistrictCourt(
        a.district_court
      );

    const district =
      location.district ||
      "";

    const court =
      location.court ||
      "";

    const jurisdictionText =
      district && court
        ? `${district} · ${court}`
        : (
            a.district_court ||
            district ||
            court ||
            "Jurisdiction not specified"
          );

    return `
      <div class="profile-head">

        ${
          photo
            ? `<img
                src="${esc(photo)}"
                alt="${esc(
                  a.advocate_name ||
                  "Advocate"
                )}"
              >`
            : `<div class="adv-photo"></div>`
        }

        <div>

          <h2 style="margin:0 0 5px">
            ${esc(
              a.advocate_name ||
              "Advocate"
            )}
          </h2>

          <div class="verified">
            ✓ ${esc(a.professional_type === "advocate" ? "Verified Advocate" : a.professional_type === "ca" ? "Verified CA" : a.professional_type === "cs" ? "Verified CS" : a.professional_type === "hr" ? "Verified HR Professional" : a.professional_type === "gst_practitioner" ? "Verified GST Practitioner" : "Verified Network Member")}
          </div>

          <div class="meta">
            ${esc(
              a.practice_state ||
              "India"
            )}
            ·
            ${esc(jurisdictionText)}
          </div>

        </div>

      </div>

      <div class="profile-grid">

        <div class="profile-item">
          <small>${a.professional_type === "advocate" ? "Enrollment" : "Membership / Registration"}</small>
          <strong>
            ${esc(
              a.enrollment_number ||
              "Not publicly listed"
            )}
          </strong>
        </div>

        <div class="profile-item">
          <small>${a.professional_type === "advocate" ? "State Bar Council" : "Professional Body"}</small>
          <strong>
            ${esc(
              a.state_bar_council ||
              "Not publicly listed"
            )}
          </strong>
        </div>

        <div class="profile-item">
          <small>Practice State</small>
          <strong>
            ${esc(
              a.practice_state ||
              "Not specified"
            )}
          </strong>
        </div>

        <div class="profile-item">
          <small>${a.professional_type === "advocate" ? "District" : "City"}</small>
          <strong>
            ${esc(
              district ||
              "Not specified"
            )}
          </strong>
        </div>

        <div class="profile-item">
          <small>${a.professional_type === "advocate" ? "Court / Jurisdiction" : "Specialization / Services"}</small>
          <strong>
            ${esc(
              a.professional_type === "advocate"
                ? (court || (district ? a.district_court : "Not specified"))
                : (a.primary_practice_area || "Not specified")
            )}
          </strong>
        </div>

        <div class="profile-item">
          <small>${a.professional_type === "advocate" ? "Years of Practice" : "Years of Experience"}</small>
          <strong>
            ${esc(
              a.years_of_practice ??
              "Not specified"
            )}
          </strong>
        </div>

        <div class="profile-item">
          <small>Profile Status</small>
          <strong>
            ${esc(
              a.verification_status ||
              "Verified public profile"
            )}
          </strong>
        </div>

      </div>

      <div class="card">

        <h3>Practice Areas</h3>

        <div class="chips">

          ${
            areas.length
              ? areas
                  .map(
                    x =>
                      `<span class="chip">
                        ${esc(x)}
                       </span>`
                  )
                  .join("")
              : "Professional practice details available on profile."
          }

        </div>

      </div>

      <div
        style="margin-top:14px"
        class="notice"
      >
        Public profile information is limited to
        professional details. It is not a ranking,
        endorsement, guarantee of result or solicitation
        of professional services.
      </div>

      <div
        class="actions"
        style="margin-top:15px"
      >

        <a
          class="btn btn-primary"
          href="assistance.html?advocate=${encodeURIComponent(
            a.id
          )}"
        >
          Request Legal Assistance
        </a>

      </div>
    `;
  }

  return {
    SUPABASE_URL,
    SUPABASE_KEY,
    esc,
    split,
    formatDate,
    init,
    ready,
    useClient,
    advocates,
    judgments,
    submitRequirement,
    ai,
    profileHTML,
    goSearch,
    relatedSections,
    sectionLinksHTML,
    searchIntentHTML
  };

})();

document.addEventListener(
  "DOMContentLoaded",
  () => ILS.init()
);
