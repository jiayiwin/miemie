System.register(["__unresolved_0", "cc", "__unresolved_1"], function (_export, _context) {
  "use strict";

  var _reporterNs, _cclegacy, CATALOG, World, _crd, FL_SUSAN, FL_HANG, FL_FIXED, FL_LIE, cyl, box, TABLE, effSize, LAKE, YARD, STREET, SQUARE;

  /** 每种物件的碰撞形状（未缩放，米） */
  function shapesOf(id, d) {
    var def = (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
      error: Error()
    }), CATALOG) : CATALOG).find(c => c.id === id);
    var h = d.hy * 2;

    switch (id) {
      case 'table':
        return [cyl(TABLE.r, 0.69, TABLE.y), cyl(0.22, 0, 0.69)];

      case 'wall':
        return [box(d.hx, d.hz, 0, h * 4)];
      // 碰撞做得比看上去高：滚不动它的球不能一蹦一蹦地翻出院子

      case 'gate':
        return [box(d.hx * 0.21, d.hz * 0.75, 0, h * 0.66, -d.hx * 0.72), box(d.hx * 0.21, d.hz * 0.75, 0, h * 0.66, d.hx * 0.72), box(d.hx, d.hz, h * 0.68, h), box(d.hx * 0.55, d.hz * 0.12, 0, 0.13)];

      case 'arch':
        return [-0.86, -0.36, 0.36, 0.86].map(f => cyl(d.hx * 0.085, 0, h * 0.62, d.hx * f)).concat([box(d.hx, d.hz * 0.8, h * 0.6, h)]);

      case 'plumtree':
        return [cyl(Math.max(d.hx, d.hz) * 0.17, 0, h * 0.42), cyl(Math.max(d.hx, d.hz) * 0.6, h * 0.42, h * 0.9)];

      case 'lamppost':
        return [cyl(Math.min(d.hx, d.hz) * 0.8, 0, h * 0.9)];

      case 'lantern':
        return [cyl(Math.max(d.hx, d.hz) * 0.85, h * 0.25, h)];

      case 'bridge':
        return [box(d.hx * 0.95, d.hz * 0.9, 0, h * 0.62)];

      case 'ferris':
        return [box(d.hx * 0.55, d.hz * 0.9, 0, h * 0.95)];

      case 'hill':
      case 'sheep_hill':
        return [cyl(Math.max(d.hx, d.hz) * 0.82, 0, h * 0.45), cyl(Math.max(d.hx, d.hz) * 0.5, h * 0.45, h * 0.9)];
    }

    if (def.col === 'box') return [box(d.hx * 0.94, d.hz * 0.94, 0, h * 0.94)];
    return [cyl((d.hx + d.hz) * 0.5 * 0.9, 0, h * 0.96)];
  }
  /** 有效半尺寸：等体积立方体的一半边长，扁长物件更容易滚走 */


  /** 地形：中间一大片平地，外圈是山 */
  function groundHeight(x, z) {
    var r = Math.hypot(x, z);
    if (r < 470) return 0;
    var t = Math.min(1, (r - 470) / 330),
        a = Math.atan2(z, x);
    var n = 0.55 + 0.25 * Math.sin(a * 5 + 1.3) + 0.2 * Math.sin(a * 11 + r * 0.008);
    return t * t * (3 - 2 * t) * 150 * n;
  }

  function _reportPossibleCrUseOfCATALOG(extras) {
    _reporterNs.report("CATALOG", "./catalog", _context.meta, extras);
  }

  _export({
    shapesOf: shapesOf,
    World: void 0,
    groundHeight: groundHeight
  });

  return {
    setters: [function (_unresolved_) {
      _reporterNs = _unresolved_;
    }, function (_cc) {
      _cclegacy = _cc.cclegacy;
    }, function (_unresolved_2) {
      CATALOG = _unresolved_2.CATALOG;
    }],
    execute: function () {
      _crd = true;

      _cclegacy._RF.push({}, "11ab7uz8mdCp67uSMGIAXqT", "world", undefined);
      /** 世界数据：上千个物件用平铺数组存，模拟和渲染共用。不依赖 three，方便在命令行里跑机器人。 */


      _export("FL_SUSAN", FL_SUSAN = 1);

      _export("FL_HANG", FL_HANG = 2);

      _export("FL_FIXED", FL_FIXED = 4);

      _export("FL_LIE", FL_LIE = 8);

      cyl = function cyl(r, y0, y1, ox, oz) {
        if (ox === void 0) {
          ox = 0;
        }

        if (oz === void 0) {
          oz = 0;
        }

        return {
          box: false,
          r,
          hx: 0,
          hz: 0,
          y0,
          y1,
          ox,
          oz
        };
      };

      box = function box(hx, hz, y0, y1, ox, oz) {
        if (ox === void 0) {
          ox = 0;
        }

        if (oz === void 0) {
          oz = 0;
        }

        return {
          box: true,
          r: 0,
          hx,
          hz,
          y0,
          y1,
          ox,
          oz
        };
      };

      _export("TABLE", TABLE = {
        r: 1.15,
        y: 0.75,
        susanR: 0.5,
        susanY: 0.778,
        susanW: 0.1
      });

      _export("effSize", effSize = (id, d) => {
        var _def$k;

        var def = (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
          error: Error()
        }), CATALOG) : CATALOG).find(c => c.id === id);
        return Math.cbrt(d.hx * d.hy * d.hz) * ((_def$k = def.k) != null ? _def$k : 1);
      });

      _export("World", World = class World {
        constructor(dims, list) {
          this.n = 0;
          this.cap = void 0;
          this.T = void 0;
          this.ST = void 0;
          this.FL = void 0;
          this.X = void 0;
          this.Y = void 0;
          this.Z = void 0;
          this.YAW = void 0;
          this.PIT = void 0;
          this.ROL = void 0;
          this.SC = void 0;
          this.S = void 0;
          this.BR = void 0;
          this.H = void 0;

          /** 出生点，给会动的羊和转盘用 */
          this.HX = void 0;
          this.HZ = void 0;
          this.shapes = void 0;
          this.lie = void 0;
          this.dims = void 0;
          var c = this.cap = list.length + 64;
          this.T = new Uint8Array(c);
          this.ST = new Uint8Array(c);
          this.FL = new Uint8Array(c);

          var f = () => new Float32Array(c);

          this.X = f();
          this.Y = f();
          this.Z = f();
          this.YAW = f();
          this.PIT = f();
          this.ROL = f();
          this.SC = f();
          this.S = f();
          this.BR = f();
          this.H = f();
          this.HX = f();
          this.HZ = f();
          this.dims = (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
            error: Error()
          }), CATALOG) : CATALOG).map(d => {
            var v = dims[d.id];
            if (!v) throw new Error('缺尺寸 ' + d.id);
            return v;
          });
          this.shapes = (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
            error: Error()
          }), CATALOG) : CATALOG).map((d, i) => shapesOf(d.id, this.dims[i]));
          this.lie = this.dims.map(d => [box(d.hx * 0.94, d.hy * 0.94, 0, d.hz * 2)]);
          var eff = (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
            error: Error()
          }), CATALOG) : CATALOG).map((d, i) => effSize(d.id, this.dims[i]));

          for (var p of list) {
            var i = this.n++,
                d = this.dims[p.t];
            this.T[i] = p.t;
            this.ST[i] = 1;
            this.FL[i] = p.fl;
            this.X[i] = this.HX[i] = p.x;
            this.Y[i] = p.y;
            this.Z[i] = this.HZ[i] = p.z;
            this.YAW[i] = p.yaw;
            this.PIT[i] = p.pitch;
            this.ROL[i] = p.roll;
            this.SC[i] = p.sc;
            this.S[i] = eff[p.t] * p.sc;
            var lie = p.fl & FL_LIE;
            this.BR[i] = Math.hypot(d.hx, lie ? d.hy : d.hz) * p.sc;
            this.H[i] = (lie ? d.hz : d.hy) * 2 * p.sc;
          }
        }

      });

      _export("LAKE", LAKE = {
        x: 262,
        z: 118,
        r: 98
      });

      _export("YARD", YARD = {
        x0: -7.6,
        x1: 7.6,
        z0: -8.2,
        z1: 8.6
      });

      _export("STREET", STREET = {
        x: 9,
        z0: 14,
        z1: 214
      });

      _export("SQUARE", SQUARE = {
        x: 0,
        z: 122,
        r: 27
      });

      _cclegacy._RF.pop();

      _crd = false;
    }
  };
});
//# sourceMappingURL=9c785f49821e24edf7ca270bff82d206edd8d014.js.map