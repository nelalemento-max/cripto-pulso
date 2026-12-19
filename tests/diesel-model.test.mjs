import test from 'node:test';
import assert from 'node:assert/strict';
import {parseEia,parseBcb,parseFred,inputsAt,makeForecast,evaluate,addDays,MODEL_VERSION} from '../lib/diesel-model.ts';
const eia=Array.from({length:20},(_,i)=>({day:addDays('2026-11-30',i),value:.9-i*.002}));
const bcb=eia.map(p=>({...p,value:12}));
test('EIA retains missing days and converts US gallons without shifting columns',()=>{
 const p=parseEia("<tr><td>2026 Dec-28 to Jan-1</td><td>3.785411784</td><td></td><td>7.570823568</td><td>NA</td><td>3.785411784</td></tr>");
 assert.deepEqual(p,[{day:'2026-12-28',value:1},{day:'2026-12-30',value:2},{day:'2027-01-01',value:1}]);
});
test('BCB decimal comma and invalid data',()=>{assert.deepEqual(parseBcb('<tr><td>viernes 18 de diciembre de 2026</td><td>11,75</td></tr>'),[{day:'2026-12-18',value:11.75}]);assert.deepEqual(parseBcb('<tr><td>not a date</td><td>11,75</td></tr>'),[]);});
test('future observations cannot leak into current input means',()=>{
 const base=inputsAt(eia,bcb,'2026-12-19');
 const extra={day:'2026-12-20',value:99};
 assert.deepEqual(inputsAt([...eia,extra],[...bcb,extra],'2026-12-19'),base);
 assert.equal(inputsAt(eia,bcb,'2027-01-20'),null);
});
test('forecasts only target future dates; fresh unchanged inputs give unchanged estimates',()=>{
 const today='2026-12-19',r=makeForecast(eia,bcb,today,17.67,[],[]);
 assert.equal(r.points.length,7);assert.ok(r.points.every(p=>p.day>today&&p.low<=p.value&&p.high>=p.value));
 const flat=eia.map(p=>({...p,value:1}));
 const f=makeForecast(flat,bcb,today,17.67,[],[]);
 assert.ok(f.points.every(p=>p.value===17.67&&p.adjustment===0));
 assert.deepEqual(makeForecast(eia,bcb,today,17.67,[],[]).points,r.points);
});
test('hourly forecasts count once per day and never score a day still open',()=>{
 const make=(hour)=>({issued_day:'2026-12-17',issued_at:`2026-12-17T${hour}:00:00Z`,issued_hour:`2026-12-17T${hour}:00:00Z`,model_version:MODEL_VERSION,official_base:17,inputs:{},points:[{horizon:1,day:'2026-12-18',value:16,raw:16},{horizon:2,day:'2026-12-19',value:15,raw:15}]});
 const obs=[{observed_day:'2026-12-18',price_bob:17.67},{observed_day:'2026-12-19',price_bob:17.67}];
 const scores=evaluate([make('12'),make('10')],obs,'2026-12-19',1);
 assert.equal(scores.length,1);assert.equal(scores[0].issuedAt,'2026-12-17T10:00:00Z');assert.equal(scores[0].error,1.67);
 assert.equal(evaluate([make('10')],obs,'2026-12-19',2).length,0);
 assert.equal(evaluate([{...make('10'),model_version:'old'}],obs,'2026-12-19',1).length,0);
});

test('FRED fallback parses only the identified EIA recent-observations table',()=>{assert.deepEqual(parseFred('<table id="recent-obs"><tr><td>2026-12-15:&nbsp;</td><td>3.785411784</td></tr></table>'),[{day:'2026-12-15',value:1}]);assert.deepEqual(parseFred('<table><tr><td>2026-12-15:</td><td>99</td></tr></table>'),[]);});
