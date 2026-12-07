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

test("Bundle Facts uses the exact badge sentence for one or more eligible items", () => {
  const ctx = vm.createContext({});
  load(ctx,"cfsBundleSleeveBadgeEligible","buildCfsBundleSummary");
  load(ctx,"cfsBundleBadgeFact","renderCfsBundleFacts");
  const yes = {product_name:"England Home Shirt", badge_status:"available"};
  const no = {product_name:"Wolves Home Shirt", badge_status:"unavailable"};
  const retro = {product_name:"England Retro 1998 Shirt", badge_status:"available"};
  const line = "<li><strong>Sleeve badge:</strong> Free sleeve badges included.</li>";
  const render = (facts, pieces) => ctx.cfsBundleBadgeFact({sleeveBadgeEligible:ctx.cfsBundleSleeveBadgeEligible(facts,pieces)});
  for (const bundle_type of ["piece_bundle", "birthday_gift_pack_home_away_kids"]) {
    const regular = {bundle_type, bundle_name:"England Shirt Pack"};
    assert.equal(render(regular, [no, no]), "");
    assert.equal(render(regular, [yes, no]), line);
    assert.equal(render(regular, [yes, yes]), line);
    assert.equal(render(regular, [retro, no]), "");
    assert.equal(render(regular, [retro, yes]), line);
    assert.equal(render(regular, [{...yes, kit_type:"retro"}, no]), "");
    assert.equal(render({...regular, bundle_name:"England RETRO Shirt Pack"}, [yes, yes]), "");
    assert.equal(render({...regular, product_era:"retro"}, [yes, yes]), "");
  }
});

test("KFK rejects Birthday in titles and generated copy, without applying its rule to CFS", () => {
  const ctx = vm.createContext({});
  load(ctx,"kfkBirthdayIssue","generate");
  assert.match(ctx.kfkBirthdayIssue("KFK", "England bIrThDaY Gift", "Product name"), /^Product name contains/);
  assert.match(ctx.kfkBirthdayIssue("KFK", "England BIRTHDAY-Gift Pack", "Bundle name"), /^Bundle name contains/);
  assert.match(ctx.kfkBirthdayIssue("KFK", "<p>Birthday Gift Pack</p>", "Description"), /^Description contains/);
  assert.equal(ctx.kfkBirthdayIssue("KFK", "England Gift Pack", "Bundle name"), "");
  assert.equal(ctx.kfkBirthdayIssue("CFS", "England Birthday Pack", "Bundle name"), "");
});
