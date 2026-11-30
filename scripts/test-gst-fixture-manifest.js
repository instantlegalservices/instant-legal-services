const assert=require('node:assert/strict');
const {validateManifest}=require('../assets/ils-gst-fixture-manifest.js');
const valid={
 fixture_id:'fixture-2026-04-b2b-01',source_kind:'gstr2b_json',source_authority:'GST Portal',
 downloaded_at_utc:'2026-12-01T10:30:00Z',return_period:'2026-04',tool_version:'unknown',
 original_filename:'redacted-gstr2b.json',
 redaction:{performed:true,reviewed_by:'reviewer-01',structure_preserved:true,sensitive_values_replaced:true},
 sha256:'a'.repeat(64),notes:'Redacted structural fixture.'
};
const ok=validateManifest(valid);
assert.equal(ok.ok,true);
assert.equal(ok.status,'valid_provenance_manifest');
assert.equal(ok.manifest.sha256,'a'.repeat(64));
for(const period of ['2026-01','2026-09','2026-10','2026-11','2026-12']){
 assert.equal(validateManifest({...valid,return_period:period}).ok,true,'valid period '+period);
}
const invalid=[
 [null,'manifest_must_be_object'],
 [{...valid,source_kind:'third_party_json'},'unsupported_source_kind'],
 [{...valid,fixture_id:' '},'fixture_id_required'],
 [{...valid,downloaded_at_utc:'2026-12-01T10:30:00+05:30'},'downloaded_at_utc_invalid'],
 [{...valid,downloaded_at_utc:'2026-02-30T10:30:00Z'},'downloaded_at_utc_invalid'],
 [{...valid,return_period:'2026-13'},'return_period_invalid'],
 [{...valid,original_filename:'../taxpayer.json'},'original_filename_must_be_basename'],
 [{...valid,original_filename:'fixture.xlsx'},'filename_extension_mismatch'],
 [{...valid,sha256:'not-a-hash'},'sha256_invalid'],
 [{...valid,redaction:{...valid.redaction,performed:false}},'redaction_not_confirmed'],
 [{...valid,redaction:{...valid.redaction,structure_preserved:false}},'structure_preservation_not_confirmed'],
 [{...valid,redaction:{...valid.redaction,sensitive_values_replaced:false}},'sensitive_values_replacement_not_confirmed'],
 [{...valid,redaction:{...valid.redaction,reviewed_by:''}},'redaction_reviewer_required']
];
for(const [input,code] of invalid){
 const result=validateManifest(input);
 assert.equal(result.ok,false);
 assert.ok(result.errors.includes(code),code);
 assert.equal(result.manifest,null);
}
const workbook={...valid,source_kind:'gstn_purchase_register_template',original_filename:'official-template.xlsx'};
assert.equal(validateManifest(workbook).ok,true);
assert.equal(validateManifest({...workbook,original_filename:'official-template.xlsm'}).ok,true);
assert.ok(validateManifest({...valid,redaction:[]}).errors.includes('redaction_object_required'));
assert.ok(validateManifest({...valid,notes:{secret:'x'}}).errors.includes('notes_must_be_text'));
console.log('GST fixture provenance manifest tests passed.');
