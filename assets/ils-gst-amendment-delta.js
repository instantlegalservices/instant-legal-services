(function(){
  'use strict';
  const FIELDS = ['taxable','igst','cgst','sgst','cess','totalTax'];
  function amountOrNull(value,label){
    if(value === null || value === undefined || value === '') return null;
    const number = Number(value);
    if(!Number.isFinite(number)) throw new Error('Invalid numeric value for ' + label + '.');
    return number;
  }
  function normalizeAmounts(input,label){
    if(!input || typeof input !== 'object' || Array.isArray(input)) throw new Error(label + ' amounts must be an object.');
    const result = {};
    for(const field of FIELDS) result[field] = amountOrNull(input[field],label + '.' + field);
    return result;
  }
  function calculateAmendmentDelta(original,amended){
    const before = normalizeAmounts(original,'Original');
    const after = normalizeAmounts(amended,'Amended');
    const delta = {};
    let complete = true;
    for(const field of FIELDS){
      if(before[field] === null || after[field] === null){
        delta[field] = null;
        complete = false;
      }else{
        delta[field] = Number((after[field] - before[field]).toFixed(2));
      }
    }
    return {
      status:complete ? 'complete' : 'incomplete',
      basis:'amended_minus_original',
      original:before,
      amended:after,
      delta
    };
  }
  function comparePortalDelta(calculated,portalDelta,tolerance=0.01){
    if(!calculated || !calculated.delta) throw new Error('A calculated amendment delta is required.');
    const limit = Number(tolerance);
    if(!Number.isFinite(limit) || limit < 0 || limit > 10) throw new Error('Delta comparison tolerance must be from 0 to 10.');
    const portal = normalizeAmounts(portalDelta,'Portal delta');
    const fields = {};
    let mismatchCount = 0, unknownCount = 0;
    for(const field of FIELDS){
      const local = calculated.delta[field], supplied = portal[field];
      if(local === null || supplied === null){
        fields[field] = {status:'unknown',calculated:local,portal:supplied,difference:null};
        unknownCount++;
      }else{
        const difference = Number((supplied-local).toFixed(2));
        const matches = Math.abs(difference) <= limit;
        fields[field] = {status:matches?'match':'variance',calculated:local,portal:supplied,difference};
        if(!matches) mismatchCount++;
      }
    }
    return {
      status:mismatchCount ? 'variance' : (unknownCount ? 'incomplete' : 'matched'),
      tolerance:limit,
      mismatch_count:mismatchCount,
      unknown_count:unknownCount,
      fields
    };
  }
  window.ILS_GST_AMENDMENT_DELTA = {FIELDS,calculateAmendmentDelta,comparePortalDelta};
})();