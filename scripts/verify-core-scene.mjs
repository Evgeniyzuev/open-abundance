// pnpm test:core-scene — «Ядро в 3D» look, energy and device quality (lib/coreScene.ts).
import assert from "node:assert/strict";
import { coreSceneLook, coreSceneQuality, energyRate } from "../lib/coreScene.ts";

assert.ok(coreSceneLook(0).size < coreSceneLook(10).size && coreSceneLook(10).size < coreSceneLook(20).size, "grows with the level");
assert.equal(coreSceneLook(40).size, coreSceneLook(20).size, "capped");
assert.ok(coreSceneLook(1).rings < coreSceneLook(18).rings, "orbits are added");
assert.notEqual(coreSceneLook(1).color, coreSceneLook(18).color, "colour changes on the way");
assert.ok(energyRate(1) >= 3 && energyRate(1) < energyRate(1000) && energyRate(1e9) <= 90, "log-scaled energy");
assert.equal(energyRate(0), 3);
assert.equal(coreSceneQuality({ cores: 4, memory: 8, saveData: false, reduced: false, width: 390 }).tier, "low");
assert.equal(coreSceneQuality({ cores: 8, memory: 8, saveData: false, reduced: true, width: 390 }).tier, "low", "reduced motion is light");
assert.equal(coreSceneQuality({ cores: 8, memory: 8, saveData: false, reduced: false, width: 390 }).tier, "high");
console.log("core scene ok");
