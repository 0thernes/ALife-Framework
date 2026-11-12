import { EnergyLedger, DEFAULT_POOLS } from '../biology/ledger.ts';
import { OsmoticCori, OSM, OS, OSMOTIC_PARAMETERS } from '../biology/osmotic.ts';

export const OSMOTIC_ASSAY_PROTOCOL = Object.freeze({
  id:'osmotic-cori-component-fixtures/v1', kind:'deterministic-component-assay', parameters:OSMOTIC_PARAMETERS,
  pumpSeconds:3000, pumpDt:0.1, sprintDt:0.05, restSeconds:20, sprintSeconds:10, recoverySeconds:180,
  moderateExertion:0.4, moderateOxidativeSupply:0.5, strongExertion:1, strongOxidativeSupply:0.1,
  sourceTargets:{absoluteRelativeOsmoticMismatch:0.03,minimumCellPH:7.1},
  declaration:'Original illustrative parameters and fixtures, declared before full assay execution. No population statistics, empirical calibration, or integrated-physiology qualification.',
});

export function createOsmoticFixture() {
  const ledger=new EnergyLedger(new Float64Array(11),new Float64Array(11),new Float64Array(8));ledger.initialize(DEFAULT_POOLS);
  const component=new OsmoticCori(ledger,new Float64Array(128));component.initialize();return {ledger,component};
}
function readings(component:OsmoticCori) {
  return {time:component.state[OSM.TIME],pH:component.pH,volumeMl:component.volumeMl,osmoticError:component.osmoticError,
    lysed:component.lysed,lysisTime:component.state[OSM.LYSIS_TIME],forceFraction:component.forceFraction,
    totalGlucoseMmol:component.value(0,OS.GLUCOSE)+component.value(1,OS.GLUCOSE),
    totalLactateMmol:component.value(0,OS.LACTATE)+component.value(1,OS.LACTATE),
    parentImportsKj:component.state[OSM.IMPORTS]+component.state[OSM.IMPORT_CORRECTION],
    returnedHeatKj:component.state[OSM.EXPORTS]+component.state[OSM.EXPORT_CORRECTION],
    minimumPH:component.state[OSM.MIN_PH],maximumOsmoticError:component.state[OSM.MAX_OSM_ERROR],
    pumpTurns:component.state[OSM.PUMP_TURNS],glycolysisTurns:component.state[OSM.GLYCOLYSIS_TURNS],coriTurns:component.state[OSM.CORI_TURNS],
    componentEnergyResidual:component.componentEnergyResidual(),jointEnergyResidual:component.jointEnergyResidual(),elementResidual:component.elementResidual()};
}
export function runOsmoticFixtures() {
  const p=OSMOTIC_ASSAY_PROTOCOL;
  const pump=(arm:'intact'|'pump-lesion'|'sham')=>{
    const {component}=createOsmoticFixture();if(arm!=='intact')component.setLesion('pump',arm==='pump-lesion');
    for(let i=0;i<p.pumpSeconds/p.pumpDt;i++)component.step(p.pumpDt,0,1);
    return {arm,...readings(component)};
  };
  const sprint=(arm:'intact'|'cori-lesion'|'acid-transport-lesion'|'sham',strong=false)=>{
    const {component}=createOsmoticFixture();
    if(arm==='cori-lesion')component.setLesion('cori',true);
    if(arm==='acid-transport-lesion')component.setLesion('acidTransport',true);
    if(arm==='sham')component.setLesion('cori',false);
    for(let i=0;i<p.restSeconds/p.sprintDt;i++)component.step(p.sprintDt,0,1);
    const before=readings(component);
    for(let i=0;i<p.sprintSeconds/p.sprintDt;i++)component.step(p.sprintDt,strong?p.strongExertion:p.moderateExertion,strong?p.strongOxidativeSupply:p.moderateOxidativeSupply);
    const endSprint=readings(component);
    for(let i=0;i<p.recoverySeconds/p.sprintDt;i++)component.step(p.sprintDt,0,1);
    return {arm,strong,before,endSprint,recovered:readings(component)};
  };
  const pumps=[pump('intact'),pump('pump-lesion'),pump('sham')];
  const sprints=[sprint('intact'),sprint('cori-lesion'),sprint('acid-transport-lesion'),sprint('sham'),sprint('intact',true)];
  return {protocol:p,pumps,sprints,summary:{
    intactPumpTarget:!pumps[0].lysed&&pumps[0].maximumOsmoticError<0.03,
    pumpLesionLysisObserved:pumps[1].lysed,
    moderatePHFloorMet:sprints[0].recovered.minimumPH>=7.1,
    moderateLactateReduced:sprints[0].recovered.totalLactateMmol<sprints[0].endSprint.totalLactateMmol,
    moderateGlucoseRecycled:sprints[0].recovered.totalGlucoseMmol>sprints[0].endSprint.totalGlucoseMmol,
    strongPHFloorMet:sprints[4].recovered.minimumPH>=7.1,
    strongForceAttenuated:sprints[4].endSprint.forceFraction<p.strongExertion,
  },acceptance:'unqualified-component-fixtures',qualification:false,
  limits:['No integrated body, parent lysis/death propagation, membrane voltage or empirical calibration.',
    'Cori recycling is distinct from oxidation; oxidativeSupply is a declared energy-transfer capacity, not an O2 molecular inventory.',
    'The parent ledger alone excludes component escrow; joint closure is the closed-world energy check.',
    'Pump lesion freezes this component at its irreversible lysis outcome; it does not scatter material or mutate parent alive.',
    'Deterministic matched fixtures are not independent biological samples; no p-value or power claim is made.']};
}
