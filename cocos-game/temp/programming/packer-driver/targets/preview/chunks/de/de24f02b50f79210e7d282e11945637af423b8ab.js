System.register(["__unresolved_0", "cc", "__unresolved_1", "__unresolved_2", "__unresolved_3"], function (_export, _context) {
  "use strict";

  var _reporterNs, _cclegacy, Rng, TAU, clamp, CATALOG, idx, FL_FIXED, FL_HANG, FL_LIE, FL_SUSAN, LAKE, SQUARE, TABLE, YARD, _crd, START, ANCHOR, CLEAR, inBounds;

  function _extends() { _extends = Object.assign ? Object.assign.bind() : function (target) { for (var i = 1; i < arguments.length; i++) { var source = arguments[i]; for (var key in source) { if (Object.prototype.hasOwnProperty.call(source, key)) { target[key] = source[key]; } } } return target; }; return _extends.apply(this, arguments); }

  function buildLayout(dims) {
    var _dims$mahjong_yang, _dims$orange$hy, _dims$orange;

    var g = new (_crd && Rng === void 0 ? (_reportPossibleCrUseOfRng({
      error: Error()
    }), Rng) : Rng)(20270206),
        out = [];
    var br = (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
      error: Error()
    }), CATALOG) : CATALOG).map(d => {
      var v = dims[d.id];
      return v ? Math.hypot(v.hx, v.hz) : 0.1;
    });

    var put = function put(id, x, z, o) {
      var _o$y, _o$yaw, _o$sc, _o$pitch, _o$roll, _o$fl;

      if (o === void 0) {
        o = {};
      }

      var t = (_crd && idx === void 0 ? (_reportPossibleCrUseOfidx({
        error: Error()
      }), idx) : idx)(id);
      out.push({
        t,
        x,
        z,
        y: (_o$y = o.y) != null ? _o$y : 0,
        yaw: (_o$yaw = o.yaw) != null ? _o$yaw : g.range(0, _crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
          error: Error()
        }), TAU) : TAU),
        sc: (_o$sc = o.sc) != null ? _o$sc : 1,
        pitch: (_o$pitch = o.pitch) != null ? _o$pitch : 0,
        roll: (_o$roll = o.roll) != null ? _o$roll : 0,
        fl: (_o$fl = o.fl) != null ? _o$fl : 0
      });
    };
    /** 与已放物件不重叠才放；m 是半径倍率 */


    var free = function free(t, x, z, y, sc, m, from) {
      if (from === void 0) {
        from = 0;
      }

      var r = br[t] * sc;
      if (y > 0.7 && CLEAR.has((_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
        error: Error()
      }), CATALOG) : CATALOG)[t].id) && Math.abs(x) < 0.34 && z > 0.5) return false;

      for (var i = from; i < out.length; i++) {
        var p = out[i];
        if (Math.abs(p.y - y) > 0.35 + r) continue;
        if (p.t === tTable || p.t === tGate) continue;
        var q = (r + br[p.t] * p.sc) * m;
        if ((p.x - x) ** 2 + (p.z - z) ** 2 < q * q) return false;
      }

      return true;
    };

    var tTable = (_crd && idx === void 0 ? (_reportPossibleCrUseOfidx({
      error: Error()
    }), idx) : idx)('table'),
        tGate = (_crd && idx === void 0 ? (_reportPossibleCrUseOfidx({
      error: Error()
    }), idx) : idx)('gate');

    var scatter = function scatter(id, n, pos, o) {
      if (o === void 0) {
        o = {};
      }

      var t = (_crd && idx === void 0 ? (_reportPossibleCrUseOfidx({
        error: Error()
      }), idx) : idx)(id);
      var k = 0;

      for (var tries = 0; k < n && tries < n * 14; tries++) {
        var _o$sc2, _o$vs, _o$vs2, _o$y2, _o$m, _o$from;

        var [_x, _z] = pos(),
            sc = ((_o$sc2 = o.sc) != null ? _o$sc2 : 1) * g.range(1 - ((_o$vs = o.vs) != null ? _o$vs : 0.1), 1 + ((_o$vs2 = o.vs) != null ? _o$vs2 : 0.1));
        if (!free(t, _x, _z, (_o$y2 = o.y) != null ? _o$y2 : 0, sc, (_o$m = o.m) != null ? _o$m : 0.9, (_o$from = o.from) != null ? _o$from : 0)) continue;
        put(id, _x, _z, _extends({}, o, {
          sc,
          yaw: o.face ? o.face(_x, _z) : o.yaw
        }));
        k++;
      }

      return k;
    };

    var polar = function polar(cx, cz, r0, r1, a0, a1) {
      if (a0 === void 0) {
        a0 = 0;
      }

      if (a1 === void 0) {
        a1 = _crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
          error: Error()
        }), TAU) : TAU;
      }

      return () => {
        var a = g.range(a0, a1),
            r = Math.sqrt(g.range(r0 * r0, r1 * r1));
        return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
      };
    };

    var rect = (x0, x1, z0, z1) => () => [g.range(x0, x1), g.range(z0, z1)];

    var blob = (cx, cz, s) => () => [cx + g.gauss() * s, cz + g.gauss() * s];

    var at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
    /* ================= 一、年夜饭桌 ================= */


    var ty = (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
      error: Error()
    }), TABLE) : TABLE).y,
        D = Math.PI / 180;
    put('table', 0, 0, {
      yaw: 0
    });
    put('candle', ANCHOR.x, ANCHOR.z, {
      y: ty,
      yaw: 0,
      sc: 0.5,
      fl: _crd && FL_FIXED === void 0 ? (_reportPossibleCrUseOfFL_FIXED({
        error: Error()
      }), FL_FIXED) : FL_FIXED
    }); // 转盘：正中铜火锅，一圈硬菜

    var sy = (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
      error: Error()
    }), TABLE) : TABLE).susanY;
    put('hotpot', 0, 0, {
      y: sy,
      yaw: 0.4,
      sc: 0.8,
      fl: _crd && FL_SUSAN === void 0 ? (_reportPossibleCrUseOfFL_SUSAN({
        error: Error()
      }), FL_SUSAN) : FL_SUSAN
    });
    ['fish', 'babaofan', 'dumplings', 'chicken', 'lambroll', 'dumplings', 'snackbox'].forEach((id, i, a) => {
      var [x, z] = at(i / a.length * (_crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
        error: Error()
      }), TAU) : TAU), 0.345);
      put(id, x, z, {
        y: sy,
        sc: id === 'fish' ? 0.66 : id === 'babaofan' ? 1 : 0.78,
        yaw: -(i / a.length) * (_crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
          error: Error()
        }), TAU) : TAU),
        fl: _crd && FL_SUSAN === void 0 ? (_reportPossibleCrUseOfFL_SUSAN({
          error: Error()
        }), FL_SUSAN) : FL_SUSAN
      });
    }); // 八副碗筷（起点两侧各一副，正好框住开场镜头）

    var _loop = function _loop() {
      var a = (s * 45 + 22.5 + 90) * D,
          face = Math.PI / 2 - a;

      var p = (da, r) => at(a + da * D, r);

      var q = p(0, 0.9);
      put('bowl', q[0], q[1], {
        y: ty
      });
      var near = s === 7; // 开场镜头那一侧，桌面留干净

      if (!near) {
        q = p(8.5, 0.97);
        put('teacup', q[0], q[1], {
          y: ty
        });
        q = p(9.5, 0.8);
        put('winecup', q[0], q[1], {
          y: ty
        });
      }

      q = p(-7.5, 0.86);
      put('spoon', q[0], q[1], {
        y: ty,
        yaw: face + Math.PI / 2
      });
      q = p(-11, 0.92);
      put('chopstick', q[0], q[1], {
        y: ty,
        yaw: face,
        pitch: Math.PI / 2,
        fl: _crd && FL_LIE === void 0 ? (_reportPossibleCrUseOfFL_LIE({
          error: Error()
        }), FL_LIE) : FL_LIE
      });
      q = p(-12.3, 0.92);
      put('chopstick', q[0], q[1], {
        y: ty,
        yaw: face + 0.05,
        pitch: Math.PI / 2,
        fl: _crd && FL_LIE === void 0 ? (_reportPossibleCrUseOfFL_LIE({
          error: Error()
        }), FL_LIE) : FL_LIE
      });

      if (!near) {
        q = p(13.5, 1.05);
        var lie = s % 2 === 0;
        put('hongbao', q[0], q[1], lie ? {
          y: ty,
          yaw: face + g.range(-0.4, 0.4),
          pitch: -Math.PI / 2,
          fl: _crd && FL_LIE === void 0 ? (_reportPossibleCrUseOfFL_LIE({
            error: Error()
          }), FL_LIE) : FL_LIE
        } : {
          y: ty,
          yaw: face + Math.PI + g.range(-0.4, 0.4)
        });
      }
    };

    for (var s = 0; s < 8; s++) {
      _loop();
    }

    var T0 = 0; // 桌面散件只和桌面比较，y 差会自动排除其它层
    // 开场引导：一条瓜子小路，通向花生和糖

    for (var i = 0; i < 26; i++) {
      var t = i / 25;
      put('seed', Math.sin(t * 5.2) * 0.085, START.z - 0.07 - t * 0.2, {
        y: ty,
        yaw: g.range(0, _crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
          error: Error()
        }), TAU) : TAU),
        sc: g.range(0.9, 1.15)
      });
    }

    scatter('seed', 26, blob(0, 0.77, 0.09), {
      y: ty,
      m: 0.8,
      vs: 0.15
    });
    scatter('seed', 26, blob(-0.55, 0.42, 0.055), {
      y: ty,
      m: 0.8,
      vs: 0.15
    });
    scatter('seed', 26, blob(0.62, -0.3, 0.055), {
      y: ty,
      m: 0.8,
      vs: 0.15
    });
    scatter('pistachio', 16, blob(0.16, 0.66, 0.05), {
      y: ty,
      m: 0.85
    });
    scatter('pistachio', 18, blob(-0.6, -0.3, 0.06), {
      y: ty,
      m: 0.85
    });
    scatter('peanut', 18, blob(-0.15, 0.68, 0.06), {
      y: ty,
      m: 0.8
    });
    scatter('peanut', 20, blob(0.62, 0.3, 0.075), {
      y: ty,
      m: 0.8
    });
    scatter('peanut', 16, blob(-0.2, -0.72, 0.07), {
      y: ty,
      m: 0.8
    });
    scatter('jujube', 14, blob(0.42, 0.56, 0.05), {
      y: ty,
      m: 0.85
    });
    scatter('jujube', 14, blob(-0.68, 0.05, 0.055), {
      y: ty,
      m: 0.85
    });
    scatter('candy_red', 14, blob(-0.42, 0.6, 0.06), {
      y: ty,
      m: 0.8
    });
    scatter('candy_blue', 14, blob(0.7, 0.02, 0.06), {
      y: ty,
      m: 0.8
    });
    scatter('candy_red', 12, blob(0.32, -0.66, 0.06), {
      y: ty,
      m: 0.8
    });
    scatter('walnut', 12, blob(-0.5, -0.52, 0.06), {
      y: ty,
      m: 0.85
    }); // 铜钱排成一个圈，圈里是发财

    for (var _i = 0; _i < 16; _i++) {
      var [_x2, _z2] = at(_i / 16 * (_crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
        error: Error()
      }), TAU) : TAU), 0.075);
      put('coin', 0.5 + _x2, 0.4 + _z2, {
        y: ty
      });
    }

    put('mahjong_fa', 0.5, 0.4, {
      y: ty,
      yaw: -0.6
    }); // 麻将长城 + 多米诺

    var M = ['mahjong_yang', 'mahjong_fa', 'mahjong_zhong'],
        mz = (_dims$mahjong_yang = dims['mahjong_yang']) != null ? _dims$mahjong_yang : {
      hx: 0.012,
      hy: 0.017,
      hz: 0.009
    };

    for (var _k = 0; _k < 2; _k++) for (var _i2 = 0; _i2 < 13; _i2++) {
      var a = (-64 + _i2 * 2.35) * D,
          [_x3, _z3] = at(a, 0.7);
      put(g.pick(M), _x3, _z3, {
        y: ty + _k * mz.hy * 2.02,
        yaw: Math.PI / 2 - a,
        sc: 1
      });
    }

    for (var _i3 = 0; _i3 < 15; _i3++) {
      var _a = (158 + _i3 * 2.6) * D,
          [_x4, _z4] = at(_a, 0.73 + Math.sin(_i3 * 0.45) * 0.035);

      put(g.pick(M), _x4, _z4, {
        y: ty,
        yaw: -_a,
        sc: 1
      });
    }

    scatter('dice', 7, blob(0.36, -0.5, 0.04), {
      y: ty
    });
    scatter('dice', 5, blob(-0.3, 0.52, 0.03), {
      y: ty
    }); // 橘子塔

    var oh = ((_dims$orange$hy = (_dims$orange = dims['orange']) == null ? void 0 : _dims$orange.hy) != null ? _dims$orange$hy : 0.02) * 2;

    for (var [cx, cz] of [[-0.66, 0.36], [0.56, -0.5], [-0.32, -0.62], [0.72, 0.42]]) {
      for (var _i4 = 0; _i4 < 3; _i4++) {
        var [_x5, _z5] = at(_i4 / 3 * (_crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
          error: Error()
        }), TAU) : TAU) + 0.5, 0.032);
        put('orange', cx + _x5, cz + _z5, {
          y: ty,
          sc: g.range(0.95, 1.08)
        });
      }

      put('orange', cx, cz, {
        y: ty + oh * 0.68,
        sc: 1
      });
    }

    scatter('orange', 12, polar(0, 0, 0.56, 1.05), {
      y: ty,
      m: 0.95
    });
    scatter('tangyuan', 22, polar(0, 0, 0.56, 1.02), {
      y: ty
    });
    scatter('dumpling', 22, polar(0, 0, 0.56, 1.04), {
      y: ty
    });
    scatter('springroll', 9, blob(-0.72, -0.12, 0.07), {
      y: ty,
      m: 0.7
    });
    scatter('apple', 9, polar(0, 0, 0.6, 1.05), {
      y: ty
    });
    scatter('card', 5, polar(0, 0, 0.56, 1.0, 0, Math.PI * 0.2), {
      y: ty,
      m: 0.6
    });
    scatter('card', 6, polar(0, 0, 0.56, 1.0, Math.PI * 0.85, _crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
      error: Error()
    }), TAU) : TAU), {
      y: ty,
      m: 0.6
    });
    scatter('card', 8, polar(0, 0, 0.56, 1.0), {
      y: ty,
      m: 0.6,
      pitch: -Math.PI / 2,
      fl: _crd && FL_LIE === void 0 ? (_reportPossibleCrUseOfFL_LIE({
        error: Error()
      }), FL_LIE) : FL_LIE
    });
    scatter('crab', 5, polar(0, 0, 0.62, 0.98), {
      y: ty
    });
    scatter('tanghulu', 5, polar(0, 0, 0.62, 0.95, Math.PI * 0.8, (_crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
      error: Error()
    }), TAU) : TAU) * 1.05), {
      y: ty,
      pitch: Math.PI / 2,
      m: 0.8,
      fl: _crd && FL_LIE === void 0 ? (_reportPossibleCrUseOfFL_LIE({
        error: Error()
      }), FL_LIE) : FL_LIE
    });
    scatter('soda', 5, polar(0, 0, 0.62, 1.04), {
      y: ty
    });
    scatter('baijiu', 4, polar(0, 0, 0.62, 1.04), {
      y: ty
    });
    scatter('phone', 4, polar(0, 0, 0.64, 1.0), {
      y: ty
    });
    put('remote', -0.9, -0.42, {
      y: ty,
      pitch: -Math.PI / 2,
      yaw: 0.7,
      fl: _crd && FL_LIE === void 0 ? (_reportPossibleCrUseOfFL_LIE({
        error: Error()
      }), FL_LIE) : FL_LIE
    });
    put('glasses', 0.86, -0.46, {
      y: ty,
      yaw: 1.2
    });
    scatter('teapot', 2, polar(0, 0, 0.66, 0.98), {
      y: ty
    });
    scatter('candy_blue', 16, polar(0, 0, 0.56, 1.06), {
      y: ty
    });
    scatter('peanut', 18, polar(0, 0, 0.56, 1.08), {
      y: ty
    });
    scatter('seed', 60, polar(0, 0, 0.55, 1.1), {
      y: ty,
      m: 0.8
    });
    scatter('pistachio', 16, polar(0, 0, 0.55, 1.08), {
      y: ty
    });
    scatter('jujube', 14, polar(0, 0, 0.55, 1.08), {
      y: ty
    });
    scatter('coin', 20, polar(0, 0, 0.55, 1.08), {
      y: ty
    });
    scatter('sheep_tangyuan', 10, polar(0, 0, 0.6, 1.0), {
      y: ty
    });
    scatter('sheep_dumpling', 8, polar(0, 0, 0.6, 1.0), {
      y: ty
    });
    scatter('sheep_orange', 7, polar(0, 0, 0.6, 1.0), {
      y: ty
    }); // 到这时桌面已经满了，个头大的根本挤不进去。挑压着东西最少的地方放，被压住的零碎拿走。另用一个随机数，后面的布置不受影响

    var h = new (_crd && Rng === void 0 ? (_reportPossibleCrUseOfRng({
      error: Error()
    }), Rng) : Rng)(56),
        small = new Set(['tangyuan', 'dumpling', 'apple', 'card', 'candy_red', 'candy_blue', 'peanut', 'seed', 'pistachio', 'jujube', 'coin', 'walnut', 'springroll']);

    var wedge = function wedge(id, n, m) {
      if (m === void 0) {
        m = 0.8;
      }

      var t = (_crd && idx === void 0 ? (_reportPossibleCrUseOfidx({
        error: Error()
      }), idx) : idx)(id);
      var have = out.filter(p => p.t === t && p.y > 0.7).length;

      for (; have < n; have++) {
        var best = 9,
            bx = 0,
            bz = 0,
            off = [];

        for (var _i5 = 0; _i5 < 90 && best > 0; _i5++) {
          var _a2 = h.range(0, _crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
            error: Error()
          }), TAU) : TAU),
              r = Math.sqrt(h.range(0.38, 1)),
              _x6 = Math.cos(_a2) * r,
              _z6 = Math.sin(_a2) * r,
              hit = [];

          if (Math.abs(_x6) < 0.34 && _z6 > 0.5) continue;
          var ok = true;

          for (var j = 1; j < out.length && ok; j++) {
            var p = out[j];
            if (p.y < 0.7) continue;
            var q = (br[t] + br[p.t] * p.sc) * m;

            if ((p.x - _x6) ** 2 + (p.z - _z6) ** 2 < q * q) {
              if (small.has((_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
                error: Error()
              }), CATALOG) : CATALOG)[p.t].id)) hit.push(j);else ok = false;
            }
          }

          if (ok && hit.length < best) {
            best = hit.length;
            bx = _x6;
            bz = _z6;
            off = hit;
          }
        }

        if (best > 8) break;

        for (var _j of off.reverse()) out.splice(_j, 1);

        out.push({
          t,
          x: bx,
          z: bz,
          y: ty,
          yaw: h.range(0, _crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
            error: Error()
          }), TAU) : TAU),
          sc: h.range(0.94, 1.06),
          pitch: 0,
          roll: 0,
          fl: 0
        });
      }
    };

    wedge('sheep_orange', 6);
    wedge('teapot', 2);
    wedge('crab', 4);
    wedge('baijiu', 3);
    wedge('sheep_dumpling', 6);
    wedge('sheep_tangyuan', 8);
    /* ================= 二、小院 ================= */

    var inYard = rect((_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
      error: Error()
    }), YARD) : YARD).x0 + 0.5, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
      error: Error()
    }), YARD) : YARD).x1 - 0.5, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
      error: Error()
    }), YARD) : YARD).z0 + 0.5, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
      error: Error()
    }), YARD) : YARD).z1 - 0.6); // 围桌睡着的一家人

    var seat = function seat(id, deg, r) {
      if (r === void 0) {
        r = 1.95;
      }

      var [x, z] = at(deg * D, r);
      put(id, x, z, {
        yaw: Math.PI / 2 - deg * D + Math.PI,
        sc: 1
      });
    };

    seat('grandma', 62);
    seat('grandpa', 20);
    seat('auntie', -28);
    seat('uncle', -66);
    seat('coder', 158);
    seat('kid', 118, 1.8);
    seat('stool', 200, 1.75);
    seat('stool', 236, 1.75);
    seat('stool', -98, 1.7); // 桌边地上：从桌上掉下来也不会没得滚

    var rim = polar(0, 0, 1.3, 3.0);
    scatter('peanut', 14, rim);
    scatter('candy_red', 14, rim);
    scatter('orange', 12, rim);
    scatter('dumpling', 8, rim);
    scatter('walnut', 10, rim);
    scatter('cracker', 24, polar(0, 0, 1.3, 4.4));
    scatter('apple', 6, rim);
    scatter('springroll', 6, rim); // 正房和厢房

    put('house', 0, -12.3, {
      yaw: 0,
      sc: 1.05
    });
    put('house', -11.3, -0.4, {
      yaw: Math.PI / 2,
      sc: 0.92
    });
    put('house', 11.3, -0.4, {
      yaw: -Math.PI / 2,
      sc: 0.92
    }); // 门框两边的春联：面朝门，右边上联，左边下联（印在背面，转过来贴）

    var pair = (x, z, yaw, dx, dz, y, sc) => {
      for (var _s of [-1, 1]) put('couplet', x + _s * dx * Math.cos(yaw) + dz * Math.sin(yaw), z - _s * dx * Math.sin(yaw) + dz * Math.cos(yaw), {
        y,
        yaw: _s > 0 ? yaw : yaw + Math.PI,
        sc
      });
    };

    pair(0, -12.3, 0, 1.2, 3.24, 0.95, 1.25);
    pair(-11.3, -0.4, Math.PI / 2, 1.06, 2.84, 0.85, 1.15);
    pair(11.3, -0.4, -Math.PI / 2, 1.06, 2.84, 0.85, 1.15); // 院墙（每段 2 米）

    for (var _x7 = -7; _x7 <= 7; _x7 += 2) {
      if (Math.abs(_x7) > 2.6) put('wall', _x7, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
        error: Error()
      }), YARD) : YARD).z1, {
        yaw: 0
      });
      if (Math.abs(_x7) > 5.6) put('wall', _x7 * 0.936, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
        error: Error()
      }), YARD) : YARD).z0 - 0.2, {
        yaw: 0
      });
    }

    for (var _z7 = -7.2; _z7 <= 8; _z7 += 2) for (var _x8 of [(_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
      error: Error()
    }), YARD) : YARD).x0 - 0.25, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
      error: Error()
    }), YARD) : YARD).x1 + 0.25]) if (Math.abs(_z7 + 0.4) > 4.6) put('wall', _x8, _z7 > 6 ? _z7 + 0.75 : _z7, {
      yaw: Math.PI / 2
    });

    for (var _x9 of [(_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
      error: Error()
    }), YARD) : YARD).x0 - 0.25, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
      error: Error()
    }), YARD) : YARD).x1 + 0.25]) put('wall', _x9, 5.9, {
      yaw: Math.PI / 2
    });

    for (var _s2 of [-1, 1]) put('wall', _s2 * 5.62, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
      error: Error()
    }), YARD) : YARD).z0 - 1.15, {
      yaw: Math.PI / 2
    }); // 正房两侧和院墙之间的缝


    put('gate', 0, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
      error: Error()
    }), YARD) : YARD).z1, {
      yaw: Math.PI
    });

    for (var _s3 of [-1, 0, 1]) put('kumquat', _s3 * 0.72, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
      error: Error()
    }), YARD) : YARD).z1 + 0.12, {
      yaw: _s3 * 0.4,
      sc: 0.93
    }); // 金桔守着门：太小的球出去没东西可滚


    pair(0, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
      error: Error()
    }), YARD) : YARD).z1, Math.PI, 1.5, 0.44, 0.66, 0.95);
    put('fu', -5.1, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
      error: Error()
    }), YARD) : YARD).z1 - 0.35, {
      y: 0.9,
      pitch: -Math.PI / 2 + 0.001,
      yaw: 0
    });
    put('fu', 5.1, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
      error: Error()
    }), YARD) : YARD).z1 - 0.35, {
      y: 0.9,
      pitch: -Math.PI / 2,
      yaw: 0
    }); // 四角和墙根

    put('plumtree', -5.9, -6.2, {
      sc: 0.95
    });
    put('plumtree', 5.9, 5.7, {
      sc: 0.86
    });

    for (var r = 0; r < 3; r++) for (var _i6 = 0; _i6 < 9 - r; _i6++) put('cabbage', -6.9 + r % 2 * 0.14 + r * 0.02, -3.2 + _i6 * 0.3 + r * 0.15, {
      y: r * 0.27,
      yaw: g.range(-0.4, 0.4),
      sc: g.range(0.9, 1.05)
    });

    put('woodpile', -6.5, 1.0, {
      yaw: Math.PI / 2
    });
    put('woodpile', -6.5, 2.5, {
      yaw: Math.PI / 2
    });
    put('jar', -6.6, 4.0);
    put('jar', -5.7, 4.5, {
      sc: 0.85
    });
    put('jar', 6.7, -5.2);
    put('millstone', 5.6, -5.9);
    put('bike', 6.6, 1.2, {
      yaw: Math.PI / 2
    });
    put('bike', 6.2, 1.9, {
      yaw: Math.PI / 2 + 0.2
    });
    put('scooter', 6.3, 3.2, {
      yaw: Math.PI / 2
    });
    put('sausage', 6.5, -1.8, {
      yaw: -Math.PI / 2
    });
    put('sausage', 6.5, -3.4, {
      yaw: -Math.PI / 2
    });
    put('tv', 3.4, -5.6, {
      yaw: -0.5
    });
    put('speaker', 4.3, -5.2, {
      yaw: -0.6
    });
    put('speaker', 2.6, -6.1, {
      yaw: -0.4
    });
    put('kumquat', -2.6, -7.4);
    put('kumquat', 2.2, -7.5);
    put('kumquat', -3.3, 7.5);
    put('kumquat', 3.3, 7.5);
    put('snowman', -4.3, 6.4, {
      yaw: 2.6
    });
    put('snowman', 4.6, -3.2, {
      yaw: -0.8,
      sc: 0.85
    });
    put('snowman', -3.9, -5.2, {
      yaw: 0.5,
      sc: 0.92
    });
    put('dog', -2.3, 6.9, {
      yaw: 2.2
    });
    put('cat', 0.35, 0.62, {
      yaw: 1.1
    });
    put('cat', -4.9, -7.2, {
      yaw: 0.2
    });
    put('cat', 5.2, 6.9, {
      yaw: 3.4
    });
    put('broom', -7.0, 5.6, {
      roll: 0.16
    });
    put('broom', 6.95, -7.1, {
      roll: -0.14
    }); // 年货堆在正房门口；烟花爆竹在东南角

    for (var _k2 = 0; _k2 < 14; _k2++) {
      var lv = _k2 < 7 ? 0 : _k2 < 12 ? 1 : 2;

      var w = [7, 5, 2][lv],
          _i7 = _k2 - [0, 7, 12][lv];

      put(g.pick(['giftbox', 'milkbox', 'giftbox']), (_i7 - (w - 1) / 2) * 0.46 - 0.1, -6.9 + g.range(-0.05, 0.05), {
        y: lv * 0.36,
        yaw: g.range(-0.15, 0.15),
        sc: 0.95
      });
    }

    scatter('giftbox', 8, inYard, {
      from: T0
    });
    scatter('milkbox', 7, inYard);
    scatter('fruitbasket', 5, inYard);
    scatter('parcel', 9, blob(-1.9, 7.0, 0.7), {
      m: 0.75
    });
    scatter('parcel', 8, inYard);
    scatter('suitcase', 3, blob(1.9, 6.9, 0.5));
    scatter('suitcase', 2, inYard);

    for (var _i8 = 0; _i8 < 9; _i8++) put('rocket', 3.1 + _i8 % 3 * 0.32, 3.9 + Math.floor(_i8 / 3) * 0.32, {
      yaw: 0
    });

    scatter('cake', 9, blob(3.7, 5.6, 0.75), {
      m: 0.8
    });
    scatter('cake', 5, inYard);
    scatter('erti', 22, blob(2.5, 4.9, 0.7), {
      m: 0.85
    });
    scatter('erti', 12, inYard);
    scatter('crackers', 7, inYard);
    scatter('crackers', 5, blob(4.6, 4.4, 0.5));
    scatter('slipper', 9, inYard);
    scatter('thermos', 5, inYard);
    scatter('basin', 6, inYard);
    scatter('bench', 9, inYard);
    scatter('stool', 5, inYard);
    scatter('hen', 10, inYard);
    scatter('cabbage', 12, inYard);
    scatter('cracker', 22, inYard);
    scatter('orange', 14, inYard);
    scatter('apple', 8, inYard); // 刚下桌时能滚的：汽水、拖鞋、碗、二踢脚、白菜，桌边一圈多放些

    var near = polar(0, 0, 1.5, 4.6);
    scatter('soda', 12, near);
    scatter('bowl', 9, near, {
      m: 0.9
    });
    scatter('slipper', 10, near);
    scatter('erti', 14, near);
    scatter('apple', 14, near);
    scatter('fish', 3, near);
    scatter('teapot', 4, near);
    scatter('cabbage', 12, near);
    scatter('thermos', 7, near);
    scatter('chicken', 3, near);
    scatter('basin', 5, near);
    scatter('hen', 6, near);
    scatter('crackers', 6, near);
    scatter('bench', 4, near);
    scatter('sheep_snow', 7, inYard);
    scatter('sheep_lantern', 7, inYard);
    scatter('sheep_cotton', 7, inYard); // 横拉的灯笼串，加一排落地灯

    for (var [x0, z0, x1, z1, n] of [[-7, -7.2, 7, 7.4, 9], [7, -7.2, -7, 7.4, 9]]) for (var _i9 = 1; _i9 <= n; _i9++) {
      var _t = _i9 / (n + 1);

      put('lantern', x0 + (x1 - x0) * _t, z0 + (z1 - z0) * _t, {
        y: 2.55 - Math.sin(_t * Math.PI) * 0.35,
        sc: 0.82,
        fl: _crd && FL_HANG === void 0 ? (_reportPossibleCrUseOfFL_HANG({
          error: Error()
        }), FL_HANG) : FL_HANG
      });
    }

    for (var _x10 of [-3.9, -1.5, 1.5, 3.9]) put('lantern', _x10, -8.0, {
      y: 2.2,
      fl: _crd && FL_HANG === void 0 ? (_reportPossibleCrUseOfFL_HANG({
        error: Error()
      }), FL_HANG) : FL_HANG
    });

    for (var [_x11, _z8] of [[-7, 7.3], [7, 7.6], [-6.9, -7.6], [6.4, -7.7], [-2.75, 7.7], [2.75, 7.7]]) put('lantern', _x11, _z8, {
      y: 0
    });
    /* ================= 三、庙会街 ================= */


    var S0 = out.length;
    var hut = 13.2; // 胡同中线

    put('stonelion', -2.7, 10.6, {
      yaw: 0
    });
    put('stonelion', 2.7, 10.6, {
      yaw: 0
    });

    for (var _i10 = 0; _i10 < 9; _i10++) {
      var _x12 = -58 + _i10 * 14.5;

      if (Math.abs(_x12) > 6) put(g.pick(['car', 'van', 'car', 'trike']), _x12, hut + 1.9, {
        yaw: Math.PI / 2 * g.sign()
      });
    }

    put('arch', 0, 25, {
      yaw: 0
    });
    put('arch', 0, 203, {
      yaw: 0
    }); // 写春联的摊子：字没干，晾了一地

    put('grandpa', -5.2, 32.2, {
      yaw: 1.7
    });

    for (var _i11 = 0; _i11 < 10; _i11++) put('couplet', -4.1 + _i11 % 5 * 0.42, 31.6 + Math.floor(_i11 / 5) * 1.6, {
      pitch: _i11 % 2 ? -Math.PI / 2 : Math.PI / 2,
      yaw: _i11 % 2 ? Math.PI : 0,
      y: 0,
      fl: _crd && FL_LIE === void 0 ? (_reportPossibleCrUseOfFL_LIE({
        error: Error()
      }), FL_LIE) : FL_LIE
    }); // 摊位两排，留出摊间缝隙


    var k = 0;

    for (var _z9 = 34; _z9 < 196; _z9 += 6.4) {
      if (Math.abs(_z9 - (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
        error: Error()
      }), SQUARE) : SQUARE).z) < (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
        error: Error()
      }), SQUARE) : SQUARE).r - 1) continue;

      for (var _s4 of [-1, 1]) {
        var id = ['stall_food', 'stall_lantern', 'stall_goods'][k++ % 3];
        put(id, _s4 * 7.6, _z9 + g.range(-0.5, 0.5), {
          yaw: -_s4 * Math.PI / 2,
          sc: g.range(0.94, 1.06)
        });
      }
    } // 铺子在摊位后面


    for (var _z10 = 32; _z10 < 200; _z10 += 10.6) for (var _s5 of [-1, 1]) {
      if (Math.abs(_z10 - (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
        error: Error()
      }), SQUARE) : SQUARE).z) < (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
        error: Error()
      }), SQUARE) : SQUARE).r + 1) continue;
      put('shop', _s5 * 17.35, _z10, {
        yaw: -_s5 * Math.PI / 2,
        sc: g.range(0.95, 1.12)
      });
    }

    for (var _z11 = 30; _z11 < 200; _z11 += 13) for (var _s6 of [-1, 1]) if (Math.abs(_z11 - (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
      error: Error()
    }), SQUARE) : SQUARE).z) > (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
      error: Error()
    }), SQUARE) : SQUARE).r) put('lamppost', _s6 * 4.7, _z11, {
      yaw: 0
    });

    for (var _i12 = 0; _i12 < 12; _i12++) {
      var [_x13, _z12] = at(_i12 / 12 * (_crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
        error: Error()
      }), TAU) : TAU), (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
        error: Error()
      }), SQUARE) : SQUARE).r - 1.5);
      put('lamppost', _x13, (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
        error: Error()
      }), SQUARE) : SQUARE).z + _z12, {
        yaw: 0
      });
    } // 跨街灯笼


    for (var _z13 = 29; _z13 < 200; _z13 += 8.6) for (var _i13 = 0; _i13 < 4; _i13++) put('lantern', (_i13 - 1.5) * 3.1, _z13, {
      y: 5.4 - (_i13 === 1 || _i13 === 2 ? 0.45 : 0),
      sc: 1.75,
      fl: _crd && FL_HANG === void 0 ? (_reportPossibleCrUseOfFL_HANG({
        error: Error()
      }), FL_HANG) : FL_HANG
    }); // 广场：龙灯居中，戏台在北，灯组环绕


    put('lamp_dragon', 0, (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
      error: Error()
    }), SQUARE) : SQUARE).z, {
      yaw: 0
    });
    put('stage', -22, (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
      error: Error()
    }), SQUARE) : SQUARE).z, {
      yaw: Math.PI / 2
    });
    [['lamp_horse', 40], ['lamp_rabbit', 80], ['lamp_fish', 120], ['sheep_lamp', -40], ['lamp_rabbit', -80], ['lamp_horse', -120], ['lamp_fish', 0]].forEach(_ref => {
      var [id, a] = _ref;
      var [x, z] = at(a * D, 15);
      put(id, x, (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
        error: Error()
      }), SQUARE) : SQUARE).z + z, {
        yaw: Math.PI / 2 - a * D
      });
    });
    put('drum', -15, (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
      error: Error()
    }), SQUARE) : SQUARE).z - 7, {
      yaw: Math.PI / 2
    });
    put('drum', -15, (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
      error: Error()
    }), SQUARE) : SQUARE).z + 7, {
      yaw: Math.PI / 2
    });
    put('drum', 5, (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
      error: Error()
    }), SQUARE) : SQUARE).z - 21);
    put('drum', 6, (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
      error: Error()
    }), SQUARE) : SQUARE).z + 21);
    put('lion', 8, (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
      error: Error()
    }), SQUARE) : SQUARE).z - 8, {
      yaw: 2.4
    });
    put('lion', -8, (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
      error: Error()
    }), SQUARE) : SQUARE).z + 9, {
      yaw: -0.6
    });
    put('lion', 9, (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
      error: Error()
    }), SQUARE) : SQUARE).z + 7, {
      yaw: 1.0
    });
    put('lion', -3, 44, {
      yaw: 0
    });

    var road = () => {
      var z = g.range(24, 208),
          sq = Math.abs(z - (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
        error: Error()
      }), SQUARE) : SQUARE).z) < (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
        error: Error()
      }), SQUARE) : SQUARE).r - 5;
      var w = sq ? (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
        error: Error()
      }), SQUARE) : SQUARE).r - 6 : 5.6;
      return [g.range(-w, w), z];
    };

    var folk = (x, z) => Math.abs(x) > 2 ? -Math.sign(x) * Math.PI / 2 + g.range(-0.6, 0.6) : g.range(0, _crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
      error: Error()
    }), TAU) : TAU);

    for (var [_id, _n] of [['vendor', 26], ['auntie', 13], ['uncle', 13], ['kid', 18], ['grandpa', 8], ['grandma', 8], ['coder', 7]]) scatter(_id, _n, road, {
      from: S0,
      m: 0.95,
      vs: 0.08,
      face: folk
    });

    for (var [_id2, _n2] of [['hawstand', 11], ['parkbench', 10], ['kumquat', 12], ['snowman', 10], ['fruitbasket', 16], ['giftbox', 22], ['parcel', 18], ['suitcase', 12], ['crackers', 14], ['cake', 16], ['rocket', 12], ['stool', 14], ['jar', 8], ['drum', 4], ['bike', 8], ['scooter', 8], ['trike', 5], ['lamp_rabbit', 5], ['lamp_fish', 4], ['sheep_lamp', 3], ['sheep_dance', 8], ['sheep_stone', 7], ['sheep_lantern', 5], ['sheep_snow', 4], ['hen', 8], ['dog', 5], ['basin', 6], ['thermos', 6]]) scatter(_id2, _n2, road, {
      from: S0,
      m: 0.95
    });

    scatter('snowman', 6, rect(-40, 40, 10, 18), {
      from: S0
    });
    scatter('parcel', 10, rect(-20, 20, 10, 18), {
      from: S0
    });
    scatter('giftbox', 10, rect(-20, 20, 10, 18), {
      from: S0
    });
    scatter('fruitbasket', 5, rect(-16, 16, 10, 17), {
      from: S0
    });
    scatter('kid', 5, rect(-16, 16, 10, 17), {
      from: S0
    });
    scatter('stool', 8, rect(-16, 16, 10, 17), {
      from: S0
    });
    scatter('sheep_cotton', 5, rect(-18, 18, 10, 17), {
      from: S0
    });
    scatter('crackers', 5, rect(-16, 16, 10, 17), {
      from: S0
    });
    put('bus', 32, 21.5, {
      yaw: Math.PI / 2
    });
    put('bus', -34, 22, {
      yaw: -Math.PI / 2
    });
    /* ================= 四、全城 ================= */

    var C0 = out.length;
    var lm = [['drumtower', 0, 246, {
      yaw: 0
    }], ['citygate', 0, 356, {
      yaw: 0
    }], ['pagoda', -150, 176, {}], ['pagoda', 122, -236, {
      sc: 0.85
    }], ['temple', -176, -92, {
      yaw: Math.PI / 2
    }], ['temple', 60, -330, {
      yaw: 0,
      sc: 0.9
    }], ['ferris', 158, 232, {
      yaw: Math.PI / 2
    }], ['tvtower', 214, -176, {}], ['watertower', -262, 40, {}], ['watertower', 120, 60, {}], ['watertower', -60, -262, {}], ['bridge', (_crd && LAKE === void 0 ? (_reportPossibleCrUseOfLAKE({
      error: Error()
    }), LAKE) : LAKE).x - (_crd && LAKE === void 0 ? (_reportPossibleCrUseOfLAKE({
      error: Error()
    }), LAKE) : LAKE).r - 6, (_crd && LAKE === void 0 ? (_reportPossibleCrUseOfLAKE({
      error: Error()
    }), LAKE) : LAKE).z - 8, {
      yaw: 0.1
    }], ['bridge', (_crd && LAKE === void 0 ? (_reportPossibleCrUseOfLAKE({
      error: Error()
    }), LAKE) : LAKE).x + 10, (_crd && LAKE === void 0 ? (_reportPossibleCrUseOfLAKE({
      error: Error()
    }), LAKE) : LAKE).z - (_crd && LAKE === void 0 ? (_reportPossibleCrUseOfLAKE({
      error: Error()
    }), LAKE) : LAKE).r - 4, {
      yaw: Math.PI / 2
    }], ['sheep_hill', -60, -428, {
      yaw: 0.14
    }], ['sheep_hill', -66, -306, {
      yaw: 0.3,
      sc: 0.27
    }] // 天边那只当背景，跟前这只小的才滚得走
    ];

    for (var [_id3, _x14, _z14, o] of lm) put(_id3, _x14, _z14, o);

    for (var _i14 = 0; _i14 < 5; _i14++) {
      var [_x15, _z15] = at(_i14 * 1.32 + 0.4, 52);
      put('boat', (_crd && LAKE === void 0 ? (_reportPossibleCrUseOfLAKE({
        error: Error()
      }), LAKE) : LAKE).x + _x15, (_crd && LAKE === void 0 ? (_reportPossibleCrUseOfLAKE({
        error: Error()
      }), LAKE) : LAKE).z + _z15);
    }

    for (var _i15 = 0; _i15 < 9; _i15++) put(_i15 === 0 ? 'loco' : 'train', -118 + _i15 * 26.2, -168, {
      yaw: _i15 === 0 ? Math.PI : 0
    });

    for (var _i16 = -7; _i16 <= 7; _i16++) if (Math.abs(_i16) > 0) {
      var _a3 = Math.PI / 2 + _i16 * 0.076,
          [_x16, _z16] = at(_a3, 356);

      put('citywall', _x16, _z16, {
        yaw: Math.PI / 2 - _a3
      });
    }

    for (var _i17 = 0; _i17 < 14; _i17++) {
      var _a4 = _i17 / 14 * (_crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
        error: Error()
      }), TAU) : TAU) + 0.2,
          _r = g.range(420, 470),
          [_x17, _z17] = at(_a4, _r);

      if (Math.hypot(_x17 + 60, _z17 + 428) > 130) put('hill', _x17, _z17, {
        sc: g.range(0.75, 1.15)
      });
    }

    var reserved = (x, z, r) => Math.abs(x) < 25 + r && z > -24 - r && z < 222 + r || Math.abs(x) < 64 && Math.abs(z - 17) < 8 + r || Math.hypot(x - (_crd && LAKE === void 0 ? (_reportPossibleCrUseOfLAKE({
      error: Error()
    }), LAKE) : LAKE).x, z - (_crd && LAKE === void 0 ? (_reportPossibleCrUseOfLAKE({
      error: Error()
    }), LAKE) : LAKE).z) < (_crd && LAKE === void 0 ? (_reportPossibleCrUseOfLAKE({
      error: Error()
    }), LAKE) : LAKE).r + 6 + r || Math.abs(z + 168) < 6 + r && x > -140 && x < 110 || Math.hypot(x, z) > 340 && z > 200 || Math.hypot(x + 60, z + 428) < 95 + r || Math.hypot(x - 158, z - 232) < 38 + r || Math.hypot(x - 214, z + 176) < 24 + r; // 街区：60 米一格，近处平房，外圈小楼，东北和西南是高层


    for (var bx = -6; bx <= 6; bx++) {
      var _loop2 = function _loop2() {
        var cx = bx * 60 + 30 * (bz & 1) * 0,
            cz = bz * 60 + 24,
            rr = Math.hypot(cx, cz);
        if (rr > 408) return 1; // continue

        var high = cx > 100 && cz < -40 || cx < -120 && cz > 60,
            near = rr < 190;

        var cell = function cell(id, dx, dz, o) {
          var _o$sc3;

          if (o === void 0) {
            o = {};
          }

          var t = (_crd && idx === void 0 ? (_reportPossibleCrUseOfidx({
            error: Error()
          }), idx) : idx)(id),
              x = cx + dx,
              z = cz + dz,
              sc = (_o$sc3 = o.sc) != null ? _o$sc3 : 1;
          if (!reserved(x, z, br[t] * sc) && free(t, x, z, 0, sc, 0.86, C0)) put(id, x, z, o);
        };

        var q = () => g.int(4) * Math.PI / 2;

        if (high) {
          var y = q();
          cell('apartment', -15, -13, {
            yaw: y,
            sc: g.range(0.85, 1.2)
          });
          cell('apartment', 14, -13, {
            yaw: y,
            sc: g.range(0.85, 1.2)
          });
          cell('oldblock', 0, 15, {
            yaw: y,
            sc: g.range(0.9, 1.1)
          });

          for (var _i18 = 0; _i18 < 4; _i18++) cell(g.pick(['car', 'pine', 'car', 'van']), g.range(-26, 26), g.range(-3, 3), {
            yaw: q()
          });
        } else if (near) {
          for (var dx of [-19, 0, 19]) for (var dz of [-16, 4]) cell('house', dx + g.range(-1.5, 1.5), dz + g.range(-1, 1), {
            yaw: g.next() < 0.8 ? cx > 90 && cz > -90 && cz < 220 ? Math.PI / 2 : 0 : q(),
            sc: g.range(0.9, 1.08)
          });

          for (var _i19 = 0; _i19 < 5; _i19++) cell(g.pick(['pine', 'pine', 'plumtree', 'car', 'trike', 'van']), g.range(-26, 26), g.range(16, 24), {
            yaw: q()
          });
        } else if (g.next() < 0.24) {
          for (var _i20 = 0; _i20 < 5; _i20++) cell('grove', g.range(-22, 22), g.range(-22, 22), {
            sc: g.range(0.8, 1.25)
          });

          cell('sheep_dance', g.range(-9, 9), g.range(-9, 9));
        } else {
          for (var _dx of [-17, 4, 22]) for (var _dz of [-14, 9]) cell(g.next() < 0.7 ? 'house2' : 'house', _dx + g.range(-2, 2), _dz + g.range(-2, 2), {
            yaw: q(),
            sc: g.range(0.88, 1.1)
          });

          for (var _i21 = 0; _i21 < 4; _i21++) cell(g.pick(['pine', 'grove', 'car', 'bus']), g.range(-26, 26), g.range(18, 26), {
            yaw: q()
          });
        }
      };

      for (var bz = -6; bz <= 5; bz++) {
        if (_loop2()) continue;
      }
    } // 路边：车、树、路灯，补上中等个头的东西


    for (var _bx = -6; _bx <= 6; _bx++) for (var _bz = -6; _bz <= 5; _bz++) {
      var _cx = _bx * 60,
          _cz = _bz * 60 + 24;

      if (Math.hypot(_cx, _cz) > 360) continue;

      var road1 = (id, x, z, yaw) => {
        var t = (_crd && idx === void 0 ? (_reportPossibleCrUseOfidx({
          error: Error()
        }), idx) : idx)(id);
        if (!reserved(x, z, br[t]) && free(t, x, z, 0, 1, 0.9, C0)) put(id, x, z, {
          yaw,
          sc: g.range(0.92, 1.08)
        });
      };

      for (var _i22 = 0; _i22 < 4; _i22++) {
        var u = g.range(-25, 25),
            _s7 = g.sign();

        road1(g.pick(['car', 'van', 'car', 'trike', 'bus', 'pine']), _cx + u, _cz + 30 + _s7 * 3.4, Math.PI / 2 * _s7);
        road1(g.pick(['car', 'van', 'trike', 'car', 'plumtree', 'pine']), _cx + 30 + g.sign() * 3.4, _cz + g.range(-25, 25), _s7 > 0 ? 0 : Math.PI);
      }

      for (var _k3 of [-14, 14]) {
        road1('lamppost', _cx + _k3, _cz + 25.4, 0);
        road1('lamppost', _cx + 25.4, _cz + _k3, Math.PI / 2);
      }

      if (g.next() < 0.5) road1(g.pick(['lamp_rabbit', 'lamp_fish', 'lamp_horse', 'stall_food', 'stall_goods', 'snowman', 'drum']), _cx + g.range(-20, 20), _cz + 24, g.range(0, _crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
        error: Error()
      }), TAU) : TAU));
    } // 胡同里的年味：一小堆一小堆的，出了庙会街也不至于没得滚


    var LANE = [[['snowman', 3], ['kid', 2], ['sheep_snow', 2], ['sheep_stone', 1], ['stool', 2]], [['cake', 3], ['crackers', 4], ['rocket', 4], ['kid', 2], ['uncle', 1]], [['giftbox', 5], ['parcel', 4], ['fruitbasket', 3], ['jar', 2], ['auntie', 1], ['suitcase', 2]], [['grandpa', 2], ['stool', 3], ['parkbench', 2], ['cat', 1], ['dog', 1], ['kumquat', 2]], [['lamp_rabbit', 1], ['lamp_fish', 1], ['sheep_lantern', 3], ['sheep_lamp', 1], ['kumquat', 3]], [['bike', 3], ['scooter', 3], ['trike', 1], ['vendor', 1], ['hawstand', 2]], [['drum', 2], ['sheep_dance', 2], ['lion', 1], ['kid', 2], ['crackers', 2]]];
    var lane = 0;

    for (var _bx2 = -4; _bx2 <= 4; _bx2++) for (var _bz2 = -4; _bz2 <= 4; _bz2++) {
      var _cx2 = _bx2 * 60,
          _cz2 = _bz2 * 60 + 24,
          rr = Math.hypot(_cx2, _cz2);

      if (rr > 235) continue;

      for (var _k4 = 0; _k4 < (rr < 150 ? 4 : 3); _k4++) {
        var L = LANE[lane++ % LANE.length],
            hx = _cx2 + g.range(-26, 26),
            hz = _cz2 + g.pick([-26, -6, 12, 14, 26]) + g.range(-2, 2);

        for (var [_id4, _n3] of L) for (var _i23 = 0; _i23 < _n3; _i23++) {
          var _t2 = (_crd && idx === void 0 ? (_reportPossibleCrUseOfidx({
            error: Error()
          }), idx) : idx)(_id4);

          for (var tr = 0; tr < 7; tr++) {
            var _a5 = g.range(0, _crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
              error: Error()
            }), TAU) : TAU),
                q = 1.2 + 4.6 * Math.sqrt(g.next()) + tr * 0.5,
                _x18 = hx + Math.cos(_a5) * q,
                _z18 = hz + Math.sin(_a5) * q,
                sc = g.range(0.92, 1.1);

            if (Math.abs(_x18) < 25 && _z18 > -24 && _z18 < 222) continue;
            if (Math.hypot(_x18 - (_crd && LAKE === void 0 ? (_reportPossibleCrUseOfLAKE({
              error: Error()
            }), LAKE) : LAKE).x, _z18 - (_crd && LAKE === void 0 ? (_reportPossibleCrUseOfLAKE({
              error: Error()
            }), LAKE) : LAKE).z) < (_crd && LAKE === void 0 ? (_reportPossibleCrUseOfLAKE({
              error: Error()
            }), LAKE) : LAKE).r + 3 || Math.abs(_z18 + 168) < 6) continue;
            if (!free(_t2, _x18, _z18, 0, sc, 0.9, C0)) continue;
            put(_id4, _x18, _z18, {
              yaw: Math.atan2(hx - _x18, hz - _z18) + g.range(-0.5, 0.5),
              sc
            });
            break;
          }
        }
      }
    }

    scatter('grove', 46, polar(0, 0, 300, 440), {
      from: C0,
      m: 0.8,
      vs: 0.25
    });
    scatter('billboard', 9, () => {
      var q = polar(0, 0, 90, 330);
      var c = q();

      for (var _i24 = 0; _i24 < 40 && (c[0] > 70 && Math.abs(c[1] - 70) < 190 || Math.abs(c[0]) < 30 && c[1] > -20 && c[1] < 232); _i24++) c = q();

      return c;
    }, {
      from: C0,
      m: 1,
      face: (x, z) => Math.atan2(-x, 100 - z)
    }); // 湖岸那一面留给终章的镜头，也别立到庙会街上

    scatter('pine', 60, polar(0, 0, 60, 380), {
      from: C0,
      m: 1
    });

    for (var _i25 = 0; _i25 < 13; _i25++) {
      var _a6 = _i25 / 13 * (_crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
        error: Error()
      }), TAU) : TAU),
          [_x19, _z19] = at(_a6, g.range(110, 330));

      put('sheep_cloud', _x19, _z19, {
        y: g.range(7, 20),
        sc: g.range(0.85, 1.3)
      });
    } // 院墙根也撒一圈小东西，贴着墙走不至于没得滚


    var foot = () => {
      var q = g.sign();
      return g.next() < 0.55 ? [q * g.range(5.6, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
        error: Error()
      }), YARD) : YARD).x1 - 0.35), g.range(-7.3, 7.1)] : [g.range(-7, 7), q > 0 ? g.range(6.2, 7.5) : g.range(-7.8, -6.6)];
    };

    scatter('orange', 14, foot);
    scatter('apple', 9, foot);
    scatter('erti', 12, foot);
    scatter('cracker', 12, foot);
    scatter('hongbao', 8, foot);
    scatter('soda', 6, foot);
    scatter('slipper', 5, foot); // 开局脚边那只饺子横过来放：竖着对镜头，褶子看着像脚趾

    for (var _o of out) if (_o.t === (_crd && idx === void 0 ? (_reportPossibleCrUseOfidx({
      error: Error()
    }), idx) : idx)('dumpling') && Math.hypot(_o.x, _o.z - 0.87) < 0.2) _o.yaw = 0.3;

    return out;
  }

  function _reportPossibleCrUseOfRng(extras) {
    _reporterNs.report("Rng", "../core/math", _context.meta, extras);
  }

  function _reportPossibleCrUseOfTAU(extras) {
    _reporterNs.report("TAU", "../core/math", _context.meta, extras);
  }

  function _reportPossibleCrUseOfclamp(extras) {
    _reporterNs.report("clamp", "../core/math", _context.meta, extras);
  }

  function _reportPossibleCrUseOfCATALOG(extras) {
    _reporterNs.report("CATALOG", "./catalog", _context.meta, extras);
  }

  function _reportPossibleCrUseOfidx(extras) {
    _reporterNs.report("idx", "./catalog", _context.meta, extras);
  }

  function _reportPossibleCrUseOfDims(extras) {
    _reporterNs.report("Dims", "./world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfFL_FIXED(extras) {
    _reporterNs.report("FL_FIXED", "./world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfFL_HANG(extras) {
    _reporterNs.report("FL_HANG", "./world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfFL_LIE(extras) {
    _reporterNs.report("FL_LIE", "./world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfFL_SUSAN(extras) {
    _reporterNs.report("FL_SUSAN", "./world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfLAKE(extras) {
    _reporterNs.report("LAKE", "./world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfPlacement(extras) {
    _reporterNs.report("Placement", "./world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfSQUARE(extras) {
    _reporterNs.report("SQUARE", "./world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfTABLE(extras) {
    _reporterNs.report("TABLE", "./world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfYARD(extras) {
    _reporterNs.report("YARD", "./world", _context.meta, extras);
  }

  _export("buildLayout", buildLayout);

  return {
    setters: [function (_unresolved_) {
      _reporterNs = _unresolved_;
    }, function (_cc) {
      _cclegacy = _cc.cclegacy;
    }, function (_unresolved_2) {
      Rng = _unresolved_2.Rng;
      TAU = _unresolved_2.TAU;
      clamp = _unresolved_2.clamp;
    }, function (_unresolved_3) {
      CATALOG = _unresolved_3.CATALOG;
      idx = _unresolved_3.idx;
    }, function (_unresolved_4) {
      FL_FIXED = _unresolved_4.FL_FIXED;
      FL_HANG = _unresolved_4.FL_HANG;
      FL_LIE = _unresolved_4.FL_LIE;
      FL_SUSAN = _unresolved_4.FL_SUSAN;
      LAKE = _unresolved_4.LAKE;
      SQUARE = _unresolved_4.SQUARE;
      TABLE = _unresolved_4.TABLE;
      YARD = _unresolved_4.YARD;
    }],
    execute: function () {
      _crd = true;

      _cclegacy._RF.push({}, "e8041Fw+zJLB45qDmPZ+Mqa", "layout", undefined);
      /** 关卡布置：饭桌 → 小院 → 庙会街 → 全城，全部在同一个真实尺度的世界里。固定种子，每次一样。 */


      _export("START", START = {
        x: 0,
        z: 0.87,
        yaw: Math.PI
      }); // 面朝 -z（桌心）


      _export("ANCHOR", ANCHOR = {
        x: 0.235,
        z: 1.0
      }); // 系线头的红蜡烛

      /** 开场镜头和起点附近不放的大家伙、会动的羊 */


      CLEAR = new Set(['sheep_tangyuan', 'sheep_dumpling', 'sheep_orange', 'card', 'soda', 'baijiu', 'phone', 'teapot', 'crab', 'apple', 'tanghulu']);

      _export("inBounds", inBounds = (x, z, m) => Math.hypot(x, z) < 640 - m && (_crd && clamp === void 0 ? (_reportPossibleCrUseOfclamp({
        error: Error()
      }), clamp) : clamp)(x, -1e9, 1e9) === x);

      _cclegacy._RF.pop();

      _crd = false;
    }
  };
});
//# sourceMappingURL=de24f02b50f79210e7d282e11945637af423b8ab.js.map