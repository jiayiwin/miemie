System.register(["cc"], function (_export, _context) {
  "use strict";

  var _cclegacy, Rng, _crd, TAU, clamp, sat, lerp, invlerp, remap, smooth, damp, angDiff, dampAng, easeOut, easeInOut, easeBack, sizeText;

  _export("Rng", void 0);

  return {
    setters: [function (_cc) {
      _cclegacy = _cc.cclegacy;
    }],
    execute: function () {
      _crd = true;

      _cclegacy._RF.push({}, "80858QEtktNqaDuU6wGBKMZ", "math", undefined);

      _export("TAU", TAU = Math.PI * 2);

      _export("clamp", clamp = (x, a, b) => x < a ? a : x > b ? b : x);

      _export("sat", sat = x => x < 0 ? 0 : x > 1 ? 1 : x);

      _export("lerp", lerp = (a, b, t) => a + (b - a) * t);

      _export("invlerp", invlerp = (a, b, x) => sat((x - a) / (b - a)));

      _export("remap", remap = (x, a, b, c, d) => c + (d - c) * invlerp(a, b, x));

      _export("smooth", smooth = (a, b, x) => {
        var t = invlerp(a, b, x);
        return t * t * (3 - 2 * t);
      });
      /** 与帧率无关的指数逼近 */


      _export("damp", damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt));

      _export("angDiff", angDiff = (a, b) => {
        var d = (b - a) % TAU;
        if (d > Math.PI) d -= TAU;
        if (d < -Math.PI) d += TAU;
        return d;
      });

      _export("dampAng", dampAng = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt)));

      _export("easeOut", easeOut = function easeOut(t, p) {
        if (p === void 0) {
          p = 3;
        }

        return 1 - Math.pow(1 - sat(t), p);
      });

      _export("easeInOut", easeInOut = t => {
        t = sat(t);
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      });

      _export("easeBack", easeBack = t => {
        t = sat(t);
        var c = 1.70158;
        return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
      });
      /** 可复现随机数（mulberry32） */


      _export("Rng", Rng = class Rng {
        constructor(seed) {
          if (seed === void 0) {
            seed = 20270206;
          }

          this.s = void 0;

          this.next = () => {
            this.s = this.s + 0x6d2b79f5 >>> 0;
            var t = this.s;
            t = Math.imul(t ^ t >>> 15, t | 1);
            t ^= t + Math.imul(t ^ t >>> 7, t | 61);
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
          };

          this.range = (a, b) => a + (b - a) * this.next();

          this.int = n => Math.floor(this.next() * n);

          this.pick = a => a[Math.floor(this.next() * a.length)];

          this.sign = () => this.next() < 0.5 ? -1 : 1;

          this.gauss = () => {
            var u = 1 - this.next(),
                v = this.next();
            return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
          };

          this.shuffle = a => {
            for (var i = a.length - 1; i > 0; i--) {
              var j = Math.floor(this.next() * (i + 1));
              [a[i], a[j]] = [a[j], a[i]];
            }

            return a;
          };

          this.s = seed >>> 0;
        }

      });
      /** 直径的中文读法：毫米级精度到公里 */


      _export("sizeText", sizeText = r => {
        var d = r * 2;
        if (d < 1) return [(d * 100).toFixed(d < 0.1 ? 1 : 0), '厘米'];
        if (d < 10) return [d.toFixed(2), '米'];
        return [d.toFixed(1), '米'];
      });

      _cclegacy._RF.pop();

      _crd = false;
    }
  };
});
//# sourceMappingURL=9a7e22b06cbd7fec50c8bb6d8a1aaa852426c35d.js.map