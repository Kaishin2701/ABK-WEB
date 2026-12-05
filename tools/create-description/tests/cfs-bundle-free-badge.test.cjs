const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const src = fs.readFileSync(path.join(__dirname, "../app.js"), "utf8");
function load(ctx, name, next) {
  const from = src.indexOf("function " + name + "(");
  const to = src.indexOf("function " + next + "(", from + 1);
  assert.ok(from >= 0 && to > from);
  vm.runInContext(src.slice(from, to), ctx);
}

test("CFS badge control starts unselected and maps Yes/No onto existing saved values", () => {
  const label = {};
  const select = {
    options: [{ value: "unavailable" }, { value: "available" }],
    dataset: {}, value: "unavailable",
    setAttribute(key, value) { this[key] = value; },
    prepend(option) { this.options.unshift(option); }
  };
  const ctx = vm.createContext({bundleBadgeStatusSelect: select,
    document: {querySelector: () => label, createElement: () => ({})}});
  load(ctx, "configureCfsBundleSleeveBadge", "updateLoadSampleButtonLabel");
  ctx.configureCfsBundleSleeveBadge();
  assert.equal(label.textContent, "Free sleeve badge included?");
  assert.equal(select.value, "");
  assert.equal(select.required, true);
  assert.equal(select.dataset.enhance, "false");
  assert.deepEqual(select.options.map(o => [o.value, o.textContent]), [
    ["", "Select Yes or No…"], ["unavailable", "No"], ["available", "Yes"]
  ]);
  assert.match(src, /setEnhancedSelectValue\(bundleBadgeStatusSelect, activeSite === "CFS" \? "" : "unavailable"\)/);
  assert.match(src, /validateBundlePiece\(piece, activeSite\)/);
});

test("CFS rejects missing confirmation, accepts No and requires a name for Yes", () => {
  const noop = () => undefined;
  const ctx = vm.createContext({expectedAudienceForRecipient:noop,inferBundleAudienceFromName:noop,
    inferBundleProductKindFromName:noop,findFootballTeam:noop,inferSeasonFromProductName:noop,
    inferBundleKitTypeFromName:noop,inferBundlePlayerPrintFromName:noop});
  load(ctx, "validateBundlePiece", "bundlePieceValidationErrors");
  const item = {recipient_role:"none",audience:"men",product_name:"Home Shirt",team:"England",season:"2026",
    kit_type:"home",product_type:"shirt_only",included_items:"shirt_only",socks_status:"not_applicable",
    personalisation_status:"available",visible_size_range:"S–XXL",main_colour_shirt:"White"};
  const errors = (status,name,site="CFS")=>Array.from(ctx.validateBundlePiece({...item,badge_status:status,badge_league:name},site));
  assert.deepEqual(errors("",""),["Choose Yes or No for Free sleeve badge included."]);
  assert.deepEqual(errors("unavailable",""),[]);
  assert.deepEqual(errors("available",""),["Enter the sleeve / shoulder badge name."]);
  assert.deepEqual(errors("available","World Cup"),[]);
  assert.deepEqual(errors("","","KFK"),[]);
});

test("Bundle Facts mentions free badges only for confirmed items", () => {
  const ctx = vm.createContext({esc:String,humanList:items=>items.join(" and ")});
  load(ctx,"cfsBundleBadgeFact","renderCfsBundleFacts");
  const pieces = [{reference:"Home shirt"},{reference:"Away shirt"}];
  assert.equal(ctx.cfsBundleBadgeFact({pieces,sleeveBadgeEligible:[]}),"");
  assert.match(ctx.cfsBundleBadgeFact({pieces,sleeveBadgeEligible:pieces.slice(0,1)}),/Free sleeve badge included for the Home shirt\./);
  assert.match(ctx.cfsBundleBadgeFact({pieces,sleeveBadgeEligible:pieces}),/Free sleeve badges included\./);
});
