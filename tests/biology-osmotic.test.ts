import test from 'node:test';
import assert from 'node:assert/strict';
import { EnergyLedger, DEFAULT_POOLS, POOL } from '../src/biology/ledger.ts';
import { Metabolism } from '../src/biology/metabolism.ts';
import { OsmoticCori, OSM, OS, OSM_REACTIONS, OSM_FORMULAS, OSM_CHARGES, OSM_ELEMENTS } from '../src/biology/osmotic.ts';
import { createOsmoticFixture } from '../src/assays/osmotic.ts';

const bytes=(c:OsmoticCori)=>[...c.ledger.pools,...c.ledger.compensation,...c.ledger.state,...c.state];
function clone(c:OsmoticCori):OsmoticCori {
  const ledger=new EnergyLedger(c.ledger.pools.slice(),c.ledger.compensation.slice(),c.ledger.state.slice());
  return new OsmoticCori(ledger,c.state.slice());
}
test('actual reaction matrix conserves all ten element/moiety rows and charge in each compartment',()=>{
  for(const reaction of OSM_REACTIONS){
    for(let element=0;element<OSM_ELEMENTS.length;element++){
      let total=0;for(let i=0;i<24;i++)total+=reaction.coefficients[i]*OSM_FORMULAS[i%12][element];
      assert.equal(total,0,`${reaction.id}: ${OSM_ELEMENTS[element]}`);
    }
    for(const offset of [0,12]){let charge=0;for(let i=0;i<12;i++)charge+=reaction.coefficients[offset+i]*OSM_CHARGES[i];assert.equal(charge,0,reaction.id);}
  }
  assert.ok(Math.abs(OSM_REACTIONS[4].enthalpyChange+0.02)<1e-14);
  assert.ok(Math.abs(OSM_REACTIONS[5].enthalpyChange+0.14)<1e-14);
  // One glycolytic turn plus one Cori turn returns carbohydrate but consumes4 ATP.
  for(let slot=0;slot<12;slot++){
    const net=OSM_REACTIONS[4].coefficients[slot]+OSM_REACTIONS[5].coefficients[12+slot];
    if(slot===OS.GLUCOSE||slot===OS.LACTATE)assert.equal(net,0);
    if(slot===OS.ATP)assert.equal(net,-4);
  }
});

test('setup debits parent exactly once, defines initially matched osmolarity and rejects unfunded/repeated setup atomically',()=>{
  const {component,ledger}=createOsmoticFixture();
  assert.ok(Math.abs(component.osmoticError)<1e-12);
  assert.equal(component.volumeMl,1);assert.equal(component.pH,7.4);
  assert.ok(Math.abs(ledger.total()+component.componentEnergy()-1)<1e-12);
  assert.ok(Math.abs(component.state[OSM.INIT_SUBSTRATE_KJ]-0.055)<1e-14);
  const before=bytes(component);assert.throws(()=>component.initialize(),/reinitialization/);assert.deepEqual(bytes(component),before);
  const values=[...DEFAULT_POOLS];values[POOL.STORES]=0;
  const poor=new EnergyLedger(new Float64Array(11),new Float64Array(11),new Float64Array(8));poor.initialize(values);
  const unfunded=new OsmoticCori(poor,new Float64Array(128)),untouched=bytes(unfunded);
  assert.throws(()=>unfunded.initialize(),/Insufficient/);assert.deepEqual(bytes(unfunded),untouched);
});

test('invalid inputs and an injected mid-transaction ledger failure preserve both authoritative states',()=>{
  const {component}=createOsmoticFixture(),before=bytes(component);
  assert.throws(()=>component.step(0,0,1),/bounded/);
  assert.throws(()=>component.step(2,0,1),/bounded/);
  assert.throws(()=>component.step(.05,Number.NaN,1),/bounded/);
  assert.deepEqual(bytes(component),before);
  const internal=component as unknown as {draftLedger:EnergyLedger};
  const original=internal.draftLedger.input;
  internal.draftLedger.input=()=>{throw new Error('injected return failure');};
  assert.throws(()=>component.step(.05,.4,.5),/injected/);
  assert.deepEqual(bytes(component),before);
  internal.draftLedger.input=original;
  const restored=clone(component);component.step(.05,.4,.5);restored.step(.05,.4,.5);
  assert.deepEqual(bytes(component),bytes(restored),'dirty scratch must not affect a later retry');
});

test('commit validation failure occurs before either authoritative state is written',()=>{
  const {component}=createOsmoticFixture(),before=bytes(component);
  const internal=component as unknown as {validate:(s:Float64Array,l:EnergyLedger)=>void};
  const original=internal.validate;
  internal.validate=function(s,l){original.call(component,s,l);if(s!==component.state)throw new Error('injected commit validation failure');};
  assert.throws(()=>component.step(.05,.4,.5),/commit validation/);
  assert.deepEqual(bytes(component),before);
  internal.validate=original;component.step(.05,.4,.5);component.assertValid();
});

test('10k varying-demand steps conserve elements, compartment charges and parent-plus-escrow energy',()=>{
  const {component}=createOsmoticFixture();
  for(let i=0;i<10_000;i++)component.step(.02,i%500<25?.4:0,i%500<25?.5:1);
  component.assertValid();assert.ok(component.elementResidual()<1e-12);
  assert.ok(component.componentEnergyResidual()<1e-12);assert.ok(component.jointEnergyResidual()<1e-12);
  for(let compartment=0;compartment<2;compartment++)for(let species=0;species<12;species++)assert.ok(component.value(compartment as 0|1,species)>=0);
});

test('copied parent and component views resume bit-identically without hidden solver history',()=>{
  const {component}=createOsmoticFixture();for(let i=0;i<100;i++)component.step(.05,.4,.5);
  const resumed=clone(component);resumed.assertValid();
  for(let i=0;i<250;i++){component.step(.05,i<50?.8:0,i<50?.2:1);resumed.step(.05,i<50?.8:0,i<50?.2:1);}
  assert.deepEqual(bytes(component),bytes(resumed));
});

test('pump lesion causes swelling while sham is identical and finite donors cannot create ATP',()=>{
  const intact=createOsmoticFixture().component,lesion=clone(intact),sham=clone(intact);
  lesion.setLesion('pump',true);sham.setLesion('pump',false);
  for(let i=0;i<2000;i++){intact.step(.05,0,1);lesion.step(.05,0,1);sham.step(.05,0,1);}
  assert.deepEqual(bytes(intact),bytes(sham));assert.ok(lesion.volumeMl>intact.volumeMl+0.05);
  const dry=createOsmoticFixture().component;
  dry.ledger.output(POOL.ATP,dry.ledger.value(POOL.ATP));
  const imported=dry.state[OSM.IMPORTS]+dry.state[OSM.IMPORT_CORRECTION];
  for(let i=0;i<2000;i++)dry.step(.05,1,0);
  assert.equal(dry.ledger.value(POOL.ATP),0);
  assert.equal(dry.state[OSM.IMPORTS]+dry.state[OSM.IMPORT_CORRECTION],imported);
  dry.assertValid();assert.ok(dry.jointEnergyResidual()<1e-12);
});

test('pH modulates force independently of lactate amount under an element/charge-conserving acid perturbation',()=>{
  const normal=createOsmoticFixture().component,acid=clone(normal),s=acid.state,d=0.004;
  // Move a buffered proton bath->cell and Na cell->bath: both compartments retain charge.
  s[OS.B]-=d;s[OS.BH]+=d;s[OS.NA]-=d;
  s[12+OS.BH]-=d;s[12+OS.B]+=d;s[12+OS.NA]+=d;
  s[OSM.MIN_PH]=acid.pH;acid.assertValid();
  assert.equal(acid.value(0,OS.LACTATE),normal.value(0,OS.LACTATE));
  assert.ok(acid.pH<normal.pH);
  acid.step(.01,.4,1);normal.step(.01,.4,1);
  assert.ok(acid.forceFraction<normal.forceFraction);
});

test('Cori intervention separates costly glucose recycling from redistribution of lactate',()=>{
  const intact=createOsmoticFixture().component,lesion=clone(intact);lesion.setLesion('cori',true);
  for(let i=0;i<200;i++){intact.step(.05,.4,.5);lesion.step(.05,.4,.5);}
  const glucoseBefore=intact.value(0,OS.GLUCOSE)+intact.value(1,OS.GLUCOSE);
  const lesionGlucose=lesion.value(0,OS.GLUCOSE)+lesion.value(1,OS.GLUCOSE);
  const lesionLactate=lesion.value(0,OS.LACTATE)+lesion.value(1,OS.LACTATE);
  for(let i=0;i<3600;i++){intact.step(.05,0,1);lesion.step(.05,0,1);}
  assert.ok(intact.value(0,OS.GLUCOSE)+intact.value(1,OS.GLUCOSE)>glucoseBefore);
  assert.equal(lesion.value(0,OS.GLUCOSE)+lesion.value(1,OS.GLUCOSE),lesionGlucose);
  assert.ok(Math.abs(lesion.value(0,OS.LACTATE)+lesion.value(1,OS.LACTATE)-lesionLactate)<1e-12);
  assert.ok(intact.value(0,OS.LACTATE)+intact.value(1,OS.LACTATE)<lesionLactate);
  assert.ok(intact.state[OSM.IMPORTS]>lesion.state[OSM.IMPORTS]);
  assert.equal(lesion.state[OSM.CORI_TURNS],0);assert.ok(intact.state[OSM.CORI_TURNS]>0);
  intact.assertValid();lesion.assertValid();
});

test('pump-loss lysis is irreversible and does not debit parent energy after component termination',()=>{
  const c=createOsmoticFixture().component;c.setLesion('pump',true);
  for(let i=0;i<1800;i++)c.step(.5,0,1);
  assert.equal(c.lysed,true);const time=c.state[OSM.LYSIS_TIME],species=c.state.slice(0,48);
  const parent=[...c.ledger.pools,...c.ledger.compensation,...c.ledger.state];
  c.setLesion('pump',false);c.step(1,1,1);
  assert.equal(c.lysed,true);assert.equal(c.state[OSM.LYSIS_TIME],time);assert.equal(c.forceFraction,0);
  assert.deepEqual(c.state.slice(0,48),species);assert.deepEqual([...c.ledger.pools,...c.ledger.compensation,...c.ledger.state],parent);
});

test('component burden couples to actual metabolism through the ledger without owning parent death',()=>{
  const ledger=new EnergyLedger(new Float64Array(11),new Float64Array(11),new Float64Array(8));ledger.initialize(DEFAULT_POOLS);
  const metabolism=new Metabolism(ledger,new Float64Array(64));metabolism.initialize();
  const component=new OsmoticCori(ledger,new Float64Array(128));component.initialize();
  for(let i=0;i<500;i++){metabolism.step(.01,true);component.step(.01,.4,.5);}
  metabolism.assertValid();component.assertValid();assert.equal(metabolism.alive,true);
  assert.ok(component.state[OSM.IMPORTS]>component.state[OSM.INIT_SUBSTRATE_KJ]+component.state[OSM.INIT_ATP_KJ]);
  assert.ok(component.jointEnergyResidual()<1e-12);
});

test('malformed conserved state and negative boundary counters are rejected without repair',()=>{
  const c=createOsmoticFixture().component;c.state[OS.NA]+=1e-6;
  const before=bytes(c);assert.throws(()=>c.step(.05,0,1),/charge|conserved/);assert.deepEqual(bytes(c),before);
  const negative=createOsmoticFixture().component;negative.state[OSM.EXPORTS]=-1;
  assert.throws(()=>negative.assertValid(),/Negative/);
});
