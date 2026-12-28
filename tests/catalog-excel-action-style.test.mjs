import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("download current Excel is visually secondary", () => {
  const source = read("app/catalog/CatalogExportButton.tsx");
  assert.match(source, /border-\[#BFDCD9\] bg-\[#E4F3F1\]/);
  assert.match(source, /text-\[#006769\]/);
  assert.match(source, /onClick=\{\(\) => void download\(\)\}/);
});

test("all four catalog file inputs use the distinct teal native button style", () => {
  for (const [path, count] of [
    ["app/catalog/page.tsx", 2],
    ["app/catalog/SpecialPriceImportSection.tsx", 1],
    ["app/catalog/PictureImportSection.tsx", 1],
  ]) {
    const source = read(path);
    const inputs = [...source.matchAll(/<input\s+type="file"[\s\S]*?\/>/g)];
    assert.equal(inputs.length, count);
    assert.ok(inputs.every(input => input[0].includes('className="catalog-excel-file ')));
    assert.ok(inputs.every(input => input[0].includes('accept=".xlsx,.xls,.csv"')));
  }
  const css = read("app/globals.css");
  assert.match(css, /\.catalog-excel-file::file-selector-button\s*\{[^}]*background-color: var\(--oms-teal, #00BCB4\)/);
  assert.match(css, /\.catalog-excel-file:disabled::file-selector-button/);
});
