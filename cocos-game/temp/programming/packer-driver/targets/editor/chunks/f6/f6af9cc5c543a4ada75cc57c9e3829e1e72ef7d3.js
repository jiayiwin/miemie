System.register(["__unresolved_0", "cc", "__unresolved_1", "__unresolved_2", "__unresolved_3", "__unresolved_4"], function (_export, _context) {
  "use strict";

  var _reporterNs, _cclegacy, Rng, TAU, angDiff, clamp, damp, lerp, CATALOG, idx, FL_FIXED, FL_HANG, FL_LIE, FL_SUSAN, TABLE, YARD, SQUARE, groundHeight, START, ANCHOR, Sim, _crd, TUNE, ZONE_R, MILES, rVol, volR, vmax, gravity;

  function _reportPossibleCrUseOfRng(extras) {
    _reporterNs.report("Rng", "../core/math", _context.meta, extras);
  }

  function _reportPossibleCrUseOfTAU(extras) {
    _reporterNs.report("TAU", "../core/math", _context.meta, extras);
  }

  function _reportPossibleCrUseOfangDiff(extras) {
    _reporterNs.report("angDiff", "../core/math", _context.meta, extras);
  }

  function _reportPossibleCrUseOfclamp(extras) {
    _reporterNs.report("clamp", "../core/math", _context.meta, extras);
  }

  function _reportPossibleCrUseOfdamp(extras) {
    _reporterNs.report("damp", "../core/math", _context.meta, extras);
  }

  function _reportPossibleCrUseOflerp(extras) {
    _reporterNs.report("lerp", "../core/math", _context.meta, extras);
  }

  function _reportPossibleCrUseOfCATALOG(extras) {
    _reporterNs.report("CATALOG", "../level/catalog", _context.meta, extras);
  }

  function _reportPossibleCrUseOfidx(extras) {
    _reporterNs.report("idx", "../level/catalog", _context.meta, extras);
  }

  function _reportPossibleCrUseOfFL_FIXED(extras) {
    _reporterNs.report("FL_FIXED", "../level/world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfFL_HANG(extras) {
    _reporterNs.report("FL_HANG", "../level/world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfFL_LIE(extras) {
    _reporterNs.report("FL_LIE", "../level/world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfFL_SUSAN(extras) {
    _reporterNs.report("FL_SUSAN", "../level/world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfShape(extras) {
    _reporterNs.report("Shape", "../level/world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfTABLE(extras) {
    _reporterNs.report("TABLE", "../level/world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfWorld(extras) {
    _reporterNs.report("World", "../level/world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfYARD(extras) {
    _reporterNs.report("YARD", "../level/world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfSQUARE(extras) {
    _reporterNs.report("SQUARE", "../level/world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfgroundHeight(extras) {
    _reporterNs.report("groundHeight", "../level/world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfSTART(extras) {
    _reporterNs.report("START", "../level/layout", _context.meta, extras);
  }

  function _reportPossibleCrUseOfANCHOR(extras) {
    _reporterNs.report("ANCHOR", "../level/layout", _context.meta, extras);
  }

  _export("Sim", void 0);

  return {
    setters: [function (_unresolved_) {
      _reporterNs = _unresolved_;
    }, function (_cc) {
      _cclegacy = _cc.cclegacy;
    }, function (_unresolved_2) {
      Rng = _unresolved_2.Rng;
      TAU = _unresolved_2.TAU;
      angDiff = _unresolved_2.angDiff;
      clamp = _unresolved_2.clamp;
      damp = _unresolved_2.damp;
      lerp = _unresolved_2.lerp;
    }, function (_unresolved_3) {
      CATALOG = _unresolved_3.CATALOG;
      idx = _unresolved_3.idx;
    }, function (_unresolved_4) {
      FL_FIXED = _unresolved_4.FL_FIXED;
      FL_HANG = _unresolved_4.FL_HANG;
      FL_LIE = _unresolved_4.FL_LIE;
      FL_SUSAN = _unresolved_4.FL_SUSAN;
      TABLE = _unresolved_4.TABLE;
      YARD = _unresolved_4.YARD;
      SQUARE = _unresolved_4.SQUARE;
      groundHeight = _unresolved_4.groundHeight;
    }, function (_unresolved_5) {
      START = _unresolved_5.START;
      ANCHOR = _unresolved_5.ANCHOR;
    }],
    execute: function () {
      _crd = true;

      _cclegacy._RF.push({}, "47420mZskVITr41NaF9pMi0", "sim", undefined);
      /** 游戏规则与物理。纯逻辑、定步长、可复现；画面、声音都只听它发出的事件。 */


      _export("TUNE", TUNE = {
        time: 360,
        r0: 0.028,
        pick: 0.52,
        pickDash: 0.7,
        gain: [1.3, 1.25, 1.25, 0.5],
        gainExp: 0.95,
        parEnd: 32,
        parPow: 0.95,
        band: 1.5,
        bandLo: 0.12,
        bandHi: 5,

        /** 桌沿的卷边：半径到这么大才翻得过去 */
        rim: 0.142,
        vBase: 7.2,
        vExp: -0.15,
        dashT: 0.8,
        dashMul: 2.35,
        comboGap: 1.25
      });

      _export("ZONE_R", ZONE_R = [0, 0.17, 1.05, 6.2]);

      _export("MILES", MILES = [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 15, 25, 40, 60].map(d => d)); // 按半径


      rVol = r => 4 / 3 * Math.PI * r * r * r;

      volR = v => Math.cbrt(3 * v / (4 * Math.PI));

      _export("vmax", vmax = R => TUNE.vBase * R * Math.pow(R / 0.025, TUNE.vExp));

      _export("gravity", gravity = R => 9.8 * (R < 1 ? Math.pow(R, 0.35) : Math.pow(R, 0.68)));

      _export("Sim", Sim = class Sim {
        constructor(w) {
          this.w = void 0;
          this.g = new (_crd && Rng === void 0 ? (_reportPossibleCrUseOfRng({
            error: Error()
          }), Rng) : Rng)(7);
          this.x = (_crd && START === void 0 ? (_reportPossibleCrUseOfSTART({
            error: Error()
          }), START) : START).x;
          this.y = (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
            error: Error()
          }), TABLE) : TABLE).y + TUNE.r0;
          this.z = (_crd && START === void 0 ? (_reportPossibleCrUseOfSTART({
            error: Error()
          }), START) : START).z;
          this.vx = 0;
          this.vy = 0;
          this.vz = 0;
          this.R = TUNE.r0;
          this.vol = rVol(TUNE.r0);
          this.q = [0, 0, 0, 1];
          this.grounded = false;
          this.onIce = false;
          this.time = 0;
          this.running = false;
          this.ended = false;
          this.inX = 0;
          this.inZ = 0;
          this.wantDash = false;
          this.rimCd = 0;
          this.dashT = 0;
          this.charges = 1;
          this.regen = 0;
          this.combo = 0;
          this.comboT = 0;
          this.maxCombo = 0;
          this.picks = 0;
          this.sheep = 0;
          this.persons = 0;
          this.bumps = 0;
          this.dashes = 0;
          this.cnt = void 0;
          this.seen = void 0;
          this.zone = 0;
          this.mile = 0;
          this.stuckT = 0;
          this.bumpCd = 0;
          this.susanA = 0;

          /** 走过的路：x,y,z,R,t 一组 */
          this.path = [];
          this.nian = {
            on: false,
            x: (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
              error: Error()
            }), SQUARE) : SQUARE).x + 12,
            y: 0,
            z: (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
              error: Error()
            }), SQUARE) : SQUARE).z - 2,
            yaw: 0,
            st: 'roam',
            t: 0,
            tx: 0,
            tz: (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
              error: Error()
            }), SQUARE) : SQUARE).z,
            sp: 0,
            s: 1.55,
            cool: 0
          };
          this.cloud = (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
            error: Error()
          }), CATALOG) : CATALOG).map(d => d.anim === 'float');

          /** 院墙和院门挤不过去；门口的金桔要等球半米多才肯让 */
          this.firm = (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
            error: Error()
          }), CATALOG) : CATALOG).map(d => d.id === 'wall' || d.id === 'gate');
          this.pot = (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
            error: Error()
          }), CATALOG) : CATALOG).findIndex(d => d.id === 'kumquat');
          this.susan = [];
          this.critters = [];
          this.CV = void 0;
          this.HOP = void 0;
          this.YAW0 = void 0;
          this.falling = [];

          /** 刚落地的，画面取走后清空 */
          this.landed = [];
          this.fv = void 0;
          this.squeeze = 0;
          this.ancX = 0;
          this.ancZ = 0;
          this.ancT = 0;
          this.act = [];
          this.actT = 0;
          this.ev = [];
          this.secMark = 1e9;
          this.tTable = (_crd && idx === void 0 ? (_reportPossibleCrUseOfidx({
            error: Error()
          }), idx) : idx)('table');
          this.tNian = (_crd && idx === void 0 ? (_reportPossibleCrUseOfidx({
            error: Error()
          }), idx) : idx)('nian');
          this.lastSurfV = 0;
          this.nX = 0;
          this.nY = 0;
          this.nZ = 0;
          this.cX = 0;
          this.cY = 0;
          this.cZ = 0;
          this.w = w;
          this.cnt = new Uint16Array((_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
            error: Error()
          }), CATALOG) : CATALOG).length);
          this.seen = new Uint8Array((_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
            error: Error()
          }), CATALOG) : CATALOG).length);
          this.CV = new Float32Array(w.cap * 3);
          this.HOP = new Float32Array(w.cap);
          this.fv = new Float32Array(w.cap);
          this.YAW0 = w.YAW.slice();

          for (let i = 0; i < w.n; i++) {
            if ((_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
              error: Error()
            }), CATALOG) : CATALOG)[w.T[i]].anim === 'hop') this.critters.push(i);
            if (w.FL[i] & (_crd && FL_SUSAN === void 0 ? (_reportPossibleCrUseOfFL_SUSAN({
              error: Error()
            }), FL_SUSAN) : FL_SUSAN)) this.susan.push(i);
          }

          this.path.push((_crd && ANCHOR === void 0 ? (_reportPossibleCrUseOfANCHOR({
            error: Error()
          }), ANCHOR) : ANCHOR).x, (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
            error: Error()
          }), TABLE) : TABLE).y + 0.012, (_crd && ANCHOR === void 0 ? (_reportPossibleCrUseOfANCHOR({
            error: Error()
          }), ANCHOR) : ANCHOR).z, this.R, 0);
        }

        drain() {
          const e = this.ev;
          this.ev = [];
          return e;
        }

        get left() {
          return Math.max(0, TUNE.time - this.time);
        }

        get ratio() {
          return this.dashT > 0 ? TUNE.pickDash : TUNE.pick;
        }

        canPick(i) {
          return this.w.S[i] <= this.R * this.ratio && !(this.w.FL[i] & (_crd && FL_FIXED === void 0 ? (_reportPossibleCrUseOfFL_FIXED({
            error: Error()
          }), FL_FIXED) : FL_FIXED));
        }

        step(dt) {
          const w = this.w;

          if (this.running) {
            this.time += dt;
            const l = this.left;

            if (l < this.secMark - 1) {
              this.secMark = Math.ceil(l);
              if (l > 0) this.ev.push({
                k: 'sec',
                left: this.secMark
              });
            }

            if (l <= 0 && !this.ended) {
              this.ended = true;
              this.running = false;
              this.ev.push({
                k: 'end'
              });
            }
          } // 转盘


          this.susanA += (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
            error: Error()
          }), TABLE) : TABLE).susanW * dt;
          {
            const c = Math.cos(this.susanA),
                  q = Math.sin(this.susanA);

            for (const i of this.susan) if (w.ST[i]) {
              w.X[i] = w.HX[i] * c + w.HZ[i] * q;
              w.Z[i] = -w.HX[i] * q + w.HZ[i] * c;
              w.YAW[i] = this.YAW0[i] + this.susanA;
            }
          }
          const R = this.R,
                vm = vmax(R),
                G = gravity(R); // 冲刺

          if (this.running && this.charges < 1) {
            this.regen += dt / 9;

            if (this.regen >= 1) {
              this.regen = 0;
              this.charges = 1;
              this.ev.push({
                k: 'charge',
                n: 1
              });
            }
          }

          if (this.wantDash) {
            this.wantDash = false;

            if (this.dashT <= 0 && this.running) {
              if (this.charges >= 1) {
                this.charges--;
                this.dashT = TUNE.dashT;
                this.dashes++;
                let dx = this.inX,
                    dz = this.inZ;
                const m = Math.hypot(dx, dz);

                if (m < 0.15) {
                  const v = Math.hypot(this.vx, this.vz) || 1;
                  dx = this.vx / v;
                  dz = this.vz / v;
                } else {
                  dx /= m;
                  dz /= m;
                }

                this.vx = dx * vm * TUNE.dashMul;
                this.vz = dz * vm * TUNE.dashMul;
                if (this.grounded) this.vy = Math.max(this.vy, Math.sqrt(2 * G * R * 0.16));
                this.ev.push({
                  k: 'dash'
                });
                const n = this.nian;

                if (n.on && n.st !== 'stun' && n.st !== 'gone' && Math.hypot(n.x - this.x, n.z - this.z) < R * 5 + 7) {
                  n.st = 'stun';
                  n.t = 4.5;
                  this.ev.push({
                    k: 'nianStun'
                  });
                }
              } else this.ev.push({
                k: 'nodash'
              });
            }
          }

          const dash = this.dashT > 0;
          if (dash) this.dashT -= dt; // 驱动 + 阻力（重了就慢一点）

          const kd = (_crd && lerp === void 0 ? (_reportPossibleCrUseOflerp({
            error: Error()
          }), lerp) : lerp)(3.3, 1.75, (_crd && clamp === void 0 ? (_reportPossibleCrUseOfclamp({
            error: Error()
          }), clamp) : clamp)(Math.log10(R / 0.03) / 3, 0, 1)),
                ctl = this.grounded ? 1 : 0.4;
          let ix = this.running ? this.inX : 0,
              iz = this.running ? this.inZ : 0;
          const im = Math.hypot(ix, iz);

          if (im > 1) {
            ix /= im;
            iz /= im;
          }

          const top = dash ? vm * TUNE.dashMul : vm;
          this.vx += ix * top * kd * ctl * dt;
          this.vz += iz * top * kd * ctl * dt;
          const dr = Math.exp(-kd * (this.grounded ? 1 : 0.35) * (im < 0.05 ? 1.25 : 1) * dt);
          this.vx *= dr;
          this.vz *= dr;
          this.vy -= G * dt;
          const ox = this.x,
                oy = this.y,
                oz = this.z;
          this.x += this.vx * dt;
          this.y += this.vy * dt;
          this.z += this.vz * dt; // 世界边缘软墙

          const rr = Math.hypot(this.x, this.z),
                lim = 600 - R;

          if (rr > lim) {
            const f = lim / rr;
            this.x *= f;
            this.z *= f;
          }

          this.grounded = false;
          let hit = 0,
              hx = 0,
              hy = 0,
              hz = 0,
              hn = 0,
              ht = -1; // 地面

          const gh = (_crd && groundHeight === void 0 ? (_reportPossibleCrUseOfgroundHeight({
            error: Error()
          }), groundHeight) : groundHeight)(this.x, this.z);

          if (this.y - R < gh) {
            if (this.vy < -vm * 0.55 && this.y - R < gh) this.ev.push({
              k: 'land',
              p: (_crd && clamp === void 0 ? (_reportPossibleCrUseOfclamp({
                error: Error()
              }), clamp) : clamp)(-this.vy / (vm * 2.2), 0, 1)
            });
            this.y = gh + R;
            if (this.vy < 0) this.vy = this.vy < -vm * 0.7 ? -this.vy * 0.26 : 0;
            this.grounded = true;

            if (gh > 0.01) {
              const e = R * 0.5,
                    sx = ((_crd && groundHeight === void 0 ? (_reportPossibleCrUseOfgroundHeight({
                error: Error()
              }), groundHeight) : groundHeight)(this.x + e, this.z) - gh) / e,
                    sz = ((_crd && groundHeight === void 0 ? (_reportPossibleCrUseOfgroundHeight({
                error: Error()
              }), groundHeight) : groundHeight)(this.x, this.z + e) - gh) / e;
              this.vx -= sx * G * 0.35 * dt;
              this.vz -= sz * G * 0.35 * dt;
            }
          } // 桌沿的卷边：太小翻不过去，软软地弹回来


          if (this.R < TUNE.rim && w.ST[0] && this.y - R > (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
            error: Error()
          }), TABLE) : TABLE).y - R * 0.6) {
            const q = Math.hypot(this.x, this.z),
                  lim2 = (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
              error: Error()
            }), TABLE) : TABLE).r - 0.028 - R * 0.62;
            this.rimCd -= dt;

            if (q > lim2 && q < (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
              error: Error()
            }), TABLE) : TABLE).r + R) {
              const nx = this.x / q,
                    nz = this.z / q,
                    vn = this.vx * nx + this.vz * nz;
              this.x = nx * lim2;
              this.z = nz * lim2;

              if (vn > 0) {
                this.vx -= nx * vn * 1.35;
                this.vz -= nz * vn * 1.35;

                if (vn > vm * 0.35 && this.rimCd <= 0) {
                  this.rimCd = 0.5;
                  this.ev.push({
                    k: 'rim',
                    p: (_crd && clamp === void 0 ? (_reportPossibleCrUseOfclamp({
                      error: Error()
                    }), clamp) : clamp)(vn / vm, 0, 1)
                  });
                }
              }
            }
          } // 近邻表


          this.actT -= dt;

          if (this.actT <= 0) {
            this.actT = 0.1;
            this.act.length = 0;
            const reach = R * 1.4 + vm * TUNE.dashMul * 0.14,
                  minS = R * 0.022;

            for (let i = 0; i < w.n; i++) {
              if (!w.ST[i] || w.S[i] < minS) continue;
              const dx = w.X[i] - this.x,
                    dz = w.Z[i] - this.z,
                    q = reach + w.BR[i] * 1.1;
              if (dx * dx + dz * dz < q * q) this.act.push(i);
            }
          } // 转盘台面


          if (w.ST[0]) {
            const c = this.contact({
              box: false,
              r: (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
                error: Error()
              }), TABLE) : TABLE).susanR,
              hx: 0,
              hz: 0,
              y0: (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
                error: Error()
              }), TABLE) : TABLE).y,
              y1: (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
                error: Error()
              }), TABLE) : TABLE).susanY,
              ox: 0,
              oz: 0
            }, 0, 0, 0, 0, 1);

            if (c > 0 && this.nY > 0.6) {
              const a = (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
                error: Error()
              }), TABLE) : TABLE).susanW * dt;
              const px = this.x,
                    pz = this.z;
              this.x = px * Math.cos(a) + pz * Math.sin(a);
              this.z = -px * Math.sin(a) + pz * Math.cos(a);
            }

            if (c > 0) this.resolve(c, vm, G, ix, iz, dt);
          }

          for (let a = 0; a < this.act.length; a++) {
            const i = this.act[a];
            if (!w.ST[i] || w.FL[i] & (_crd && FL_FIXED === void 0 ? (_reportPossibleCrUseOfFL_FIXED({
              error: Error()
            }), FL_FIXED) : FL_FIXED) && this.R > 0.24) continue;
            const dx = this.x - w.X[i],
                  dz = this.z - w.Z[i],
                  q = R + w.BR[i];
            if (dx * dx + dz * dz > q * q) continue;
            const yb = w.Y[i],
                  sc = w.SC[i];
            if (this.y - R > yb + w.H[i] || this.y + R < yb) continue;
            const can = this.canPick(i);
            if (!can && this.cloud[w.T[i]]) continue;
            const soft = !can && this.squeeze > 0 && w.S[i] < R * 1.5 && !this.firm[w.T[i]] && !(R < 0.6 && w.T[i] === this.pot),
                  sh = (w.FL[i] & (_crd && FL_LIE === void 0 ? (_reportPossibleCrUseOfFL_LIE({
              error: Error()
            }), FL_LIE) : FL_LIE) ? w.lie : w.shapes)[w.T[i]];

            for (let s = 0; s < sh.length; s++) {
              const pen = this.contact(sh[s], w.X[i], yb, w.Z[i], w.YAW[i], sc);
              if (pen <= 0) continue;

              if (can && this.running) {
                this.pick(i);
                break;
              }

              if (soft) break;
              const im2 = this.resolve(pen, vm, G, ix, iz, dt);

              if (im2 > hit) {
                hit = im2;
                hx = this.cX;
                hy = this.cY;
                hz = this.cZ;
                hn = this.nY;
                ht = w.T[i];
              }
            }
          } // 撞击


          this.bumpCd -= dt;

          if (hit > vm * 0.42 && Math.abs(hn) < 0.6 && this.bumpCd <= 0) {
            const p = (_crd && clamp === void 0 ? (_reportPossibleCrUseOfclamp({
              error: Error()
            }), clamp) : clamp)(hit / (vm * 1.4), 0, 1);
            this.bumpCd = 0.45;
            this.bumps++;
            this.ev.push({
              k: 'bump',
              p,
              x: hx,
              y: hy,
              z: hz,
              t: ht
            });

            if (p > 0.55 && !dash && this.running && this.picks > 12) {
              const n = Math.ceil(p * 4);
              this.vol *= 1 - 0.0045 * n;
              this.R = volR(this.vol);
              this.ev.push({
                k: 'lose',
                n
              });
            }
          } // 自旋：无滑动滚动


          const mx = this.x - ox,
                mz = this.z - oz,
                ds = Math.hypot(mx, mz);
          this.lastSurfV = ds / dt;
          if (ds > 1e-9) this.spin(mz / ds, 0, -mx / ds, ds / R * (this.grounded ? 1 : 0.8)); // 三秒没挪窝：周围挡路的小东西不算数，挤出去

          this.squeeze -= dt;
          this.ancT += this.running && im > 0.5 ? dt : 0;

          if (Math.hypot(this.x - this.ancX, this.z - this.ancZ) > R * 2.2) {
            this.ancX = this.x;
            this.ancZ = this.z;
            this.ancT = 0;
          } else if (this.ancT > 2.6) {
            this.ancT = 0;
            this.squeeze = 1.6;
          } // 卡住就自己蹦一下


          if (this.running && im > 0.5 && ds / dt < vm * 0.1 && this.grounded) {
            this.stuckT += dt;

            if (this.stuckT > 1.5) {
              this.stuckT = 0;
              this.vy = Math.sqrt(2 * G * R * 1.1);
              this.vx += ix * vm * 0.6;
              this.vz += iz * vm * 0.6;
            }
          } else this.stuckT = Math.max(0, this.stuckT - dt * 2); // 连滚


          if (this.combo > 0) {
            this.comboT -= dt;

            if (this.comboT <= 0) {
              if (this.combo >= 5) this.ev.push({
                k: 'comboEnd',
                n: this.combo
              });
              this.combo = 0;
            }
          } // 线


          const p = this.path,
                n = p.length;
          const qx = this.x - p[n - 5],
                qy = this.y - R - p[n - 4],
                qz = this.z - p[n - 3];
          if (qx * qx + qy * qy + qz * qz > R * R * 0.075) p.push(this.x, this.y - R * 0.999, this.z, R, this.time);
          this.updCritters(dt, vm);
          this.updNian(dt, vm);
          this.updFalling(dt);
          const zn = R >= ZONE_R[3] ? 3 : R >= ZONE_R[2] ? 2 : R >= ZONE_R[1] ? 1 : 0;

          if (zn > this.zone) {
            this.zone = zn;
            this.ev.push({
              k: 'zone',
              z: zn
            });

            if (zn >= 2 && !this.nian.on && this.nian.st !== 'gone') {
              this.nian.on = true;
            }
          }

          while (this.mile < MILES.length && R >= MILES[this.mile]) {
            this.ev.push({
              k: 'mile',
              r: MILES[this.mile]
            });
            this.mile++;
          }
        }

        /** 球与形状的最近点；返回穿透深度，并写入法线和接触点 */
        contact(s, X, Y, Z, yaw, sc) {
          const co = Math.cos(yaw),
                si = Math.sin(yaw),
                R = this.R;
          const dx = this.x - X,
                dz = this.z - Z;
          let lx = dx * co - dz * si - s.ox * sc,
              lz = dx * si + dz * co - s.oz * sc; // 世界 → 局部（绕 y 旋转 yaw）

          const y0 = Y + s.y0 * sc,
                y1 = Y + s.y1 * sc,
                cy = this.y,
                qy = (_crd && clamp === void 0 ? (_reportPossibleCrUseOfclamp({
            error: Error()
          }), clamp) : clamp)(cy, y0, y1);
          let qx, qz;

          if (s.box) {
            qx = (_crd && clamp === void 0 ? (_reportPossibleCrUseOfclamp({
              error: Error()
            }), clamp) : clamp)(lx, -s.hx * sc, s.hx * sc);
            qz = (_crd && clamp === void 0 ? (_reportPossibleCrUseOfclamp({
              error: Error()
            }), clamp) : clamp)(lz, -s.hz * sc, s.hz * sc);
          } else {
            const d = Math.hypot(lx, lz),
                  r = s.r * sc;

            if (d > r) {
              qx = lx / d * r;
              qz = lz / d * r;
            } else {
              qx = lx;
              qz = lz;
            }
          }

          let nx = lx - qx,
              ny = cy - qy,
              nz = lz - qz,
              d = Math.sqrt(nx * nx + ny * ny + nz * nz),
              pen;
          if (d > R) return 0;

          if (d < 1e-7) {
            // 球心在内部：从最近的面推出去
            const up = y1 - cy;
            let side;

            if (s.box) {
              const ex = s.hx * sc - Math.abs(lx),
                    ez = s.hz * sc - Math.abs(lz);
              side = Math.min(ex, ez);

              if (up < side) {
                nx = 0;
                ny = 1;
                nz = 0;
                pen = up + R;
              } else if (ex < ez) {
                nx = Math.sign(lx) || 1;
                ny = 0;
                nz = 0;
                pen = ex + R;
              } else {
                nx = 0;
                ny = 0;
                nz = Math.sign(lz) || 1;
                pen = ez + R;
              }
            } else {
              const dd = Math.hypot(lx, lz);
              side = s.r * sc - dd;

              if (up < side) {
                nx = 0;
                ny = 1;
                nz = 0;
                pen = up + R;
              } else {
                nx = dd > 1e-6 ? lx / dd : 1;
                ny = 0;
                nz = dd > 1e-6 ? lz / dd : 0;
                pen = side + R;
              }
            }
          } else {
            nx /= d;
            ny /= d;
            nz /= d;
            pen = R - d;
          }

          this.nX = nx * co + nz * si;
          this.nY = ny;
          this.nZ = -nx * si + nz * co;
          lx = qx + s.ox * sc;
          lz = qz + s.oz * sc;
          this.cX = X + lx * co + lz * si;
          this.cY = qy;
          this.cZ = Z - lx * si + lz * co;
          return pen;
        }

        resolve(pen, vm, G, ix, iz, dt) {
          const nx = this.nX,
                ny = this.nY,
                nz = this.nZ;
          const po = Math.min(pen, vm * 3 * dt);
          this.x += nx * po;
          this.y += ny * po;
          this.z += nz * po; // 一步最多推这么远：从大东西里出来是滑出来，不是一下弹出好几米

          const vn = this.vx * nx + this.vy * ny + this.vz * nz;
          if (ny > 0.45) this.grounded = true;

          if (vn < 0) {
            const e = -vn > vm * 0.42 && ny < 0.6 ? 0.42 : 0;
            const j = -(1 + e) * vn;
            this.vx += nx * j;
            this.vy += ny * j;
            this.vz += nz * j;
          } // 往台阶上顶的时候，滚动摩擦会把球带上去


          if (ny > 0.06 && ny < 0.92) {
            const push = -(ix * nx + iz * nz);

            if (push > 0.2) {
              this.vy += push * (G * 1.25 + vm * 3.2) * dt;
              this.grounded = true;
            }
          }

          return vn < 0 ? -vn : 0;
        }

        spin(ax, ay, az, ang) {
          const h = ang / 2,
                s = Math.sin(h),
                c = Math.cos(h),
                bx = ax * s,
                by = ay * s,
                bz = az * s,
                [x, y, z, w] = this.q;
          const q = [c * x + bx * w + by * z - bz * y, c * y + by * w + bz * x - bx * z, c * z + bz * w + bx * y - by * x, c * w - bx * x - by * y - bz * z];
          const l = Math.hypot(q[0], q[1], q[2], q[3]);

          for (let i = 0; i < 4; i++) this.q[i] = q[i] / l;
        }
        /** 时间表上此刻“应该”有多大 */


        par(t = this.time) {
          return TUNE.r0 * Math.exp(Math.log(TUNE.parEnd / TUNE.r0) * Math.pow((_crd && clamp === void 0 ? (_reportPossibleCrUseOfclamp({
            error: Error()
          }), clamp) : clamp)(t / TUNE.time, 0, 1), TUNE.parPow));
        }

        gainOf(s, R = this.R) {
          const k = (_crd && clamp === void 0 ? (_reportPossibleCrUseOfclamp({
            error: Error()
          }), clamp) : clamp)(Math.pow(this.par() / R, TUNE.band), TUNE.bandLo, TUNE.bandHi);
          return k * TUNE.gain[this.zone] * 8 * s * s * s * Math.pow(Math.max(1, 0.5 * R / s), TUNE.gainExp);
        }

        pick(i) {
          const w = this.w,
                t = w.T[i],
                d = (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
            error: Error()
          }), CATALOG) : CATALOG)[t];
          w.ST[i] = 0;
          const s = w.S[i],
                first = !this.seen[t];
          this.seen[t] = 1;
          this.cnt[t]++;
          this.picks++;
          this.vol += this.gainOf(s);
          this.R = volR(this.vol);
          this.combo++;
          this.comboT = TUNE.comboGap;
          if (this.combo > this.maxCombo) this.maxCombo = this.combo;
          if (this.combo === 10 || this.combo === 25 || this.combo === 50 || this.combo === 100 || this.combo > 100 && this.combo % 100 === 0) this.ev.push({
            k: 'combo',
            n: this.combo
          });
          this.ev.push({
            k: 'pick',
            i,
            t,
            x: w.X[i],
            y: w.Y[i] + w.H[i] * 0.5,
            z: w.Z[i],
            s,
            first,
            combo: this.combo
          });

          if (d.sheep) {
            this.sheep++;
            this.ev.push({
              k: 'sheep',
              n: this.sheep,
              t
            });
          }

          if (d.person) {
            this.persons++;
            this.ev.push({
              k: 'person',
              t,
              x: w.X[i],
              y: w.Y[i] + w.H[i],
              z: w.Z[i]
            });
          }

          if (d.charge && this.charges < 3) {
            this.charges++;
            this.regen = 0;
            this.ev.push({
              k: 'charge',
              n: this.charges
            });
          }

          if (d.cake) this.ev.push({
            k: 'cake',
            x: w.X[i],
            y: w.Y[i] + w.H[i],
            z: w.Z[i]
          }); // 桌子被滚走时，桌上的一起走

          if (t === this.tTable) for (let j = 0; j < w.n; j++) if (w.ST[j] && w.Y[j] > 0.7 && w.Y[j] < 1.4 && Math.hypot(w.X[j], w.Z[j]) < 1.25) {
            if (w.FL[j] & (_crd && FL_FIXED === void 0 ? (_reportPossibleCrUseOfFL_FIXED({
              error: Error()
            }), FL_FIXED) : FL_FIXED)) {
              this.falling.push(j);
              this.fv[j] = 0;
              continue;
            }

            w.ST[j] = 0;
            this.cnt[w.T[j]]++;
            this.picks++;
            const q = (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
              error: Error()
            }), CATALOG) : CATALOG)[w.T[j]];
            if (q.sheep) this.sheep++;
            if (q.person) this.persons++;
          }

          if (t === this.tTable) {
            const p = this.path;

            for (let k = 0; k < p.length; k += 5) if (p[k + 1] > 0.02 && p[k + 1] < 1.2 && Math.hypot(p[k], p[k + 2]) < 3) p[k + 1] = 0.004;

            this.ev.push({
              k: 'tableGone'
            });
          } // 下面被抽走，上面的掉下来


          const rx = w.BR[i];

          for (const j of this.act) if (w.ST[j] && !(w.FL[j] & ((_crd && FL_HANG === void 0 ? (_reportPossibleCrUseOfFL_HANG({
            error: Error()
          }), FL_HANG) : FL_HANG) | (_crd && FL_SUSAN === void 0 ? (_reportPossibleCrUseOfFL_SUSAN({
            error: Error()
          }), FL_SUSAN) : FL_SUSAN))) && w.Y[j] > w.Y[i] + 0.002 && w.Y[j] < w.Y[i] + w.H[i] * 1.6 && Math.abs(w.X[j] - w.X[i]) < (rx + w.BR[j]) * 0.8 && Math.abs(w.Z[j] - w.Z[i]) < (rx + w.BR[j]) * 0.8 && !this.falling.includes(j)) {
            this.falling.push(j);
            this.fv[j] = 0;
          }
        }

        updFalling(dt) {
          for (let k = this.falling.length - 1; k >= 0; k--) {
            const i = this.falling[k],
                  w = this.w;

            if (!w.ST[i]) {
              this.falling.splice(k, 1);
              continue;
            }

            const base = w.Y[i] > (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
              error: Error()
            }), TABLE) : TABLE).y - 0.01 && w.ST[0] && Math.hypot(w.X[i], w.Z[i]) < (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
              error: Error()
            }), TABLE) : TABLE).r ? (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
              error: Error()
            }), TABLE) : TABLE).y : 0;
            this.fv[i] -= (base > 0 ? 3 : 9.8) * dt;
            w.Y[i] += this.fv[i] * dt;

            if (w.Y[i] <= base) {
              w.Y[i] = base;
              this.falling.splice(k, 1);
              this.landed.push(i);
            }
          }
        }
        /** 羊和鸡：平时蹦跶，球一近就跑 */


        updCritters(dt, vm) {
          const w = this.w,
                R = this.R,
                C = this.CV;

          for (const i of this.critters) {
            if (!w.ST[i]) continue;
            const s = w.S[i];
            if (s < R * 0.03 || s > R * 14) continue;
            const dx = w.X[i] - this.x,
                  dz = w.Z[i] - this.z,
                  d = Math.hypot(dx, dz) || 1e-6;
            if (d > R * 46 + 1) continue;
            const k = i * 3;
            C[k + 2] -= dt;
            let sp = Math.hypot(C[k], C[k + 1]);
            const near = d - R < R * 3.4 + s * 5 && Math.abs(w.Y[i] - (this.y - R)) < R * 2 + s * 4,
                  can = s <= R * TUNE.pick;

            if (near && can) {
              // 逃
              const v = Math.min(vm * 0.6, s * 17),
                    a = Math.atan2(dz, dx) + Math.sin(this.time * 3.1 + i) * 0.7;
              C[k] = (_crd && damp === void 0 ? (_reportPossibleCrUseOfdamp({
                error: Error()
              }), damp) : damp)(C[k], Math.cos(a) * v, 7, dt);
              C[k + 1] = (_crd && damp === void 0 ? (_reportPossibleCrUseOfdamp({
                error: Error()
              }), damp) : damp)(C[k + 1], Math.sin(a) * v, 7, dt);
              C[k + 2] = 0.4;
            } else if (C[k + 2] <= 0) {
              // 发呆 / 溜达
              if (sp > s * 0.4 || this.g.next() < 0.4) {
                C[k] = C[k + 1] = 0;
                C[k + 2] = this.g.range(0.5, 2.2);
              } else {
                const hx = w.HX[i] - w.X[i],
                      hz = w.HZ[i] - w.Z[i],
                      a = Math.hypot(hx, hz) > s * 9 ? Math.atan2(hz, hx) : this.g.range(0, _crd && TAU === void 0 ? (_reportPossibleCrUseOfTAU({
                  error: Error()
                }), TAU) : TAU),
                      v = s * 3.2;
                C[k] = Math.cos(a) * v;
                C[k + 1] = Math.sin(a) * v;
                C[k + 2] = this.g.range(0.5, 1.3);
              }
            }

            sp = Math.hypot(C[k], C[k + 1]);

            if (sp > s * 0.2) {
              let nx = w.X[i] + C[k] * dt,
                  nz = w.Z[i] + C[k + 1] * dt;

              if (w.Y[i] > 0.5 && w.ST[0]) {
                const r = Math.hypot(nx, nz),
                      c = (_crd && clamp === void 0 ? (_reportPossibleCrUseOfclamp({
                  error: Error()
                }), clamp) : clamp)(r, 0.56, 1.06) / (r || 1);
                nx *= c;
                nz *= c;
              } else if (w.HX[i] > (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
                error: Error()
              }), YARD) : YARD).x0 && w.HX[i] < (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
                error: Error()
              }), YARD) : YARD).x1 && w.HZ[i] > (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
                error: Error()
              }), YARD) : YARD).z0 && w.HZ[i] < (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
                error: Error()
              }), YARD) : YARD).z1) {
                nx = (_crd && clamp === void 0 ? (_reportPossibleCrUseOfclamp({
                  error: Error()
                }), clamp) : clamp)(nx, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
                  error: Error()
                }), YARD) : YARD).x0 + 0.6, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
                  error: Error()
                }), YARD) : YARD).x1 - 0.6);
                nz = (_crd && clamp === void 0 ? (_reportPossibleCrUseOfclamp({
                  error: Error()
                }), clamp) : clamp)(nz, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
                  error: Error()
                }), YARD) : YARD).z0 + 0.6, (_crd && YARD === void 0 ? (_reportPossibleCrUseOfYARD({
                  error: Error()
                }), YARD) : YARD).z1 - 0.7);
              }

              w.X[i] = nx;
              w.Z[i] = nz;
              w.YAW[i] += (_crd && angDiff === void 0 ? (_reportPossibleCrUseOfangDiff({
                error: Error()
              }), angDiff) : angDiff)(w.YAW[i], Math.atan2(C[k], C[k + 1])) * Math.min(1, dt * 10);
              this.HOP[i] = (this.HOP[i] + dt * (_crd && clamp === void 0 ? (_reportPossibleCrUseOfclamp({
                error: Error()
              }), clamp) : clamp)(sp / (s * 5), 1.6, 3.6)) % 1;
            } else this.HOP[i] = this.HOP[i] > 0.02 ? Math.min(1, this.HOP[i] + dt * 2.6) % 1 : 0;
          }
        }

        updNian(dt, vm) {
          const n = this.nian;
          if (!n.on || n.st === 'gone' || !this.running) return;
          const R = this.R,
                dx = this.x - n.x,
                dz = this.z - n.z,
                d = Math.hypot(dx, dz),
                can = n.s <= R * TUNE.pick;
          n.t -= dt;
          n.cool -= dt;
          let want = 0,
              a = n.yaw;

          if (n.st === 'stun') {
            if (n.t <= 0) {
              n.st = 'roam';
              n.cool = 4;
            }
          } else if (can && n.st !== 'fear') {
            n.st = 'fear';
            this.ev.push({
              k: 'nianFear'
            });
          }

          if (n.st === 'roam') {
            if (n.t <= 0 || Math.hypot(n.tx - n.x, n.tz - n.z) < 3) {
              n.t = 6;
              n.tx = (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
                error: Error()
              }), SQUARE) : SQUARE).x + this.g.range(-7, 7);
              n.tz = this.g.range(34, 196);
            }

            a = Math.atan2(n.tx - n.x, n.tz - n.z);
            want = 4.5;

            if (d < 46 && R > 0.95 && n.cool <= 0) {
              n.st = 'chase';
              n.t = 9;
              this.ev.push({
                k: 'nianSee'
              });
            }
          } else if (n.st === 'chase') {
            a = Math.atan2(dx, dz);
            want = Math.max(6, vm * 0.93);

            if (n.t <= 0) {
              n.st = 'roam';
              n.t = 5;
              n.cool = 5;
            }
          } else if (n.st === 'bite') {
            a = Math.atan2(-dx, -dz);
            want = vm * 0.9;

            if (n.t <= 0) {
              n.st = 'roam';
              n.t = 6;
              n.cool = 7;
            }
          } else if (n.st === 'fear') {
            a = d < 70 + R * 4 ? Math.atan2(-dx, -dz) + Math.sin(this.time * 1.7) * 0.6 : n.yaw;
            const rr = Math.hypot(n.x, n.z - (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
              error: Error()
            }), SQUARE) : SQUARE).z);
            if (rr > 210) a = Math.atan2(-n.x, (_crd && SQUARE === void 0 ? (_reportPossibleCrUseOfSQUARE({
              error: Error()
            }), SQUARE) : SQUARE).z - n.z);
            want = d < 70 + R * 4 ? vm * 0.7 : 0;
          }

          n.sp = (_crd && damp === void 0 ? (_reportPossibleCrUseOfdamp({
            error: Error()
          }), damp) : damp)(n.sp, want, 3, dt);
          n.yaw += (_crd && angDiff === void 0 ? (_reportPossibleCrUseOfangDiff({
            error: Error()
          }), angDiff) : angDiff)(n.yaw, a) * Math.min(1, dt * 4.5);
          n.x += Math.sin(n.yaw) * n.sp * dt;
          n.z += Math.cos(n.yaw) * n.sp * dt;

          if (d < R + n.s * 1.15 && Math.abs(this.y - R - n.y) < n.s * 2 + R) {
            if (can) {
              n.st = 'gone';
              n.on = false;
              this.cnt[this.tNian]++;
              this.seen[this.tNian] = 1;
              this.picks++;
              this.vol += this.gainOf(n.s) * 3;
              this.R = volR(this.vol);
              this.combo++;
              this.comboT = 3;
              this.ev.push({
                k: 'pick',
                i: -1,
                t: this.tNian,
                x: n.x,
                y: n.y + n.s,
                z: n.z,
                s: n.s,
                first: true,
                combo: this.combo
              });
              this.ev.push({
                k: 'nianCaught'
              });
            } else if (n.st === 'chase' || n.st === 'roam') {
              n.st = 'bite';
              n.t = 7;
              this.vol *= 0.88;
              this.R = volR(this.vol);
              const k = vm * 1.5 / (d || 1);
              this.vx += dx * k;
              this.vz += dz * k;
              this.vy = Math.sqrt(2 * gravity(R) * R * 0.7);
              this.ev.push({
                k: 'nianBite'
              });
            } else {
              const k = (R + n.s * 1.15 - d) / (d || 1);
              this.x += dx * k;
              this.z += dz * k;
            }
          }
        }

      });

      _cclegacy._RF.pop();

      _crd = false;
    }
  };
});
//# sourceMappingURL=f6af9cc5c543a4ada75cc57c9e3829e1e72ef7d3.js.map