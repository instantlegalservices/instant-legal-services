import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL") || "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const webhookSecret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET") || "";
const razorpayKeyId = Deno.env.get("RAZORPAY_KEY_ID") || "";
const razorpayKeySecret = Deno.env.get("RAZORPAY_KEY_SECRET") || "";

async function hmac(secret: string, message: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(message),
  );
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function safeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
  if (!url || !serviceRoleKey || !webhookSecret || !razorpayKeyId || !razorpayKeySecret) {
    return new Response("Not configured", { status: 503 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature") || "";
  const expectedSignature = await hmac(webhookSecret, rawBody);
  if (!safeEqual(expectedSignature, signature)) {
    return new Response("Invalid signature", { status: 401 });
  }

  let event: any;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  if (event?.event !== "payment.captured" && event?.event !== "order.paid") {
    // Do not let a delayed payment.failed webhook downgrade a paid order.
    return new Response("ok");
  }

  const gatewayPayment = event?.payload?.payment?.entity;
  if (!gatewayPayment?.id || !gatewayPayment?.order_id) return new Response("ok");

  const supabase = createClient(url, serviceRoleKey);
  const { data: payment, error: paymentLookupError } = await supabase
    .from("payments")
    .select("id,order_id,gateway_order_id,amount,currency,status")
    .eq("gateway", "razorpay")
    .eq("gateway_order_id", gatewayPayment.order_id)
    .maybeSingle();
  if (paymentLookupError) return new Response("Payment lookup failed", { status: 500 });
  if (!payment) return new Response("ok");

  let gatewayResponse: Response;
  try {
    gatewayResponse = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(gatewayPayment.id)}`,
      {
        headers: {
          Authorization: "Basic " + btoa(`${razorpayKeyId}:${razorpayKeySecret}`),
        },
        signal: AbortSignal.timeout(15000),
      },
    );
  } catch {
    return new Response("Gateway verification unavailable", { status: 502 });
  }
  if (!gatewayResponse.ok) return new Response("Gateway verification unavailable", { status: 502 });

  const captured = await gatewayResponse.json();
  const { data: order, error: orderLookupError } = await supabase
    .from("orders")
    .select("id,user_id,service_request_id,total,currency,status")
    .eq("id", payment.order_id)
    .maybeSingle();
  if (orderLookupError) return new Response("Order lookup failed", { status: 500 });
  if (!order) return new Response("ok");

  if (
    captured?.status !== "captured" ||
    captured?.id !== gatewayPayment.id ||
    captured?.order_id !== payment.gateway_order_id ||
    Number(captured?.amount) !== Math.round(Number(order.total) * 100) ||
    captured?.currency !== order.currency ||
    Number(payment.amount) !== Number(order.total) ||
    payment.currency !== order.currency
  ) {
    return new Response("Captured payment mismatch", { status: 409 });
  }

  const { error: ledgerError } = await supabase
    .from("payments")
    .update({
      gateway_payment_id: captured.id,
      status: "paid",
      paid_at: new Date().toISOString(),
    })
    .eq("id", payment.id)
    .in("status", ["created", "pending"]);
  if (ledgerError) return new Response("Payment finalization failed", { status: 500 });

  const { error: orderError } = await supabase
    .from("orders")
    .update({ status: "paid" })
    .eq("id", order.id)
    .eq("status", "pending");
  if (orderError) return new Response("Payment finalization failed", { status: 500 });

  if (order.service_request_id) {
    const { error: requestError } = await supabase
      .from("service_requests")
      .update({ status: "paid" })
      .eq("id", order.service_request_id);
    if (requestError) return new Response("Payment finalization failed", { status: 500 });

    const { data: request, error: requestLookupError } = await supabase
      .from("service_requests")
      .select("service_id")
      .eq("id", order.service_request_id)
      .maybeSingle();
    if (requestLookupError) return new Response("Payment finalization failed", { status: 500 });
    if (request?.service_id) {
      const { error: entitlementError } = await supabase
        .from("entitlements")
        .upsert(
          {
            user_id: order.user_id,
            service_id: request.service_id,
            order_id: order.id,
            status: "active",
          },
          { onConflict: "user_id,service_id,order_id" },
        );
      if (entitlementError) return new Response("Payment finalization failed", { status: 500 });
    }
  }

  await supabase.from("payment_events").insert({
    payment_id: payment.id,
    event_type: String(event.event),
    payload: event,
  });
  return new Response("ok");
});
