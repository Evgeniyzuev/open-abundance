import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import config from "../next.config.mjs";

const rules = await config.headers();
const micRules = rules.filter(rule => rule.headers.some(h=>h.value.includes("microphone=(self)")));
assert.deepEqual(micRules.map(r=>r.source),["/secretary/live"]);
const code = ts.transpileModule(readFileSync("app/api/ai/secretary/route.ts","utf8"), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText;
let allowed=false,refunds=0,calls=0;
const draft={line:"When?",meaning:"Когда?",translation:"Завтра."};
const modules={
  "next/server":{NextResponse:{json:(data,{status})=>({data,status})}},
  "@/lib/httpCache":{NO_STORE_HEADERS:{}},
  "@/lib/ai/toolGuard":{guardAiTool:async()=>({ok:allowed,response:{status:401},refund:async()=>refunds++})},
  "@/lib/ai/providerGateway":{generateAiJson:async({validate,userPrompt})=>{
    calls++;
    assert.equal(JSON.parse(userPrompt).secret,undefined);
    return {value:validate(draft)};
  }}
};
const api={};
new Function("exports","require",code)(api,key=>modules[key]);
const post=data=>api.POST({json:async()=>data});
const input={lang:"en",ui:"ru",goal:"Уточни время",heard:"Tomorrow",previous:"",secret:"private"};
assert.equal((await post({...input,goal:"x".repeat(601)})).status,400);
assert.equal((await post(input)).status,401);
assert.equal(calls,0);
allowed=true;
assert.deepEqual((await post(input)).data,draft);
draft.line="";
assert.equal((await post(input)).status,502);
assert.equal(refunds,1);
console.log("Live secretary: scoped header, input, auth, data boundaries, draft and refund OK");
