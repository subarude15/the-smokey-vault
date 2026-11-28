import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

const root = process.cwd();
const stylesCss = fs.readFileSync(path.join(root, "client", "src", "styles.css"), "utf8");
const staffPageTsx = fs.readFileSync(path.join(root, "client", "src", "StaffPage.tsx"), "utf8");

test("Crew portrait CSS renders full uncropped photos without fixed-height cover clipping", () => {
  assert.match(stylesCss, /\.crew-grid\{[^}]*align-items:start/);
  assert.match(stylesCss, /\.crew-portrait img\{[^}]*height:auto[^}]*object-fit:contain/);
  assert.doesNotMatch(stylesCss, /\.crew-portrait\{[^}]*height:\s*(220|180)px/);
  assert.doesNotMatch(stylesCss, /\.crew-portrait img\{[^}]*object-fit:cover/);
});

test("StaffPage supports tapping crew photos to open an accessible lightbox with prev/next navigation", () => {
  assert.match(staffPageTsx, /className="crew-portrait-button"/);
  assert.match(staffPageTsx, /aria-label=\{`View full photo of \$\{member\.name\}`\}/);
  assert.match(staffPageTsx, /className="modal-backdrop gallery-lightbox"/);
  assert.match(staffPageTsx, /role="dialog"/);
  assert.match(staffPageTsx, /aria-modal="true"/);
  assert.match(staffPageTsx, /e\.key === "Escape"/);
  assert.match(staffPageTsx, /e\.key === "ArrowLeft"/);
  assert.match(staffPageTsx, /e\.key === "ArrowRight"/);
  assert.match(staffPageTsx, /e\.key === "Tab"/);
  assert.match(staffPageTsx, /lightboxTriggerRef/);
});
