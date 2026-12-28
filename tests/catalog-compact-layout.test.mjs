import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const page = read("app/catalog/page.tsx");
const special = read("app/catalog/SpecialPriceImportSection.tsx");
const pictures = read("app/catalog/PictureImportSection.tsx");
const exporter = read("app/catalog/CatalogExportButton.tsx");
const css = read("app/globals.css");
const master = page.slice(page.indexOf('<section id="catalog-master"'), page.indexOf('<SpecialPriceImportSection'));
const visible = page.slice(page.indexOf('<section id="catalog-visible"'), page.indexOf('<PictureImportSection'));
const sections = [
  [master, "master", "handleMasterFile", "importMaster", "resetAllProducts"],
  [special, "special", "handleFile", "importPrices", "resetAllSpecialPrices"],
  [visible, "visible", "handleVisibleFile", "applyVisibleImport", "resetVisibleProducts"],
  [pictures, "pictures", "handleFile", "importPictures", "onReset"],
];
test("all catalog operations live in a single action group, with useful details collapsed", () => {
  for (const [source, dataset, file, apply, reset] of sections) {
    const actionStart = source.indexOf('className="catalog-excel-actions"');
    const actionEnd = source.indexOf("</div>", actionStart);
    const actions = source.slice(actionStart, actionEnd);
    assert.ok(actionStart >= 0 && actionEnd > actionStart, dataset);
    assert.ok(actions.includes('dataset="' + dataset + '"'));
    assert.ok(actions.includes(file));
    assert.ok(actions.includes("onClick={" + apply + "}"));
    assert.ok(actions.includes("onClick={" + reset + "}"));
    assert.ok(actions.indexOf("CatalogExportButton") < actions.indexOf('type="file"'));
    assert.ok(actions.indexOf('type="file"') < actions.indexOf("onClick={" + apply + "}"));
    assert.ok(actions.indexOf("onClick={" + apply + "}") < actions.indexOf("onClick={" + reset + "}"));
    assert.match(source, /<details className="catalog-inline-details">/);
    assert.equal(source.match(/className="catalog-reset-action"/g)?.length, 1);
    assert.doesNotMatch(source, /การจัดการขั้นสูง · รีเซ็ต/);
  }
  assert.match(page, /<details id="catalog-master-price-editor" className="catalog-inline-details">/);
  assert.match(page, /<ManualMasterPriceEditor/);
  assert.match(page, /onReset=\{resetAllPictures\}/);
  assert.match(pictures, /resetMessage &&/);
  assert.match(pictures, /resetSuccess &&/);
});
test("imports still require parsed data and visible-product verification", () => {
  assert.match(master, /!masterPreview \|\| masterRows\.length === 0/);
  assert.match(special, /rows\.length === 0/);
  assert.match(pictures, /!preview \|\| pictureRows\.length === 0/);
  assert.match(visible, /onClick=\{previewVisibleImport\}/);
  assert.match(visible, /!visiblePreview \|\| visiblePreview\.matchedCount === 0 \|\| visiblePreview\.invalidSalesCount > 0 \|\| visiblePreview\.invalidCategoryCount > 0/);
  assert.match(visible, /การนำเข้าใหม่จะแทนรายการที่แสดงทั้งหมด/);
});
test("reset confirmations are retained and writes are disabled during exports", () => {
  for (const fn of ["resetAllProducts", "resetVisibleProducts", "resetAllPictures"]) {
    assert.match(page, new RegExp("async function " + fn + "\\(\\)[\\s\\S]{0,120}window\\.confirm"));
  }
  assert.match(special, /async function resetAllSpecialPrices\(\)[\s\S]{0,120}window\.confirm/);
  for (const [source] of sections) {
    assert.match(source, /onExportingChange=\{setExporting/);
    assert.match(source, /disabled=\{exporting/);
  }
  assert.match(exporter, /onExportingChange\?\.\(true\)/);
  assert.match(exporter, /onExportingChange\?\.\(false\)/);
});
test("action row wraps and uses distinct styles for download, upload and reset", () => {
  assert.match(css, /\.catalog-excel-actions\s*\{[^}]*flex-wrap: wrap/);
  assert.match(css, /\.catalog-reset-action\s*\{[^}]*background: #FFF9F9/);
  assert.match(css, /\.catalog-excel-actions \.catalog-excel-file::file-selector-button/);
  assert.match(exporter, /catalog-export-action border border-\[#BFDCD9\] bg-\[#E4F3F1\]/);
});
