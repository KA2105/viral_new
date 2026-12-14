const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),React=require('react'),{create,act}=require('react-test-renderer');
test('Google ads wait for verified Free policy and discard late consent results after account switch',async()=>{
 let auth={backendUserId:7,token:'free-token'},verified=null,showAds=true,calls=0,finish;
 const useAuth=selector=>selector(auth);useAuth.getState=()=>auth;
 const native={configured:true,prepare:()=>{calls++;return new Promise(resolve=>{finish=resolve;});}};
 const filename=path.resolve(__dirname,'../src/services/googleAds.ts'),mod=new Module(filename,module);mod.filename=filename;mod.paths=module.paths;const original=mod.require.bind(mod);
 mod.require=id=>id==='react-native'?{NativeModules:{ViralAds:native}}:id==='@react-native-async-storage/async-storage'?{getItem:async()=> '1976-01-01'}:id==='../store/useAuth'?{useAuth}:id==='../store/usePro'?{usePro:s=>s({ownerId:verified}),useProPolicy:()=>({showAds})}:original(id);
 mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,filename);
 let ready;function Probe(){ready=mod.exports.useGoogleAds().ready;return null;}
 const settle=()=>new Promise(r=>setImmediate(r));let view;
 try{await act(async()=>{view=create(React.createElement(Probe));await settle();});assert.equal(calls,0);assert.equal(ready,false);
 verified=7;showAds=false;await act(async()=>{view.update(React.createElement(Probe));await settle();});assert.equal(calls,0);assert.equal(ready,false);
 showAds=true;await act(async()=>{view.update(React.createElement(Probe));await settle();});assert.equal(calls,1);assert.equal(ready,false);
 auth={backendUserId:8,token:'pro-token'};verified=8;showAds=false;await act(async()=>{view.update(React.createElement(Probe));await settle();});await act(async()=>{finish({canRequestAds:true,privacyRequired:true});await settle();});assert.equal(ready,false);assert.equal(mod.exports.useGoogleAdsState.getState().owner,8);assert.equal(mod.exports.useGoogleAdsState.getState().ready,false);
 showAds=true;verified=null;await act(async()=>{view.update(React.createElement(Probe));await settle();});assert.equal(ready,false);assert.equal(calls,1);
 }finally{if(view)act(()=>view.unmount());}
});
