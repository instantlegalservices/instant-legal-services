(function(root){
'use strict';
async function preflightFixtureReview(file,manifest,review,cryptoProvider){
 const integrity=root&&root.ILS_GST_FIXTURE_INTEGRITY;
 const coverage=root&&root.ILS_GST_FIXTURE_COVERAGE;
 if(!integrity||typeof integrity.verifyFixtureFile!=='function')return {ok:false,status:'fixture_review_rejected',error:'fixture_integrity_verifier_unavailable'};
 if(!coverage||typeof coverage.validateFixtureCoverage!=='function')return {ok:false,status:'fixture_review_rejected',error:'fixture_coverage_validator_unavailable'};
 const verified=await integrity.verifyFixtureFile(file,manifest,cryptoProvider);
 if(!verified.ok)return {ok:false,status:'fixture_review_rejected',stage:'integrity',error:verified.error||verified.status,errors:verified.errors||[]};
 const reviewed=coverage.validateFixtureCoverage(verified.manifest,review);
 if(!reviewed.ok)return {ok:false,status:'fixture_review_rejected',stage:'coverage',error:reviewed.error};
 return {
  ok:true,
  status:reviewed.mapping_ready?'fixture_integrity_and_coverage_verified':'fixture_integrity_verified_coverage_gaps_remain',
  integrity:{algorithm:verified.verification.algorithm,file_bytes:verified.verification.file_bytes,source_kind:verified.verification.source_kind,return_period:verified.verification.return_period},
  coverage:reviewed,
  next_step:reviewed.next_step,
  privacy:'metadata_only_fixture_bytes_not_returned'
 };
}
const api={preflightFixtureReview};
if(root)root.ILS_GST_FIXTURE_REVIEW_PREFLIGHT=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
