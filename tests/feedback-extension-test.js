const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const crypto = require("node:crypto"), {EventEmitter} = require("node:events");
const {verifyCrx3} = require("../src/services/builtin-update.cjs");
const main = fs.readFileSync(require.resolve("../src/main.js"),"utf8");
const field = (id,b) => Buffer.concat([Buffer.from([id*8+2,b.length]),b]);
const pair = crypto.generateKeyPairSync("ec",{namedCurve:"prime256v1"});
const key = pair.publicKey.export({type:"spki",format:"der"});
const hash = crypto.createHash("sha256").update(key).digest().subarray(0,16);
const id = hash.toString("hex").replace(/./g,n=>String.fromCharCode(parseInt(n,16)+97));
const signed = field(1,hash), zip=Buffer.from([80,75,3,4,0]);
const data = Buffer.concat([Buffer.from("CRX3 SignedData\0"),Buffer.from([18,0,0,0]),signed,zip]);
const sig = crypto.sign("sha256",data,pair.privateKey);
const proof = Buffer.concat([field(1,key),field(2,sig)]);
const header = Buffer.concat([Buffer.from([26,proof.length%128+128,1]),proof,Buffer.from([130,241,4,18]),signed]);
const pkg = Buffer.concat([Buffer.from("Cr24"),Buffer.from([3,0,0,0,header.length,0,0,0]),header,zip]);
assert.deepEqual(verifyCrx3(pkg,id),zip);
const corrupt = Buffer.from(pkg);
corrupt[corrupt.length-1]++;
assert.throws(()=>verifyCrx3(corrupt,id));
assert.throws(()=>verifyCrx3(pkg,"a".repeat(32)));

const {compareVersions} = require("../src/services/extensions-manager");

async function test() {
  let start, daily, installs=0, offline=false, downloads=0;
  const rec={id,storeId:id,path:path.join("extensions",id),enabled:true,version:"1.9"};
  const ctx={state:{extensionMeta:{[id]:rec},settings:{}},extDir:"extensions",
    mainWin:{isDestroyed:()=>false,once(){}}};
  const env={path,require:x=>x.includes("builtin-update")?{verifyCrx3}:require(x),
    console:{warn(){},time(){},timeEnd(){}},fs:{promises:{rm:async()=>{}},existsSync:()=>true},
    setTimeout:fn=>{start=fn;},setInterval:(fn,n)=>{assert.equal(n,86400000);daily=fn;return 1;},
    extMgr:{PREINSTALLED_EXTENSIONS:[{id}],compareVersions,
      buildCrxDownloadUrl:()=>"",inspectExtensionManifest:()=>({ok:true,version:"1.10",permissions:[],hostPermissions:[]})},
    checkCrxRedirectVersion:async()=>offline?"":"1.10",httpGetBuffer:async()=>{downloads++;if(offline) throw Error("offline");return pkg;},
    extractCrxOrZip(){},stagedExtensions:new Map(),withContext:(_,fn)=>fn(),
    confirmStagedExtension:async()=>{installs++;rec.version="1.10";return {ok:true};}};
  vm.runInNewContext(main.slice(main.indexOf("async function updateBuiltins"),main.indexOf("async function checkExtensionUpdates")),env);
  env.scheduleBuiltinUpdates(ctx);
  await start(); await daily();
  assert.equal(installs,1);assert.equal(downloads,1);
  offline=true;await daily();assert.equal(downloads,2);assert.equal(installs,1);
  ctx.state.settings.autoUpdateExtensions=false;await daily();assert.equal(downloads,2);
  // A valid signature alone cannot authorize new API or site access.
  ctx.state.settings.autoUpdateExtensions=true;
  offline=false;
  rec.version="1.9";
  const originalManifest=env.extMgr.inspectExtensionManifest;
  for (const extra of [{permissions:["tabs"]},{hostPermissions:["https://example.org/*"]}]) {
    const before=downloads;
    env.extMgr.inspectExtensionManifest=()=>({...originalManifest(),...extra});
    await daily();
    assert.equal(downloads,before+1);
    assert.equal(installs,1);
    assert.equal(env.stagedExtensions.size,0);
    assert.equal(rec.version,"1.9");
  }
  env.extMgr.inspectExtensionManifest=originalManifest;

  // Hold the first download open while a second scheduled check fires.
  const beforeOverlap=downloads;
  const originalDownload=env.httpGetBuffer;
  let release;
  const pending=new Promise(resolve=>{release=resolve;});
  env.httpGetBuffer=async()=>{downloads++;return pending;};
  const first=daily();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(downloads,beforeOverlap+1);
  const second=daily();
  release(pkg);
  await Promise.all([first,second]);
  assert.equal(downloads,beforeOverlap+1);
  assert.equal(installs,2);
  assert.equal(ctx.updatingBuiltins,false);
  env.httpGetBuffer=originalDownload;

  let shown=0,timeout,notice="",url="";
  const wc=Object.assign(new EventEmitter(),{stop(){}});
  Object.assign(rec,{popup:"popup.html"});
  Object.assign(env,{activeCtx:ctx,currentProfileId:"one",state:{...ctx.state,tabs:[],loadedExtensions:[rec]},
    mainWin:null,screen:null,activeExtPopupWin:null,views:new Map(),session:{fromPartition(){}},getPartition(){},
    resolveEffectiveTheme:()=>"dark",clearTimeout(){},toast:x=>notice=x,
    setTimeout:(fn,ms)=>{assert.equal(ms,4000);timeout=fn;},
    BrowserWindow:class extends EventEmitter {
      constructor(){super();this.webContents=wc;}
      show(){shown++;}
      close(){this.emit("closed");}
      isDestroyed(){return false;}
      loadURL(x){url=x;return x.startsWith("data:")?Promise.resolve():new Promise(()=>{});}
    }});
  env.extMgr.computeAnchoredPopupBounds=()=>({});
  vm.runInNewContext(main.slice(main.indexOf("function closeActiveExtPopup"),main.indexOf("function launchWebAppWindow")),env);
  env.state.tabs=[{id:1,isPrivate:true}];
  env.state.activeTabId=1;
  assert.equal(env.openExtensionPopupWindow(id).ok,false);
  assert.equal(shown,0);
  assert.equal(url,"");
  assert.match(notice,/private tabs/i);
  notice="";
  env.state.tabs[0].isPrivate=false;
  env.openExtensionPopupWindow(id);
  assert.equal(shown,1);assert.match(decodeURIComponent(url),/Loading extension/);
  await Promise.resolve();timeout();await Promise.resolve();
  assert.match(notice,/Retry/);assert.match(decodeURIComponent(url),/Retry opening/);
  wc.emit("will-navigate",{preventDefault(){}},"https://retry.invalid/");
  assert.equal(shown,2);
  console.log("Signed update, opt-out, offline, timeout and retry checks passed");
}
test().catch(e=>{console.error(e);process.exitCode=1;});
