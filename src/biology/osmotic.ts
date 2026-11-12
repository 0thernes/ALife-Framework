import { EnergyLedger, POOL } from './ledger.ts';
import { expDet, logDet } from '../core/math.ts';

export const OSMOTIC_VERSION = 1;
export const OSMOTIC_SLOTS = 128;
export const OSM_SPECIES = Object.freeze(['Na', 'K', 'Cl', 'X', 'water', 'glucose', 'lactate', 'ATP', 'ADP', 'Pi', 'B', 'BH'] as const);
export const OS = Object.freeze({ NA: 0, K: 1, CL: 2, X: 3, WATER: 4, GLUCOSE: 5, LACTATE: 6, ATP: 7, ADP: 8, PI: 9, B: 10, BH: 11 });
export const OSM = Object.freeze({
  INITIALIZED: 48, TIME: 49, LYSED: 50, LESIONS: 51, INITIAL_VOLUME: 52, INITIAL_OSM: 53,
  PEAK_VOLUME: 54, MIN_PH: 55, FORCE: 56, CONTRACTILE_COST: 57, PUMP_EXTENT: 58,
  GLYCOLYSIS_EXTENT: 59, CORI_EXTENT: 60, LACTATE_EXPORT: 61,
  IMPORTS: 62, IMPORT_CORRECTION: 63, EXPORTS: 64, EXPORT_CORRECTION: 65,
  JOINT_INITIAL: 66, PARENT_IMPORT_START: 67, PARENT_EXPORT_START: 68,
  ELEMENT_BASE: 69, MAX_OSM_ERROR: 79, LYSIS_TIME: 80, NA_PERMEABILITY: 81, K_PERMEABILITY: 82,
  VERSION: 83, STEPS: 84, INIT_SUBSTRATE_KJ: 85, INIT_ATP_KJ: 86,
  BUFFER_CELL: 87, BUFFER_BATH: 88, PUMP_TURNS: 89, GLYCOLYSIS_TURNS: 90, CORI_TURNS: 91,
});
export const OSMOTIC_PARAMETERS = Object.freeze({
  waterMmolPerMl: 55.5, pKa: 7, initialPH: 7.4, rtKjPerMmol: 0.0025,
  glucoseKjPerMmol: 1, lactateKjPerMmol: 0.45, atpKjPerMmol: 0.04,
  cellVolumeMl: 1, bathVolumeMl: 10, cellBufferMmol: 0.055, bathBufferMmol: 0.25,
  pumpBaselineMmolPerSecond: 0.0001, pumpMaximum: 0.0004, naHalfMmolPerMl: 0.015, kHalfMmolPerMl: 0.005,
  waterPermeability: 20, chargeMaximum: 0.0005, glycolysisMaximum: 0.0005,
  contractileMaximum: 0.001, coriMaximum: 0.00004, glucoseTransport: 0.02, lactateTransport: 0.08,
  lysisVolumeRatio: 1.5, maximumSubstep: 0.05, maximumDt: 1, minimumExtent: 1e-18,
});
const P = OSMOTIC_PARAMETERS;
export const OSM_ELEMENTS = Object.freeze(['C', 'H', 'O', 'N', 'P', 'Na', 'K', 'Cl', 'buffer', 'fixedAnion'] as const);
/** ATP4-, ADP3-, HPO4--, lactate-, B-/BH; X is a retained abstract monovalent anion. */
export const OSM_FORMULAS: readonly (readonly number[])[] = Object.freeze([
  [0,0,0,0,0,1,0,0,0,0], [0,0,0,0,0,0,1,0,0,0], [0,0,0,0,0,0,0,1,0,0], [0,0,0,0,0,0,0,0,0,1],
  [0,2,1,0,0,0,0,0,0,0], [6,12,6,0,0,0,0,0,0,0], [3,5,3,0,0,0,0,0,0,0],
  [10,12,13,5,3,0,0,0,0,0], [10,12,10,5,2,0,0,0,0,0], [0,1,4,0,1,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,1,0], [0,1,0,0,0,0,0,0,1,0],
].map(row => Object.freeze(row)));
export const OSM_CHARGES = Object.freeze([1,1,-1,-1,0,0,-1,-4,-3,-2,-1,0]);
const ENTHALPIES = Object.freeze([0,0,0,0,0,P.glucoseKjPerMmol,P.lactateKjPerMmol,P.atpKjPerMmol,0,0,0,0]);
export interface OsmoticReaction { readonly id: string; readonly coefficients: readonly number[]; readonly enthalpyChange: number }
function reaction(id: string, terms: readonly (readonly [number, number])[]): OsmoticReaction {
  const coefficients = Array<number>(24).fill(0);
  for (const [slot, value] of terms) coefficients[slot] += value;
  let enthalpyChange = 0;
  for (let i = 0; i < 24; i++) enthalpyChange += coefficients[i] * ENTHALPIES[i % 12];
  return Object.freeze({ id, coefficients: Object.freeze(coefficients), enthalpyChange });
}
function hydrolysis(offset: number): readonly (readonly [number, number])[] {
  return [[offset+OS.ATP,-1],[offset+OS.B,-1],[offset+OS.WATER,-1],[offset+OS.ADP,1],[offset+OS.PI,1],[offset+OS.BH,1]];
}
export const OSM_REACTIONS: readonly OsmoticReaction[] = Object.freeze([
  reaction('charge-cell', hydrolysis(0).map(([slot, coefficient]) => [slot, -coefficient] as const)),
  reaction('charge-bath', hydrolysis(12).map(([slot, coefficient]) => [slot, -coefficient] as const)),
  reaction('contractile-hydrolysis', hydrolysis(0)),
  reaction('pump-with-fast-chloride', [...hydrolysis(0), [OS.NA,-3],[12+OS.NA,3],[12+OS.K,-2],[OS.K,2],[OS.CL,-1],[12+OS.CL,1]]),
  reaction('glycolysis', [[OS.GLUCOSE,-1],[OS.ADP,-2],[OS.PI,-2],[OS.LACTATE,2],[OS.ATP,2],[OS.WATER,2]]),
  reaction('cori-equivalent', [[12+OS.LACTATE,-2],[12+OS.ATP,-6],[12+OS.WATER,-6],[12+OS.B,-4],
    [12+OS.GLUCOSE,1],[12+OS.ADP,6],[12+OS.PI,6],[12+OS.BH,4]]),
  reaction('lactate-proton-export', [[OS.LACTATE,-1],[OS.BH,-1],[12+OS.B,-1],[12+OS.LACTATE,1],[OS.B,1],[12+OS.BH,1]]),
  reaction('glucose-influx', [[12+OS.GLUCOSE,-1],[OS.GLUCOSE,1]]),
  reaction('sodium-chloride-influx', [[12+OS.NA,-1],[12+OS.CL,-1],[OS.NA,1],[OS.CL,1]]),
  reaction('potassium-chloride-influx', [[12+OS.K,-1],[12+OS.CL,-1],[OS.K,1],[OS.CL,1]]),
  reaction('water-influx', [[12+OS.WATER,-1],[OS.WATER,1]]),
]);

function amount(s: Float64Array, slot: number): number { return s[slot] + s[slot + 24]; }
function add(s: Float64Array, slot: number, delta: number): void {
  const old = s[slot], next = old + delta;
  s[slot + 24] += Math.abs(old) >= Math.abs(delta) ? (old-next)+delta : (delta-next)+old;
  s[slot] = next;
}
function counter(s: Float64Array, slot: number, delta: number): void {
  const old = s[slot], next = old + delta;
  s[slot + 1] += Math.abs(old) >= Math.abs(delta) ? (old-next)+delta : (delta-next)+old;
  s[slot] = next;
}
function volume(s: Float64Array, offset: number): number { return amount(s, offset + OS.WATER) / P.waterMmolPerMl; }
function osmoles(s: Float64Array, offset: number): number {
  let value = 0;
  for (let i = 0; i < 12; i++) if (i !== OS.WATER) value += amount(s, offset + i);
  return value;
}
function acidity(s: Float64Array, offset: number): number {
  return P.pKa + (logDet(Math.max(1e-30, amount(s, offset+OS.B))) - logDet(Math.max(1e-30, amount(s, offset+OS.BH)))) / Math.LN10;
}
function osmoticError(s: Float64Array): number {
  const outside = osmoles(s,12) / volume(s,12);
  return (osmoles(s,0) / volume(s,0) - outside) / outside;
}
function energy(s: Float64Array): number {
  let sum = 0, correction = 0;
  for (let i = 0; i < 24; i++) {
    const term = amount(s,i) * ENTHALPIES[i%12], next = sum+term;
    correction += Math.abs(sum) >= Math.abs(term) ? (sum-next)+term : (term-next)+sum;
    sum = next;
  }
  return sum + correction;
}
function element(s: Float64Array, index: number): number {
  let sum = 0, correction = 0;
  for (let i = 0; i < 24; i++) {
    const term = amount(s,i)*OSM_FORMULAS[i%12][index], next = sum+term;
    correction += Math.abs(sum) >= Math.abs(term) ? (sum-next)+term : (term-next)+sum;
    sum = next;
  }
  return sum + correction;
}
function charge(s: Float64Array, offset: number): number {
  let value = 0;
  for (let i = 0; i < 12; i++) value += amount(s,offset+i)*OSM_CHARGES[i];
  return value;
}
function componentResidual(s: Float64Array): number {
  const incoming = s[OSM.IMPORTS]+s[OSM.IMPORT_CORRECTION], outgoing=s[OSM.EXPORTS]+s[OSM.EXPORT_CORRECTION];
  return Math.abs(energy(s)+outgoing-incoming)/Math.max(incoming,1e-30);
}
function jointResidual(s: Float64Array, ledger: EnergyLedger): number {
  const externalIn = ledger.state[1]+ledger.state[2]-s[OSM.PARENT_IMPORT_START]-s[OSM.EXPORTS]-s[OSM.EXPORT_CORRECTION];
  const externalOut = ledger.state[3]+ledger.state[4]-s[OSM.PARENT_EXPORT_START]-s[OSM.IMPORTS]-s[OSM.IMPORT_CORRECTION];
  const expected = s[OSM.JOINT_INITIAL]+externalIn;
  return Math.abs(ledger.total()+energy(s)+externalOut-expected)/Math.max(expected,1e-30);
}

/** Transactional, finite-component model. Scratch views are non-authoritative;
 * every future-affecting value is in state. No parent alive flag is modified. */
export class OsmoticCori {
  readonly ledger: EnergyLedger;
  readonly state: Float64Array;
  private readonly draft: Float64Array;
  private readonly draftLedger: EnergyLedger;

  constructor(ledger: EnergyLedger, state: Float64Array) {
    if (state.length !== OSMOTIC_SLOTS) throw new Error('Osmotic component requires 128 slots');
    for (const view of [state,ledger.pools,ledger.compensation,ledger.state]) if (!(view.buffer instanceof ArrayBuffer)) throw new Error('Transactional component requires non-shared views');
    for (const view of [ledger.pools,ledger.compensation,ledger.state]) {
      if (state.buffer === view.buffer && state.byteOffset < view.byteOffset+view.byteLength && view.byteOffset < state.byteOffset+state.byteLength) throw new Error('Component state overlaps parent ledger');
    }
    this.ledger=ledger; this.state=state; this.draft=new Float64Array(OSMOTIC_SLOTS);
    this.draftLedger=new EnergyLedger(new Float64Array(11),new Float64Array(11),new Float64Array(8));
  }
  private prepare(): void {
    this.draft.set(this.state); this.draftLedger.pools.set(this.ledger.pools);
    this.draftLedger.compensation.set(this.ledger.compensation); this.draftLedger.state.set(this.ledger.state);
  }
  private commit(): void {
    this.validate(this.draft,this.draftLedger);
    // Preflight validated lengths/non-shared buffers. No callbacks or allocations intervene.
    this.ledger.pools.set(this.draftLedger.pools); this.ledger.compensation.set(this.draftLedger.compensation);
    this.ledger.state.set(this.draftLedger.state); this.state.set(this.draft);
  }
  initialize(): void {
    this.ledger.assertValid();
    for (let i=0;i<this.state.length;i++) if (this.state[i]!==0) throw new Error('Initialization requires a pristine component; reinitialization is forbidden');
    this.prepare(); const s=this.draft;
    s[OS.WATER]=P.cellVolumeMl*P.waterMmolPerMl; s[12+OS.WATER]=P.bathVolumeMl*P.waterMmolPerMl;
    s[OS.NA]=0.015; s[OS.K]=0.12; s[OS.X]=0.04; s[12+OS.K]=0.05;
    s[OS.GLUCOSE]=0.005; s[12+OS.GLUCOSE]=0.05;
    s[OS.ATP]=0.001; s[OS.ADP]=0.002; s[OS.PI]=0.004;
    s[12+OS.ATP]=0.002; s[12+OS.ADP]=0.004; s[12+OS.PI]=0.008;
    const ratio=expDet((P.initialPH-P.pKa)*Math.LN10);
    s[OS.BH]=P.cellBufferMmol/(1+ratio); s[OS.B]=P.cellBufferMmol-s[OS.BH];
    s[12+OS.BH]=P.bathBufferMmol/(1+ratio); s[12+OS.B]=P.bathBufferMmol-s[12+OS.BH];
    s[OS.CL]=charge(s,0);
    const target=osmoles(s,0)/volume(s,0);
    const otherBath=osmoles(s,12)-s[12+OS.K], negativeOther=s[12+OS.K]-charge(s,12);
    const bathCations=(target*volume(s,12)-otherBath+negativeOther)/2;
    s[12+OS.NA]=bathCations-s[12+OS.K]; s[12+OS.CL]=charge(s,12);
    s[OSM.INITIALIZED]=1; s[OSM.VERSION]=OSMOTIC_VERSION; s[OSM.INITIAL_VOLUME]=volume(s,0);
    s[OSM.INITIAL_OSM]=target; s[OSM.PEAK_VOLUME]=volume(s,0); s[OSM.MIN_PH]=acidity(s,0); s[OSM.LYSIS_TIME]=-1;
    s[OSM.BUFFER_CELL]=P.cellBufferMmol; s[OSM.BUFFER_BATH]=P.bathBufferMmol;
    const vi=volume(s,0),vo=volume(s,12);
    s[OSM.NA_PERMEABILITY]=3*P.pumpBaselineMmolPerSecond/(amount(s,12+OS.NA)*amount(s,12+OS.CL)/(vo*vo)-amount(s,OS.NA)*amount(s,OS.CL)/(vi*vi));
    s[OSM.K_PERMEABILITY]=2*P.pumpBaselineMmolPerSecond/(amount(s,OS.K)*amount(s,OS.CL)/(vi*vi)-amount(s,12+OS.K)*amount(s,12+OS.CL)/(vo*vo));
    for(let i=0;i<OSM_ELEMENTS.length;i++) s[OSM.ELEMENT_BASE+i]=element(s,i);
    s[OSM.JOINT_INITIAL]=this.draftLedger.total();
    s[OSM.PARENT_IMPORT_START]=this.draftLedger.state[1]+this.draftLedger.state[2];
    s[OSM.PARENT_EXPORT_START]=this.draftLedger.state[3]+this.draftLedger.state[4];
    const substrate=(s[OS.GLUCOSE]+s[12+OS.GLUCOSE])*P.glucoseKjPerMmol;
    const nucleotide=(s[OS.ATP]+s[12+OS.ATP])*P.atpKjPerMmol;
    if(this.draftLedger.value(POOL.STORES)<substrate || this.draftLedger.value(POOL.ATP)<nucleotide) throw new Error('Insufficient parent energy for declared initial component');
    s[OSM.INIT_SUBSTRATE_KJ]=this.draftLedger.output(POOL.STORES,substrate);
    s[OSM.INIT_ATP_KJ]=this.draftLedger.output(POOL.ATP,nucleotide);
    counter(s,OSM.IMPORTS,s[OSM.INIT_SUBSTRATE_KJ]); counter(s,OSM.IMPORTS,s[OSM.INIT_ATP_KJ]);
    this.commit();
  }

  private extent(index:number, requested:number, direction=1):number {
    const s=this.draft,r=OSM_REACTIONS[index]; let extent=Math.max(0,requested);
    for(let i=0;i<24;i++) if(r.coefficients[i]*direction<0) extent=Math.min(extent,amount(s,i)/(-r.coefficients[i]*direction));
    const cost=r.enthalpyChange*direction;
    if(cost>0) extent=Math.min(extent,this.draftLedger.value(POOL.ATP)/cost);
    extent*=1-4*Number.EPSILON;
    if(extent<P.minimumExtent) return 0;
    if(cost>0) { const paid=this.draftLedger.output(POOL.ATP,cost*extent); counter(s,OSM.IMPORTS,paid); }
    for(let i=0;i<24;i++) if(r.coefficients[i]!==0) add(s,i,r.coefficients[i]*direction*extent);
    if(cost<0) { const released=-cost*extent; this.draftLedger.input(POOL.HEAT,released); counter(s,OSM.EXPORTS,released); }
    return extent;
  }
  private saltLeak(species:number,reactionIndex:number,permeability:number,dt:number):void {
    const s=this.draft,ni=amount(s,species),ci=amount(s,OS.CL),no=amount(s,12+species),co=amount(s,12+OS.CL);
    const vi=volume(s,0),vo=volume(s,12); let low=-Math.min(ni,ci),high=Math.min(no,co);
    for(let i=0;i<40;i++) {
      const e=(low+high)*0.5;
      const residual=e-dt*permeability*((no-e)*(co-e)/(vo*vo)-(ni+e)*(ci+e)/(vi*vi));
      if(residual>0)high=e;else low=e;
    }
    const e=(low+high)*0.5; this.extent(reactionIndex,Math.abs(e),e<0?-1:1);
  }
  private pumpWork(extent:number):number {
    const s=this.draft,vi=volume(s,0),vo=volume(s,12);
    return P.rtKjPerMmol*(3*logDet((amount(s,12+OS.NA)+3*extent)/vo/Math.max(1e-30,(amount(s,OS.NA)-3*extent)/vi))+
      2*logDet((amount(s,OS.K)+2*extent)/vi/Math.max(1e-30,(amount(s,12+OS.K)-2*extent)/vo))+
      logDet((amount(s,12+OS.CL)+extent)/vo/Math.max(1e-30,(amount(s,OS.CL)-extent)/vi)));
  }
  private pump(dt:number):number {
    const s=this.draft;if((s[OSM.LESIONS]&1)!==0)return 0;
    const na=amount(s,OS.NA)/volume(s,0),k=amount(s,12+OS.K)/volume(s,12);
    let high=Math.min(P.pumpMaximum*dt*na/(P.naHalfMmolPerMl+na)*k/(P.kHalfMmolPerMl+k),
      amount(s,OS.NA)/3,amount(s,12+OS.K)/2,amount(s,OS.CL));
    if(this.pumpWork(0)>P.atpKjPerMmol)return 0;
    if(this.pumpWork(high)>P.atpKjPerMmol) {
      let low=0;for(let i=0;i<32;i++){const mid=(low+high)*0.5;if(this.pumpWork(mid)>P.atpKjPerMmol)high=mid;else low=mid;} high=low;
    }
    return this.extent(3,high);
  }
  private water(dt:number):void {
    const s=this.draft,vi=volume(s,0),total=vi+volume(s,12),ni=osmoles(s,0),no=osmoles(s,12);
    let low=1e-9,high=total-1e-9;
    for(let i=0;i<48;i++){
      const v=(low+high)*0.5, r=v-vi-dt*P.waterPermeability*(ni/v-no/(total-v));
      if(r>0)high=v;else low=v;
    }
    const delta=((low+high)*0.5-vi)*P.waterMmolPerMl;
    this.extent(10,Math.abs(delta),delta<0?-1:1);
  }
  private microstep(dt:number,exertion:number,oxidativeSupply:number):void {
    const s=this.draft;
    this.saltLeak(OS.NA,8,s[OSM.NA_PERMEABILITY],dt); this.saltLeak(OS.K,9,s[OSM.K_PERMEABILITY],dt);
    const pump=this.pump(dt);s[OSM.PUMP_EXTENT]+=pump;s[OSM.PUMP_TURNS]+=pump;
    this.extent(0,Math.min(P.chargeMaximum*oxidativeSupply*dt,Math.max(0,0.001-amount(s,OS.ATP))));
    this.extent(1,Math.min(P.chargeMaximum*oxidativeSupply*dt,Math.max(0,0.002-amount(s,12+OS.ATP))));
    const glucoseGradient=amount(s,12+OS.GLUCOSE)/volume(s,12)-amount(s,OS.GLUCOSE)/volume(s,0);
    this.extent(7,Math.abs(glucoseGradient)*P.glucoseTransport*dt,glucoseGradient<0?-1:1);
    const capacity=Math.min(1,Math.max(0,(acidity(s,0)-6.5)/0.88));
    const wanted=exertion*P.contractileMaximum*capacity*dt;
    const glycolysis=this.extent(4,Math.min(P.glycolysisMaximum*dt,Math.max(0,0.001+wanted-amount(s,OS.ATP))/2));
    s[OSM.GLYCOLYSIS_EXTENT]+=glycolysis;s[OSM.GLYCOLYSIS_TURNS]+=glycolysis;
    const used=this.extent(2,wanted);s[OSM.CONTRACTILE_COST]+=used*P.atpKjPerMmol;
    s[OSM.FORCE]=exertion>0?used/(P.contractileMaximum*dt):0;
    if((s[OSM.LESIONS]&4)===0) {
      const gradient=amount(s,OS.LACTATE)/volume(s,0)-amount(s,12+OS.LACTATE)/volume(s,12);
      const moved=this.extent(6,Math.max(0,gradient)*P.lactateTransport*dt);s[OSM.LACTATE_EXPORT]+=moved;
    }
    if((s[OSM.LESIONS]&2)===0) {
      const lactate=amount(s,12+OS.LACTATE),cori=this.extent(5,P.coriMaximum*dt*lactate/(0.001+lactate));
      s[OSM.CORI_EXTENT]+=cori;s[OSM.CORI_TURNS]+=cori;
    }
    this.water(dt);
    s[OSM.PEAK_VOLUME]=Math.max(s[OSM.PEAK_VOLUME],volume(s,0));s[OSM.MIN_PH]=Math.min(s[OSM.MIN_PH],acidity(s,0));
    s[OSM.MAX_OSM_ERROR]=Math.max(s[OSM.MAX_OSM_ERROR],Math.abs(osmoticError(s)));
    if(volume(s,0)>=s[OSM.INITIAL_VOLUME]*P.lysisVolumeRatio){s[OSM.LYSED]=1;s[OSM.LYSIS_TIME]=s[OSM.TIME];s[OSM.FORCE]=0;}
  }
  step(dt:number,exertion:number,oxidativeSupply:number):void {
    if(!Number.isFinite(dt)||dt<=0||dt>P.maximumDt||!Number.isFinite(exertion)||exertion<0||exertion>1||
      !Number.isFinite(oxidativeSupply)||oxidativeSupply<0||oxidativeSupply>1)throw new Error('Invalid bounded osmotic step input');
    this.assertValid();this.prepare();const s=this.draft;
    for(let i=OSM.CONTRACTILE_COST;i<=OSM.LACTATE_EXPORT;i++)s[i]=0;
    const count=Math.ceil(dt/P.maximumSubstep),h=dt/count;
    for(let i=0;i<count;i++){s[OSM.TIME]+=h;if(s[OSM.LYSED]===0)this.microstep(h,exertion,oxidativeSupply);}
    s[OSM.STEPS]++;this.commit();
  }
  setLesion(name:'pump'|'cori'|'acidTransport',enabled:boolean):void {
    const bit=name==='pump'?1:name==='cori'?2:name==='acidTransport'?4:0;
    if(!bit||typeof enabled!=='boolean')throw new Error('Unknown osmotic intervention');
    this.assertValid();this.prepare();this.draft[OSM.LESIONS]=enabled?this.draft[OSM.LESIONS]|bit:this.draft[OSM.LESIONS]&~bit;this.commit();
  }
  value(compartment:0|1,species:number):number {
    if((compartment!==0&&compartment!==1)||!Number.isInteger(species)||species<0||species>=12)throw new Error('Unknown compartment or species');
    return amount(this.state,compartment*12+species);
  }
  get pH():number{return acidity(this.state,0);}
  get osmoticError():number{return osmoticError(this.state);}
  get volumeMl():number{return volume(this.state,0);}
  get forceFraction():number{return this.state[OSM.FORCE];}
  get lysed():boolean{return this.state[OSM.LYSED]===1;}
  componentEnergy():number{return energy(this.state);}
  componentEnergyResidual():number{return componentResidual(this.state);}
  jointEnergyResidual():number{return jointResidual(this.state,this.ledger);}
  elementResidual():number {
    let residual=0;for(let i=0;i<OSM_ELEMENTS.length;i++)residual=Math.max(residual,Math.abs(element(this.state,i)-this.state[OSM.ELEMENT_BASE+i])/Math.max(1,this.state[OSM.ELEMENT_BASE+i]));return residual;
  }
  private validate(s:Float64Array,ledger:EnergyLedger):void {
    ledger.assertValid();
    for(let i=0;i<s.length;i++)if(!Number.isFinite(s[i]))throw new Error('Nonfinite osmotic state');
    for(let i=48;i<s.length;i++)if(i!==OSM.LYSIS_TIME&&i!==OSM.MIN_PH&&i!==OSM.IMPORT_CORRECTION&&i!==OSM.EXPORT_CORRECTION&&s[i]<0)throw new Error('Negative component metadata');
    if(s[OSM.INITIALIZED]!==1||s[OSM.VERSION]!==OSMOTIC_VERSION)throw new Error('Uninitialized or unsupported osmotic state');
    for(let i=0;i<24;i++)if(amount(s,i)<0)throw new Error('Negative component species inventory');
    if(s[OSM.TIME]<0||!Number.isInteger(s[OSM.LESIONS])||s[OSM.LESIONS]<0||s[OSM.LESIONS]>7||
      (s[OSM.LYSED]!==0&&s[OSM.LYSED]!==1)||!Number.isSafeInteger(s[OSM.STEPS])||s[OSM.STEPS]<0||
      s[OSM.FORCE]<0||s[OSM.FORCE]>1||volume(s,0)<=0||volume(s,12)<=0||s[OSM.NA_PERMEABILITY]<=0||s[OSM.K_PERMEABILITY]<=0)throw new Error('Invalid component state range');
    if(s[OSM.INITIAL_VOLUME]!==P.cellVolumeMl||s[OSM.INITIAL_OSM]<=0||s[OSM.JOINT_INITIAL]<=0||
      s[OSM.IMPORTS]+s[OSM.IMPORT_CORRECTION]<0||s[OSM.EXPORTS]+s[OSM.EXPORT_CORRECTION]<0||
      s[OSM.PEAK_VOLUME]+1e-12<volume(s,0))throw new Error('Invalid component references or energy counters');
    if((s[OSM.LYSED]===0&&s[OSM.LYSIS_TIME]!==-1)||(s[OSM.LYSED]===1&&(s[OSM.LYSIS_TIME]<0||s[OSM.LYSIS_TIME]>s[OSM.TIME]||s[OSM.FORCE]!==0)))throw new Error('Invalid lysis outcome');
    if(Math.abs(charge(s,0))>1e-12||Math.abs(charge(s,12))>1e-12)throw new Error('Compartment charge is not conserved');
    for(let i=0;i<OSM_ELEMENTS.length;i++)if(Math.abs(element(s,i)-s[OSM.ELEMENT_BASE+i])>1e-12*Math.max(1,s[OSM.ELEMENT_BASE+i]))throw new Error('Element/moiety inventory is not conserved');
    if(Math.abs(amount(s,OS.B)+amount(s,OS.BH)-s[OSM.BUFFER_CELL])>1e-12||
      Math.abs(amount(s,12+OS.B)+amount(s,12+OS.BH)-s[OSM.BUFFER_BATH])>1e-12)throw new Error('Buffer inventory is not conserved');
    if(ledger.state[1]+ledger.state[2]-s[OSM.PARENT_IMPORT_START]-s[OSM.EXPORTS]-s[OSM.EXPORT_CORRECTION]<-1e-12||
      ledger.state[3]+ledger.state[4]-s[OSM.PARENT_EXPORT_START]-s[OSM.IMPORTS]-s[OSM.IMPORT_CORRECTION]<-1e-12)throw new Error('Component boundary counters exceed parent transfers');
    if(!(componentResidual(s)<1e-12)||!(jointResidual(s,ledger)<1e-12))throw new Error('Parent/component energy boundary does not close');
  }
  assertValid():void{this.validate(this.state,this.ledger);}
}
