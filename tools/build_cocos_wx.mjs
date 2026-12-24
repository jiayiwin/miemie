/**
 * 一键命令行构建 Cocos Creator 3.8.8 微信小游戏并规范化微信分包
 * 用法：node tools/build_cocos_wx.mjs
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const CREATOR = "/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator";
const PROJECT = path.resolve("cocos-game");
const CONFIG = path.join(PROJECT, "buildConfig_wechatgame.json");
const OUT = path.join(PROJECT, "build", "wechatgame");

console.log("[1/2] 运行 Cocos Creator 3.8.8 命令行构建...");
const res = spawnSync(CREATOR, ["--project", PROJECT, "--build", `configPath=${CONFIG}`], {
  stdio: "inherit",
});
// Cocos CLI 约定 36 为构建成功退出码
if (res.status !== 0 && res.status !== 36) {
  process.exit(res.status ?? 1);
}

console.log("[2/2] 收口微信小游戏分包配置...");
const SUBS = ["stage", "music", "ui"];
const subRoot = path.join(OUT, "subpackages");
fs.mkdirSync(subRoot, { recursive: true });

const moved = [];
for (const name of SUBS) {
  const from = path.join(OUT, "assets", name);
  const to = path.join(subRoot, name);
  if (fs.existsSync(from)) {
    if (fs.existsSync(to)) fs.rmSync(to, { recursive: true, force: true });
    fs.renameSync(from, to);
    fs.writeFileSync(path.join(to, "game.js"), "require('./index.js');\n");
    moved.push(name);
  }
}

// 更新 game.json
const gameJsonPath = path.join(OUT, "game.json");
const gameJson = JSON.parse(fs.readFileSync(gameJsonPath, "utf8"));
gameJson.subpackages = moved.map((name) => ({ name, root: `subpackages/${name}` }));
fs.writeFileSync(gameJsonPath, JSON.stringify(gameJson, null, 4) + "\n");

// 更新 src/settings.json
const settingsPath = path.join(OUT, "src", "settings.json");
const settings = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
settings.assets = settings.assets || {};
settings.assets.subpackages = moved;
fs.writeFileSync(settingsPath, JSON.stringify(settings));


// 同步微信开发者工具配置（避免新目录首次打开报宿主属性未确认）
const projCfg = {
  description: "羊气冲天：2027 羊年贺岁小游戏（Cocos）",
  compileType: "game",
  appid: "wxa0365d0b070d3e3a",
  projectname: "miemie-cocos",
  libVersion: "3.18.2",
  setting: {
    es6: false,
    postcss: false,
    minified: false,
    enhance: false,
    urlCheck: true,
    uploadWithSourceMap: false,
    ignoreUploadUnusedFiles: false
  },
  packOptions: { ignore: [], include: [] },
  condition: {}
};
fs.writeFileSync(path.join(OUT, "project.config.json"), JSON.stringify(projCfg, null, 2) + "\n");
const srcPriv = path.resolve("dist-wx/project.private.config.json");
if (fs.existsSync(srcPriv)) {
  const priv = JSON.parse(fs.readFileSync(srcPriv, "utf8"));
  priv.projectname = "miemie-cocos";
  fs.writeFileSync(path.join(OUT, "project.private.config.json"), JSON.stringify(priv, null, 2) + "\n");
}

// 统计包体大小
function dirBytes(p) {
  let sum = 0;
  for (const ent of fs.readdirSync(p, { withFileTypes: true })) {
    const fp = path.join(p, ent.name);
    if (ent.isDirectory()) sum += dirBytes(fp);
    else sum += fs.statSync(fp).size;
  }
  return sum;
}
const totalMB = dirBytes(OUT) / 1048576;
const subMB = dirBytes(subRoot) / 1048576;
const mainMB = totalMB - subMB;
console.log(`构建完成：${OUT}`);
console.log(`主包 ${mainMB.toFixed(2)} MB（限 4 MB），分包 ${subMB.toFixed(2)} MB，合计 ${totalMB.toFixed(2)} MB（限 20 MB）`);
for (const name of moved) {
  console.log(`  - subpackages/${name}: ${(dirBytes(path.join(subRoot, name)) / 1048576).toFixed(2)} MB`);
}
