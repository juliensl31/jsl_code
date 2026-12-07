import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../app_meteo_js/script.js',import.meta.url),'utf8');
function boot({stored,favorites=[],search='',position={latitude:43.123456,longitude:1.987654}}={}){
 const data=new Map([['meteo-live-v2-favorites',JSON.stringify(favorites)]]);
 if(stored)data.set('meteo-live-v2-place',JSON.stringify(stored));
 const nodes=new Map(),requests=[],shares=[];
 const node=id=>{if(!nodes.has(id))nodes.set(id,{events:{},addEventListener(k,f){this.events[k]=f},setAttribute(){},querySelector(){return this},replaceChildren(){},append(){},close(){},showModal(){}});return nodes.get(id)};
 const sandbox={document:{getElementById:node,addEventListener(){},createElement:()=>node(Symbol())},localStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)},window:{location:{search,href:'https://example.test/'+search}},navigator:{geolocation:{getCurrentPosition:f=>f({coords:position})},share:x=>shares.push(x)},URL,URLSearchParams,AbortController,Intl,Date,setTimeout,clearTimeout,fetch:async u=>{requests.push(String(u));return {ok:true,json:async()=>({current:{},daily:{time:[]},hourly:{}})}}};
 // Keep actual privacy, event handlers and network code; replace only weather rendering with a no-op.
 const instrumented=source.replace(/state\.city = city; if\(!privatePlace\(city\)\) secureStore\.set\(STORAGE_KEY, JSON\.stringify\(city\)\); render\(data\);/,'state.city = city; if(!privatePlace(city)) secureStore.set(STORAGE_KEY, JSON.stringify(city));');
 assert.notEqual(instrumented,source);
 vm.runInNewContext(instrumented,sandbox);
 return {data,requests,shares,node};
}
const tick=()=>new Promise(r=>setImmediate(r));
const city={name:'Paris',latitude:48.8566,longitude:2.3522,country:'France'};
const privateCity={name:'Ma position',latitude:43.123456,longitude:1.987654,country:'Position actuelle'};
test('legacy GPS removed, named favorites kept',async()=>{const x=boot({stored:privateCity,favorites:[privateCity,city]});await tick();assert.deepEqual(JSON.parse(x.data.get('meteo-live-v2-favorites')),[city]);assert.notEqual(JSON.parse(x.data.get('meteo-live-v2-place')).name,'Ma position');});
test('GPS rounded, never saved, shared or favorited',async()=>{const x=boot({stored:city});await tick();x.node('locate-btn').events.click();await tick();const f=x.requests.filter(u=>u.includes('/forecast?')).at(-1);assert.equal(new URL(f).searchParams.get('latitude'),'43.12');assert.equal(new URL(f).searchParams.get('longitude'),'1.99');x.node('favorite-toggle').events.click();await x.node('share-btn').events.click();assert.deepEqual(JSON.parse(x.data.get('meteo-live-v2-place')),city);assert.equal(x.shares.length,0);assert.deepEqual(JSON.parse(x.data.get('meteo-live-v2-favorites')),[]);});
test('named city remains shareable and favoritable',async()=>{const x=boot({stored:city});await tick();x.node('favorite-toggle').events.click();await x.node('share-btn').events.click();assert.equal(x.shares.length,1);assert.equal(JSON.parse(x.data.get('meteo-live-v2-favorites'))[0].name,'Paris');});
test('untrusted incoming coordinate link stays ephemeral',async()=>{const x=boot({stored:city,search:'?lat=43.123456&lon=1.987654&city=Example'});await tick();x.node('favorite-toggle').events.click();await x.node('share-btn').events.click();assert.deepEqual(JSON.parse(x.data.get('meteo-live-v2-place')),city);assert.equal(x.shares.length,0);assert.deepEqual(JSON.parse(x.data.get('meteo-live-v2-favorites')),[]);});
