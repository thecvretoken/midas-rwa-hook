// Strict-resolution compiler. Mirrors forge's remapping behaviour exactly:
// no fallback search paths, so an import that forge cannot resolve fails here too.
const fs=require('fs'),path=require('path');
const solc=require(process.env.SOLC_PATH||'/tmp/solctest/node_modules/solc');
const ROOT=__dirname;
const REMAP=fs.readFileSync(path.join(ROOT,'remappings.txt'),'utf8')
  .split('\n').filter(Boolean).map(l=>l.split('='));
function resolve(p){
  let best=null;
  for(const [k,v] of REMAP) if(p.startsWith(k) && (!best||k.length>best[0].length)) best=[k,v];
  return best ? path.join(ROOT, best[1] + p.slice(best[0].length)) : path.join(ROOT,p);
}
function findImport(p){
  const f=resolve(p);
  return fs.existsSync(f) ? {contents:fs.readFileSync(f,'utf8')} : {error:'not found: '+p+' -> '+f};
}
const targets=process.argv.slice(2);
const sources={};
for(const t of targets) sources[t]={content:fs.readFileSync(path.join(ROOT,t),'utf8')};
const input={language:'Solidity',sources,settings:{
  optimizer:{enabled:true,runs:200}, viaIR:true, evmVersion:'cancun',
  remappings:REMAP.map(([k,v])=>k+'='+v),
  outputSelection:{'*':{'*':['abi','evm.bytecode.object','evm.deployedBytecode.object']}}}};
const out=JSON.parse(solc.compile(JSON.stringify(input),{import:findImport}));
const errs=(out.errors||[]).filter(e=>e.severity==='error');
const warns=(out.errors||[]).filter(e=>e.severity==='warning');
if(errs.length){console.log('ERRORS ('+errs.length+'):');errs.slice(0,10).forEach(e=>console.log('---\n'+e.formattedMessage));process.exit(1);}
console.log('COMPILED OK ['+targets.join(', ')+']  warnings: '+warns.length);
warns.slice(0,8).forEach(w=>console.log('  WARN '+w.formattedMessage.split('\n')[0]));
const c=out.contracts['src/MidasRWAHook.sol'];
if(c) console.log('deployed bytecode:', c.MidasRWAHook.evm.deployedBytecode.object.length/2,'bytes (limit 24576)');
