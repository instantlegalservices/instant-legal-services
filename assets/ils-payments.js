/* ILS payment compatibility layer
   UPI-only mode: paid orders are created here, while customer UPI QR/proof
   submission and server-side verification are handled by ils-tools.js.
   No payment gateway SDK or gateway Edge Function is invoked.
*/
(function () {
  "use strict";
  function getClient() {
    if (window.supabaseClient) return window.supabaseClient;
    try {
      if (typeof supabaseClient !== "undefined" && supabaseClient) {
        window.supabaseClient = supabaseClient;
        return supabaseClient;
      }
    } catch (e) {}
    try {
      if (window.supabase?.createClient) {
        const client = window.supabase.createClient(
          "https://odqebkdzkjfxzyzbrndt.supabase.co",
          "sb_publishable_D5eFcgWFELtnym0K74inYg_BGn7rRUi",
          { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
        );
        window.supabaseClient = client;
        return client;
      }
    } catch (e) {
      console.error("ILS Supabase client initialization failed:", e);
    }
    return null;
  }
  async function ensureLogin() {
    const sb = getClient();
    if (!sb) throw new Error("Supabase connection unavailable.");
    const { data: { session }, error } = await sb.auth.getSession();
    if (error) throw new Error(error.message || "Unable to verify customer session.");
    if (session?.user) return session;
    throw new Error("Please login before creating a paid order.");
  }
  async function createOrder(serviceSlug, details = {}, toolRunId = null) {
    const sb = getClient();
    if (!sb) throw new Error("Supabase connection unavailable.");
    await ensureLogin();
    const { data, error } = await sb.rpc("ils_create_service_order", {
      p_service_slug: String(serviceSlug || "").trim(),
      p_details: details || {},
      p_tool_run_id: toolRunId || null
    });
    if (error) {
      console.error("ILS order creation error:", error);
      throw new Error(error.message || "Unable to create order.");
    }
    if (!data?.ok || !data?.order_id) {
      throw new Error(data?.message || data?.error || "Order creation failed.");
    }
    return data;
  }
  async function startPayment() {
    throw new Error("UPI-only mode is active. Continue through the ILS order checkout to view the UPI QR and submit payment proof.");
  }
  window.ILSPayments = { createOrder, startPayment, ensureLogin };
})();
