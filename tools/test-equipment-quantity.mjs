// Node 22+. Exercise production sheet methods with a minimal Foundry environment.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { updateItemCount } from "../scripts/equipment-quantity.js";
import { applyColumnShifts } from "../scripts/modules/dice/column-shifts.js";

globalThis.HTMLFormElement = class {};
globalThis.Item = class { prepareData() {} };
globalThis.foundry = {
  applications: {
    api: { HandlebarsApplicationMixin: base => base },
    sheets: { ItemSheetV2: class {} },
    ux: { FormDataExtended: class { constructor(form) { this.object = form.fields; } } }
  },
  utils: { expandObject: structuredClone }
};
const { FaseripEquipmentSheet } = await import("../scripts/equipment.js");
const { FaseripItem } = await import("../scripts/item.js");
const qty = "system._otherShots";
function submit(item, source, fields) {
  const form = new HTMLFormElement();
  form.fields = { system: fields };
  const context = { item, element: { querySelector: () => form } };
  return FaseripEquipmentSheet.prototype._prepareSubmitData.call(context,
    { target: { name: source } }, form, { object: {} }).system;
}
for (const weaponType of ["grenade", "missile"]) {
  for (const remaining of [2, 0, "0", "2"]) {
    const item = { system: { category:"other", weaponType, shots:"6", shotsRemaining:remaining } };
    for (const source of ["name", "system.description", "system._otherWeaponType", "", qty]) {
      const update = submit(item, source, { _otherShots:6, _otherWeaponType:weaponType });
      assert.deepEqual(update, { weaponType });
      assert.equal({ ...item.system, ...update }.shotsRemaining, remaining);
    }
    assert.deepEqual(submit(item, "name", { _otherShots:9 }), {}, "ignore stale stock on rename");
    for (const invalid of ["", "  ", null, -1, 1.5, "4junk"]) {
      assert.deepEqual(submit(item, qty, { _otherShots:invalid }), {});
    }
    for (const n of [0, 3, 12]) {
      assert.deepEqual(submit(item, qty, { _otherShots:String(n) }), { shots:n, shotsRemaining:n });
    }
  }
}
assert.deepEqual(submit({system:{category:"weapon"}}, "system.shots", {shots:"12", _otherShots:5}), {shots:"12"});
for (const category of ["other","weapon"]) {
  for (const value of [null, "", undefined, 0, "0", 2]) {
    const item = new FaseripItem();
    item.type = "equipment";
    item.system = { category, shots:6, shotsRemaining:value };
    item.prepareData();
    assert.equal(item.system.shotsRemaining, value == null || value === "" ? 6 : value);
  }
}

const writes = [];
const item = { isOwner:true, system:{category:"other", shots:6, shotsRemaining:2},
  update: async patch => writes.push(patch) };
const actor = { items:new Map([["stack",item]]) };
globalThis.ui = { notifications: { warn() {} } };
for (const count of [0, 6, 7, -1, 1.5, NaN]) {
  const input = { dataset:{itemId:"stack"}, valueAsNumber:count };
  let stopped = false;
  await updateItemCount(actor, { currentTarget:input, stopPropagation(){ stopped = true; } });
  assert.ok(stopped);
  if (![0,6].includes(count)) assert.equal(input.value,2);
}
assert.deepEqual(writes, [{"system.shotsRemaining":0},{"system.shotsRemaining":6}]);
for (const path of ["parts/tab-equipment.hbs","actor/vehicle-actor-sheet.html"]) {
  const markup = readFileSync(new URL("../templates/"+path, import.meta.url), "utf8");
  assert.match(markup, /data-item-field="shotsRemaining"/);
  assert.doesNotMatch(markup, /name="system.shotsRemaining"/);
}
assert.equal(applyColumnShifts("Shift X",1).name,"Shift-Y");
assert.equal(applyColumnShifts("Shift-Z",1).name,"Shift-Z");
assert.equal(applyColumnShifts("Feeble",-2).name,"Shift-0");
console.log("Equipment submit, item counts, inline edits and legacy column shifts passed.");

// Old cards can still be present in saved worlds after their producers retire.
const listeners = {};
const posts = [];
globalThis.Hooks = { on(name, fn) { listeners[name] = fn; } };
globalThis.game = { msh: { rollUniversalTable: () => "green" }, i18n:{} };
globalThis.ChatMessage = { getSpeaker: () => ({}), create: async m => posts.push(m.content) };
globalThis.fromUuid = async () => ({ actor: { name:"Defender", uuid:"Actor.d", system:{} } });
const { initializeSlamHandlers } = await import("../scripts/charge-damage.js");
initializeSlamHandlers();
listeners.renderChatMessageHTML({}, {
  querySelectorAll(selector) {
    return [{ addEventListener(_type, fn) { listeners[selector] = fn; } }];
  }
});
for (const selector of [".resolve-slam-feat", ".resolve-stun-feat"]) {
  const button = { dataset:{target:"Token.d", attackerStrength:"10"} };
  await listeners[selector].call(button);
  assert.match(posts.at(-1), /GREEN/);
  assert.equal(button.disabled,true);
}
const { ManualModeDialog } = await import("../scripts/modules/actions/manual-mode-dialog.js");
globalThis.document = {};
globalThis.$ = o => o === document ? {
  off(){ return this; }, on(type, selector, cb){ listeners[selector] = cb; return this; }
} : o;
foundry.applications.ux.TextEditor = { implementation:{ enrichHTML:async t => "<b>"+t+"</b>" } };
ManualModeDialog.setupChatListeners();
const card = { attr:()=>"", find:selector=>({val:()=>selector.includes("manual-notes")?"Example":""}) };
await listeners[".manual-action-post"]({
  preventDefault(){}, stopImmediatePropagation(){}, currentTarget:{closest:()=>card}
});
assert.match(posts.at(-1), /<b>Example<\/b>/);
console.log("Saved Slam, Stun and manual cards passed.");
