# -*- coding: utf-8 -*-
"""愿望是玩家自己写的，kuaile.woff2 只收了文案里出现过的字。这里把没收的一级常用字和常见人名用字另裁一包：
public/data/ui_kuaile2.woff2，写到了浏览器才下载；哪些字在里面，按国标码顺序记成位图放进 src/ui/kuaile2.ts。
tools/fonts.py 重裁过之后跟着跑一次：python src/ui/build/ui_fonts.py"""
import base64, glob, os, sys
sys.path.insert(0, 'tools')
from concurrent.futures import ProcessPoolExecutor
from fontTools.ttLib import TTFont
import fonts

# 二级字里常见的人名、祝福、吃食用字
NAMES = ('昊梓萱睿琪璇妍婷倩馨煜晟宸沐汐芷蕊茜鑫淼焱珺玥琦璐瑾嫣娅婧妮媛翊霏雯霖霆骏佳俪俊倪傣儒冉凇凯劭勖卿叡咏哲喆嘉囡圳坤垚埕堃墨奕妤妘妞姝姗姣娆娇娜娟婉婵嬅嬿孜宥宓宬寰岚峤峻崴嵘嵩崧巍帧'
         '庭廷弈彤彦彧徵忻怡恬恺悦悠惠慧懿抒捷政敏旎旖昀昕昱晏晔晗晞晴暄暖暻曦朔朗杉杨柠栀栩桐桢桦梵楠榕槿樱欣歆沁沅沛泓泽洛洲浚浩涓涛涵淇淳渊渝湘湛溪溢滢漪潇潞澄澈澍澜瀚灏炅炫炜炯烁烨煊煦熠燊燕爽玮玲珂珉珊珏珞珩珮珺琅琛琨琬琮琰琳琴琼瑄瑗瑛瑜瑞瑷璋璎璞璟甄甜畅皓皙盈睦睫睿祎祺禧秉稔穆竣笙筠筱箐箫粲綦绮绫缤罡翀翎翔翩翰耀聪肇胤臻舒航艺艾芊芙芮芸苒苓苡若英茉茗茵荔荞荷莉莎莹莺菀菁菡菲萌葳蒂蓁蓉蓓蔓蔚蕙蕾薇薏藜蘅虞蛟蝶衡裴覃誉谧谦贇赫赟跃轶辕辰迪逸遥邈邦郁郗郡郦钊钧钰铄铖铠锋锐锦镇镕闫阎阮陇隽雁雅雍霄霓霞露霁靓靖静韵韬颀颂颐颖飒飞馥骁骅骐骞骥鸿鹃鹏鹤鹭麒麟黎黛鼎龢'
         '饺饴馄饨饕餮馍馒馕粽糍粑粿酥酪醪糟鲍鳗鲈鲤鳜虾蟹蚝螃榴梿柚橙桔榛枇杷芒椰菠萝荔枝蓝莓莴笋豌豆腐煲焖炖煨煸爆炸烩焗吆嗨嘿哟哇呀嘛啦咯嗷喵汪哞咚锵噼啪啵叮当哐咣喔喂嗯哒嘟噔噜呦嘻嘎咔唠嗑瞅俩仨嘞咧啰咪犇羴鱻祯祎禛禄瑕璧琉璃玳瑁珐琅麋麝貔貅獬豸饕鳯鹊鸢鹂鹦鹉鸳鸯凫蝠蝉蜻蜓萤螽蟋蟀茉莉牡丹芍药蔷薇玫瑰茱萸杏桃李梅兰竹菊松柏榆柳桂槐')

def order():
    """国标码一、二级汉字的顺序（B0A1 起，每区 94 个，空位也占一格）"""
    o = []
    for a in range(0xB0, 0xF8):
        for b in range(0xA1, 0xFF):
            try: o.append(ord(bytes([a, b]).decode('gb2312')))
            except UnicodeDecodeError: o.append(0)
    return o

if __name__ == '__main__':
    os.makedirs('build', exist_ok=True); o = order(); have = set(TTFont('public/data/kuaile.woff2').getBestCmap()); want = {c for i, c in enumerate(o) if c and (i < 40 * 94 or chr(c) in NAMES)} - have
    with ProcessPoolExecutor(8) as ex: fonts.build('ui_kuaile2', sorted(glob.glob('node_modules/@fontsource/zcool-kuaile/files/*-400-normal.woff2')), want, ex)
    got = set(TTFont('public/data/ui_kuaile2.woff2').getBestCmap()); bits = bytearray((len(o) + 7) // 8)
    for i, c in enumerate(o):
        if c in got: bits[i >> 3] |= 1 << (i & 7)
    s = base64.b64encode(bytes(bits)).decode()
    open('src/ui/kuaile2.ts', 'w', encoding='utf-8', newline='\n').write(f"""/** 自动生成：python src/ui/build/ui_fonts.py。ui_kuaile2.woff2 里有哪些字（国标码顺序的位图） */
const BITS = '{s}';
/** 展开成 unicode-range */
export function range(): string {{
  const b = atob(BITS), g = new Uint8Array(72 * 95 * 2); let k = 0; for (let a = 0; a < 72; a++) {{ for (let c = 0; c < 94; c++) {{ g[k++] = 0xb0 + a; g[k++] = 0xa1 + c; }} g[k++] = 10; g[k++] = 10; }}
  const rows = new TextDecoder('gbk').decode(g).split('\\n\\n'), u: number[] = []; for (let a = 0; a < 72; a++) for (let c = 0; c < 94; c++) {{ const i = a * 94 + c; if ((b.charCodeAt(i >> 3) >> (i & 7)) & 1) u.push(rows[a].charCodeAt(c)); }}
  u.sort((x, y) => x - y); const o: string[] = []; for (let i = 0; i < u.length; ) {{ let j = i; while (u[j + 1] === u[j] + 1) j++; o.push('U+' + u[i].toString(16) + (j > i ? '-' + u[j].toString(16) : '')); i = j + 1; }} return o.join(',');
}}
""")
    print('常用字包', len(got), '字', os.path.getsize('public/data/ui_kuaile2.woff2') // 1024, 'KB，位图', len(s), '字节')
