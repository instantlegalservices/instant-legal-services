import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: any, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
const env = (key: string) => Deno.env.get(key) || "";
const url = env("SUPABASE_URL");
const serviceRoleKey = env("SUPABASE_SERVICE_ROLE_KEY");
const razorpayKeyId = env("RAZORPAY_KEY_ID");
const razorpayKeySecret = env("RAZORPAY_KEY_SECRET");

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

async function fetchCapturedPayment(paymentId: string) {
  const response = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      headers: {
        Authorization: "Basic " + btoa(`${razorpayKeyId}:${razorpayKeySecret}`),
      },
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok) return { ok: false as const };
  const payment = await response.json();
  return { ok: true as const, payment };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!url || !serviceRoleKey || !razorpayKeyId || !razorpayKeySecret) {
    return json({ ok: false, error: "PAYMENT_GATEWAY_NOT_CONFIGURED" }, 503);
  }

  const authorization = req.headers.get("Authorization") || "";
  const supabase = createClient(url, serviceRoleKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ ok: false, error: "AUTH_REQUIRED" }, 401);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "INVALID_JSON" }, 400);
  }

  if (body.action === "create") {
    const orderId = String(body.order_id || "");
    if (!orderId) return json({ ok: false, error: "ORDER_ID_REQUIRED" }, 400);

    const { data: order } = await supabase
      .from("orders")
      .select("id,order_number,total,currency,status,user_id")
      .eq("id", orderId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!order) return json({ ok: false, error: "ORDER_NOT_FOUND" }, 404);
    if (order.status !== "pending") {
      return json({ ok: false, error: "ORDER_NOT_PAYABLE" }, 409);
    }

    const amountMinor = Math.round(Number(order.total) * 100);
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || !order.currency) {
      return json({ ok: false, error: "INVALID_ORDER_AMOUNT" }, 409);
    }

    const { data: existing } = await supabase
      .from("payments")
      .select("id,gateway_order_id,status,amount,currency")
      .eq("order_id", orderId)
      .eq("gateway", "razorpay")
      .eq("status", "created")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing?.gateway_order_id) {
      return json({
        ok: true,
        key_id: razorpayKeyId,
        razorpay_order_id: existing.gateway_order_id,
        payment_id: existing.id,
        amount: Number(order.total),
        currency: order.currency,
      });
    }

    const gatewayResponse = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: "Basic " + btoa(`${razorpayKeyId}:${razorpayKeySecret}`),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountMinor,
        currency: order.currency,
        receipt: order.order_number,
        notes: { ils_order_id: order.id, user_id: user.id },
        payment_capture: 1,
      }),
      signal: AbortSignal.timeout(15000),
    });
    const gatewayOrder = await gatewayResponse.json();
    if (!gatewayResponse.ok || !gatewayOrder?.id) {
      return json({ ok: false, error: "RAZORPAY_ORDER_CREATE_FAILED" }, 502);
    }
    if (
      Number(gatewayOrder.amount) !== amountMinor ||
      gatewayOrder.currency !== order.currency
    ) {
      return json({ ok: false, error: "RAZORPAY_ORDER_AMOUNT_MISMATCH" }, 502);
    }

    const { data: payment, error } = await supabase
      .from("payments")
      .insert({
        order_id: orderId,
        gateway: "razorpay",
        gateway_order_id: gatewayOrder.id,
        amount: Number(order.total),
        currency: order.currency,
        status: "created",
      })
      .select("id")
      .single();
    if (error || !payment) {
      return json({ ok: false, error: "PAYMENT_RECORD_FAILED" }, 500);
    }
    return json({
      ok: true,
      key_id: razorpayKeyId,
      razorpay_order_id: gatewayOrder.id,
      payment_id: payment.id,
      amount: Number(order.total),
      currency: order.currency,
    });
  }

  if (body.action === "verify") {
    const orderId = String(body.order_id || "");
    const paymentId = String(body.razorpay_payment_id || "");
    const signature = String(body.razorpay_signature || "");
    if (!orderId || !paymentId || !signature) {
      return json({ ok: false, error: "PAYMENT_FIELDS_REQUIRED" }, 400);
    }

    const { data: order } = await supabase
      .from("orders")
      .select("id,order_number,status,user_id,service_request_id,total,currency")
      .eq("id", orderId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!order) return json({ ok: false, error: "ORDER_NOT_FOUND" }, 404);

    const { data: payment } = await supabase
      .from("payments")
      .select("id,gateway_order_id,gateway_payment_id,status,amount,currency")
      .eq("order_id", orderId)
      .eq("gateway", "razorpay")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!payment?.gateway_order_id) {
      return json({ ok: false, error: "PAYMENT_RECORD_NOT_FOUND" }, 404);
    }
    if (payment.status === "paid") {
      return json({
        ok: true,
        status: "paid",
        already_processed: true,
      });
    }
    if (payment.status !== "created" && payment.status !== "pending") {
      return json({ ok: false, error: "PAYMENT_NOT_PAYABLE" }, 409);
    }

    const expectedSignature = await hmac(
      razorpayKeySecret,
      `${payment.gateway_order_id}|${paymentId}`,
    );
    if (!safeEqual(expectedSignature, signature)) {
      return json({ ok: false, error: "SIGNATURE_VERIFICATION_FAILED" }, 400);
    }

    // A valid checkout signature is not settlement evidence. Confirm the
    // payment directly with Razorpay before changing any ILS ledger state.
    let gatewayResult: Awaited<ReturnType<typeof fetchCapturedPayment>>;
    try {
      gatewayResult = await fetchCapturedPayment(paymentId);
    } catch {
      return json({ ok: false, error: "RAZORPAY_PAYMENT_LOOKUP_FAILED" }, 502);
    }
    if (!gatewayResult.ok) {
      return json({ ok: false, error: "RAZORPAY_PAYMENT_LOOKUP_FAILED" }, 502);
    }

    const captured = gatewayResult.payment;
    const expectedAmountMinor = Math.round(Number(order.total) * 100);
    if (
      captured?.status !== "captured" ||
      captured?.order_id !== payment.gateway_order_id ||
      Number(captured?.amount) !== expectedAmountMinor ||
      captured?.currency !== order.currency ||
      Number(payment.amount) !== Number(order.total) ||
      payment.currency !== order.currency
    ) {
      return json({ ok: false, error: "RAZORPAY_CAPTURE_MISMATCH" }, 409);
    }

    const paidAt = new Date().toISOString();
    const { error: paymentError } = await supabase
      .from("payments")
      .update({
        gateway_payment_id: paymentId,
        status: "paid",
        paid_at: paidAt,
      })
      .eq("id", payment.id)
      .in("status", ["created", "pending"]);
    if (paymentError) {
      return json({ ok: false, error: "PAYMENT_FINALIZATION_FAILED" }, 500);
    }

    const { error: orderError } = await supabase
      .from("orders")
      .update({ status: "paid" })
      .eq("id", orderId)
      .eq("user_id", user.id)
      .eq("status", "pending");
    if (orderError) {
      return json({ ok: false, error: "PAYMENT_FINALIZATION_FAILED" }, 500);
    }

    if (order.service_request_id) {
      const { error: requestError } = await supabase
        .from("service_requests")
        .update({ status: "paid" })
        .eq("id", order.service_request_id);
      if (requestError) {
        return json({ ok: false, error: "PAYMENT_FINALIZATION_FAILED" }, 500);
      }
      const { data: serviceRequest, error: serviceError } = await supabase
        .from("service_requests")
        .select("service_id")
        .eq("id", order.service_request_id)
        .maybeSingle();
      if (serviceError) {
        return json({ ok: false, error: "PAYMENT_FINALIZATION_FAILED" }, 500);
      }
      if (serviceRequest?.service_id) {
        const { error: entitlementError } = await supabase
          .from("entitlements")
          .upsert(
            {
              user_id: user.id,
              service_id: serviceRequest.service_id,
              order_id: orderId,
              status: "active",
            },
            { onConflict: "user_id,service_id,order_id" },
          );
        if (entitlementError) {
          return json({ ok: false, error: "PAYMENT_FINALIZATION_FAILED" }, 500);
        }
      }
    }
    return json({ ok: true, status: "paid", order_number: order.order_number });
  }

  return json({ ok: false, error: "UNKNOWN_ACTION" }, 400);
});
