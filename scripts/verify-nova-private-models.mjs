// pnpm test:nova-private-models — who gets a licensed 3D Nova (lib/novaPrivateModels.ts): everyone signed in, unless
// NOVA_PRIVATE_MODEL_USER_IDS narrows it to a list or turns it off; a person made from a photo only the operators.
import assert from "node:assert/strict";
import { NOVA_DEFAULT_PRIVATE_MODEL, NOVA_PRIVATE_MODELS, canUseNovaPrivateModel, isNovaPrivateModel } from "../lib/novaPrivateModels.ts";

const user = "3dbbec5f-2f5a-4004-80cd-210405e24113";
assert.equal(canUseNovaPrivateModel(user, {}), true, "open to everyone signed in by default");
assert.equal(canUseNovaPrivateModel(user, { NOVA_PRIVATE_MODEL_USER_IDS: "" }), true);
assert.equal(canUseNovaPrivateModel(user, { NOVA_PRIVATE_MODEL_USER_IDS: " * " }), true);
assert.equal(canUseNovaPrivateModel(user, { GROWTH_OPERATOR_USER_IDS: "someone-else" }), true, "operators no longer gate it");
assert.equal(canUseNovaPrivateModel(user, { NOVA_PRIVATE_MODEL_USER_IDS: `a, ${user}` }), true, "a narrowing list keeps the people on it");
assert.equal(canUseNovaPrivateModel(user, { NOVA_PRIVATE_MODEL_USER_IDS: "a,b" }), false, "and leaves out everyone else");
assert.equal(canUseNovaPrivateModel(user, { NOVA_PRIVATE_MODEL_USER_IDS: "off" }), false, "off closes it for all");
// Models made from someone's photo: only the operators, whatever the general list says.
assert.equal(canUseNovaPrivateModel(user, {}, "person1"), false, "a person from a photo is not for everyone");
assert.equal(canUseNovaPrivateModel(user, { NOVA_PRIVATE_MODEL_USER_IDS: "*" }, "person1"), false);
assert.equal(canUseNovaPrivateModel(user, { GROWTH_OPERATOR_USER_IDS: `x, ${user}` }, "person2"), true, "an operator gets it");
assert.equal(canUseNovaPrivateModel(user, {}, "riya"), true, "Riya stays open to everyone signed in");

assert.equal(isNovaPrivateModel(NOVA_DEFAULT_PRIVATE_MODEL), true);
assert.equal(isNovaPrivateModel("default"), false, "?novaModel=default is an opt-out, never a model");
assert.equal(isNovaPrivateModel("toString"), false);
for (const model of Object.values(NOVA_PRIVATE_MODELS)) {
  assert.match(model.file, /^[\w-]+\/[\w.-]+-v\d+\.bin$/, "a build carries its version in the file name, so devices re-download only a new build");
  assert.equal(model.key, model.file.replace(/\.bin$/, ".key"));
}
console.log("nova private models ok");
