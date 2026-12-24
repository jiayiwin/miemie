System.register(["cc"], function (_export, _context) {
  "use strict";

  var _cclegacy, _crd, seg, chars, cut;

  return {
    setters: [function (_cc) {
      _cclegacy = _cc.cclegacy;
    }],
    execute: function () {
      _crd = true;

      _cclegacy._RF.push({}, "0b295BmZUNK1KErCzaCs1/S", "text", undefined);

      /** 按“看得见的一个字”切开：表情、旗子、带肤色的手势都算一个，不会从中间切坏 */
      seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('zh', {
        granularity: 'grapheme'
      }) : null;

      _export("chars", chars = s => seg ? Array.from(seg.segment(s), x => x.segment) : [...s]);

      _export("cut", cut = (s, n) => chars(s).slice(0, n).join(''));

      _cclegacy._RF.pop();

      _crd = false;
    }
  };
});
//# sourceMappingURL=d8389a21e7575ec57aff3d8003d6336368efd563.js.map