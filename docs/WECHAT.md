# 羊气冲天：微信小游戏版

`dist-wx/` 是能用微信开发者工具直接打开的工程。单机，不联网，不收费，素材全在包里。

**做到哪一步了**：在自己写的模拟环境里从头玩到尾，横屏、竖屏、电脑窗口、断网、弱显卡、闪退重开都试过。**没有在真的微信开发者工具和手机里跑过**，本机没装开发者工具，也没有 AppID。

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
- **备案截图**：第一张要同时看得到《健康游戏忠告》、适龄提示和游戏名，竖着拿手机截载入页，正好三样都有。几张截图用同一台手机、同一个版本。功能至少写三个不重复的，比如：滚毛线球变大、零点放烟花、烟花工坊自己放。
- **适龄提示**：载入页上的“8+”写在 `wx/ui/index.ts` 里。后台要是审成别的年龄段，这里要改成一样的，再重新打包。
- **头像**：[icon.png](wechat/icon.png)。分享图：[share.png](wechat/share.png)。
- **备案没下来也能给家里人玩**：开发者工具上传以后设成体验版，把人加成体验成员，个人账号最多 15 个。

## 二、在开发者工具里打开

什么都不想装，先看看样子：`npm run wx:try`，浏览器里会出来一个手机大小的框，正式包就在里面跑，鼠标当手指用。那是模拟的环境，不是微信，真机上的毛病在那里看不出来。

1. 装[微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)稳定版，用微信扫码登录。
2. 选“小游戏 → 导入项目”，目录选 `dist-wx`。没有 AppID 就先领一个[测试号](https://developers.weixin.qq.com/minigame/dev/devtools/sandbox.html)，能真机预览，不能上传。
3. 有了 AppID，写进工程（写一次就记住）：

   ```
   npm run wx -- --appid 你的AppID
   ```

4. 点“预览”，手机扫码。

要是工具说项目类型不对：`project.config.json` 里的 `compileType` 写的是 `game`，跟微信自家的[示例仓库](https://github.com/wechat-miniprogram/minigame-demo)一样，可[官方表格](https://developers.weixin.qq.com/minigame/dev/devtools/projectconfig.html)现在列的是 `minigame`，改成它再试。这一项写在 `tools/build_wx.mjs` 里。

**iPhone 要多做一步，不做的话打开多半只看到“画不出来”，能打开也会很卡**：登录小游戏后台，在“能力地图 → 生产提效包”开通高性能模式，然后这样打包：

```
npm run wx -- --ios
```

`--ios` 只在真机预览和上传前加。有开发者反映，带着它开发者工具自己的模拟器会黑屏。

**尽早用自己的 AppID 真传一次**。现在主包 3.86 MB、合计 26.7 MB。官方文档写的上限是主包 4 MB、合计 30 MB，可有的旧页面写着 20 MB，只有传上去才知道你的账号按哪个算。万一是 20 MB，要再压一轮贴图和音乐。

## 三、真机上先看这些

前面几条最可能出问题，因为官方没有保证，模拟环境也试不出来：

1. **iPhone**：物件会不会闪烁或错位（官方提过大批量绘制的毛病）；切到后台再回来，声音还在不在。
2. **安卓中低档机**：帧率，以及连玩三局会不会被微信关掉。画质会自己降，也能在设置里手动降。
3. 画面颜色、物件影子、羊毛边缘对不对。
4. 摇杆和炮仗两根手指同时按。
5. 横竖屏来回转，界面有没有被右上角胶囊挡住。
6. 贺卡弹出图片面板，能不能发给朋友、存下来。
7. 鸿蒙：能不能画出来，官方没写明。声音只有配乐，没有音效，因为官方写了鸿蒙暂时没有放音效要用的接口。
8. 电脑上的微信：窗口是 736×414 的横窗，暂时不能拖大。能拖大的开关（`resizable`）会连带打开平板旋转，还多一套大屏审核要求，要先在真平板和真电脑上试过再开。

出了问题，把手机型号、微信版本和截图给我。要是能打开调试（右上角 ··· → 开发调试），把红字也截下来。

## 四、跟网页版不一样的地方

| | 网页版 | 小游戏版 | 为什么 |
|---|---|---|---|
| 愿望、上天的字 | 自己打 | 从现成的吉祥话里挑 | 玩家自己打的字必须过微信的内容审核，那得有服务器 |
| 存贺卡 | 下载图片 | 弹出微信的图片面板，自己选发给谁、存不存 | 直接存相册要处理个人信息，选了单机就不能用 |
| 开场 | 闪光提醒 | 多了《健康游戏忠告》和适龄提示 | 平台要求 |
| 声音 | 自然的房间回声 | 用几路延迟仿出来的回声 | 微信没有那个接口 |
| 贴图 | 原尺寸 | 缩小并改成 JPG | 包有大小上限 |

羊册、纪录、设置只存在手机本地，换手机不会跟过去。

以后要是想加排行榜、自己打字、存到云上，都得从“单机”改成“联网”，要多一道备案，还要有服务器。

## 五、改了东西怎么重新打包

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
node tools/wxsim/play.mjs --root build/wx/min                 # 用手指从头玩到尾，加 --size 844x390 是横屏
node tools/wxsim/edge.mjs                                     # 断网、转屏、切后台、电脑窗口
node tools/wxsim/edge.mjs --only 显卡,没三维,闪退,内存,断画
node tools/wxsim/edge.mjs --only 转晚,转旧,转哑,转死,胶囊晚,横着开,转后结算
node tools/wxsim/edge.mjs --only 扩展,着色器,鸿蒙,补音量,贺卡坏
node tools/wxsim/edge.mjs --only 连点,平板,矮窗,切走,鸿蒙对时
node tools/wxsim/leak.mjs                                     # 连玩五局，看内存涨不涨
node tools/wxsim/long.mjs                                     # 机器人原速玩一整局，约九分钟，看卡不卡
node tools/wxsim/final.mjs                                    # 拿 dist-wx 里的正式包原样玩一遍
```

代码在 `wx/`：`main.ts` 是入口，`dom/` 是自己写的界面引擎（小游戏里没有网页，按钮、排版、动画、文字都得自己画），`audio/` 是声音，`ui/` 是界面上改动的地方。游戏本身跟网页版共用 `src/`。

## 六、依据

官方页面，2026 年 12 月查的：

- [接入流程](https://developers.weixin.qq.com/minigame/introduction/guide/)、[单机和联网](https://developers.weixin.qq.com/minigame/introduction/guide/nrjs.html)、[类目](https://developers.weixin.qq.com/minigame/introduction/guide/type.html)、[适龄提示](https://developers.weixin.qq.com/minigame/introduction/guide/slts.html)、[备案截图怎么交](https://developers.weixin.qq.com/community/minigame/doc/0000aa2fa4ce004604428c9dc63401)
- [运营规范](https://developers.weixin.qq.com/minigame/product/)、[常见驳回原因](https://developers.weixin.qq.com/minigame/product/reject.html)、[2025 年春节停审公告](https://developers.weixin.qq.com/community/minigame/doc/000ce0df4749601f3eb2059726bc01)
- [代码包大小和后缀](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/code-package.html)、[iPhone 高性能模式](https://developers.weixin.qq.com/minigame/dev/guide/performance/perf-high-performance.html)、[高性能+](https://developers.weixin.qq.com/minigame/dev/guide/performance/perf-high-performance-plus.html)、[WebGL 2](https://developers.weixin.qq.com/minigame/dev/guide/game-engine/unity-webgl-transform/Design/WebGL2.html)

字体是[站酷快乐体](https://github.com/googlefonts/zcool-kuaile)和[霞鹜文楷](https://github.com/lxgw/LxgwWenKai)，都是 OFL 许可，可以商用和放进游戏。只留了用到的字，版权和许可声明写在字体文件里。

提审时会问的几样：引擎填 three.js；苹果开发者账号是必填，没有就填邮箱；版本描述里可以附上 [three.js](https://github.com/mrdoob/three.js/releases) 的链接，说明用了公开的代码库。
