"use strict";
const { chromium } = require("playwright");
const fs = require("node:fs");

(async()=>{
  const browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
  const page=await context.newPage();
  page.on("download",()=>{downloadCount++;});
  const errors=[];
  let downloadCount=0;
  const accountingTiers=[
    ["tool-output-micro-9",9],["tool-output-micro-19",19],["tool-output-micro-29",29],["tool-output-micro-39",39],
    ["accounting-print-basic",45],["accounting-print-guided",85],["accounting-print-professional",125]
  ];
  const standardTiers=[
    ["tool-output-micro-9",9],["tool-output-micro-19",19],["tool-output-micro-29",29],["tool-output-micro-39",39],
    ["professional-report-basic",45],["professional-report-guided",85],["professional-report-professional",125]
  ];
  const allTiers=[...new Map([...accountingTiers,...standardTiers].map(x=>[x[0],x])).values()];
  try{
    await context.addInitScript((tierData)=>{
      window.print=()=>{window.__ilsPrintInvoked=true;};
      const services=tierData.map(([slug],i)=>({id:"svc-"+i,slug,is_active:true}));
      const prices=tierData.map(([slug,price],i)=>({service_id:"svc-"+i,price,currency:"INR",created_at:new Date(2026,8,26,19,0,i).toISOString(),is_active:true}));
      const state={orders:[],proofSubmitted:false,proofMode:"pending",lastProofAmount:null};
      const fake={
        from(table){
          const query={
            select(){return this;},in(){return this;},eq(){return this;},order(){return this;},limit(){return this;},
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
            const tier=tierData.find(x=>x[0]===args.p_service_slug);
            if(!tier)throw new Error("Unexpected paid PDF service slug: "+args.p_service_slug);
            await new Promise(resolve=>setTimeout(resolve,350));
            // Each new checkout starts independently in pending state; a previous tier's paid fixture must never leak.
            state.proofMode="pending";
            state.proofSubmitted=false;
            state.lastProofAmount=null;
            const order={id:"order-"+state.orders.length,order_number:"ILS-E2E-"+tier[1],amount:tier[1],currency:"INR",slug:tier[0]};
            state.orders.push(order);
            return {data:{ok:true,order_id:order.id,order_number:order.order_number,amount:order.amount,currency:"INR",status:"pending",service_name:tier[0]},error:null};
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
            return {data:{ok:true,order_id:args.p_order_id,order_number:order?.order_number||"",order_status:state.proofMode==="paid"?"paid":"pending",proof_status:state.proofMode},error:null};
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
    },allTiers);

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

    async function exerciseTiers(tiers,expectedCount,pdfSlugs,expectedReportTitle,expectedReportFields){
      const workspace=page.locator("#toolWorkspace");
      await page.waitForFunction(()=>document.querySelectorAll(".tool-export-buy:not(:disabled)").length===7,{timeout:10000});
      for(const [slug,amount] of tiers){
        const button=workspace.locator('.tool-export-buy[data-export-service="'+slug+'"]');
        if(await button.count()!==1)throw new Error("Wrong category-to-price mapping; missing PDF option "+slug);
        if(!(await button.innerText()).includes("₹"+amount))throw new Error("Displayed price does not match active pricing for "+slug);
        const jobId=await button.getAttribute("data-export-job");
        const modal=page.locator("#"+jobId+"-payment-modal");
        const before=await page.evaluate(()=>window.__ilsToolExportE2E.orders.length);
        if(before!==expectedCount)throw new Error("Unexpected order count before "+slug+": "+before);
        await button.click();
        await modal.waitFor({state:"visible",timeout:3000});
        const callsBeforeOrder=await page.evaluate(()=>window.__ilsToolExportE2E.orders.length);
        if(callsBeforeOrder!==expectedCount)throw new Error("UPI modal did not open before order RPC completed for "+slug);
        const qrImage=modal.locator('img[alt="Instant Legal Services UPI QR"]');
        await page.waitForFunction(({modalId})=>{
          const modal=document.getElementById(modalId);
          const image=modal?.querySelector('img[alt="Instant Legal Services UPI QR"]');
          const status=modal?.querySelector('[id$="-payment-status"]');
          return Boolean((image&&image.getClientRects().length)||status?.classList.contains("err"));
        },{modalId:jobId+"-payment-modal"},{timeout:15000}).catch(async error=>{
          const state=await page.evaluate(id=>{
            const modal=document.getElementById(id+"-payment-modal");
            const status=document.getElementById(id+"-payment-status");
            const image=modal?.querySelector('img[alt="Instant Legal Services UPI QR"]');
            return {modalVisible:!!modal&&!modal.hidden,statusText:status?.innerText||"",statusClass:status?.className||"",imageSrc:image?.getAttribute("src")||null,imageComplete:image?.complete??null,imageNaturalWidth:image?.naturalWidth??null};
          },jobId);
          throw new Error("UPI QR checkout did not render for "+slug+". State: "+JSON.stringify(state)+"; wait: "+error.message);
        });
        if(await qrImage.count()!==1||!await qrImage.isVisible())throw new Error("UPI checkout returned an error instead of the QR for "+slug+": "+await modal.locator("#"+jobId+"-payment-status").innerText());
        const paymentText=await modal.locator("#"+jobId+"-payment-status").innerText();
        if(!paymentText.includes("₹"+amount))throw new Error("UPI amount mismatch for "+slug+": "+paymentText);
        if(!paymentText.includes("8445609837@axl"))throw new Error("Existing ILS UPI ID missing for "+slug);
        const after=await page.evaluate(()=>window.__ilsToolExportE2E.orders.length);
        if(after!==expectedCount+1)throw new Error("Server order was not created for "+slug);
        const lastOrder=await page.evaluate(()=>window.__ilsToolExportE2E.orders.at(-1));
        if(lastOrder.slug!==slug||lastOrder.amount!==amount)throw new Error("Server order did not use exact selected service price for "+slug);
        expectedCount++;
        if(pdfSlugs.includes(slug)){
          const downloadsBefore=downloadCount;
          const tierName=await button.evaluate(el=>el.closest(".card")?.querySelector("strong")?.textContent?.trim()||"");
          if(!tierName)throw new Error("Selected report tier label is missing for "+slug);
          await modal.locator("#upiTransactionRef").fill("123456789012");
          await modal.locator("#upiPayeeName").fill("Instant Legal Services");
          await modal.locator("#upiPaymentScreenshot").setInputFiles({
            name:"payment-success.png",mimeType:"image/png",buffer:Buffer.from("fake-e2e-payment-screenshot")
          });
          const proofButton=modal.locator("#upiPaidBtn");
          // The payment modal animates continuously; force the real button click after
          // its inputs are populated so Playwright does not wait forever for a stable box.
          await proofButton.click({force:true});
          const proofNote=modal.locator("#upiPaidNote");
          await page.waitForFunction(el=>el && (el.innerText.includes("Verification is still pending") || el.innerText.includes("Unable to submit payment proof") || el.innerText.includes("UPI Transaction ID") || el.innerText.includes("Please upload")),await proofNote.elementHandle(),{timeout:15000}).catch(async error=>{ const note=await proofNote.innerText().catch(()=>"<unavailable>"); const buttonText=await proofButton.innerText().catch(()=>"<unavailable>"); throw new Error("Payment-proof submission did not reach server-confirmed pending or a visible error for "+slug+". Note: "+note+"; button: "+buttonText+"; wait: "+error.message); });
          const initialProofStatus=await proofNote.innerText();
          if(initialProofStatus.includes("Unable to submit payment proof") || initialProofStatus.includes("Please upload") || initialProofStatus.includes("UPI Transaction ID")) throw new Error("Payment-proof submission was rejected before verification for "+slug+": "+initialProofStatus);
          await page.waitForFunction(el=>el && el.innerText.includes("Verification is still pending"),await proofNote.elementHandle(),{timeout:10000}).catch(async error=>{ const note=await proofNote.innerText().catch(()=>"<unavailable>"); throw new Error("Server pending status was not rendered for "+slug+". Current note: "+note+"; wait: "+error.message); });
          const readyTextBeforePending=await page.locator("#"+jobId+"-ready").innerText().catch(()=>"");
          const pendingSnapshot=await page.evaluate(id=>({
            readyText:document.querySelector("#"+id+"-ready")?.innerText||"",
            mode:window.__ilsToolExportE2E.proofMode
          }),jobId);
          if(pendingSnapshot.readyText!==readyTextBeforePending||downloadCount!==downloadsBefore)throw new Error("Pending UPI proof changed report access or downloaded a new PDF for "+slug+". mode="+pendingSnapshot.mode+"; readyBefore="+readyTextBeforePending+"; readyAfter="+pendingSnapshot.readyText+"; downloadCount="+downloadCount+"; before="+downloadsBefore);
          await page.evaluate(()=>{window.__ilsToolExportE2E.proofMode="rejected";});
          await page.waitForFunction(el=>el && el.innerText.includes("Payment proof was not verified"),await proofNote.elementHandle(),{timeout:15000});
          const rejectedSnapshot=await page.evaluate(id=>({
            readyText:document.querySelector("#"+id+"-ready")?.innerText||"",
            buttonDisabled:document.querySelector("#upiPaidBtn")?.disabled
          }),jobId);
          if(rejectedSnapshot.readyText!==readyTextBeforePending||rejectedSnapshot.buttonDisabled||downloadCount!==downloadsBefore)throw new Error("Rejected proof must not change report access, must allow a corrected resubmission, and must never download a new PDF.");
          await page.evaluate(()=>{window.__ilsToolExportE2E.proofMode="paid";});
          const downloadPromise=page.waitForEvent("download",{timeout:10000});
          await proofButton.click({force:true});
          const download=await downloadPromise;
          if(downloadCount!==downloadsBefore+1)throw new Error("Exactly one PDF download must occur after server-confirmed payment.");
          if(!download.suggestedFilename().endsWith(".pdf"))throw new Error("Verified payment did not trigger a PDF download.");
          const filePath=await download.path();
          const bytes=fs.readFileSync(filePath);
          if(bytes.subarray(0,5).toString()!=="%PDF-")throw new Error("Downloaded report is not a valid PDF file.");
          if(bytes.length<1000)throw new Error("Downloaded PDF is unexpectedly small.");
          const pdfText=await page.evaluate(async raw=>{
            window.pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
            const task=window.pdfjsLib.getDocument({data:new Uint8Array(raw),disableWorker:true});
            const document=await task.promise;
            const chunks=[];
            for(let pageNumber=1;pageNumber<=document.numPages;pageNumber++){
              const content=await (await document.getPage(pageNumber)).getTextContent();
              chunks.push(content.items.map(item=>item.str).join(" "));
            }
            return chunks.join(" ");
          },Array.from(bytes));
          for(const expected of [expectedReportTitle,tierName,"ILS-E2E-"+amount,"INR "+amount,...expectedReportFields]){
            if(!pdfText.toLowerCase().includes(expected.toLowerCase()))throw new Error("Downloaded PDF is missing verified report content for "+slug+": "+expected+"; extracted text: "+pdfText.slice(0,1800));
          }
          const proofAmount=await page.evaluate(()=>window.__ilsToolExportE2E.lastProofAmount);
          if(proofAmount!==amount)throw new Error("UPI proof amount was not the exact selected price.");
          const ready=workspace.locator("#"+jobId+"-ready");
          await ready.getByRole("button",{name:"Download PDF"}).waitFor({state:"visible"});
          if(!(await ready.innerText()).includes("Payment verified"))throw new Error("PDF was not unlocked only after verified payment.");
          const bilingualButton=ready.locator("#"+jobId+"-print");
          await bilingualButton.waitFor({state:"visible",timeout:3000});
          if(!(await bilingualButton.innerText()).includes("Save Hindi + English PDF"))throw new Error("Bilingual Hindi-English PDF option is missing after verified payment.");
          if(slug==="accounting-print-basic"){
            const popupPromise=page.waitForEvent("popup",{timeout:5000});
            await bilingualButton.click();
            const popup=await popupPromise;
            await popup.waitForLoadState("domcontentloaded");
            await popup.evaluate(async()=>Promise.race([document.fonts.ready,new Promise(resolve=>setTimeout(resolve,15000))]));
            await popup.waitForFunction(()=>window.__ilsPrintInvoked===true,{timeout:15000});
            const popupInfo=await popup.evaluate(()=>({
              text:document.body.innerText,
              fontHindi:document.fonts.check('16px "Noto Sans Devanagari"',"हिंदी रिपोर्ट"),
              fontEnglish:document.fonts.check('16px "Noto Sans"',"English Report"),
              meta:document.characterSet
            }));
            if(!popupInfo.text.includes("चुनी गई रिपोर्ट")||!popupInfo.text.includes("भुगतान राशि")||!popupInfo.text.includes("Calculated Results / गणना के परिणाम"))throw new Error("Actual paid-report print view is missing bilingual headings.");
            if(popupInfo.meta.toLowerCase()!=="utf-8"||!popupInfo.fontHindi||!popupInfo.fontEnglish)throw new Error("Actual paid-report print view failed UTF-8 or bilingual font readiness: "+JSON.stringify(popupInfo));
            const printPdf=await popup.pdf({format:"A4",printBackground:true});
            if(printPdf.subarray(0,5).toString()!=="%PDF-"||printPdf.length<1000)throw new Error("Actual paid-report bilingual print view did not render a valid PDF.");
            const printText=await page.evaluate(async raw=>{
              const task=window.pdfjsLib.getDocument({data:new Uint8Array(raw),disableWorker:true});
              const doc=await task.promise;const chunks=[];
              for(let n=1;n<=doc.numPages;n++){const c=await(await doc.getPage(n)).getTextContent();chunks.push(c.items.map(x=>x.str).join(" "));}
              return chunks.join(" ");
            },Array.from(printPdf));
            // Chromium/PDF.js may reorder Devanagari combining marks and split
            // grapheme clusters across positioned text runs. Exact Hindi wording/order
            // is asserted against the print-view DOM above; here verify that the PDF
            // retains each distinct Hindi code point, plus exact English/order/amount.
            const cleanPrintText=printText.normalize("NFC").replace(/[\s\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/g,"");
            for(const expected of ["चुनी गई रिपोर्ट","भुगतान राशि"]){
              // U+094D (virama) is consumed by Devanagari conjunct shaping in Chromium PDF font subsets; PDF.js text extraction may expose the resulting ligature without returning the standalone control code point. Exact UTF-8 wording and loaded Noto font are asserted against the print DOM above.
              const requiredGlyphs=Array.from(new Set(Array.from(expected.normalize("NFC")).filter(ch=>!/\s/u.test(ch)&&ch!=="\u094D"&&ch!=="\u200D"&&ch!=="\u200C")));
              const missing=requiredGlyphs.filter(ch=>!cleanPrintText.includes(ch));
              if(missing.length)throw new Error("Actual paid-report bilingual PDF is missing Hindi glyphs "+missing.join("")+". Extracted text: "+printText.slice(0,2400));
            }
            for(const expected of ["Calculated Results","ILS-E2E-"+amount,String(amount)]){
              const normalizedExpected=expected.normalize("NFC").replace(/[\s\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/g,"");
              if(!cleanPrintText.includes(normalizedExpected))throw new Error("Actual paid-report bilingual PDF is missing "+expected+". Extracted text: "+printText.slice(0,2400));
            }
            await popup.close();
          }
        }else{
          await modal.locator(".tool-export-close").click();
          await modal.waitFor({state:"hidden"});
        }
      }
      return expectedCount;
    }

    await page.locator('.tool-card .tool-open[data-tool="profit-loss-tool"]').click();
    await page.locator("#plAccountingMode").click();
    await page.locator("#toolWorkspace #acRevenue").fill("100000");
    await page.locator("#toolWorkspace #acCost").fill("40000");
    await page.locator("#toolWorkspace #acOperating").fill("20000");
    await page.locator("#toolWorkspace #acOtherIncome").fill("5000");
    await page.locator("#toolWorkspace #acOtherExpense").fill("3000");
    await page.locator("#toolWorkspace #acMake").click();
    const allAccountingPdfSlugs=accountingTiers.map(([slug])=>slug);
    const allProfessionalPdfSlugs=standardTiers.map(([slug])=>slug);
    let orderCount=await exerciseTiers(accountingTiers,0,allAccountingPdfSlugs,"Accounting Computation",["revenue","cost","gross"]);

    await page.locator('.tool-card .tool-open[data-tool="gst-calculator"]').click();
    await page.locator("#gstAmount").fill("1000");
    await page.locator("#gstRate").fill("18");
    await page.locator("#gstCalc").click();
    orderCount=await exerciseTiers(standardTiers,orderCount,allProfessionalPdfSlugs,"GST Calculator Report",["base","tax","total"]);

    if(errors.length)throw new Error("Browser errors: "+errors.join(" | "));
    console.log("PASS: CA/finance PDF tiers map to accounting-print services; GST/other tools map to professional-report services.");
    console.log("PASS: all 14 category-specific tier choices use current server prices and immediately open existing UPI QR checkout.");
    console.log("PASS: verified UPI proof triggers a valid downloadable PDF in both accounting and professional report categories.");
  }finally{await browser.close();}
})().catch(error=>{console.error("ILS_TOOL_EXPORT_PAYMENT_PDF_E2E_FAILURE:",error.stack||error);process.exitCode=1;});
