/** 存档：最好成绩、羊册、愿望。隐私模式下存不了也不报错 */
import { cut } from '../core/text';
import { SHEEP_IDS } from '../level/catalog';
import { deck } from '../level/nights';
const KEY = 'baang.save.1';
export interface Save { bestR: number; seen: boolean[]; wish: string; plays: number; /** 凑成过的吉祥话，一句一位（luck.ts 里的次序） */ luck: number; /** 每句上过几回天，上得少的先写 */ sky: number[]; /** 这台机器自己的牌序：每晚换什么摆法由它定 */ salt: number; /** 这一轮还没过的夜晚，头一张是今晚 */ deck: number[]; /** 滚的新动作，各提示过几局 */ tips: number[] }
export const loadSave = (): Save => {
  const d: Save = { bestR: 0, seen: SHEEP_IDS.map(() => false), wish: '羊年大吉', plays: 0, luck: 0, sky: [], salt: 1 + Math.floor(Math.random() * 1e6), deck: [], tips: [] }; let cards: unknown;
  try { const j = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (j) { d.bestR = +j.bestR || 0; d.plays = Math.max(0, Math.floor(+j.plays) || 0); d.luck = +j.luck >>> 0; if (Array.isArray(j.sky)) d.sky = j.sky.slice(0, 32).map((v: unknown) => Math.max(0, Math.floor(Number(v)) || 0)); d.salt = +j.salt || d.salt; cards = j.deck; if (Array.isArray(j.tips)) d.tips = j.tips.slice(0, 8).map((v: unknown) => Math.max(0, Math.floor(Number(v)) || 0)); if (typeof j.wish === 'string' && j.wish) d.wish = cut(j.wish, 8); if (Array.isArray(j.seen)) d.seen = SHEEP_IDS.map((_, i) => !!j.seen[i]); if (!+j.salt) putSave(d); /* 老存档没有牌序，补上就记住，不然每次打开都换一晚 */ } } catch { /* 没有存档 */ }
  d.deck = deck(Array.isArray(cards) ? cards.map(Number) : [], d.plays, d.salt); return d;
};
/** 同一个浏览器里开着两个页面时，另一个可能刚存过：最好成绩、羊册、吉祥话取两边的并集，玩得多的那边说了算今晚是哪一晚。就地改 s，界面跟着对得上 */
const join = (s: Save) => {
  const j = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (!j) return; s.bestR = Math.max(s.bestR, +j.bestR || 0); s.luck = (s.luck | +j.luck) >>> 0; if (Array.isArray(j.seen)) for (let i = 0; i < s.seen.length; i++) s.seen[i] ||= !!j.seen[i]; if (Array.isArray(j.tips)) j.tips.slice(0, 8).forEach((v: unknown, i: number) => { s.tips[i] = Math.max(s.tips[i] || 0, Math.floor(Number(v)) || 0); }); if (Array.isArray(j.sky)) j.sky.slice(0, 32).forEach((v: unknown, i: number) => { s.sky[i] = Math.max(s.sky[i] || 0, Math.floor(Number(v)) || 0); });
  const n = Math.floor(+j.plays) || 0; if (n > s.plays) { s.plays = n; if (+j.salt) { s.salt = +j.salt; s.deck = deck(Array.isArray(j.deck) ? j.deck.map(Number) : [], n, s.salt); } }
};
export const putSave = (s: Save) => { try { join(s); } catch { /* 盘上的坏了就当没有 */ } try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 存不了就算了 */ } };
