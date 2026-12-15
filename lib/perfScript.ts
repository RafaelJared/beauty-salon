// Se ejecuta en <head>, antes de pintar. Ver lib/perf.ts.
// iPhone no informa su memoria: ahí decide solo la medición de PerfGuard.
export const PERF_SCRIPT = `(function(){try{
var n=navigator,c=n.connection||{},s=null;
try{s=sessionStorage.getItem("aure-perf")}catch(e){}
if(s==="lite"||c.saveData||/2g|3g/.test(c.effectiveType||"")||(n.deviceMemory&&n.deviceMemory<=4)||(/Android/i.test(n.userAgent)&&n.hardwareConcurrency<=4))
document.documentElement.setAttribute("data-perf","lite")
}catch(e){}})()`;
