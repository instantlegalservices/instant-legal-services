(function(){
  'use strict';
  const MAX_FILE_BYTES = 10 * 1024 * 1024;
  const MAX_ROWS = 20000;
  const TOLERANCE = 0.01;
  const ALIASES = {
    invoice: ['invoice_number','invoice_no','document_number','document_no','doc_no','invoice','bill_no','voucher_no'],
    documentType: ['document_type','doc_type','invoice_type','voucher_type','document_nature'],
    documentDate: ['document_date','doc_date','invoice_date','voucher_date','date'],
    gstin: ['gstin','supplier_gstin','gstin_of_supplier','vendor_gstin','party_gstin','supplier_gstn','gstin_uin_of_supplier'],
    taxable: ['taxable_value','taxable','taxable_amount','assessable_value','total_taxable_value'],
    igst: ['igst','igst_amount','integrated_tax','integrated_tax_amount'],
    cgst: ['cgst','cgst_amount','central_tax','central_tax_amount'],
    sgst: ['sgst','sgst_amount','state_tax','state_tax_amount','state_ut_tax','utgst'],
    cess: ['cess','cess_amount'],
    totalTax: ['total_tax','total_gst','tax_amount','gst_amount']
  };

  function normalizeHeader(value){
    return String(value ?? '').replace(/^\uFEFF/,'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
  }

  function utf8ByteLengthWithinLimit(value,limit){
    let bytes=0;
    for(let i=0;i<value.length;i++){
      const code=value.charCodeAt(i);
      if(code<=0x7f) bytes++;
      else if(code<=0x7ff) bytes+=2;
      else if(code>=0xd800 && code<=0xdbff && i+1<value.length){
        const next=value.charCodeAt(i+1);
        if(next>=0xdc00 && next<=0xdfff){bytes+=4;i++;}
        else bytes+=3;
      }else bytes+=3;
      if(bytes>limit) return bytes;
    }
    return bytes;
  }

  function parseCSV(text){
    const source = String(text ?? '').replace(/^\uFEFF/,'');
    if(utf8ByteLengthWithinLimit(source,MAX_FILE_BYTES)>MAX_FILE_BYTES) throw new Error('Each CSV is limited to 10 MB for safe browser processing.');
    if(!source.trim()) throw new Error('The CSV file is empty.');
    const records = [];
    let row = [], field = '', quoted = false, afterQuote = false;
    let lineNumber = 1, recordStartLine = 1;
    function pushRecord(){
      row.push(field);
      if(row.some(value => String(value).trim() !== '')) {
        records.push({ values: row, rowNumber: recordStartLine });
      }
      row = [];
      field = '';
      afterQuote = false;
    }
    for(let i=0;i<source.length;i++){
      const ch = source[i];
      if(quoted){
        if(ch === '"'){
          if(source[i+1] === '"'){ field += '"'; i++; }
          else { quoted = false; afterQuote = true; }
        }else{
          field += ch;
          if(ch === '\n') lineNumber++;
          else if(ch === '\r'){
            if(source[i+1] === '\n'){ field += '\n'; i++; }
            lineNumber++;
          }
        }
        continue;
      }
      if(afterQuote){
        if(ch === ','){ row.push(field); field = ''; afterQuote = false; continue; }
        if(ch === '\r' || ch === '\n'){
          pushRecord();
          if(ch === '\r' && source[i+1] === '\n') i++;
          lineNumber++;
          recordStartLine = lineNumber;
          continue;
        }
        if(ch === ' ' || ch === '\t') continue;
        throw new Error('The CSV contains unexpected characters after a closing quote at line ' + lineNumber + '.');
      }
      if(ch === '"'){
        if(field.length !== 0) throw new Error('The CSV contains a quote inside an unquoted field at line ' + lineNumber + '.');
        quoted = true;
        continue;
      }
      if(ch === ','){ row.push(field); field = ''; continue; }
      if(ch === '\r' || ch === '\n'){
        pushRecord();
        if(ch === '\r' && source[i+1] === '\n') i++;
        lineNumber++;
        recordStartLine = lineNumber;
        continue;
      }
      field += ch;
    }
    if(quoted) throw new Error('The CSV contains an unfinished quoted field. Re-export it and try again.');
    if(field.length || row.length || afterQuote){
      pushRecord();
    }
    if(records.length < 2) throw new Error('The CSV must contain a header row and at least one data row.');
    const headers = records.shift().values.map(normalizeHeader);
    if(headers.some(header => !header)) throw new Error('The CSV contains an empty column heading.');
    const duplicateHeaders = headers.filter((header,index) => headers.indexOf(header) !== index);
    if(duplicateHeaders.length) throw new Error('The CSV contains duplicate column headings: ' + [...new Set(duplicateHeaders)].join(', '));
    records.forEach(record => {
      while(record.values.length > headers.length && String(record.values[record.values.length - 1] ?? '').trim() === '') record.values.pop();
    });
    const malformedWidth = records.find(record => record.values.length !== headers.length);
    if(malformedWidth) throw new Error('The CSV row at line ' + malformedWidth.rowNumber + ' contains ' + malformedWidth.values.length + ' columns; expected ' + headers.length + '.');
    if(records.length > MAX_ROWS) throw new Error('Each CSV is limited to ' + MAX_ROWS.toLocaleString('en-IN') + ' data rows for safe browser processing.');
    const rows = records.map(record => {
      const result = {};
      headers.forEach((header,index) => result[header] = String(record.values[index] ?? '').trim());
      return result;
    }).filter(record => Object.values(record).some(Boolean));
    const rowNumbers = records.filter(record => record.values.some(value => String(value).trim() !== '')).map(record => record.rowNumber);
    return { headers, rows, rowNumbers };
  }

  function findColumn(headers, aliases){
    return headers.find(header => aliases.includes(header)) || null;
  }
  function pick(record, headers, aliases){
    const column = findColumn(headers, aliases);
    return column ? record[column] : '';
  }
  function normaliseInvoice(value){
    return String(value ?? '').trim().toUpperCase().replace(/\s+/g,'');
  }
  function approximateInvoiceKey(value){
    const compact = normaliseInvoice(value).replace(/[\\/-]/g,'');
    if(!compact) return '';
    return compact.replace(/^0+|0+$/g,'');
  }
  function invoiceMatchKey(value,applyApproximation){
    return applyApproximation ? (approximateInvoiceKey(value) || normaliseInvoice(value)) : normaliseInvoice(value);
  }
  function normaliseGSTIN(value){
    return String(value ?? '').trim().toUpperCase().replace(/\s+/g,'');
  }
  function normaliseDocumentType(value){
    return String(value ?? '').trim().toUpperCase().replace(/[^A-Z0-9]+/g,'_').replace(/^_+|_+$/g,'');
  }
  function normaliseDocumentDate(value){
    const raw=String(value ?? '').trim();
    if(!raw) return '';
    let match=raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
    if(match){
      const day=Number(match[1]),month=Number(match[2]),year=Number(match[3]);
      const date=new Date(Date.UTC(year,month-1,day));
      if(date.getUTCFullYear()===year && date.getUTCMonth()===month-1 && date.getUTCDate()===day) return year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
    }
    match=raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if(match){
      const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
      const date=new Date(Date.UTC(year,month-1,day));
      if(date.getUTCFullYear()===year && date.getUTCMonth()===month-1 && date.getUTCDate()===day) return year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
    }
    return raw.toUpperCase();
  }
  function parseAmount(value, label, rowNumber){
    if(value === undefined || value === null || String(value).trim() === '') return null;
    let raw = String(value).trim().replace(/[₹,\s]/g,'');
    if(/^\(.*\)$/.test(raw)) raw = '-' + raw.slice(1,-1);
    const amount = Number(raw);
    if(!Number.isFinite(amount)) throw new Error('Invalid ' + (/value$/i.test(label) ? label : label + ' value') + ' at CSV data row ' + rowNumber + '.');
    return amount;
  }
  function normaliseRecords(parsed, label){
    if(!parsed || !Array.isArray(parsed.headers) || !Array.isArray(parsed.rows)) throw new Error(label + ' CSV could not be read.');
    const invoiceColumn = findColumn(parsed.headers, ALIASES.invoice);
    if(!invoiceColumn) throw new Error(label + ' CSV needs an invoice_number, invoice_no or document_number column.');
    const amountColumns = ['taxable','igst','cgst','sgst','cess','totalTax'].some(key => findColumn(parsed.headers, ALIASES[key]));
    if(!amountColumns) throw new Error(label + ' CSV needs a taxable-value or GST-tax amount column.');
    return parsed.rows.map((row,index) => {
      const invoice = normaliseInvoice(pick(row,parsed.headers,ALIASES.invoice));
      const gstin = normaliseGSTIN(pick(row,parsed.headers,ALIASES.gstin));
      const componentValue = (key,label) => {
        const column = findColumn(parsed.headers,ALIASES[key]);
        return column ? parseAmount(row[column],label,parsed.rowNumbers?.[index] ?? index+2) : null;
      };
      const components = {
        igst: componentValue('igst','IGST'),
        cgst: componentValue('cgst','CGST'),
        sgst: componentValue('sgst','SGST/UTGST'),
        cess: componentValue('cess','cess')
      };
      // Blank tax-component cells mean zero only when at least one component is actually supplied.
      // If every component cell is blank, keep the tax amount unknown instead of inventing zero.
      if(Object.values(components).some(value => value !== null)){
        for(const key of Object.keys(components)) if(components[key] === null) components[key] = 0;
      }
      return {
        invoice,
        gstin,
        documentType: normaliseDocumentType(pick(row,parsed.headers,ALIASES.documentType)),
        documentDate: normaliseDocumentDate(pick(row,parsed.headers,ALIASES.documentDate)),
        taxable: parseAmount(pick(row,parsed.headers,ALIASES.taxable),'taxable value',parsed.rowNumbers?.[index] ?? index+2),
        components,
        totalTax: parseAmount(pick(row,parsed.headers,ALIASES.totalTax),'total tax',parsed.rowNumbers?.[index] ?? index+2),
        rowNumber: parsed.rowNumbers?.[index] ?? index+2
      };
    });
  }
  function groupRecords(records,applyDocumentNumberApproximation=false){
    const groups = new Map(), missingInvoice = [];
    for(const record of records){
      if(!record.invoice){ missingInvoice.push(record); continue; }
      const key = (record.gstin || 'NO_GSTIN') + '|' + (record.documentType || 'NO_DOCUMENT_TYPE') + '|' + invoiceMatchKey(record.invoice,applyDocumentNumberApproximation);
      if(!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(record);
    }
    return {groups,missingInvoice};
  }
  function sumComponents(components){
    const values = Object.values(components).filter(value => value !== null);
    return values.length ? values.reduce((sum,value)=>sum+value,0) : null;
  }
  function totalTax(record){
    return record.totalTax !== null ? record.totalTax : sumComponents(record.components);
  }
  function diff(a,b){
    return a === null || b === null ? null : a-b;
  }
  function sameAmount(a,b,tolerance=TOLERANCE){
    return a !== null && b !== null && Math.abs(a-b) <= tolerance;
  }
  function probableMatchCandidate(a,b,componentTolerances,applyDocumentNumberApproximation){
    // Conservative GSTN-style probable candidate: exactly one identity field differs;
    // invoice number and all five remaining comparison dimensions must be present and equal.
    const gstinDiff = Boolean(a.gstin && b.gstin && a.gstin !== b.gstin);
    const typeDiff = Boolean(a.documentType && b.documentType && a.documentType !== b.documentType);
    if(gstinDiff === typeDiff) return false;
    if(!a.invoice || invoiceMatchKey(a.invoice,applyDocumentNumberApproximation) !== invoiceMatchKey(b.invoice,applyDocumentNumberApproximation)) return false;
    if(!a.documentDate || !b.documentDate || a.documentDate !== b.documentDate) return false;
    if(!sameAmount(a.taxable,b.taxable)) return false;
    if(!sameAmount(totalTax(a),totalTax(b))) return false;
    return ['igst','cgst','sgst','cess'].every(key=>sameAmount(a.components[key],b.components[key],componentTolerances[key]));
  }
  function probableCandidateBucketKey(record,applyDocumentNumberApproximation){
    // Probable matches must share invoice number and document date. Index only
    // these invariant fields first; the full tax/identity predicate remains authoritative.
    return JSON.stringify([
      invoiceMatchKey(record.invoice,applyDocumentNumberApproximation),
      record.documentDate
    ]);
  }
  function findProbablePairs(leftGroups,rightGroups,componentTolerances,applyDocumentNumberApproximation){
    const rightIndex = new Map();
    for(const [rightKey,rightRows] of rightGroups){
      if(rightRows.length !== 1) continue;
      const key=probableCandidateBucketKey(rightRows[0],applyDocumentNumberApproximation);
      if(!rightIndex.has(key)) rightIndex.set(key,[]);
      rightIndex.get(key).push([rightKey,rightRows[0]]);
    }
    const candidates = new Map();
    for(const [leftKey,leftRows] of leftGroups){
      if(leftRows.length !== 1) continue;
      const bucket=rightIndex.get(probableCandidateBucketKey(leftRows[0],applyDocumentNumberApproximation))||[];
      for(const [rightKey,rightRecord] of bucket){
        if(leftKey===rightKey) continue;
        if(probableMatchCandidate(leftRows[0],rightRecord,componentTolerances,applyDocumentNumberApproximation)){
          if(!candidates.has(leftKey)) candidates.set(leftKey,[]);
          candidates.get(leftKey).push(rightKey);
        }
      }
    }
    const reverse = new Map();
    for(const [leftKey,rightKeys] of candidates){
      if(rightKeys.length !== 1) continue;
      const rightKey=rightKeys[0];
      if(!reverse.has(rightKey)) reverse.set(rightKey,[]);
      reverse.get(rightKey).push(leftKey);
    }
    const pairs = new Map();
    for(const [leftKey,rightKeys] of candidates){
      if(rightKeys.length===1 && reverse.get(rightKeys[0])?.length===1) pairs.set(leftKey,rightKeys[0]);
    }
    return pairs;
  }
  function reconcile(booksParsed,gstParsed,mode='itc',options={}){
    const rawTolerances = options?.taxHeadTolerance ?? {};
    const componentTolerances = {};
    for(const head of ['igst','cgst','sgst','cess']){
      const value = Number(rawTolerances[head] ?? 0.01);
      if(!Number.isFinite(value) || value < 0 || value > 10) throw new Error('Each tax-head tolerance must be a number from 0 to 10.');
      componentTolerances[head] = value;
    }
    const applyDocumentNumberApproximation = options?.documentNumberApproximation === true;
    const books = normaliseRecords(booksParsed,'Books / primary');
    const gst = normaliseRecords(gstParsed,'GST / comparison');
    const left = groupRecords(books,applyDocumentNumberApproximation), right = groupRecords(gst,applyDocumentNumberApproximation);
    const summary = {
      mode,
      tax_head_tolerance: {...componentTolerances},
      document_number_approximation: applyDocumentNumberApproximation,
      books_rows: books.length,
      gst_rows: gst.length,
      matched: 0,
      matched_without_gstin: 0,
      missing_from_gst: 0,
      unmatched_gst: 0,
      mismatches: 0,
      unmatched: 0,
      unmatched_tax_variances: 0,
      tax_component_mismatches: 0,
      document_date_mismatches: 0,
      exact_matches: 0,
      probable_matches: 0,
      document_number_approximate_matches: 0,
      partial_matches: 0,
      insufficient_data_matches: 0,
      multi_parameter_variances: 0,
      duplicates_in_books: 0,
      duplicates_in_gst: 0,
      rows_without_invoice_number_books: left.missingInvoice.length,
      rows_without_invoice_number_gst: right.missingInvoice.length,
      rows_without_gstin_books: books.filter(record=>!record.gstin).length,
      rows_without_gstin_gst: gst.filter(record=>!record.gstin).length,
      rows_without_tax_data_books: books.filter(record=>totalTax(record) === null).length,
      rows_without_tax_data_gst: gst.filter(record=>totalTax(record) === null).length,
      total_taxable_difference: 0,
      total_tax_difference: 0
    };
    const details = [];
    for(const record of books) if(totalTax(record) === null) details.push({invoice:record.invoice,gstin:record.gstin,status:'Tax data unavailable in books',books_row:record.rowNumber});
    for(const record of gst) if(totalTax(record) === null) details.push({invoice:record.invoice,gstin:record.gstin,status:'Tax data unavailable in GST data',gst_row:record.rowNumber});
    for(const record of left.missingInvoice) details.push({row:record.rowNumber,gstin:record.gstin,status:'Missing invoice number in books'});
    for(const record of right.missingInvoice) details.push({row:record.rowNumber,gstin:record.gstin,status:'Missing invoice number in GST data'});
    const probablePairs = findProbablePairs(left.groups,right.groups,componentTolerances,applyDocumentNumberApproximation);
    const consumedProbableRight = new Set();
    const keys = new Set([...left.groups.keys(),...right.groups.keys()]);
    for(const key of keys){
      if(consumedProbableRight.has(key)) continue;
      const a = left.groups.get(key) || [];
      let b = right.groups.get(key) || [];
      let isProbablePair = false;
      if(a.length===1 && b.length===0 && probablePairs.has(key)){
        const probableRightKey=probablePairs.get(key);
        b=right.groups.get(probableRightKey) || [];
        if(b.length===1){ isProbablePair=true; consumedProbableRight.add(probableRightKey); }
      }
      if(a.length > 1 || b.length > 1){
        if(a.length > 1) summary.duplicates_in_books += a.length;
        if(b.length > 1) summary.duplicates_in_gst += b.length;
        if(a.length>1) for(const record of a) details.push({invoice:record.invoice,gstin:record.gstin,status:'Duplicate key in books',row:record.rowNumber});
        if(b.length>1) for(const record of b) details.push({invoice:record.invoice,gstin:record.gstin,status:'Duplicate key in GST data',row:record.rowNumber});
        if(a.length>1 && b.length===1) details.push({invoice:b[0].invoice,gstin:b[0].gstin,status:'Ambiguous: duplicate key in books',row:b[0].rowNumber});
        if(b.length>1 && a.length===1) details.push({invoice:a[0].invoice,gstin:a[0].gstin,status:'Ambiguous: duplicate key in GST data',row:a[0].rowNumber});
        continue;
      }
      if(!a.length){ summary.unmatched_gst++; details.push({invoice:b[0].invoice,gstin:b[0].gstin,status:'GST-only invoice',gst_row:b[0].rowNumber}); continue; }
      if(!b.length){ summary.missing_from_gst++; details.push({invoice:a[0].invoice,gstin:a[0].gstin,status:'Missing in GST dataset',books_row:a[0].rowNumber}); continue; }
      const x=a[0], y=b[0];
      summary.matched++;
      if(isProbablePair){
        summary.probable_matches++;
        const probableInvoiceApproximation = applyDocumentNumberApproximation && x.invoice !== y.invoice && invoiceMatchKey(x.invoice,true) === invoiceMatchKey(y.invoice,true);
        if(probableInvoiceApproximation) summary.document_number_approximate_matches++;
        details.push({
          invoice:x.invoice,
          books_gstin:x.gstin,
          gst_gstin:y.gstin,
          books_document_type:x.documentType,
          gst_document_type:y.documentType,
          books_row:x.rowNumber,
          gst_row:y.rowNumber,
          status:'Probable match',
          match_category:'Probable match',
          document_number_approximate_match:probableInvoiceApproximation,
          reason:x.gstin!==y.gstin?'GSTIN differs; other required comparison fields match':'Document type differs; other required comparison fields match'
        });
        continue;
      }
      if(!x.gstin && !y.gstin) summary.matched_without_gstin++;
      const documentNumberApproximateMatch = applyDocumentNumberApproximation && x.invoice !== y.invoice && invoiceMatchKey(x.invoice,true) === invoiceMatchKey(y.invoice,true);
      if(documentNumberApproximateMatch) summary.document_number_approximate_matches++;
      const documentDateMismatch = Boolean(x.documentDate || y.documentDate) && x.documentDate !== y.documentDate;
      if(documentDateMismatch) summary.document_date_mismatches++;
      const taxableDifference = diff(x.taxable,y.taxable);
      const taxDifference = diff(totalTax(x),totalTax(y));
      if(taxableDifference !== null) summary.total_taxable_difference += taxableDifference;
      if(taxDifference !== null) summary.total_tax_difference += taxDifference;
      const componentDifferences = {};
      let componentMismatch = false;
      for(const component of ['igst','cgst','sgst','cess']){
        const difference = diff(x.components[component],y.components[component]);
        if(difference !== null){
          componentDifferences[component+'_difference'] = difference;
          if(Math.abs(difference) > componentTolerances[component]) componentMismatch = true;
        }
      }
      const taxableMismatch = taxableDifference !== null && Math.abs(taxableDifference)>TOLERANCE;
      const totalTaxMismatch = taxDifference !== null && Math.abs(taxDifference)>TOLERANCE;
      const parameterMismatchCount = [documentDateMismatch,taxableMismatch,totalTaxMismatch,componentMismatch].filter(Boolean).length;
      const hasSevenParameterEvidence = Boolean(x.gstin && y.gstin && x.documentType && y.documentType && x.invoice && y.invoice && x.documentDate && y.documentDate && x.taxable !== null && y.taxable !== null && totalTax(x) !== null && totalTax(y) !== null && Object.values(x.components).every(value=>value !== null) && Object.values(y.components).every(value=>value !== null));
      const taxParameterMismatch = taxableMismatch || totalTaxMismatch || componentMismatch;
      const gstnUnmatched = Boolean(x.gstin && y.gstin && x.documentType && y.documentType && x.documentDate && y.documentDate && !documentDateMismatch && taxParameterMismatch);
      let matchCategory = 'Insufficient data';
      if(hasSevenParameterEvidence){
        if(parameterMismatchCount===0){ matchCategory='Exact match'; summary.exact_matches++; }
        else if(gstnUnmatched){ matchCategory='Unmatched'; summary.unmatched++; summary.unmatched_tax_variances++; }
        else if(parameterMismatchCount===1){ matchCategory='Partial match'; summary.partial_matches++; }
        else { matchCategory='Multi-parameter variance'; summary.multi_parameter_variances++; }
      }else{
        summary.insufficient_data_matches++;
      }
      const mismatch = parameterMismatchCount > 0;
      if(!mismatch && documentNumberApproximateMatch){
        details.push({invoice:x.invoice,gstin:x.gstin||y.gstin||'',books_invoice:x.invoice,gst_invoice:y.invoice,status:matchCategory,match_category:matchCategory,document_number_approximate_match:true,books_row:x.rowNumber,gst_row:y.rowNumber,reason:'Document number matched using optional GSTN approximation rules'});
      }
      if(componentMismatch) summary.tax_component_mismatches++;
      if(mismatch){
        summary.mismatches++;
        details.push({
          invoice:x.invoice,gstin:x.gstin||y.gstin||'',
          status:gstnUnmatched?'Unmatched':'Mismatch',
          match_category:gstnUnmatched?'Unmatched':matchCategory,
          document_number_approximate_match:documentNumberApproximateMatch,
          books_row:x.rowNumber,
          gst_row:y.rowNumber,
          match_confidence:x.gstin&&y.gstin?'GSTIN + document type + invoice number':'Invoice number/document type only; GSTIN missing',
          books_document_type:x.documentType,
          gst_document_type:y.documentType,
          books_document_date:x.documentDate,
          gst_document_date:y.documentDate,
          document_date_mismatch:documentDateMismatch,
          gstn_unmatched_rule_applied:gstnUnmatched,
          taxable_difference:taxableDifference,
          tax_difference:taxDifference,
          ...componentDifferences
        });
      }
    }
    summary.total_taxable_difference = Number(summary.total_taxable_difference.toFixed(2));
    summary.total_tax_difference = Number(summary.total_tax_difference.toFixed(2));
    return {summary,details};
  }
  window.ILS_GST_RECONCILIATION = { MAX_FILE_BYTES, MAX_ROWS, TOLERANCE, parseCSV, reconcile };
})();