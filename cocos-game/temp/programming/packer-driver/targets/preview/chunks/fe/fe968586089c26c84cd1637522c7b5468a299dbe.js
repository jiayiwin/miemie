System.register(["__unresolved_0", "cc", "__unresolved_1", "__unresolved_2", "__unresolved_3"], function (_export, _context) {
  "use strict";

  var _reporterNs, _cclegacy, TUNE, vmax, FL_FIXED, Rng, Bot, _crd;

  function _reportPossibleCrUseOfSim(extras) {
    _reporterNs.report("Sim", "./sim", _context.meta, extras);
  }

  function _reportPossibleCrUseOfTUNE(extras) {
    _reporterNs.report("TUNE", "./sim", _context.meta, extras);
  }

  function _reportPossibleCrUseOfvmax(extras) {
    _reporterNs.report("vmax", "./sim", _context.meta, extras);
  }

  function _reportPossibleCrUseOfFL_FIXED(extras) {
    _reporterNs.report("FL_FIXED", "../level/world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfRng(extras) {
    _reporterNs.report("Rng", "../core/math", _context.meta, extras);
  }

  _export("Bot", void 0);

  return {
    setters: [function (_unresolved_) {
      _reporterNs = _unresolved_;
    }, function (_cc) {
      _cclegacy = _cc.cclegacy;
    }, function (_unresolved_2) {
      TUNE = _unresolved_2.TUNE;
      vmax = _unresolved_2.vmax;
    }, function (_unresolved_3) {
      FL_FIXED = _unresolved_3.FL_FIXED;
    }, function (_unresolved_4) {
      Rng = _unresolved_4.Rng;
    }],
    execute: function () {
      _crd = true;

      _cclegacy._RF.push({}, "b818aC4BKJFVYwFY02cItuO", "bot", undefined);
      /** 机器人玩家：调平衡、压测、录演示都用它。skill 0~1。 */


      _export("Bot", Bot = class Bot {
        constructor(skill, seed) {
          if (skill === void 0) {
            skill = 0.7;
          }

          if (seed === void 0) {
            seed = 1;
          }

          this.t = 0;
          this.target = -1;
          this.hold = 0;
          this.px = 0;
          this.pz = 0;
          this.stuck = 0;
          this.wx = 0;
          this.wz = 0;
          this.g = void 0;
          this.bad = new Map();
          this.skill = skill;
          this.g = new (_crd && Rng === void 0 ? (_reportPossibleCrUseOfRng({
            error: Error()
          }), Rng) : Rng)(seed);
        }

        drive(s, dt) {
          var w = s.w,
              R = s.R;
          this.t -= dt;
          this.hold -= dt;

          if (this.t <= 0 || this.target < 0 || !w.ST[this.target]) {
            var prev = this.target;
            this.t = 1.2 - this.skill * 0.7;
            var best = -1,
                bs = 0;
            var sees = 24 + this.skill * 40;

            for (var i = 0; i < w.n; i++) {
              var _this$bad$get;

              if (!w.ST[i] || w.S[i] > R * (_crd && TUNE === void 0 ? (_reportPossibleCrUseOfTUNE({
                error: Error()
              }), TUNE) : TUNE).pick * 0.985 || w.S[i] < R * 0.09 || w.FL[i] & (_crd && FL_FIXED === void 0 ? (_reportPossibleCrUseOfFL_FIXED({
                error: Error()
              }), FL_FIXED) : FL_FIXED)) continue;
              if (((_this$bad$get = this.bad.get(i)) != null ? _this$bad$get : -1) > s.time) continue;
              var dx = w.X[i] - s.x,
                  dz = w.Z[i] - s.z,
                  dy = w.Y[i] - (s.y - R);
              if (dy > R * 1.7) continue;
              var d = Math.hypot(dx, dz);
              var v = Math.hypot(s.vx, s.vz) || 1e-6,
                  dot = (dx * s.vx + dz * s.vz) / (d * v + 1e-6);
              var sc = Math.pow(w.S[i] / R, 1.7) * (i === prev ? 1.25 : 1) * (1.15 + dot * 0.35) / (d / R + 1.6) * (d > R * sees ? 0.35 : 1) * (dy < -R * 2 ? 0.15 : 1);

              if (sc > bs) {
                bs = sc;
                best = i;
              }
            } // 路上有滚不动的大家伙挡着就先换一个，像真人一样绕开


            if (best >= 0) {
              var tx = w.X[best] - s.x,
                  tz = w.Z[best] - s.z,
                  L = Math.hypot(tx, tz) || 1;

              for (var _i = 0; _i < w.n; _i++) {
                if (!w.ST[_i] || _i === best || w.S[_i] <= R * (_crd && TUNE === void 0 ? (_reportPossibleCrUseOfTUNE({
                  error: Error()
                }), TUNE) : TUNE).pick || w.Y[_i] > s.y + R || w.H[_i] < R * 0.3) continue;
                var ox = w.X[_i] - s.x,
                    oz = w.Z[_i] - s.z,
                    t = (ox * tx + oz * tz) / L;
                if (t < 0 || t > L) continue;
                var o = Math.abs(ox * tz - oz * tx) / L;

                if (o < w.BR[_i] * 0.75 + R * 0.7) {
                  this.bad.set(best, s.time + 1.5 + this.g.next());
                  this.t = 0.05;
                  break;
                }
              }
            }

            if (best !== prev) this.stuck = 0;
            this.target = best;
          }

          var ix = 0,
              iz = 0;

          if (this.target >= 0) {
            var _dx = w.X[this.target] - s.x,
                _dz = w.Z[this.target] - s.z,
                _d = Math.hypot(_dx, _dz) || 1;

            ix = _dx / _d;
            iz = _dz / _d;
            if (_d > R * 16 && s.charges >= 1 && s.dashT <= 0 && this.g.next() < dt * (0.25 + this.skill)) s.wantDash = true;
          } else {
            ix = Math.sin(s.time * 0.1);
            iz = Math.cos(s.time * 0.1);
          }

          if (Math.hypot(s.vx, s.vz) < (_crd && vmax === void 0 ? (_reportPossibleCrUseOfvmax({
            error: Error()
          }), vmax) : vmax)(R) * 0.22) {
            this.stuck += dt;

            if (this.stuck > 0.8) {
              this.stuck = 0;
              this.hold = 0.8;
              var a = Math.atan2(iz, ix) + this.g.sign() * this.g.range(1.2, 2.6);
              this.wx = Math.cos(a);
              this.wz = Math.sin(a);
              if (this.target >= 0) this.bad.set(this.target, s.time + 6);
              this.target = -1;
            }
          } else this.stuck = Math.max(0, this.stuck - dt);

          if (this.hold > 0) {
            ix = this.wx;
            iz = this.wz;
          }

          var wob = (1 - this.skill) * 0.5;
          var c = Math.cos(Math.sin(s.time * 2.3) * wob),
              q = Math.sin(Math.sin(s.time * 2.3) * wob);
          s.inX = ix * c - iz * q;
          s.inZ = ix * q + iz * c;
        }

      });

      _cclegacy._RF.pop();

      _crd = false;
    }
  };
});
//# sourceMappingURL=fe968586089c26c84cd1637522c7b5468a299dbe.js.map