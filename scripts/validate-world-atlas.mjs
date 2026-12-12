#!/usr/bin/env node
/**
 * Static smoke checks for ASTER's first World Atlas UI.
 * Run from repository root: node scripts/validate-world-atlas.mjs
 */
import fs from "node:fs";

const html = fs.readFileSync("index.html", "utf8");
const checks = [
  ["atlas section exists", html.includes("✦ WORLD ATLAS") && html.includes('id="atlasDetail"')],
  ["existing study progression map remains", html.includes("AREA 01 · THE BEGINNING") && html.includes("function renderMap()")],
  ["atlas is rendered independently", html.includes("renderMap();renderAtlas();")],
  ["bookmark state is additive", html.includes("atlasBookmarks:[]") && html.includes("function toggleAtlasBookmark")],
  ["backup import validates bookmark IDs", html.includes("invalid atlas bookmarks")],
  ["north and south anchors are source-labelled", html.includes("NORTHERN FRONTIER") && html.includes("SOUTHERN PORT")],
  ["capital placement is explicitly provisional", html.includes("PROVISIONAL PLACEMENT") && html.includes("王都の位置は設計上の仮説")],
  ["map makes no scale or route claim", html.includes("縮尺なし") && html.includes("道路を示さない模式図")],
  ["unplaced locations remain available in the searchable index", html.includes('id="atlasAnchorList"') && html.includes("位置未確定") && html.includes("影の都市・黒鐘通り")],
  ["bookmark action is not labelled as physical discovery", html.includes("旅のしおりに保存")],
  ["place search covers character and lore fields", html.includes('id="atlasSearch"') && html.includes("p.character,p.fact,p.unknown")],
  ["map index exposes all four filters", ["all","mapped","unplaced","saved"].every((key) => html.includes('data-atlas-filter="'+key+'"'))],
  ["saved-place filter uses existing bookmarks", html.includes("atlasListFilter==='saved'") && html.includes("atlasBookmarks()")],
  ["searchable index includes all registered places", html.includes("const items=ATLAS_PLACES.filter(p=>{") && html.includes("items.length?items.map(")],
  ["world and all twelve character lenses are available", html.includes('data-atlas-lens="world"') && ["noel","haru","lilia","kyle","nagi","theo","serena","ren","mira","yuna","itsuki","akari"].every((id) => html.includes('data-atlas-lens="'+id+'"'))],
  ["character-linked place registry is explicit", html.includes("const ATLAS_CHARACTER_PLACES=")],
  ["each companion has a source-linked place entry", ["noel:['noel']","haru:['haru']","lilia:['lilia']","kyle:['kyle','capital']","nagi:['nagi']","theo:['theo','capital']","serena:['serena']","ren:['ren']","mira:['mira','capital']","yuna:['yuna']","itsuki:['itsuki','capital']","akari:['akari']"].every((entry) => html.includes(entry))],
  ["character lens filters place index", html.includes("if(lensPlaces&&!lensPlaces.includes(p.id))return false")],
  ["unrelated map pins are hidden in character lens", html.includes("el.hidden=!!lensPlaces&&!lensPlaces.includes(id)") && html.includes(".atlas-marker[hidden]{display:none}")],
  ["character map knowledge boundary is explicit", html.includes("ここにない場所を知らないとは限らないよ")],
  ["regional filter includes all registered region labels", ["all","北方辺境","王都周辺","王都","南部沿岸","火山島","位置未確定"].every((region) => html.includes('data-atlas-region="'+region+'"'))],
  ["regional filter uses source-labelled place metadata", html.includes("p.region!==atlasRegionFilter")],
  ["regional and character filters combine", html.includes("if(atlasRegionFilter!=='all'&&p.region!==atlasRegionFilter)return false;") && html.includes("if(lensPlaces&&!lensPlaces.includes(p.id))return false;")],
  ["empty region and character intersections do not show unrelated places", html.includes("if(!available.length)") && html.includes("この組み合わせの記録はまだないよ")]
];


const docs = [
  ["community network model exists", "docs/atlas/community-network-model.md"],
  ["community event chain specification exists", "docs/atlas/community-event-chain-spec.md"],
  ["Lumina community and social blueprints exist", "docs/atlas/regions/lumina-community-and-workforce.md", "docs/atlas/regions/lumina-social-network.md"],
  ["Windwait community and social blueprints exist", "docs/atlas/regions/windwait-community-and-workforce.md", "docs/atlas/regions/windwait-social-network.md"]
];
for (const [label, ...paths] of docs) {
  const exists = paths.every((path) => fs.existsSync(path));
  checks.push([label, exists]);
}
const communityDocs = [
  "docs/atlas/community-network-model.md",
  "docs/atlas/community-event-chain-spec.md",
  "docs/atlas/regions/lumina-community-and-workforce.md",
  "docs/atlas/regions/lumina-social-network.md",
  "docs/atlas/regions/windwait-community-and-workforce.md",
  "docs/atlas/regions/windwait-social-network.md"
];
for (const path of communityDocs) {
  if (!fs.existsSync(path)) continue;
  const content = fs.readFileSync(path, "utf8");
  checks.push([path + " explicitly marks provisional status", /PROVISIONAL/.test(content)]);
}

checks.push(["runtime index links community event and social blueprints", ["community-event-chain-spec.md","lumina-social-network.md","windwait-social-network.md"].every((name) => fs.readFileSync("docs/atlas/world-atlas-runtime-prototype.md", "utf8").includes(name))]);
const failed = checks.filter(([, ok]) => !ok);
for (const [label, ok] of checks) console.log((ok ? "PASS " : "FAIL ") + label);
if (failed.length) process.exitCode = 1;
else console.log("World Atlas static smoke checks passed: " + checks.length);
