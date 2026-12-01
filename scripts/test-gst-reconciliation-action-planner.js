'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const api=require('../assets/ils-gst-reconciliation-action-planner.js');
const provenance={fixture_id:'synthetic-fixture-04',sha256:'a'.repeat(64),tool_version:'synthetic-v4',return_period:'2026-10'};
const analysis={ok:true,status:'exception_analysis_complete',provenance,rows:[
 {row_number:2,exception_code:'code_a',priority:'urgent'},
 {row_number:3,exception_code:'code_b',priority:'review'},
 {row_number:4,exception_code:'code_unknown',priority:'routine'}
],manual_review_queue:[{row_number:4,exception_code:'code_unknown'}]};
const catalog=[{exception_code:'code_a',action_id:'ACT-A',title:'Review high priority exception',description:'Check the supporting records and document the outcome.',owner_role:'tax_professional',checklist:['Verify source record','Compare supporting evidence']},
 {exception_code:'code_b',action_id:'ACT-B',title:'Review exception',description:'Review evidence and record a conclusion.',owner_role:'accountant',checklist:['Inspect evidence']}];
function run(overrides={}){return api.plan({exception_analysis:analysis,action_catalog:catalog,due_dates:{code_a:'2026-12-05',code_b:'2026-12-07'},...overrides});}
test('creates evidence-bound tasks and leaves unknown exceptions unplanned',()=>{const r=run();assert.equal(r.ok,true);assert.equal(r.summary.planned_task_count,2);assert.equal(r.summary.unplanned_exception_count,1);assert.equal(r.tasks[0].assigned_to,null);assert.equal(r.tasks[0].status,'open');assert.equal(r.execution.records_persisted,false);});
test('requires verified upstream exception analysis',()=>{assert.equal(run({exception_analysis:{...analysis,status:'synthetic_only'}}).error,'verified_exception_analysis_required');});
test('requires explicit due dates for every catalogued exception',()=>{assert.equal(run({due_dates:{code_a:'2026-12-05'}}).error,'valid_due_date_required_for_catalogued_exception');assert.equal(run({due_dates:{code_a:'2026-02-30',code_b:'2026-12-07'}}).error,'valid_due_date_required_for_catalogued_exception');});
test('rejects malformed or duplicate action templates',()=>{assert.equal(run({action_catalog:[{...catalog[0],owner_role:'unknown'}]}).error,'action_catalog_entry_invalid');assert.equal(run({action_catalog:[catalog[0],catalog[0]]}).error,'duplicate_action_catalog_code');});
test('does not auto-assign or create side effects',()=>{const r=run();assert.equal(r.execution.auto_assigned,false);assert.equal(r.execution.notifications_sent,false);assert.equal(r.execution.external_actions_performed,false);});
test('requires complete checklist and evidence before resolving task',()=>{const task=run().tasks[0];assert.equal(api.updateTask(task,{status:'resolved',resolution:{evidence_reference:'evidence#1',evidence_sha256:'b'.repeat(64),reviewed_by:'reviewer'}}).error,'checklist_must_be_complete_before_resolution');const done=task.checklist.map(x=>({...x,completed:true}));const r=api.updateTask(task,{checklist:done,status:'resolved',resolution:{evidence_reference:'evidence#1',evidence_sha256:'b'.repeat(64),reviewed_by:'reviewer'}});assert.equal(r.ok,true);assert.equal(r.task.resolution.status,'verified_by_reviewer');assert.equal(r.persisted,false);});
test('rejects unsupported task states, malformed checklist and missing resolution evidence',()=>{const task=run().tasks[0];assert.equal(api.updateTask(task,{status:'deleted'}).error,'invalid_task_status');assert.equal(api.updateTask(task,{checklist:[]}).error,'checklist_shape_mismatch');const done=task.checklist.map(x=>({...x,completed:true}));assert.equal(api.updateTask(task,{checklist:done,status:'resolved',resolution:{}}).error,'resolution_evidence_required');});
test('rejects duplicate exception row tasks and malformed source rows',()=>{assert.equal(run({exception_analysis:{...analysis,rows:[analysis.rows[0],analysis.rows[0]]}}).error,'duplicate_exception_task');assert.equal(run({exception_analysis:{...analysis,rows:[{row_number:1,exception_code:'bad',priority:'urgent'}]}}).error,'exception_analysis_row_invalid');});
console.log('GST reconciliation action planner tests passed.');
