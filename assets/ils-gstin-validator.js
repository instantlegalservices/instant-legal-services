(function(){
  'use strict';
  const CHARSET='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const VALID_STATE_CODES=new Set(['01','02','03','04','05','06','07','08','09','10','11','12','13','14','15','16','17','18','19','20','21','22','23','24','25','26','27','28','29','30','31','32','33','34','35','36','37','38','97','99']);
  const MAX_FILE_BYTES=10*1024*1024,MAX_ROWS=20000;
  const clean=value=>String(value??'').toUpperCase().replace(/[\s-]/g,'');
  function expectedCheckDigit(first14){
    if(!/^[0-9A-Z]{14}$/.test(first14))return null;
    let total=0;
    for(let i=0;i<14;i++){const product=CHARSET.indexOf(first14[i])*(i%2===0?1:2);total+=Math.floor(product/36)+(product%36);}
    return CHARSET[(36-total%36)%36];
  }
  function validateGSTIN(input){
    const gstin=clean(input),stateCode=gstin.slice(0,2),embeddedIdentifier=gstin.slice(2,12),entityCode=gstin[12]||'';
    const isPAN=/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(embeddedIdentifier);
    const isTAN=/^[A-Z]{4}[0-9]{5}[A-Z]$/.test(embeddedIdentifier);
    const checks={
      length:gstin.length===15,
      stateCode:VALID_STATE_CODES.has(stateCode),
      embeddedIdentifier:isPAN||isTAN,
      entityCode:/^[1-9A-Z]$/.test(entityCode),
      reservedPosition:gstin[13]==='Z',
      format:/^[0-9]{2}(?:[A-Z]{5}[0-9]{4}[A-Z]|[A-Z]{4}[0-9]{5}[A-Z])[1-9A-Z]Z[0-9A-Z]$/.test(gstin),
      checksum:gstin.length===15&&!!expectedCheckDigit(gstin.slice(0,14))&&gstin[14]===expectedCheckDigit(gstin.slice(0,14))
    };
    const messages=[];
    if(!checks.length)messages.push('GSTIN must contain exactly 15 characters.');
    if(checks.length&&!checks.stateCode)messages.push('The first two characters are not a recognised GST State/UT code.');
    if(checks.length&&!checks.embeddedIdentifier)messages.push('Characters 3–12 do not match the standard PAN or TAN format.');
    if(checks.length&&!checks.entityCode)messages.push('The 13th character must be an entity registration code from 1–9 or A–Z.');
    if(checks.length&&!checks.reservedPosition)messages.push('The 14th character must be Z in the standard GSTIN format.');
    if(checks.length&&!checks.checksum)messages.push('The final check digit does not match the calculated checksum.');
    return {gstin,valid:Object.values(checks).every(Boolean),stateCode,embeddedIdentifier,identifierType:isPAN?'PAN':isTAN?'TAN':'Invalid',entityCode,expectedCheckDigit:gstin.length===15?expectedCheckDigit(gstin.slice(0,14)):null,checks,messages};
  }
  function validateCSV(parser,text){
    if(!parser||typeof parser.parseCSV!=='function')throw new Error('The secure CSV parser is unavailable. Reload the page and try again.');
    const parsed=parser.parseCSV(text),aliases=['gstin','gstin_number','gst_number','gst_no','gstin_no','supplier_gstin','customer_gstin','recipient_gstin'];
    const column=parsed.headers.find(header=>aliases.includes(header));
    if(!column)throw new Error('CSV needs a GSTIN column such as gstin, gstin_number or supplier_gstin.');
    if(parsed.rows.length>MAX_ROWS)throw new Error('Bulk validation is limited to '+MAX_ROWS.toLocaleString('en-IN')+' rows.');
    const seen=new Map();
    const rows=parsed.rows.map((row,index)=>{
      const result=validateGSTIN(row[column]),prior=seen.get(result.gstin)||0;
      if(result.gstin)seen.set(result.gstin,prior+1);
      return {rowNumber:parsed.rowNumbers?.[index] ?? index+2,...result,duplicate:prior>0};
    });
    const valid=rows.filter(row=>row.valid).length,invalid=rows.length-valid,duplicates=rows.filter(row=>row.duplicate).length;
    return {summary:{total:rows.length,valid,invalid,duplicates,validPercent:rows.length?Number((valid*100/rows.length).toFixed(2)):0},rows};
  }
  window.ILS_GSTIN_VALIDATOR={MAX_FILE_BYTES,MAX_ROWS,validateGSTIN,validateCSV,expectedCheckDigit};
})();