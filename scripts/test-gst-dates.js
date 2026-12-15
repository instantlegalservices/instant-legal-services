const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync('assets/ils-gst-dates.js','utf8'), sandbox, { timeout: 2000 });
const dates = sandbox.window.ILS_GST_DATES;
assert.ok(dates, 'GST date helper should register');

assert.equal(dates.getPlanningDueDate({returnType:'gstr1',pattern:'monthly',periodEndMonth:9,periodEndYear:2026}),'2026-10-11');
assert.equal(dates.getPlanningDueDate({returnType:'gstr1',pattern:'quarterly',periodEndMonth:9,periodEndYear:2026}),'2026-10-13');
assert.equal(dates.getPlanningDueDate({returnType:'gstr3b',pattern:'monthly',periodEndMonth:9,periodEndYear:2026}),'2026-10-20');
assert.equal(dates.getPlanningDueDate({returnType:'gstr3b',pattern:'quarterly',periodEndMonth:9,periodEndYear:2026,state:'Uttar Pradesh'}),'2026-10-24');
assert.equal(dates.getPlanningDueDate({returnType:'gstr3b',pattern:'quarterly',periodEndMonth:9,periodEndYear:2026,state:'Maharashtra'}),'2026-10-22');
assert.throws(()=>dates.getPlanningDueDate({returnType:'gstr1',pattern:'quarterly',periodEndMonth:8,periodEndYear:2026}),/quarter-end tax period/);
assert.throws(()=>dates.getPlanningDueDate({returnType:'gstr3b',pattern:'quarterly',periodEndMonth:11,periodEndYear:2026,state:'Uttar Pradesh'}),/quarter-end tax period/);
assert.equal(dates.getPlanningDueDate({returnType:'gstr1',pattern:'monthly',periodEndMonth:12,periodEndYear:2026}),'2027-01-11');
assert.equal(dates.getPlanningDueDate({returnType:'gstr3b',pattern:'quarterly',periodEndMonth:12,periodEndYear:2026,state:'Dadra and Nagar Haveli and Daman and Diu'}),'2027-01-22');
assert.equal(dates.addCalendarDays('2026-03-31',30),'2026-04-30');
assert.equal(dates.addCalendarDays('2026-12-31',30),'2027-01-30');
assert.throws(()=>dates.getPlanningDueDate({returnType:'gstr3b',pattern:'quarterly',periodEndMonth:9,periodEndYear:2026}),/Select the State\/UT/);
assert.throws(()=>dates.getPlanningDueDate({returnType:'gstr3b',pattern:'quarterly',periodEndMonth:9,periodEndYear:2026,state:'Invalid State'}),/valid Indian State\/UT/);
assert.throws(()=>dates.addCalendarDays('2026-02-30',30),/valid calendar date/);
assert.throws(()=>dates.addCalendarDays('2026-02-28',-1),/non-negative whole-day/);

console.log('PASS: monthly/QRMP GSTR-1 and GSTR-3B dates, state-wise 22nd/24th groups, year rollover and timezone-independent calendar arithmetic.');
