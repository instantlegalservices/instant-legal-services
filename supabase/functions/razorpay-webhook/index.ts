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

  const { data: finalized, error: finalizeError } = await supabase.rpc(
    "ils_finalize_razorpay_payment",
    {
      p_payment_id: payment.id,
      p_gateway_payment_id: captured.id,
      p_event_type: String(event.event),
      p_event_payload: {
        event_id: event?.id || null,
        gateway_payment_id: captured.id,
        gateway_order_id: captured.order_id,
        amount: captured.amount,
        currency: captured.currency,
        status: captured.status,
      },
    },
  );
  if (finalizeError || !finalized?.ok) {
    return new Response("Payment finalization failed", { status: 500 });
  }
  return new Response("ok");
});
