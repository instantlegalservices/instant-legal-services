function hostMatchesDomain(hostValue, domainValue) {
  const host = String(hostValue || "").trim().toLowerCase().replace(/\.$/, "");
  const domain = String(domainValue || "").trim().toLowerCase().replace(/^\.+/, "").replace(/\.$/, "");
  return Boolean(host && domain && (host === domain || host.endsWith("." + domain)));
}

function evaluateGeography(routeLevel, stateName, districtName, tehsilName, content, authorityName = "") {
  const level = String(routeLevel || "").toUpperCase();
  const text = String(content || "").toLowerCase();
  const state = String(stateName || "").trim().toLowerCase();
  const district = String(districtName || "").trim().toLowerCase();
  const tehsil = String(tehsilName || "").trim().toLowerCase();
  const authority = String(authorityName || "").trim().toLowerCase();

  if (level === "NATIONAL") return { match: true, applicable: false, missing: [] };
  if (level === "AUTHORITY") {
    const missing = [];
    if (!authority) missing.push("authority");
    else if (!text.includes(authority)) missing.push("authority_evidence");
    if (state && !text.includes(state)) missing.push("state_evidence");
    return { match: missing.length === 0, applicable: true, missing };
  }
  if (!state) return { match: false, applicable: true, missing: ["state"] };
  if (!text.includes(state)) return { match: false, applicable: true, missing: ["state_evidence"] };
  if (level === "STATE") return { match: true, applicable: true, missing: [] };
  if (level === "DISTRICT") {
    if (!district) return { match: false, applicable: true, missing: ["district"] };
    return text.includes(district) ? { match: true, applicable: true, missing: [] } : { match: false, applicable: true, missing: ["district_evidence"] };
  }
  if (level === "TEHSIL") {
    if (!district) return { match: false, applicable: true, missing: ["district"] };
    if (!text.includes(district)) return { match: false, applicable: true, missing: ["district_evidence"] };
    if (!tehsil) return { match: false, applicable: true, missing: ["tehsil"] };
    return text.includes(tehsil) ? { match: true, applicable: true, missing: [] } : { match: false, applicable: true, missing: ["tehsil_evidence"] };
  }
  return { match: false, applicable: true, missing: ["unsupported_route_level"] };
}

function hasAuthorityEvidence(authorityName, ...evidence) {
  const authority = String(authorityName || "").trim().toLowerCase();
  if (!authority) return false;
  const combined = evidence.map(value => String(value || "").toLowerCase()).join(" ");
  return combined.includes(authority);
}
module.exports = { evaluateGeography, hasAuthorityEvidence, hostMatchesDomain };
