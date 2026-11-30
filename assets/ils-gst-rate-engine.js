(function(root){
  'use strict';
  const DATA_KEY='ILS_GST_RATE_DATA';
  const OFFICIAL={
    cbic:'https://taxinformation.cbic.gov.in/',
    schedule:'https://cbic-gst.gov.in/hindi/gst-goods-services-rates.html',
    council:'https://gstcouncil.gov.in/cgst-rate-notification',
    hsn:'https://services.gst.gov.in/services/searchhsnsac'
  };
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const isoDate=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s;};
  const validRate=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100;
  function validateRecord(r){
    const errors=[];
    if(!r||typeof r!=='object') return {valid:false,errors:['record must be an object']};
    if(!['goods','services'].includes(r.supplyType)) errors.push('supplyType must be goods or services');
    if(typeof r.code!=='string'||!(r.supplyType==='goods'?/^(\d{4}|\d{6}|\d{8})$/:/^\d{6}$/).test(r.code)) errors.push('code must be an exact supported HSN/SAC length');
    if(!r.description||typeof r.description!=='string') errors.push('technical description is required');
    if(!isoDate(r.effectiveFrom)) errors.push('effectiveFrom must be YYYY-MM-DD');
    if(r.effectiveTo!==null&&r.effectiveTo!==undefined&&!isoDate(r.effectiveTo)) errors.push('effectiveTo must be YYYY-MM-DD or null');
    if(r.effectiveTo&&r.effectiveFrom&&r.effectiveTo<=r.effectiveFrom) errors.push('effectiveTo must be after effectiveFrom');
    if(!r.notification||typeof r.notification.number!=='string'||!r.notification.number.trim()) errors.push('notification number is required');
    if(!isoDate(r.notification.issuedOn)) errors.push('notification issuedOn is required');
    if(!/^https:\/\/(taxinformation\.cbic\.gov\.in|cbic-gst\.gov\.in|gstcouncil\.gov\.in)\//i.test(r.notification.url||'')) errors.push('notification URL must use an official CBIC/GST Council domain');
    if(!r.verified||!isoDate(r.verifiedAt)||!r.verifiedBy) errors.push('record must have verification status, date and verifier');
    const t=r.tax||{};
    for(const k of ['cgst','sgst','igst']) if(!validRate(t[k])) errors.push('tax.'+k+' must be a percentage from 0 to 100');
    if(Math.abs((t.cgst+t.sgst)-t.igst)>0.01) errors.push('IGST must equal CGST plus SGST for this rate entry');
    const c=r.cess;
    if(c!==null&&c!==undefined){
      if(!['percentage','specific'].includes(c.kind)) errors.push('cess.kind must be percentage or specific');
      if(typeof c.rate!=='number'||!Number.isFinite(c.rate)||c.rate<0) errors.push('cess.rate must be a non-negative number');
      if(c.kind==='specific'&&(!c.unit||!c.basis)) errors.push('specific cess requires unit and basis');
    }
    if(!Array.isArray(r.conditions)) errors.push('conditions must be an array');
    if(!Array.isArray(r.amendedBy)) errors.push('amendedBy must be an array');
    return {valid:errors.length===0,errors};
  }
  function resolveRate({code,supplyType,asOf,records}){
    const date=asOf||new Date().toISOString().slice(0,10);
    if(!isoDate(date)) return {status:'invalid_input',message:'Select a valid effective date.'};
    if(typeof code!=='string'||!code.trim()) return {status:'invalid_input',message:'Enter an exact HSN/SAC code.'};
    const source=Array.isArray(records)?records:((root[DATA_KEY]||{}).records||[]);
    const valid=source.filter(r=>validateRecord(r).valid&&r.verified===true);
    const matches=valid.filter(r=>r.code===code.trim()&&r.supplyType===supplyType&&r.effectiveFrom<=date&&(!r.effectiveTo||date<r.effectiveTo));
    if(matches.length===0) return {status:'not_verified',message:'No verified notification-backed rate record is available for this exact code and date. No rate has been inferred.',code:code.trim(),supplyType,asOf:date};
    if(matches.length>1) return {status:'ambiguous',message:'More than one verified record applies to this code and date. Manual legal review is required; no rate is selected.',code:code.trim(),supplyType,asOf:date,candidates:matches};
    const r=matches[0];
    return {status:'verified',code:r.code,supplyType:r.supplyType,description:r.description,asOf:date,effectiveFrom:r.effectiveFrom,effectiveTo:r.effectiveTo||null,tax:{cgst:r.tax.cgst,sgst:r.tax.sgst,igst:r.tax.igst},cess:r.cess||null,conditions:r.conditions,notification:r.notification,amendedBy:r.amendedBy,verifiedAt:r.verifiedAt,verifiedBy:r.verifiedBy};
  }
  function mount(api){
    const shell=api&&api.shell,status=api&&api.status,exportCTA=api&&api.exportCTA;
    if(typeof shell!=='function'||typeof status!=='function') return;
    shell('GST Rate Finder','Look up an exact HSN/SAC code against verified, notification-backed records. This tool never estimates a rate from a product name or a broad tariff heading.',
      '<div class="notice"><strong>Professional rate lookup</strong><p>Enter the exact classification code and the date of supply. The result is returned only when an approved record is linked to its official notification and effective period.</p></div><label for="gfrSupply">Supply type</label><select id="gfrSupply"><option value="goods">Goods (HSN)</option><option value="services">Services (SAC)</option></select><label for="gfrCode">Exact HSN / SAC code</label><input id="gfrCode" type="text" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="Enter exact code"><label for="gfrDate">Rate applicable on date</label><input id="gfrDate" type="date"><div class="actions" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px"><button class="btn btn-primary" id="gfrSearch" type="button">Check verified rate</button><button class="btn btn-secondary" id="gfrCopy" type="button">Copy code</button><button class="btn btn-secondary" id="gfrOfficial" type="button">Official notifications</button><button class="btn btn-secondary" id="gfrSchedule" type="button">CBIC rate schedule</button></div><div id="gfrResult" class="notice" role="status" aria-live="polite" style="display:none;margin-top:14px"></div><div class="notice" style="margin-top:14px"><strong>Evidence status:</strong> The notification registry is not yet populated with reviewed tariff entries. Until records are verified and published, the finder will report “Not verified” rather than display an assumed rate.</div><p class="small">Classification and tax treatment depend on the complete product/service description, tariff notes, supply facts, exemptions and notification conditions. GSTN HSN search is a facilitation aid, not a legally binding classification.</p>');
    const code=document.getElementById('gfrCode'),supply=document.getElementById('gfrSupply'),date=document.getElementById('gfrDate'),out=document.getElementById('gfrResult');
    const esc=s=>String(s??'').replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
    document.getElementById('gfrSearch').onclick=()=>{
      const c=(code.value||'').trim(),kind=supply.value;
      const valid=kind==='goods'?/^(\d{4}|\d{6}|\d{8})$/.test(c):/^\d{6}$/.test(c);
      if(!valid){status(kind==='goods'?'Enter an exact 4, 6 or 8 digit HSN code.':'Enter an exact 6 digit SAC code.');return;}
      const result=resolveRate({code:c,supplyType:kind,asOf:date.value||undefined});
      out.style.display='block';
      if(result.status==='verified'){
        out.innerHTML='<strong>Verified rate record</strong><p>'+esc(result.description)+'</p><p>CGST: '+esc(result.tax.cgst)+'% · SGST: '+esc(result.tax.sgst)+'% · IGST: '+esc(result.tax.igst)+'%</p><p>Cess: '+(result.cess?esc(result.cess.rate)+' '+esc(result.cess.kind):'No cess recorded')+'</p><p>Effective: '+esc(result.effectiveFrom)+' to '+esc(result.effectiveTo||'open-ended')+'</p><p>Notification: '+esc(result.notification.number)+' · Issued '+esc(result.notification.issuedOn)+'</p><p>Conditions: '+esc((result.conditions||[]).join('; ')||'No additional condition recorded')+'</p><p><a href="'+esc(result.notification.url)+'" target="_blank" rel="noopener noreferrer">Open official notification</a></p><small>Verified '+esc(result.verifiedAt)+' by '+esc(result.verifiedBy)+'</small>';
        if(typeof exportCTA==='function') out.innerHTML+=exportCTA('gst-rate-finder',{code:c,supply_type:kind,as_of:result.asOf},result,'GST Rate Verification Report');
      } else {
        out.textContent=result.message;
      }
      if(result.status==='not_verified') status('No verified notification-backed rate found. No rate has been guessed.');
      else if(result.status==='verified') status('Verified notification-backed rate record found.',true);
      else status(result.message);
    };
    document.getElementById('gfrCopy').onclick=async()=>{if(!code.value.trim()){status('Enter a code before copying.');return;}try{await navigator.clipboard.writeText(code.value.trim());status('HSN/SAC code copied.',true);}catch(e){status('Clipboard unavailable. Copy the code manually.');}};
    document.getElementById('gfrOfficial').onclick=()=>{root.open(OFFICIAL.cbic,'_blank','noopener,noreferrer');status('Official CBIC Tax Information Portal opened.',true);};
    document.getElementById('gfrSchedule').onclick=()=>{root.open(OFFICIAL.schedule,'_blank','noopener,noreferrer');status('CBIC GST rate schedule opened.',true);};
  }
  root.ILSGSTRateEngine=Object.freeze({validateRecord,resolveRate,officialSources:OFFICIAL});
  root.ILSGSTRateFinder=Object.freeze({mount,resolveRate});
})(typeof window!=='undefined'?window:globalThis);
