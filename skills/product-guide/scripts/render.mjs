#!/usr/bin/env node
// Writes map.html: a read-only, searchable view of product-map.json for reviewers.
// Edit the map, never the view. Re-run after every change to the map.
// Usage: node render.mjs <product-guide-dir>
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadJson, sha256File } from './lib.mjs';

const dir = process.argv[2];
if (!dir) {
  console.error('Usage: node render.mjs <product-guide-dir>');
  process.exit(2);
}
const mapPath = join(dir, 'product-map.json');
const map = loadJson(mapPath);
const data = JSON.stringify({ map, hash: sha256File(mapPath).slice(0, 12) }).replace(/</g, '\\u003c');

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Product map</title>
<style>
body{font:14px/1.45 system-ui,sans-serif;margin:0;color:#1c1c1c;background:#fafaf9}
header{padding:16px 20px;border-bottom:1px solid #e5e5e5;background:#fff;position:sticky;top:0}
h1{font-size:17px;margin:0 0 10px}
nav button{border:1px solid #d4d4d4;background:#fff;padding:6px 10px;margin:0 6px 6px 0;border-radius:4px;cursor:pointer}
nav button.on{background:#1c1c1c;color:#fff;border-color:#1c1c1c}
.bar{display:flex;flex-wrap:wrap;gap:8px}
.bar input,.bar select{padding:6px 8px;border:1px solid #d4d4d4;border-radius:4px;font:inherit}
.bar input{flex:1;min-width:180px}
main{padding:12px 20px}
table{border-collapse:collapse;width:100%;background:#fff}
th,td{border-bottom:1px solid #eee;padding:7px 8px;text-align:left;vertical-align:top}
th{font-size:12px;color:#555;position:sticky;top:0;background:#f5f5f4}
.tag{display:inline-block;font-size:11px;padding:1px 6px;border-radius:3px;margin:1px 4px 1px 0;background:#eee}
.inferred{background:#fef3c7}.internal{background:#fee2e2}.restricted{background:#dbeafe}
.muted{color:#777;font-size:12px}
</style></head><body>
<header><h1>Product map <span class="muted" id="meta"></span></h1>
<nav id="tabs"></nav>
<div class="bar"><input id="q" placeholder="Search everything on this tab">
<select id="route"><option value="">All pages</option></select>
<select id="status"><option value="">Any source</option><option value="observed">Read from code</option><option value="inferred">Guessed</option><option value="unknown">Unknown</option></select>
<select id="vis"><option value="">Customer and internal</option><option value="customer">Customer only</option><option value="internal">Internal only</option><option value="restricted">Restricted only</option></select>
</div></header>
<main><p class="muted" id="count"></p><table id="t"></table></main>
<script>
const {map, hash} = ${data};
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const label = new Map((map.routes||[]).map((r) => [r.path, r.label || r.path]));
const tags = (x) => [
  x.status === 'inferred' ? '<span class="tag inferred">guessed</span>' : '',
  x.visibility === 'internal' ? '<span class="tag internal">internal</span>' : '',
  ...[...(x.requiresRole||[]), ...(x.requiresEntitlement||[])].map((r) => '<span class="tag restricted">' + esc(r) + '</span>'),
].join('');
const anchor = (a) => !a ? '<span class="muted">none</span>' : a.type === 'role' ? esc(a.role + ' "' + a.name + '"') : esc(a.type + ': ' + a.value) + (a.proposed ? ' <span class="tag">proposed</span>' : '');
const ev = (x) => '<div class="muted">' + esc((x.evidence||[]).join(', ')) + '</div>';
const TABS = {
  Answers: { rows: map.knowledge||[], routes: (x) => x.routes||[], cols: ['Page','Type','Questions','Answer'],
    cells: (x) => [(x.routes||[]).map((r) => esc(label.get(r))).join('<br>'), esc(x.type), (x.questions||[]).map(esc).join('<br>'), esc(x.answer) + tags(x) + ev(x)] },
  Pages: { rows: map.routes||[], routes: (x) => [x.path], cols: ['Page','Path','Shows on screen','Notes'],
    cells: (x) => [esc(x.label) + tags(x), esc(x.path), (x.screenContext||[]).map((f) => esc(f.meaning)).join('<br>'), esc(x.notes) + ev(x)] },
  Elements: { rows: map.elements||[], routes: (x) => [x.route], cols: ['Page','Label','What it does','Highlight by'],
    cells: (x) => [esc(label.get(x.route)), esc(x.label) + tags(x) + (x.requiresStateCheck ? '<div class="muted">Conditional availability</div>' : '') + (x.questions||[]).map(q => '<div class="muted">' + esc(q) + '</div>').join(''), esc(x.purpose) + (x.stateUnavailableReason ? '<div class="muted">State: ' + esc(x.stateUnavailableReason) + '</div>' : '') + (x.unavailableReason ? '<div class="muted">If unavailable: ' + esc(x.unavailableReason) + '</div>' : '') + ev(x), anchor(x.anchor)] },
  Tasks: { rows: map.tasks||[], routes: () => [], cols: ['Task','Steps'],
    cells: (x) => { const el = new Map((map.elements||[]).map((e) => [e.id, e.label])); return [esc(x.title) + tags(x) + (x.questions||[]).map(q => '<div class="muted">' + esc(q) + '</div>').join(''), x.steps.map((s) => esc(el.get(s) || s)).join(' → ') + ev(x)]; } },
  'Routed topics': { rows: map.outsideRepo||[], routes: () => [], cols: ['Topic','Goes to','Approved wording','Why the code cannot answer'],
    cells: (x) => [esc(x.what), esc(x.routing) + (x.acknowledged ? '' : ' <span class="tag inferred">needs decision</span>'), x.answer ? esc(x.answer) : '<span class="muted">none yet</span>', esc(x.whyUnknown) + '<div class="muted">' + esc(x.effect) + '</div>'] },
};
let tab = 'Answers';
document.getElementById('meta').textContent = 'version ' + hash + ' · read-only view, edit product-map.json';
for (const r of map.routes||[]) document.getElementById('route').insertAdjacentHTML('beforeend', '<option value="' + esc(r.path) + '">' + esc(r.label || r.path) + '</option>');
function draw() {
  document.getElementById('tabs').innerHTML = Object.keys(TABS).map((k) => '<button class="' + (k === tab ? 'on' : '') + '" data-t="' + k + '">' + k + ' (' + TABS[k].rows.length + ')</button>').join('');
  const T = TABS[tab], q = document.getElementById('q').value.toLowerCase(), route = document.getElementById('route').value,
    status = document.getElementById('status').value, vis = document.getElementById('vis').value;
  const rows = T.rows.filter((x) => (!q || JSON.stringify(x).toLowerCase().includes(q))
    && (!route || T.routes(x).includes(route))
    && (!status || x.status === status)
    && (!vis || (vis === 'restricted' ? [...(x.requiresRole||[]), ...(x.requiresEntitlement||[])].length : x.visibility === vis)));
  document.getElementById('count').textContent = rows.length + ' of ' + T.rows.length;
  document.getElementById('t').innerHTML = '<tr>' + T.cols.map((c) => '<th>' + c + '</th>').join('') + '</tr>'
    + rows.map((x) => '<tr>' + T.cells(x).map((c) => '<td>' + c + '</td>').join('') + '</tr>').join('');
}
document.getElementById('tabs').onclick = (e) => { if (e.target.dataset.t) { tab = e.target.dataset.t; draw(); } };
for (const id of ['q','route','status','vis']) document.getElementById(id).oninput = draw;
draw();
</script></body></html>
`;
writeFileSync(join(dir, 'map.html'), html);
console.log('Wrote map.html (read-only view of product-map.json).');
