(function(){
  'use strict';
  // Internal business labels only. These are not raw GSTN JSON property names.
  const SECTION_RULES={
    B2B:{documentTypes:['invoice','debit_note'],family:'registered_inward'},
    B2BA:{documentTypes:['invoice'],family:'registered_inward_amendment'},
    CDNR:{documentTypes:['credit_note','debit_note'],family:'registered_note'},
    CDNRA:{documentTypes:['credit_note','debit_note'],family:'registered_note_amendment'},
    ISD:{documentTypes:['isd_invoice','isd_credit_note'],family:'isd'},
    ISDA:{documentTypes:['isd_invoice','isd_credit_note'],family:'isd_amendment'},
    IMPG:{documentTypes:['import_bill_of_entry'],family:'import_goods'},
    IMPGA:{documentTypes:['import_bill_of_entry'],family:'import_goods_amendment'},
    IMPGSEZ:{documentTypes:['sez_import'],family:'sez_import'},
    IMPGSEZA:{documentTypes:['sez_import'],family:'sez_import_amendment'},
    ECO:{documentTypes:['invoice','credit_note','debit_note','ecommerce_supply'],family:'ecommerce'},
    ECOA:{documentTypes:['invoice','credit_note','debit_note','ecommerce_supply'],family:'ecommerce_amendment'},
    RULE37A:{documentTypes:['invoice','credit_note','debit_note','other'],family:'itc_reversal'},
    UNKNOWN:{documentTypes:[],family:'unknown'}
  };
  const BUCKETS=new Set(['available','not_available','reversal','rejected','unknown']);
  const EVIDENCE_SOURCES=new Set(['portal_document_detail','portal_summary','manual_review','unknown']);
  function clean(v){return v===null||v===undefined?'':String(v).trim();}
  function validateDocumentContext(document,evidence){
    if(!document||typeof document!=='object') throw new Error('A normalized GST document is required.');
    const section=clean(document.sourceSection).toUpperCase();
    const rule=SECTION_RULES[section]||SECTION_RULES.UNKNOWN;
    const type=clean(document.documentType).toLowerCase();
    const sectionCheck=rule.family==='unknown'?'unmapped':rule.documentTypes.includes(type)?'consistent':'review_required';
    const supplied=evidence&&typeof evidence==='object'?evidence:{};
    const source=clean(supplied.source||'unknown').toLowerCase();
    const bucket=clean(supplied.bucket||'unknown').toLowerCase();
    const evidenceSection=clean(supplied.sourceSection).toUpperCase();
    const evidencePeriod=clean(supplied.returnPeriod);
    const evidenceRecordRef=clean(supplied.sourceRecordRef);
    const issues=[];
    if(!EVIDENCE_SOURCES.has(source)) issues.push('unsupported_evidence_source');
    if(!BUCKETS.has(bucket)) issues.push('unsupported_itc_bucket');
    if(source==='portal_summary') issues.push('summary_evidence_is_aggregate_only');
    if(source==='manual_review') issues.push('manual_review_is_not_portal_evidence');
    if(source==='portal_document_detail'){
      if(!evidenceRecordRef) issues.push('missing_source_record_reference');
      if(evidenceSection!==section) issues.push('evidence_section_mismatch');
      if(evidencePeriod!==clean(document.returnPeriod)) issues.push('evidence_period_mismatch');
      if(evidenceRecordRef&&evidenceRecordRef!==clean(document.recordId)) issues.push('evidence_record_reference_mismatch');
    }
    if(source==='unknown') issues.push('evidence_source_unknown');
    if(sectionCheck==='review_required') issues.push('section_document_type_review_required');
    const provenanceComplete=source==='portal_document_detail'&&issues.length===0&&bucket!=='unknown'&&sectionCheck==='consistent';
    return Object.freeze({
      recordId:clean(document.recordId),
      sourceSection:section||null,
      sectionFamily:rule.family,
      sectionDocumentTypeStatus:sectionCheck,
      itcBucketEvidence:source==='portal_document_detail'&&provenanceComplete?bucket:'unknown',
      itcEvidenceStatus:provenanceComplete?'provenance_complete':source==='portal_summary'?'aggregate_only':source==='manual_review'?'manual_review_only':'insufficient',
      itcEligibility:'not_assessed',
      issues:Object.freeze(issues)
    });
  }
  function validateDocumentBatch(documents,evidenceByRecordId){
    if(!Array.isArray(documents)) throw new Error('Documents must be an array.');
    const evidence=evidenceByRecordId&&typeof evidenceByRecordId==='object'?evidenceByRecordId:{};
    return documents.map(doc=>validateDocumentContext(doc,evidence[clean(doc&&doc.recordId)]));
  }
  window.ILS_GST_SECTION_ITC_EVIDENCE={
    SECTION_RULES:JSON.parse(JSON.stringify(SECTION_RULES)),
    validateDocumentContext,validateDocumentBatch
  };
})();