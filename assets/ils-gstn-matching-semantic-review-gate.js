(function(root){
'use strict';
const CATEGORIES=['exact_match','partial_match','probable_match','unmatched'];
const HASH=/^[a-f0-9]{64}$/;
function fail(error,extra){return Object.assign({ok:false,status:'semantic_review_blocked',error},extra||{});}
function text(v,max=500){return typeof v==='string'&&!!v.trim()&&v.trim().length<=max;}
function key(v){return typeof v==='string'?v.trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US'):'';}
function validatePacket(packet){
 if(!packet||typeof packet!=='object'||Array.isArray(packet))return fail('review_packet_required');
 const f=packet.fixture;
 if(!f||f.source_kind!=='gstn_matching_output_csv'||!text(f.fixture_id,100)||!HASH.test(f.sha256||'')||!text(f.tool_version,80)||!text(f.return_period,7))return fail('fixture_provenance_invalid');
 if(!Array.isArray(packet.sample_rows)||packet.sample_rows.length<1||packet.sample_rows.length>500)return fail('representative_sample_required');
 const ids=new Set();
 for(const row of packet.sample_rows){
  if(!row||!Number.isSafeInteger(row.row_number)||row.row_number<2||!text(row.row_reference,200)||!HASH.test(row.row_sha256||'')||!text(row.observed_label,200))return fail('sample_row_evidence_invalid');
  if(ids.has(row.row_number))return fail('duplicate_sample_row_number');
  ids.add(row.row_number);
 }
 return {ok:true,fixture:{source_kind:f.source_kind,fixture_id:f.fixture_id,sha256:f.sha256,tool_version:f.tool_version,return_period:f.return_period},sample_rows:packet.sample_rows};
}
function evaluate(packet, reviews){
 const checked=validatePacket(packet);if(!checked.ok)return checked;
 if(!Array.isArray(reviews)||reviews.length<2||reviews.length>20)return fail('two_independent_reviews_required');
 const reviewers=new Set(),byLabel=new Map(),errors=[];
 for(let i=0;i<reviews.length;i++){
  const r=reviews[i];
  if(!r||!text(r.reviewer_id,120)||!text(r.reviewed_at_utc,30)||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(r.reviewed_at_utc)||r.independent!==true||r.conflict_of_interest!==false||!Array.isArray(r.decisions)){
   errors.push({review_index:i,error:'review_attestation_invalid'});continue;
  }
  if(reviewers.has(r.reviewer_id)){errors.push({review_index:i,error:'reviewer_not_independent'});continue;}
  reviewers.add(r.reviewer_id);
  const local=new Set();
  for(const d of r.decisions){
   const label=key(d&&d.observed_label);
   if(!label||!CATEGORIES.includes(d.ils_category)||!text(d.rationale,1000)||!text(d.evidence_reference,300)||!HASH.test(d.evidence_sha256||'')||d.fixture_id!==checked.fixture.fixture_id||d.fixture_sha256!==checked.fixture.sha256||d.tool_version!==checked.fixture.tool_version){
    errors.push({review_index:i,error:'semantic_decision_evidence_invalid'});continue;
   }
   if(local.has(label)){errors.push({review_index:i,error:'duplicate_label_decision'});continue;}
   local.add(label);
   const sample=checked.sample_rows.filter(s=>key(s.observed_label)===label);
   if(!sample.length){errors.push({review_index:i,error:'decision_label_not_in_sample'});continue;}
   if(!sample.every(s=>d.sample_row_numbers&&d.sample_row_numbers.includes(s.row_number))){errors.push({review_index:i,error:'sample_coverage_incomplete'});continue;}
   if(!byLabel.has(label))byLabel.set(label,[]);
   byLabel.get(label).push({reviewer_id:r.reviewer_id,category:d.ils_category,rationale:d.rationale,evidence_reference:d.evidence_reference,evidence_sha256:d.evidence_sha256});
  }
 }
 if(errors.length)return fail('review_evidence_invalid',{errors});
 if(reviewers.size<2)return fail('two_independent_reviews_required');
 const approved=[],disagreements=[],unreviewed=[];
 const sampleLabels=[...new Set(checked.sample_rows.map(s=>key(s.observed_label)))];
 for(const label of sampleLabels){
  const decisions=byLabel.get(label)||[];
  const distinct=new Set(decisions.map(d=>d.reviewer_id));
  if(distinct.size<2){unreviewed.push({label_key_hash:hashLabel(label),reviewer_count:distinct.size});continue;}
  const cats=new Set(decisions.map(d=>d.category));
  if(cats.size!==1){disagreements.push({label_key_hash:hashLabel(label),reviewer_count:distinct.size});continue;}
  approved.push({observed_label:checked.sample_rows.find(s=>key(s.observed_label)===label).observed_label,ils_category:decisions[0].category,
   fixture_id:checked.fixture.fixture_id,fixture_sha256:checked.fixture.sha256,tool_version:checked.fixture.tool_version,
   reviewer_ids:[...distinct].sort(),evidence:decisions.map(d=>({evidence_reference:d.evidence_reference,evidence_sha256:d.evidence_sha256}))});
 }
 if(disagreements.length||unreviewed.length)return {ok:false,status:'semantic_review_incomplete',error:'review_consensus_not_reached',
  fixture:{fixture_id:checked.fixture.fixture_id,sha256:checked.fixture.sha256,tool_version:checked.fixture.tool_version},
  approved_mapping_candidates:[],disagreements,unreviewed_labels:unreviewed,
  limitations:['No official label mapping may be activated until all sampled labels have two independent agreeing reviews','No GSTN parity conclusion']};
 return {ok:true,status:'semantic_review_consensus_recorded',fixture:{fixture_id:checked.fixture.fixture_id,sha256:checked.fixture.sha256,tool_version:checked.fixture.tool_version},
  approved_mapping_candidates:approved,reviewer_count:reviewers.size,sampled_row_count:checked.sample_rows.length,
  activation:'manual_independent_signoff_required',parity:'not_assessed',privacy:'raw_csv_values_and_taxpayer_identifiers_not_returned'};
}
function hashLabel(value){
 let h=2166136261;for(let i=0;i<value.length;i++){h^=value.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,'0');
}
const api={CATEGORIES:[...CATEGORIES],validatePacket,evaluate};
if(root)root.ILS_GSTN_MATCHING_SEMANTIC_REVIEW_GATE=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
