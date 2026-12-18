import assert from "node:assert/strict";
import {availableVoices, lines, readScene, replyURL, scenes} from "../lib/secretary.ts";

const ru={localService:true, lang:"ru-RU"};
const en={localService:true, lang:"EN_US"};
const remote={localService:false, lang:"ru-RU"};
assert.deepEqual(availableVoices([remote,en,ru],"ru"),[ru]);
assert.deepEqual(availableVoices([remote,en,ru],"en"),[en]);
assert.deepEqual(availableVoices([remote],"ru"),[]);
assert.equal(readScene("private"),"hello");
assert.equal(readScene(null),"hello");
const samples=new Set();
for (const scene of scenes){
  assert.equal(readScene(scene),scene);
  for (const lang of ["en","ru"]){
    assert.equal(replyURL("https://example.com/secretary?private=yes#text",scene,lang),
      "https://example.com/secretary?reply="+scene+"&lang="+lang);
    for(const mode of ["open","reply"]){
      assert.equal(lines[scene][mode].length,3);
      for(const row of lines[scene][mode]){
        assert.ok(row[lang].length<=360 && row[lang].includes(lang==="ru"?"ИИ":"AI"));
        samples.add(row[lang]);
      }
    }
  }
}
assert.equal(samples.size,36);
console.log("Secretary scenarios, local voices and clean links verified");
