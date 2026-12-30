/** 只有试玩版才有的东西：标题页多一块小牌子，新旧两种滚法换着玩、换着比。
 *  正式版里 TRIAL 是 false，打包时用到它的地方整段去掉；打试玩包时改成 true（见 docs/UPGRADE.md） */
export const TRIAL = false;
/** 牌子上写什么、点了说什么；次序就是 rolling() 认的 0、1、2 */
export const ROLLS: readonly (readonly [string, string])[] = [['旧滚法', '换回旧滚法，跟正式版一样滚。'], ['新滚法', '新滚法：撞得翻，咚咚响，会打转，着得了火。'], ['蹦跳滚法', '再加三样：踩鼓弹，蹦过去，半空砸。']];
const KEY = 'baang.roll';
export const lastRoll = () => { try { const v = localStorage.getItem(KEY); return v === '0' ? 0 : v === '2' ? 2 : 1; } catch { return 1; } };
export const keepRoll = (m: number) => { try { localStorage.setItem(KEY, String(m)); } catch { /* 隐私模式 */ } };
