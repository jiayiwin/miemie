# 羊气冲天：微信小游戏版

`dist-wx/` 是能用微信开发者工具直接打开的工程。单机，不联网，不收费，素材全在包里。

**做到哪一步了**：在自己写的模拟环境里从头玩到尾，横屏、竖屏、电脑窗口、断网、弱显卡、突然断掉再打开都试过。真机上，头一版在安卓的“真机调试”里总是闪退，没留下日志，原因没有坐实。所以这一版手机上改走省内存、少用微信自家功能的“稳当档”；再断会记下断在哪一步，自动换更省的一档。**2026 年 12 月 25 日在真手机上玩过一局，没断**；只有一局、一台手机，别的机型和 iPhone 还没试，怎么试看第三节。那一局是并进新玩法之前的版本；**12 月 27 日并进绕圈和凑吉祥话，12 月 31 日又并进新滚法（撞得翻、咚咚响、陀螺、风火轮），都只在模拟环境里跑过，真机要再从头玩一局**。

## 一、先办这几件事（要你本人）

最花时间的是备案，要等 11 到 22 个工作日，春节前还会停审。游戏可以边等边改，备案不能。

| 最晚什么时候 | 办什么 | 要点 |
|---|---|---|
| 12 月 25 日 | [注册小游戏账号](https://mp.weixin.qq.com)，做微信认证 | 类目选“游戏”，选了改不了。个人能办，认证费 30 元。不认证也能上线，但搜不到、转发不了 |
| 12 月 28 日 | 二级类目选“休闲”；适龄提示报 8+；在线确认《游戏自审自查报告》 | 适龄提示在“设置 → 基础设置 → 基本信息”，要提交审核，没设会拖住备案 |
| **2027 年 1 月 4 日** | 提交“小游戏备案”，网络类型选**单机** | 选单机只过这一道，选联网要过两道，赶不上。提交以后**名字和主体都不能改** |
| 1 月中旬 | 第一次提交版本审核 | 可以跟备案同时走。首个版本不能加急，正常一天 |
| 1 月 28 日 | 交最终版 | 2 月 3 日起按停审准备。2027 年的停审公告还没出，这是照 2025 年推的 |

- **名字**：“羊气冲天”四个字先去查重。被占了要换的话，标题、分享图、贺卡上的字都得一起换。
- **备案截图**：第一张要同时看得到《健康游戏忠告》、适龄提示和游戏名，竖着拿手机截载入页，正好三样都有。几张截图用同一台手机、同一个版本。功能至少写三个不重复的，比如：滚毛线球变大、滚到的东西凑成吉祥话、零点放烟花、烟花工坊自己放。
- **适龄提示**：载入页上的“8+”写在 `wx/ui/index.ts` 里。后台要是审成别的年龄段，这里要改成一样的，再重新打包。
- **头像**：[icon.png](wechat/icon.png)。分享图：[share.png](wechat/share.png)。
- **备案没下来也能给家里人玩**：开发者工具上传以后设成体验版，把人加成体验成员，个人账号最多 15 个。

## 二、在开发者工具里打开

什么都不想装，先看看样子：`npm run wx:try`，浏览器里会出来一个手机大小的框，正式包就在里面跑，鼠标当手指用。那是模拟的环境，不是微信，真机上的毛病在那里看不出来。

1. 装[微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)稳定版，用微信扫码登录。
2. 选“小游戏 → 导入项目”，目录选 `dist-wx`，别选 `wx`：那是源码，打不开，工具还会往里塞一份自己的配置。“详情 → 本地设置”里的“将 JS 编译成 ES5”“增强编译”不要勾，包已经压好了，再转一遍只会更大更慢。没有 AppID 就先领一个[测试号](https://developers.weixin.qq.com/minigame/dev/devtools/sandbox.html)，能真机预览，不能上传。
3. 拿到 AppID 以后写进工程，测试号的也要写。写一次就记住，不写的话，下次打包会把工具里填好的冲掉：

   ```
   node tools/build_wx.mjs --appid 你的AppID
   ```

4. 点“预览”，手机扫码。别用“真机调试”，原因看第三节。

要是工具说项目类型不对：`project.config.json` 里的 `compileType` 写的是 `game`，跟微信自家的[示例仓库](https://github.com/wechat-miniprogram/minigame-demo)一样，可[官方表格](https://developers.weixin.qq.com/minigame/dev/devtools/projectconfig.html)现在列的是 `minigame`，改成它再试。这一项写在 `tools/build_wx.mjs` 里。

**iPhone 要多做一步，不做的话打开多半只看到“画不出来”，能打开也会很卡**：登录小游戏后台，在“能力地图 → 生产提效包”开通高性能模式，然后这样打包：

```
node tools/build_wx.mjs --ios
```

这两条别写成 `npm run wx -- --ios` 这种样子：在 PowerShell 里 `--` 会被吞掉，后面的选项传不进去，也不报错。

`--ios` 只在真机预览和上传前加。有开发者反映，带着它开发者工具自己的模拟器会黑屏。

**尽早用自己的 AppID 真传一次**。现在主包 3.77 MB、合计 19.83 MB。官方文档写的上限是主包 4 MB、合计 30 MB，可有的旧页面写着 20 MB，只有传上去才知道你的账号按哪个算。贴图和音乐已经照着 20 MB 压过一轮；要是账号按 30 MB 算，可以把 `tools/wx_music.py` 里的码率调回 96，配乐的高音会亮一些。

## 三、在真手机上试

### 用“预览”，别用“真机调试”

“真机调试”是把手机上的游戏接到电脑的调试器上跑，还要传一份带源码的对照表，跟玩家手里的跑法不是一回事。官方给 Unity 小游戏写的[常见问题](https://developers.weixin.qq.com/minigame/dev/guide/game-engine/unity-webgl-transform/Design/DevelopmentQAList.html)也说，看真机效果要用“预览”。

先用“预览”玩满一局。要是“预览”好好的，只有“真机调试”会断，玩家就碰不到，可以先不管它。

想看报错：预览打开以后，点右上角 ···，找“打开调试”（新版微信收在“开发调试”里），重新进一次，屏幕上会多一个 vConsole 按钮。最前面那行 `[黑匣子]` 写着包的编号、微信版本、第几档，还有以前断过的几回。

### 突然断了

再打开一次。开发版和体验版会弹一张牌子“上回是突然断的”，写着断在哪一步、第几秒、滚了多少件、多少帧。**把它截下来，查原因最要紧的就是这个。** 正式版不弹，只悄悄换档。

换档是自动的，一档比一档省：

| 第几档 | 跑法 |
|---|---|
| 0 | 平时的跑法。音效只用最简单的两种节点，画面省内存 |
| 1 | 不放音效，只有配乐（安卓微信 8.0.38 以前，配乐跟音效走同一条路，这一档就完全不出声） |
| 2 | 再把画面压到最省：没有影子和倒影，清晰度低一点 |
| 3 | 连配乐也不放 |

没进标题就断的，直接到第 2 档；进去以后才断的，往下退一档。往后连着三回都好好的，会往上试一档，还没站稳又断，就不再升。换了新包从头算。

**从哪一档起不断了，就知道是谁惹的祸**：第 1 档就好了，是音效；第 2 档才好，是画面或者内存；第 3 档才好，是配乐的播放器。

想死守某一档来对比：在工具上方的编译模式里“添加编译模式”，启动参数填 `lv=3`（0 到 3 都行），再点“预览”，手机上[一样算数](https://developers.weixin.qq.com/minigame/dev/devtools/different.html)。

### 第 3 档也断，就抓系统的记录

安卓 11 以上，手机打开“USB 调试”连上电脑，断了以后马上跑这两条（电脑上要有 adb）：

```
adb shell dumpsys activity exit-info com.tencent.mm
```

```
adb logcat -b crash -d
```

第一条说系统为什么关掉它：`LOW_MEMORY` 是内存不够，`CRASH_NATIVE` 是微信自己的底层代码崩了，`ANR` 是卡死。第二条是崩的那一刻在做什么，里头要是有 `EJBindingCanvasContextWebGL::`，后面跟着的就是出事的显卡命令。

### 顺便看看这些

前面几条最可能出问题，因为官方没有保证，模拟环境也试不出来：

1. **iPhone**：物件会不会闪烁或错位（官方提过大批量绘制的毛病）；切到后台再回来，声音还在不在。
2. **安卓中低档机**：帧率，以及连玩三局会不会被微信关掉。最吃力的是连滚五十件烧成风火轮、圈住三件转成陀螺那几秒，留意卡不卡。画质会自己降，也能在设置里手动降。
3. 画面颜色、物件影子、羊毛边缘对不对。
4. 摇杆和炮仗两根手指同时按。右半边屏幕随便点也是放炮仗，看会不会误碰右上角的暂停和胶囊；手机振得烦不烦，设置里能关。
5. 横竖屏来回转，界面有没有被右上角胶囊挡住。
6. 贺卡弹出图片面板，能不能发给朋友、存下来。
7. 鸿蒙：能不能画出来，官方没写明。声音只有配乐，没有音效，因为官方写了鸿蒙暂时没有放音效要用的接口。
8. 电脑上的微信：窗口是 736×414 的横窗，暂时不能拖大。能拖大的开关（`resizable`）会连带打开平板旋转，还多一套大屏审核要求，要先在真平板和真电脑上试过再开。

出了问题，把手机型号、微信版本和截图给我，调试窗口里有红字也截下来。

## 四、跟网页版不一样的地方

| | 网页版 | 小游戏版 | 为什么 |
|---|---|---|---|
| 愿望、上天的字 | 自己打 | 从现成的吉祥话里挑 | 玩家自己打的字必须过微信的内容审核，那得有服务器 |
| 存贺卡 | 下载图片 | 弹出微信的图片面板，自己选发给谁、存不存 | 直接存相册要处理个人信息，选了单机就不能用 |
| 开场 | 闪光提醒 | 多了《健康游戏忠告》和适龄提示 | 平台要求 |
| 声音 | 自然的房间回声，分左右 | 苹果和电脑上用几路延迟仿出来的回声；安卓没有回声，也不分左右，配乐由微信自带的播放器放 | 微信没有那个接口；安卓的声音接口是微信自己写的，只用官方引擎也在用的那两种功能 |
| 贴图 | 原尺寸 | 缩小并改成 JPG | 包有大小上限 |

羊册、纪录、设置只存在手机本地，换手机不会跟过去。

以后要是想加排行榜、自己打字、存到云上，都得从“单机”改成“联网”，要多一道备案，还要有服务器。

## 五、改了东西怎么重新打包

代码改在 `src/`（跟网页版共用）和 `wx/`（小游戏专用）里。别直接改 `dist-wx/`，每次打包都整个重写。打完包回开发者工具点“编译”，看到的就是新的。

| 改了什么 | 跑什么 |
|---|---|
| 代码 | `npm run wx` |
| 界面文案 | `python tools/wx_assets.py --only font`，再 `npm run wx`（字体只带用到的字） |
| 模型、贴图、界面图 | `python tools/wx_assets.py`，再 `npm run wx` |
| 音乐 | `python tools/wx_music.py`，再 `npm run wx`（要有 ffmpeg，还要 `assets-src/music` 里的原件，仓库里没有） |
| 音效 | `node tools/wx_audio.mjs`，再 `npm run wx`（要有 ffmpeg 和 Chrome） |

转好的素材在 `build/wx/pkg/`，跟着仓库走，换了电脑装好依赖直接 `npm run wx` 就能打包。重跑过上面哪一条，记得把这个目录里的变化一起提交。

打包以后在模拟环境里过一遍（要有 Chrome）：

```
node tools/build_wx.mjs --probe --out build/wx/min
node tools/wxsim/play.mjs --root build/wx/min --q plat=android # 用手指从头玩到尾，加 --size 844x390 是横屏，--q "plat=android&lv=2" 是第 2 档
node tools/wxsim/edge.mjs                                     # 断网、转屏、切后台、电脑窗口
node tools/wxsim/edge.mjs --only 显卡,没三维,内存,断画,毛毡
node tools/wxsim/edge.mjs --only 退档,记账,真断                       # 突然断了再打开：记没记下来，换没换档
node tools/wxsim/edge.mjs --only 转晚,转旧,转哑,转死,胶囊晚,横着开,转后结算
node tools/wxsim/edge.mjs --only 扩展,着色器,鸿蒙,旧安卓,补音量,贺卡坏
node tools/wxsim/edge.mjs --only 连点,平板,矮窗,切走,鸿蒙对时
node tools/wxsim/leak.mjs                                     # 连玩五局，看内存涨不涨
node tools/wxsim/long.mjs --q plat=android                     # 机器人原速玩一整局，约九分钟，看卡不卡
node tools/wxsim/final.mjs                                    # 拿 dist-wx 里的正式包原样玩一遍
```

代码在 `wx/`：`main.ts` 是入口，`dom/` 是自己写的界面引擎（小游戏里没有网页，按钮、排版、动画、文字都得自己画），`audio/` 是声音，`ui/` 是界面上改动的地方，`mode.ts` 是那四档，`lite.ts` 是画面怎么省，`box.ts` 是黑匣子。游戏本身跟网页版共用 `src/`。

## 六、为什么不换 Cocos

`cocos` 分支试过用 Cocos Creator 3.8.8 重做，看下来不换：

- **那边只搬了玩法**。没有烟花和引线烧回来的结尾，没有音效，房子和镜头也没做，桌边的东西只画出头 140 件，剩下的看不见却撞得到。要做到现在的样子，等于画面、烟花、界面、声音全部重写。
- **换引擎治不了闪退**。Cocos 在微信里用的是同一套 WebGL、同一个内存上限，声音也走微信自己的接口。官方也不绑定引擎。
- **那个分支的 `build/wechatgame` 先别上传**。它的 `game.js` 开头有一段七十多 KB 的混淆代码，不是我们写的，是那台 Mac 上 Cocos 的扩展 `runtime-bridge` 每次打包自动塞进去的。里头写着到了日子、在某些渠道强制退出游戏的规则，眼下没有针对微信的，但来历没查清。这个目录后来跟着合并进了 `main`（`cocos-game/`，两千多个文件、110 MB），`dist-wx` 里没有这段。

## 七、依据

官方页面，2026 年 12 月查的：

- [接入流程](https://developers.weixin.qq.com/minigame/introduction/guide/)、[单机和联网](https://developers.weixin.qq.com/minigame/introduction/guide/nrjs.html)、[类目](https://developers.weixin.qq.com/minigame/introduction/guide/type.html)、[适龄提示](https://developers.weixin.qq.com/minigame/introduction/guide/slts.html)、[备案截图怎么交](https://developers.weixin.qq.com/community/minigame/doc/0000aa2fa4ce004604428c9dc63401)
- [运营规范](https://developers.weixin.qq.com/minigame/product/)、[常见驳回原因](https://developers.weixin.qq.com/minigame/product/reject.html)、[2025 年春节停审公告](https://developers.weixin.qq.com/community/minigame/doc/000ce0df4749601f3eb2059726bc01)
- [代码包大小和后缀](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/code-package.html)、[iPhone 高性能模式](https://developers.weixin.qq.com/minigame/dev/guide/performance/perf-high-performance.html)、[高性能+](https://developers.weixin.qq.com/minigame/dev/guide/performance/perf-high-performance-plus.html)、[WebGL 2](https://developers.weixin.qq.com/minigame/dev/guide/game-engine/unity-webgl-transform/Design/WebGL2.html)

字体是[站酷快乐体](https://github.com/googlefonts/zcool-kuaile)和[霞鹜文楷](https://github.com/lxgw/LxgwWenKai)，都是 OFL 许可，可以商用和放进游戏。只留了用到的字，版权和许可声明写在字体文件里。

提审时会问的几样：引擎填 three.js；苹果开发者账号是必填，没有就填邮箱；版本描述里可以附上 [three.js](https://github.com/mrdoob/three.js/releases) 的链接，说明用了公开的代码库。
