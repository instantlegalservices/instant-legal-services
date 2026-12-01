'use strict';
const fail=error=>({ok:false,error});
const GST_SERVICE_BY_TOOL=Object.freeze({
 'gst-calculator':'professional-report-basic',
 'gst-interest-calculator':'professional-report-basic',
 'invoice-total-calculator':'professional-report-basic'
});
function prepare(input){
 if(!input||typeof input!=='object')return fail('checkout_input_required');
 const service=GST_SERVICE_BY_TOOL[input.tool_slug];
 if(!service)return fail('gst_tool_not_checkout_enabled');
 if(input.service_slug!==service)return fail('service_mapping_mismatch');
 const order=input.order;
 if(!order||typeof order.order_id!=='string'||!order.order_id.trim()||typeof order.order_number!=='string'||!order.order_number.trim())return fail('existing_ils_order_required');
 if(order.currency!=='INR'||!Number.isFinite(order.amount)||order.amount<=0)return fail('inr_order_amount_invalid');
 if(order.status!=='pending')return fail('order_not_payable');
 return {ok:true,checkout:{rail:'ils_existing_upi_qr_manual_proof',order_id:order.order_id,order_number:order.order_number,amount:order.amount,currency:'INR',create_order_rpc:'ils_create_service_order',submit_proof_rpc:'ils_submit_upi_payment_proof',status_rpc:'ils_get_upi_proof_status',verification:'existing_admin_upi_proof_verification',unlock_condition:'server_confirmed_order_status_paid',requires_admin_verification:true,alternative_gateway:false,razorpay:false,client_claim_is_payment:false}};
}
module.exports={prepare,GST_SERVICE_BY_TOOL};
