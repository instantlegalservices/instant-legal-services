(function(){
  'use strict';
  const DOCUMENT_TYPES=new Set([
    'invoice','debit_note','credit_note','isd_invoice','isd_credit_note',
    'import_bill_of_entry','sez_import','ecommerce_supply','other','unknown'
  ]);
  const ITC_BUCKETS=new Set(['available','not_available','reversal','rejected','unknown']);
  const TAX_FIELDS=['taxable','igst','cgst','sgst','cess','totalTax'];
  const DATE_RE=/^\\d{4}-\\d{2}-\\d{2}$/;
  const PERIOD_RE=/^\\d{4}-(0[1-9]|1[0-2])$/;
  function clean(value){return value===null||value===undefined?'':String(value).trim();}
  function amount(value,label){
    if(value===null||value===undefined||value==='') return null;
    const number=Number(value);
    if(!Number.isFinite(number)) throw new Error(label+' must be a finite number or null.');
    return number;
  }
  function normalizeDocument(input){
    if(!input||typeof input!=='object'||Array.isArray(input)) throw new Error('A normalized GST document object is required.');
    const recordId=clean(input.recordId);
    const sourceSection=clean(input.sourceSection);
    const returnPeriod=clean(input.returnPeriod);
    const documentType=clean(input.documentType).toLowerCase();
    const itcBucket=clean(input.itcBucket||'unknown').toLowerCase();
    const documentNumber=clean(input.documentNumber);
    const documentDate=clean(input.documentDate);
    const supplierGstin=clean(input.supplierGstin).toUpperCase().replace(/\\s+/g,'');
    if(!recordId) throw new Error('recordId is required.');
    if(!sourceSection) throw new Error('sourceSection is required; preserve the source table identifier.');
    if(!PERIOD_RE.test(returnPeriod)) throw new Error('returnPeriod must use YYYY-MM format.');
    if(!DOCUMENT_TYPES.has(documentType)) throw new Error('Unsupported normalized documentType: '+documentType);
    if(!ITC_BUCKETS.has(itcBucket)) throw new Error('Unsupported ITC bucket: '+itcBucket);
    if(!documentNumber) throw new Error('documentNumber is required.');
    if(documentDate){\n      if(!DATE_RE.test(documentDate)) throw new Error('documentDate must use YYYY-MM-DD format or be empty.');\n      const [year,month,day]=documentDate.split('-').map(Number);\n      const date=new Date(Date.UTC(year,month-1,day));\n      if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day) throw new Error('documentDate must be a valid calendar date.');\n    }
    const taxes={};
    for(const field of TAX_FIELDS) taxes[field]=amount(input.taxes?.[field],field);
    const sourceRow=input.sourceRow===null||input.sourceRow===undefined?null:Number(input.sourceRow);
    if(sourceRow!==null&&(!Number.isInteger(sourceRow)||sourceRow<1)) throw new Error('sourceRow must be a positive integer or null.');
    const isAmendment=input.isAmendment===true;
    const originalReference=clean(input.originalReference)||null;
    if(isAmendment&&!originalReference) throw new Error('An amendment requires originalReference; do not infer its parent.');
    return Object.freeze({
      recordId,sourceSection,returnPeriod,documentType,itcBucket,
      documentNumber,documentDate:documentDate||null,supplierGstin:supplierGstin||null,
      taxes:Object.freeze(taxes),sourceRow,isAmendment,originalReference,
      mappingStatus:clean(input.mappingStatus)||'normalized_contract_only'
    });
  }
  function normalizeDocuments(inputs){
    if(!Array.isArray(inputs)) throw new Error('Normalized GST documents must be an array.');
    const seen=new Set();
    return inputs.map((input)=>{
      const doc=normalizeDocument(input);
      if(seen.has(doc.recordId)) throw new Error('Duplicate normalized GST recordId: '+doc.recordId);
      seen.add(doc.recordId);
      return doc;
    });
  }
  window.ILS_GST_NORMALIZED_DOCUMENT={
    DOCUMENT_TYPES:[...DOCUMENT_TYPES],ITC_BUCKETS:[...ITC_BUCKETS],TAX_FIELDS:[...TAX_FIELDS],
    normalizeDocument,normalizeDocuments
  };
})();