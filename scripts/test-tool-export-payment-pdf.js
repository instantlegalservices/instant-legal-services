"use strict";
const { chromium } = require("playwright");
const fs = require("node:fs");

(async()=>{
  const browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
  const errors=[];
  const tiers=[
    ["tool-output-micro-9",9],
    ["tool-output-micro-19",19],
    ["tool-output-micro-29",29],
    ["tool-output-micro-39",39],
    ["accounting-print-basic",45],
    ["professional-report-guided",85],
    ["professional-report-professional",125]
  ];
  try{
    await page.addInitScript((tierData)=>{
      const services=tierData.map(([slug],i)=>({id:"svc-"+i,slug,is_active:true}));
      const prices=tierData.map(([slug,price],i)=>({service_id:"svc-"+i,price,currency:"INR",created_at:new Date(2026,8,26,19,0,i).toISOString(),is_active:true}));
      const state={orders:[],proofSubmitted:false,lastProofAmount:null};
      const fake={
        from(table){
          const query={
            select(){return this;},
            in(){return this;},
            eq(){return this;},
            order(){return this;},
            limit(){return this;},
            maybeSingle:async()=>({data:null,error:null}),
            then(resolve,reject){
              const data=table==="services"?services:table==="service_prices"?prices:[];
              return Promise.resolve({data,error:null}).then(resolve,reject);
            }
          };
          return query;
        },
        auth:{getUser:async()=>({data:{user:{id:"e2e-tool-client"}},error:null})},
        rpc:async(name,args)=>{
          if(name==="ils_create_service_order"){
            const slug=args.p_service_slug;
            const tier=tiers.find(x=>x[0]===slug);
            if(!tier)throw new Error("Unexpected paid PDF service slug: "+slug);
            await new Promise(resolve=>setTimeout(resolve,350));
            const order={id:"order-"+slug,order_number:"ILS-E2E-"+tier[1],amount:tier[1],currency:"INR",slug};
            state.orders.push(order);
            return {data:{ok:true,order_id:order.id,order_number:order.order_number,amount:order.amount,currency:"INR",status:"pending",service_name:slug},error:null};
          }
          if(name==="ils_submit_upi_payment_proof"){
            const order=state.orders.find(x=>x.id===args.p_order_id);
            if(!order)throw new Error("Proof references an unknown order.");
            if(Number(args.p_amount)!==order.amount)throw new Error("Proof amount differs from the server-created order amount.");
            if(args.p_upi_id!=="8445609837@axl")throw new Error("Unexpected UPI destination.");
            state.proofSubmitted=true;state.lastProofAmount=Number(args.p_amount);
            return {data:{ok:true,proof_id:"e2e-proof",status:"pending",order_id:order.id,order_number:order.order_number},error:null};
          }
          if(name==="ils_get_upi_proof_status"){
            const order=state.orders.find(x=>x.id===args.p_order_id);
            return {data:{ok:true,order_id:args.p_order_id,order_number:order?.order_number||"",order_status:state.proofSubmitted?"paid":"pending",proof_status:state.proofSubmitted?"verified":"pending"},error:null};
          }
          if(name==="ils_get_professional_tool_usage"||name==="ils_consume_professional_tool_use"){
            return {data:{ok:true,eligible:false},error:null};
          }
          throw new Error("Unexpected Supabase RPC: "+name);
        },
        storage:{from:()=>({upload:async()=>({data:{path:"e2e/payment-proof.png"},error:null}),remove:async()=>({data:null,error:null})})},
        functions:{invoke:async(name)=>{throw new Error("QR-only test must not invoke "+name);}}
      };
      window.__ilsToolExportE2E=state;
      window.__ilsToolExportFakeSupabase=fake;
    },tiers);

    await page.route("**/assets/ils-core.js*",route=>route.fulfill({
      status:200,contentType:"application/javascript",
      body:`window.ILS={ready:()=>window.__ilsToolExportFakeSupabase,init:async()=>window.__ilsToolExportFakeSupabase,esc:v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\\\"":"&quot;","'":"&#039;"}[c]))};`
    }));
    await page.route("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2",route=>route.fulfill({
      status:200,contentType:"application/javascript",body:"window.supabase={createClient:()=>window.__ilsToolExportFakeSupabase};"
    }));

    const rawBase=process.env.BASE_URL||"http://127.0.0.1:4173/tools.html";
    const base=rawBase.endsWith("/")?rawBase.slice(0,-1):rawBase;
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(base,{waitUntil:"domcontentloaded"});
    await page.waitForFunction(()=>Array.isArray(window.ILS_TOOL_CATALOG)&&window.ILS_TOOLS,{timeout:15000});
    await page.locator('.tool-card .tool-open[data-tool="profit-loss-tool"]').click();
    await page.locator("#plAccountingMode").click();
    await page.locator("#toolWorkspace #acRevenue").fill("100000");
    await page.locator("#toolWorkspace #acCost").fill("40000");
    await page.locator("#toolWorkspace #acOperating").fill("20000");
    await page.locator("#toolWorkspace #acOtherIncome").fill("5000");
    await page.locator("#toolWorkspace #acOtherExpense").fill("3000");
    await page.locator("#toolWorkspace #acMake").click();
    await page.waitForFunction(()=>document.querySelectorAll(".tool-export-buy:not(:disabled)").length===7,{timeout:10000});

    const workspace=page.locator("#toolWorkspace");
    await workspace.locator(".tool-export-buy").first().waitFor({state:"visible"});
    for(const [slug,amount] of tiers){
      const button=workspace.locator('.tool-export-buy[data-export-service="'+slug+'"]');
      if(await button.count()!==1)throw new Error("Missing PDF price option: "+slug);
      if(!(await button.innerText()).includes("₹"+amount))throw new Error("Displayed price does not match active pricing for "+slug);
      const jobId=await button.getAttribute("data-export-job");
      const modal=page.locator("#"+jobId+"-payment-modal");
      await button.click();
      await modal.waitFor({state:"visible",timeout:3000});
      const callsBeforeOrder=await page.evaluate(()=>window.__ilsToolExportE2E.orders.length);
      if(callsBeforeOrder!==tiers.findIndex(x=>x[0]===slug))throw new Error("Unexpected order creation count before modal open for "+slug);
      await modal.locator('img[alt="Instant Legal Services UPI QR"]').waitFor({state:"visible",timeout:5000});
      const paymentText=await modal.locator("#"+jobId+"-payment-status").innerText();
      if(!paymentText.includes("₹"+amount))throw new Error("UPI screen amount does not match selected price for "+slug+": "+paymentText);
      if(!paymentText.includes("8445609837@axl"))throw new Error("Existing ILS UPI ID missing for "+slug);
      if(slug!=="accounting-print-basic"){
        await modal.locator(".tool-export-close").click();
        await modal.waitFor({state:"hidden"});
      }else{
        await modal.locator("#upiTransactionRef").fill("123456789012");
        await modal.locator("#upiPayeeName").fill("Instant Legal Services");
        await modal.locator("#upiPaymentScreenshot").setInputFiles({
          name:"payment-success.png",mimeType:"image/png",buffer:Buffer.from("fake-e2e-payment-screenshot")
        });
        const downloadPromise=page.waitForEvent("download",{timeout:10000});
        await modal.locator("#upiPaidBtn").click();
        const download=await downloadPromise;
        if(!download.suggestedFilename().endsWith(".pdf"))throw new Error("Verified payment did not trigger a PDF download.");
        const filePath=await download.path();
        const bytes=fs.readFileSync(filePath);
        if(bytes.subarray(0,5).toString()!=="%PDF-")throw new Error("Downloaded report is not a valid PDF file.");
        if(bytes.length<1000)throw new Error("Downloaded PDF is unexpectedly small.");
        const proofAmount=await page.evaluate(()=>window.__ilsToolExportE2E.lastProofAmount);
        if(proofAmount!==45)throw new Error("UPI proof amount was not the exact Basic Report price.");
        const ready=workspace.locator("#"+jobId+"-ready");
        await ready.getByRole("button",{name:"Download PDF"}).waitFor({state:"visible"});
        if(!(await ready.innerText()).includes("Payment verified"))throw new Error("PDF was not unlocked only after verified payment.");
      }
    }
    if(errors.length)throw new Error("Browser errors: "+errors.join(" | "));
    console.log("PASS: all 7 PDF tiers load authoritative active prices and open the existing UPI QR checkout immediately.");
    console.log("PASS: server order amount matches selected tier; verified ₹45 proof triggers a real downloadable PDF.");
  }finally{await browser.close();}
})().catch(error=>{console.error("ILS_TOOL_EXPORT_PAYMENT_PDF_E2E_FAILURE:",error.stack||error);process.exitCode=1;});
