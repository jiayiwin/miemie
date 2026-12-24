/** 存档：最好成绩、羊册、愿望（使用 Cocos sys.localStorage，兼容微信小游戏与多端） */
import { sys } from "cc";
import { cut } from "../core/text";
import { SHEEP_IDS } from "../level/catalog";

const KEY = "baang.save.1";
export interface Save { bestR: number; seen: boolean[]; wish: string; plays: number }

export const loadSave = (): Save => {
  const d: Save = { bestR: 0, seen: SHEEP_IDS.map(() => false), wish: "羊年大吉", plays: 0 };
  try {
    const raw = sys.localStorage.getItem(KEY);
    const j = raw ? JSON.parse(raw) : null;
    if (j) {
      d.bestR = +j.bestR || 0;
      d.plays = +j.plays || 0;
      if (typeof j.wish === "string" && j.wish) d.wish = cut(j.wish, 8);
      if (Array.isArray(j.seen)) d.seen = SHEEP_IDS.map((_, i) => !!j.seen[i]);
    }
  } catch { /* 没有存档 */ }
  return d;
};

export const putSave = (s: Save) => {
  try { sys.localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 存不了就算了 */ }
};
