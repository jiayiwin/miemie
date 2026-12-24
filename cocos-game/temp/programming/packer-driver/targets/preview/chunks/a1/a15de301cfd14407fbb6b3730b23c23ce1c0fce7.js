System.register(["__unresolved_0", "cc", "__unresolved_1", "__unresolved_2"], function (_export, _context) {
  "use strict";

  var _reporterNs, _cclegacy, __checkObsolete__, __checkObsoleteInNamespace__, sys, cut, SHEEP_IDS, _crd, KEY, loadSave, putSave;

  function _reportPossibleCrUseOfcut(extras) {
    _reporterNs.report("cut", "../core/text", _context.meta, extras);
  }

  function _reportPossibleCrUseOfSHEEP_IDS(extras) {
    _reporterNs.report("SHEEP_IDS", "../level/catalog", _context.meta, extras);
  }

  return {
    setters: [function (_unresolved_) {
      _reporterNs = _unresolved_;
    }, function (_cc) {
      _cclegacy = _cc.cclegacy;
      __checkObsolete__ = _cc.__checkObsolete__;
      __checkObsoleteInNamespace__ = _cc.__checkObsoleteInNamespace__;
      sys = _cc.sys;
    }, function (_unresolved_2) {
      cut = _unresolved_2.cut;
    }, function (_unresolved_3) {
      SHEEP_IDS = _unresolved_3.SHEEP_IDS;
    }],
    execute: function () {
      _crd = true;

      _cclegacy._RF.push({}, "557caXeB/xJqo64WgXUXjCB", "save", undefined);
      /** 存档：最好成绩、羊册、愿望（使用 Cocos sys.localStorage，兼容微信小游戏与多端） */


      __checkObsolete__(['sys']);

      KEY = "baang.save.1";

      _export("loadSave", loadSave = () => {
        var d = {
          bestR: 0,
          seen: (_crd && SHEEP_IDS === void 0 ? (_reportPossibleCrUseOfSHEEP_IDS({
            error: Error()
          }), SHEEP_IDS) : SHEEP_IDS).map(() => false),
          wish: "羊年大吉",
          plays: 0
        };

        try {
          var raw = sys.localStorage.getItem(KEY);
          var j = raw ? JSON.parse(raw) : null;

          if (j) {
            d.bestR = +j.bestR || 0;
            d.plays = +j.plays || 0;
            if (typeof j.wish === "string" && j.wish) d.wish = (_crd && cut === void 0 ? (_reportPossibleCrUseOfcut({
              error: Error()
            }), cut) : cut)(j.wish, 8);
            if (Array.isArray(j.seen)) d.seen = (_crd && SHEEP_IDS === void 0 ? (_reportPossibleCrUseOfSHEEP_IDS({
              error: Error()
            }), SHEEP_IDS) : SHEEP_IDS).map((_, i) => !!j.seen[i]);
          }
        } catch (_unused) {
          /* 没有存档 */
        }

        return d;
      });

      _export("putSave", putSave = s => {
        try {
          sys.localStorage.setItem(KEY, JSON.stringify(s));
        } catch (_unused2) {
          /* 存不了就算了 */
        }
      });

      _cclegacy._RF.pop();

      _crd = false;
    }
  };
});
//# sourceMappingURL=a15de301cfd14407fbb6b3730b23c23ce1c0fce7.js.map