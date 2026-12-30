/** 吉祥话：滚到的东西凑齐一句，零点就写上天。滚了什么、滚了多少、走到哪儿，都在这儿变成结局。
 *  只看模拟的数，不碰画面，命令行里的机器人也用它 */
import { CATALOG, idx } from '../level/catalog';
import { FL_FIXED, TABLE } from '../level/world';
import { TUNE, type Sim } from './sim';

export interface Part {
  need: number; /** 叫什么、论什么数 */ name: string; u: string; /** 这几种都算 */ ids: number[];
  /** kinds：凑几样，不是凑几件；其余几种不看物件：去过哪一头、连滚、结实的圈 */ by?: 'kinds' | 'east' | 'south' | 'west' | 'north' | 'combo' | 'knots';
  /** 界面上画哪一件 */ t: number;
}
export interface Say { id: string; say: string; /** 怎么凑，写在册子里 */ how: string; /** 册子里归哪一栏 */ set: number; /** 难得程度，天上写不下时用来排先后 */ rare: number; parts: Part[] }
type P = [need: number, name: string, u: string, ...ids: string[]];
const part = ([need, name, u, ...a]: P): Part => { const by = a[0][0] === '#' ? (a[0].slice(1) as Part['by']) : undefined, ids = (by ? a.slice(1) : a).map(idx); return { need, name, u, ids, by, t: ids[0] }; };
const S = (set: number, rare: number, id: string, say: string, how: string, ...p: P[]): Say => ({ id, say, how, set, rare, parts: p.map(part) });
const DISH = ['fish', 'chicken', 'crab', 'lambroll', 'babaofan', 'hotpot', 'dumplings', 'springroll', 'snackbox', 'sausage'];

export const SETS = ['桌上凑', '院里凑', '街上凑', '城里凑', '难得一见'];
/** 三十句。件数是拿几种打法各跑几百局定的：平常一局凑成两三句，盯着凑能多一倍 */
export const SAYS: Say[] = [
  S(0, 2, 'wugu', '五谷丰登', '瓜子花生红枣，开心果核桃，都算', [175, '干果', '颗', 'seed', 'peanut', 'jujube', 'pistachio', 'walnut']),
  S(0, 3, 'facai', '恭喜发财', '麻将里的发财，加上铜钱', [11, '发财牌', '张', 'mahjong_fa'], [24, '铜钱', '枚', 'coin']),
  S(0, 3, 'hongyun', '鸿运当头', '麻将里的红中，多多益善', [11, '红中牌', '张', 'mahjong_zhong']),
  S(0, 3, 'tuanyuan', '团团圆圆', '汤圆和饺子，各来一锅', [10, '汤圆', '个', 'tangyuan'], [13, '饺子', '只', 'dumpling']),
  S(0, 2, 'tianmi', '甜甜蜜蜜', '糖果，再加糖葫芦', [33, '糖果', '颗', 'candy_red', 'candy_blue'], [10, '糖葫芦', '串', 'tanghulu', 'hawstand']),
  S(0, 4, 'shiquan', '十全十美', '十样硬菜：九样在饭桌上，腊肠挂在院里东墙边', [10, '硬菜', '样', '#kinds', ...DISH]),

  S(1, 3, 'daji', '大吉大利', '橘子加上鸡，两个“吉”', [28, '橘子', '个', 'orange'], [5, '鸡', '只', 'hen', 'chicken']),
  S(1, 1, 'suisui', '碎碎平安', '碗杯勺壶大水缸，碎了也吉利', [32, '碗盏', '件', 'bowl', 'teacup', 'winecup', 'spoon', 'teapot', 'jar']),
  S(1, 2, 'bubu', '步步高升', '窜天猴和二踢脚，都往上走', [12, '窜天猴', '支', 'rocket'], [32, '二踢脚', '个', 'erti']),
  S(1, 1, 'honghuo', '红红火火', '鞭炮和礼花箱，越多越红火', [50, '鞭炮', '挂', 'crackers', 'cracker', 'cake']),
  S(1, 3, 'ruixue', '瑞雪丰年', '雪人和大白菜', [18, '雪人', '个', 'snowman'], [28, '白菜', '棵', 'cabbage']),
  S(1, 3, 'wufu', '五福临门', '福字春联，再带上院门', [5, '福字春联', '张', 'fu', 'couplet'], [1, '院门', '扇', 'gate']),

  S(2, 3, 'youyu', '年年有余', '盘里的鱼，街上的鲤鱼灯', [2, '鱼', '条', 'fish'], [8, '鲤鱼灯', '盏', 'lamp_fish']),
  S(2, 1, 'manzai', '满载而归', '快递礼盒行李箱，能拎的都拎上', [70, '年货', '件', 'parcel', 'giftbox', 'suitcase', 'fruitbasket', 'milkbox']),
  S(2, 2, 'zhangdeng', '张灯结彩', '红灯笼和兔子灯', [55, '红灯笼', '盏', 'lantern'], [8, '兔子灯', '盏', 'lamp_rabbit']),
  S(2, 3, 'shishi', '狮狮如意', '舞狮和石狮子', [9, '狮子', '头', 'lion', 'stonelion']),
  S(2, 4, 'sanyang', '三羊开泰', '石羊、舞羊、花灯羊，三样都要', [6, '石羊', '只', 'sheep_stone'], [6, '舞羊', '只', 'sheep_dance'], [6, '花灯羊', '只', 'sheep_lamp']),
  S(2, 1, 'hejia', '阖家欢乐', '把一家老小都叫起来', [66, '亲朋', '位', 'grandma', 'grandpa', 'auntie', 'uncle', 'kid', 'coder', 'vendor']),

  S(3, 2, 'churu', '出入平安', '满城的车，大的小的都算', [160, '车', '辆', 'car', 'van', 'bus', 'trike', 'scooter', 'bike']),
  S(3, 2, 'wanjia', '万家灯火', '亮着灯的房子', [160, '房子', '栋', 'house', 'house2', 'apartment', 'oldblock']),
  S(3, 3, 'fugui', '花开富贵', '梅树和金桔树', [15, '梅树', '棵', 'plumtree'], [13, '金桔', '盆', 'kumquat']),
  S(3, 4, 'donghai', '福如东海', '东边湖上的画舫，一共五条', [3, '画舫', '条', 'boat']),
  S(3, 3, 'nanshan', '寿比南山', '南边山脚下的城墙', [10, '城墙', '段', 'citywall']),
  S(3, 3, 'qiancheng', '前程万里', '北边铁道上的火车', [6, '火车', '节', 'train', 'loco']),

  S(4, 4, 'longma', '龙马精神', '广场上的龙灯，加上马灯', [1, '龙灯', '条', 'lamp_dragon'], [4, '马灯', '盏', 'lamp_horse']),
  S(4, 4, 'xicong', '喜从天降', '天上飘着的云羊', [7, '云羊', '只', 'sheep_cloud']),
  S(4, 5, 'sifang', '四方来财', '东南西北，四头都滚到', [1, '东边', '头', '#east', 'boat'], [1, '南边', '头', '#south', 'citygate'], [1, '西边', '头', '#west', 'temple'], [1, '北边', '头', '#north', 'loco']),
  S(4, 3, 'liuliu', '六六大顺', '手别停，一口气连滚 366 件', [366, '连滚', '件', '#combo', 'dice']),
  S(4, 5, 'yuanman', '圆圆满满', '绕圈，攒下 16 朵大花', [16, '大花', '朵', '#knots', 'basin']),
  S(4, 5, 'baiwu', '百无禁忌', '把年兽滚走', [1, '年兽', '头', 'nian']),
];
export const SAY = new Map(SAYS.map((s, i) => [s.id, i] as const));
/** 试玩版换回旧滚法时，这两句也用回正式版的数：旧滚法里连滚短、圈也少，照新的数凑不成 */
export const goals = (old: boolean) => { for (const [id, a, b] of [['liuliu', 366, 266], ['yuanman', 16, 13]] as const) { const s = SAYS[SAY.get(id)!]; s.parts[0].need = old ? b : a; s.how = s.how.replace(String(old ? a : b), String(old ? b : a)); } };
/** 球多大，天上写得下几句：直径不到 20 米一句，20、50、80 米各添一句 */
export const lines = (R: number) => (R < 10 ? 1 : R < 25 ? 2 : R < 40 ? 3 : 4);

const FAR = 310; // 滚到这么远，算到了城的那一头
export class Fortune {
  /** 第 i 句的第 j 样料到手几件 */ have = SAYS.map((s) => s.parts.map(() => 0));
  /** 凑成的，按先后 */ done: number[] = []; /** 牌子上正盯着哪一句，-1 是没有 */ aim: number;
  private far = { east: 0, south: 0, west: 0, north: 0 }; private t = 0; private slow = 0; /** 牌子上这句挂了多久，刚开场的多挂一会儿 */ private held = -5; private rest = new Uint16Array(CATALOG.length); private near = new Uint16Array(CATALOG.length);
  /** tonight：今晚宜哪一句；aired：每句以前上过几回天 */ constructor(private s: Sim, readonly tonight: number, private aired: readonly number[] = NONE) { this.aim = tonight; }
  private count(p: Part): number {
    const s = this.s; switch (p.by) {
      case undefined: { let n = 0; for (const t of p.ids) n += s.cnt[t] - s.swept[t]; return n; } // 跟着饭桌一起端走的不算，不然一下凑成五六句
      case 'kinds': { let n = 0; for (const t of p.ids) if (s.cnt[t]) n++; return n; }
      case 'combo': return s.maxCombo >= p.need ? s.maxCombo : s.combo; /* 断了要从头滚，牌子上也从头数 */ case 'knots': return s.knots.length; default: return this.far[p.by];
    }
  }
  /** 每帧叫一次，返回刚刚凑成的那几句（多半是空的） */
  update(dt: number): number[] {
    const s = this.s, F = this.far; if (s.x > FAR) F.east = 1; else if (s.x < -FAR) F.west = 1; if (s.z > FAR) F.south = 1; else if (s.z < -FAR) F.north = 1; if ((this.t -= dt) > 0) return NONE; this.t = 0.12; let out = NONE;
    for (let i = 0; i < SAYS.length; i++) { const P = SAYS[i].parts, H = this.have[i]; let ok = true; for (let j = 0; j < P.length; j++) if ((H[j] = this.count(P[j])) < P[j].need) ok = false; if (ok && !this.done.includes(i)) { this.done.push(i); out = [...out, i]; } }
    if ((this.slow -= 0.12) <= 0 || out.includes(this.aim)) { this.slow = 0.9; this.look(); } return out;
  }
  /** 还差几件（几样料加起来） */ short(i: number) { return SAYS[i].parts.reduce((n, p, j) => n + Math.max(0, p.need - this.have[i][j]), 0); }
  /** 凑几样的那种：头一样还没到手的是哪件，都齐了是 -1 */ lack(i: number) { const p = SAYS[i].parts[0]; return p.by === 'kinds' ? p.ids.find((t) => !this.s.cnt[t]) ?? -1 : -1; }
  /** 凑到几成 */ far01(i: number) { const P = SAYS[i].parts; return P.reduce((n, p, j) => n + Math.min(1, this.have[i][j] / p.need), 0) / P.length; }
  /** 挑一句最值得盯着凑的：凑到的成数高、眼下滚得动、料还够（球大了，太小的粘不上；下了地，桌上剩的够不着，都不算料）。已经在盯的那句占点便宜，免得牌子来回换 */
  private look() {
    const s = this.s, w = s.w, rest = this.rest.fill(0), near = this.near.fill(0), lim = s.R * TUNE.pick * 1.15, tiny = s.R * TUNE.tiny * 1.1, off = !!w.ST[0] && s.y - s.R < TABLE.y * 0.6; for (let i = 0; i < w.n; i++) if (w.ST[i] && w.S[i] > tiny && !(w.FL[i] & FL_FIXED) && !(off && w.Y[i] > TABLE.y - 0.01 && w.X[i] ** 2 + w.Z[i] ** 2 < TABLE.r ** 2)) { rest[w.T[i]]++; if (w.S[i] <= lim) near[w.T[i]]++; }
    this.held += 0.9; let best = -1, bs = 0.3, can = false, live = false; for (let i = 0; i < SAYS.length; i++) {
      if (this.done.includes(i)) continue; const P = SAYS[i].parts; let ok = true, ripe = 0;
      for (let j = 0; j < P.length && ok; j++) { const p = P[j], miss = p.need - this.have[i][j]; if (miss <= 0) { ripe++; continue; } if (p.by === 'combo' || p.by === 'knots') { if (miss > p.need * 0.45) ok = false; else ripe++; } else if (p.by === 'kinds') { let n = 0; for (const t of p.ids) if (!s.cnt[t] && near[t]) n++; if (n < miss) ok = false; else ripe++; } else if (p.by) { if (s.R < 12) ok = false; else ripe++; } else { let a = 0, b = 0; for (const t of p.ids) { a += rest[t]; b += near[t]; } if (a < miss) ok = false; else if (b >= miss) ripe++; } }
      if (ok && i === this.tonight) can = true; if (ok && i === this.aim) live = true; if (!ok || !ripe) continue; const v = this.far01(i) * (0.55 + (0.45 * ripe) / P.length) * (P[0].by === 'kinds' ? 0.6 : 1) /* 差哪几样牌子上说不清，让一让 */ + (i === this.tonight ? 0.2 : 0) + (i === this.aim ? 0.12 : 0); if (v > bs) { bs = v; best = i; }
    }
    if (best < 0 && can) best = this.tonight; /* 没什么好盯的，就还盯今晚那句；料都不够了才收牌子 */ if (best !== this.aim && !(live && this.held < 5)) { this.aim = best; this.held = 0; } // 挂上去的至少让人看五秒
  }
  /** 写上天的时候，底下报一报滚了多少 */
  tally(i: number): string { const S = SAYS[i], H = this.have[i]; return S.id === 'sifang' ? '东南西北，四头都到了' : S.id === 'baiwu' ? '连年兽也上天了' : S.id === 'liuliu' ? `一口气连滚\u00a0${H[0]}\u00a0件` : S.parts.map((p, j) => `${p.name}\u00a0${Math.round(H[j])}\u00a0${p.u}`).join('，') /* 只在逗号后头折行 */; }
  /** 上天的次序：今晚宜的那句打头，剩下的先写没上过天的，一样的话先写难得的。不然玩熟了每晚都是同样几句 */
  sky(): number[] { const k = (i: number) => (i === this.tonight ? 1e6 : SAYS[i].rare - 10 * (this.aired[i] || 0)); return this.done.slice().sort((a, b) => k(b) - k(a)); }
  /** 没凑成的里头，差得最少的一句：[第几句, 差哪一样, 差几件] */
  missed(): [number, number, number] | null {
    let b = -1, bv = 0.6; for (let i = 0; i < SAYS.length; i++) { if (this.done.includes(i) || SAYS[i].parts.some((p) => p.by && p.by !== 'kinds')) continue; const v = this.far01(i) - Math.min(20, this.short(i)) * 0.012; if (v > bv) { bv = v; b = i; } }
    if (b < 0) return null; let j = 0, m = -1; SAYS[b].parts.forEach((p, k) => { const n = p.need - this.have[b][k]; if (n > 0 && (m < 0 || n < m)) { m = n; j = k; } }); return SAYS[b].parts.filter((p, k) => p.need > this.have[b][k]).length > 1 ? null : [b, j, m];
  }
}
const NONE: number[] = [];
