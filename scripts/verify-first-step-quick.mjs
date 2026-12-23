import assert from "node:assert/strict";
const q = await import("../lib/firstStepQuick.ts");

const first = (status) => ({ id: "f", verification_logic: "first_step_motive", user_challenge_status: status });
assert.equal(q.firstStepToFinish(null), null);
assert.equal(q.firstStepToFinish([{ id: "x", verification_logic: "app_installed" }]), null);
assert.equal(q.firstStepToFinish([first(null)]).id, "f");
assert.equal(q.firstStepToFinish([first("accepted")]).id, "f");
assert.equal(q.firstStepToFinish([first("completed")]), null);
assert.equal(q.firstStepToFinish([first("declined")]), null);
assert.deepEqual(q.quickMotiveProof("income"), { verificationLogic: "first_step_motive", proofKey: "motive_chosen", motives: ["income"] });
assert.ok(q.QUICK_MOTIVES.length >= 4 && !q.QUICK_MOTIVES.includes("own"), "one-tap options only, no free text");
console.log("first-step-quick ok");
