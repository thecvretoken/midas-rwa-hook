const fs=require('fs'),path=require('path');
const {ethers}=require('/tmp/solctest/node_modules/ethers');
const solc=require(process.env.SOLC_PATH||'/tmp/solctest/node_modules/solc');
const ROOT=__dirname;
const REMAP=fs.readFileSync(path.join(ROOT,'remappings.txt'),'utf8').split('\n').filter(Boolean).map(l=>l.split('='));
function resolve(p){let best=null;for(const[k,v]of REMAP)if(p.startsWith(k)&&(!best||k.length>best[0].length))best=[k,v];
  return best?path.join(ROOT,best[1]+p.slice(best[0].length)):path.join(ROOT,p);}
function findImport(p){const f=resolve(p);return fs.existsSync(f)?{contents:fs.readFileSync(f,'utf8')}:{error:'not found: '+p};}
const input={language:'Solidity',sources:{'src/MidasRWAHook.sol':{content:fs.readFileSync(path.join(ROOT,'src/MidasRWAHook.sol'),'utf8')}},
settings:{optimizer:{enabled:true,runs:200},viaIR:true,evmVersion:'cancun',remappings:REMAP.map(([k,v])=>k+'='+v),
outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}}};
const out=JSON.parse(solc.compile(JSON.stringify(input),{import:findImport}));
const errs=(out.errors||[]).filter(e=>e.severity==='error');
if(errs.length){errs.forEach(e=>console.log(e.formattedMessage));process.exit(1);}
const art=out.contracts['src/MidasRWAHook.sol']['MidasRWAHook'];
fs.writeFileSync(path.join(ROOT,'artifacts-abi.json'),JSON.stringify(art.abi,null,2));

const POOL_MANAGER='0x8366a39CC670B4001A1121B8F6A443A643e40951';
const GOLD='0xD40Cc7c09869Ba402d5cA322839Bb150a36827f0';
const ROYALTY='0x7689f33dac018e92A33EF6F49CC51D150544f393';
const CREATE2_DEPLOYER='0x4e59b44847b379578588920cA78FbF26c0B4956C';

const args=ethers.AbiCoder.defaultAbiCoder().encode(['address','address','address'],[POOL_MANAGER,GOLD,ROYALTY]);
const initCode=ethers.concat(['0x'+art.evm.bytecode.object,args]);
const initCodeHash=ethers.keccak256(initCode);
const FLAGS=(1n<<13n)|(1n<<7n)|(1n<<3n), MASK=(1n<<14n)-1n;

let found=null;
for(let i=0;i<3000000;i++){
  const salt=ethers.zeroPadValue(ethers.toBeHex(i),32);
  const addr=ethers.getCreate2Address(CREATE2_DEPLOYER,salt,initCodeHash);
  if((BigInt(addr)&MASK)===FLAGS){found={salt,addr,i};break;}
}
if(!found){console.log('no salt found');process.exit(1);}
console.log('initCodeHash :',initCodeHash);
console.log('SALT         :',found.salt,'(iter '+found.i+')');
console.log('HOOK ADDRESS :',found.addr);
console.log('flag check   : 0x'+(BigInt(found.addr)&MASK).toString(16),'expected 0x'+FLAGS.toString(16));
fs.writeFileSync(path.join(ROOT,'deploy-params.json'),JSON.stringify({
  chainId:4663,network:'Robinhood Chain',poolManager:POOL_MANAGER,gold:GOLD,royaltyRecipient:ROYALTY,
  create2Deployer:CREATE2_DEPLOYER,salt:found.salt,predictedHookAddress:found.addr,initCodeHash,
  compiler:{version:'0.8.26',optimizer:true,runs:200,viaIR:true,evmVersion:'cancun'}},null,2));
