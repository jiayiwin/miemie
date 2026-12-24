System.register(["__unresolved_0", "cc", "__unresolved_1", "__unresolved_2", "__unresolved_3", "__unresolved_4", "__unresolved_5", "__unresolved_6", "__unresolved_7"], function (_export, _context) {
  "use strict";

  var _reporterNs, _cclegacy, __checkObsolete__, __checkObsoleteInNamespace__, _decorator, assetManager, AudioClip, AudioSource, Camera, Color, Component, DirectionalLight, EffectAsset, instantiate, JsonAsset, Material, MeshRenderer, Node, Prefab, primitives, Quat, ResolutionPolicy, screen, Texture2D, utils, Vec3, Vec4, view, CATALOG, idx, ZONE_NAMES, buildLayout, FL_LIE, TABLE, World, Sim, TUNE, loadSave, putSave, TouchStick, GameHud, _dec, _dec2, _class, _class2, _descriptor, _crd, ccclass, property, TRACKS, GOALS, COMBO_CALL, MILE_CALL, ZONE_SUB, GameBootstrap;

  function asyncGeneratorStep(gen, resolve, reject, _next, _throw, key, arg) { try { var info = gen[key](arg); var value = info.value; } catch (error) { reject(error); return; } if (info.done) { resolve(value); } else { Promise.resolve(value).then(_next, _throw); } }

  function _asyncToGenerator(fn) { return function () { var self = this, args = arguments; return new Promise(function (resolve, reject) { var gen = fn.apply(self, args); function _next(value) { asyncGeneratorStep(gen, resolve, reject, _next, _throw, "next", value); } function _throw(err) { asyncGeneratorStep(gen, resolve, reject, _next, _throw, "throw", err); } _next(undefined); }); }; }

  function _initializerDefineProperty(target, property, descriptor, context) { if (!descriptor) return; Object.defineProperty(target, property, { enumerable: descriptor.enumerable, configurable: descriptor.configurable, writable: descriptor.writable, value: descriptor.initializer ? descriptor.initializer.call(context) : void 0 }); }

  function _applyDecoratedDescriptor(target, property, decorators, descriptor, context) { var desc = {}; Object.keys(descriptor).forEach(function (key) { desc[key] = descriptor[key]; }); desc.enumerable = !!desc.enumerable; desc.configurable = !!desc.configurable; if ('value' in desc || desc.initializer) { desc.writable = true; } desc = decorators.slice().reverse().reduce(function (desc, decorator) { return decorator(target, property, desc) || desc; }, desc); if (context && desc.initializer !== void 0) { desc.value = desc.initializer ? desc.initializer.call(context) : void 0; desc.initializer = undefined; } if (desc.initializer === void 0) { Object.defineProperty(target, property, desc); desc = null; } return desc; }

  function _initializerWarningHelper(descriptor, context) { throw new Error('Decorating class property failed. Please ensure that ' + 'transform-class-properties is enabled and runs after the decorators transform.'); }

  function _reportPossibleCrUseOfCATALOG(extras) {
    _reporterNs.report("CATALOG", "../level/catalog", _context.meta, extras);
  }

  function _reportPossibleCrUseOfidx(extras) {
    _reporterNs.report("idx", "../level/catalog", _context.meta, extras);
  }

  function _reportPossibleCrUseOfZONE_NAMES(extras) {
    _reporterNs.report("ZONE_NAMES", "../level/catalog", _context.meta, extras);
  }

  function _reportPossibleCrUseOfbuildLayout(extras) {
    _reporterNs.report("buildLayout", "../level/layout", _context.meta, extras);
  }

  function _reportPossibleCrUseOfDims(extras) {
    _reporterNs.report("Dims", "../level/world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfFL_LIE(extras) {
    _reporterNs.report("FL_LIE", "../level/world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfTABLE(extras) {
    _reporterNs.report("TABLE", "../level/world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfWorld(extras) {
    _reporterNs.report("World", "../level/world", _context.meta, extras);
  }

  function _reportPossibleCrUseOfSim(extras) {
    _reporterNs.report("Sim", "../game/sim", _context.meta, extras);
  }

  function _reportPossibleCrUseOfTUNE(extras) {
    _reporterNs.report("TUNE", "../game/sim", _context.meta, extras);
  }

  function _reportPossibleCrUseOfloadSave(extras) {
    _reporterNs.report("loadSave", "../game/save", _context.meta, extras);
  }

  function _reportPossibleCrUseOfputSave(extras) {
    _reporterNs.report("putSave", "../game/save", _context.meta, extras);
  }

  function _reportPossibleCrUseOfTouchStick(extras) {
    _reporterNs.report("TouchStick", "../core/TouchStick", _context.meta, extras);
  }

  function _reportPossibleCrUseOfGameHud(extras) {
    _reporterNs.report("GameHud", "./GameHud", _context.meta, extras);
  }

  return {
    setters: [function (_unresolved_) {
      _reporterNs = _unresolved_;
    }, function (_cc) {
      _cclegacy = _cc.cclegacy;
      __checkObsolete__ = _cc.__checkObsolete__;
      __checkObsoleteInNamespace__ = _cc.__checkObsoleteInNamespace__;
      _decorator = _cc._decorator;
      assetManager = _cc.assetManager;
      AudioClip = _cc.AudioClip;
      AudioSource = _cc.AudioSource;
      Camera = _cc.Camera;
      Color = _cc.Color;
      Component = _cc.Component;
      DirectionalLight = _cc.DirectionalLight;
      EffectAsset = _cc.EffectAsset;
      instantiate = _cc.instantiate;
      JsonAsset = _cc.JsonAsset;
      Material = _cc.Material;
      MeshRenderer = _cc.MeshRenderer;
      Node = _cc.Node;
      Prefab = _cc.Prefab;
      primitives = _cc.primitives;
      Quat = _cc.Quat;
      ResolutionPolicy = _cc.ResolutionPolicy;
      screen = _cc.screen;
      Texture2D = _cc.Texture2D;
      utils = _cc.utils;
      Vec3 = _cc.Vec3;
      Vec4 = _cc.Vec4;
      view = _cc.view;
    }, function (_unresolved_2) {
      CATALOG = _unresolved_2.CATALOG;
      idx = _unresolved_2.idx;
      ZONE_NAMES = _unresolved_2.ZONE_NAMES;
    }, function (_unresolved_3) {
      buildLayout = _unresolved_3.buildLayout;
    }, function (_unresolved_4) {
      FL_LIE = _unresolved_4.FL_LIE;
      TABLE = _unresolved_4.TABLE;
      World = _unresolved_4.World;
    }, function (_unresolved_5) {
      Sim = _unresolved_5.Sim;
      TUNE = _unresolved_5.TUNE;
    }, function (_unresolved_6) {
      loadSave = _unresolved_6.loadSave;
      putSave = _unresolved_6.putSave;
    }, function (_unresolved_7) {
      TouchStick = _unresolved_7.TouchStick;
    }, function (_unresolved_8) {
      GameHud = _unresolved_8.GameHud;
    }],
    execute: function () {
      _crd = true;

      _cclegacy._RF.push({}, "05987zSEZNOpqi33YHR/TCY", "GameBootstrap", undefined);
      /**
       * Cocos Creator 3.8.8 完整主控脚本
       * 包含：标题/游玩/暂停/结算完整流程、主角卷毛小羊「小未」、圆桌与旋转转盘、分区域地面、
       * 视距裁剪与 GPU Instancing 道具渲染、动态分区流式 BGM、原生 2D HUD 与竖横屏自适应。
       */


      __checkObsolete__(['_decorator', 'assetManager', 'AssetManager', 'AudioClip', 'AudioSource', 'Camera', 'Color', 'Component', 'DirectionalLight', 'EffectAsset', 'instantiate', 'JsonAsset', 'Material', 'MeshRenderer', 'Node', 'Prefab', 'primitives', 'Quat', 'ResolutionPolicy', 'screen', 'Texture2D', 'utils', 'Vec3', 'Vec4', 'view']);

      ({
        ccclass,
        property
      } = _decorator);
      TRACKS = ['m_table', 'm_yard', 'm_street', 'm_city'];
      GOALS = ['coin', 'orange', 'teacup', 'bowl', 'dumplings', 'stool', 'cat', 'grandma', 'table', 'stonelion', 'plumtree', 'car', 'gate', 'bus', 'shop', 'house', 'house2', 'train', 'apartment', 'drumtower', 'pagoda', 'citygate', 'ferris', 'tvtower', 'sheep_hill'];
      COMBO_CALL = {
        10: '羊羊得意',
        25: '神采飞羊',
        50: '羊眉吐气',
        100: '羊气冲天'
      };
      MILE_CALL = {
        0.05: ['十厘米', '现在有一个大馒头了'],
        0.1: ['二十厘米', '现在有一颗柚子了'],
        0.25: ['半米', '现在有一口铁锅了'],
        0.5: ['一米', '现在有一张八仙桌了'],
        1: ['两米', '院门那么宽了'],
        2.5: ['五米', '两层楼那么高了'],
        5: ['十米', '一棵老槐树那么大'],
        10: ['二十米', '一条街那么宽了'],
        15: ['三十米', '一栋居民楼那么大'],
        25: ['五十米', '一座宝塔那么大'],
        40: ['八十米', '半个体育场那么大'],
        60: ['一百二十米', '一座小山那么大']
      };
      ZONE_SUB = ['', '桌子底下，年味更大', '小心，年兽也来赶集', '现在，轮到房子怕你了'];

      _export("GameBootstrap", GameBootstrap = (_dec = ccclass('GameBootstrap'), _dec2 = property(EffectAsset), _dec(_class = (_class2 = class GameBootstrap extends Component {
        constructor() {
          super(...arguments);

          _initializerDefineProperty(this, "standardEffect", _descriptor, this);

          this.mode = 'title';
          this.save = (_crd && loadSave === void 0 ? (_reportPossibleCrUseOfloadSave({
            error: Error()
          }), loadSave) : loadSave)();
          this.sim = null;
          this.world = null;
          this.dims = {};
          this.stick = void 0;
          this.hud = void 0;
          this.camNode = void 0;
          this.cam = void 0;
          this.tableNode = void 0;
          this.susanNode = void 0;
          this.ballNode = void 0;
          this.ballMat = void 0;
          this.heroNode = void 0;
          this.heroModel = null;
          this.attachedRoot = void 0;
          this.propsRoot = void 0;
          this.bgm = null;
          this.musicBundle = null;
          this.currentTrack = '';
          this.muted = false;
          this.stageBundle = null;
          this.propNodes = new Map();
          this.propUsesFallback = new Set();
          this.prefabs = new Map();
          this.loadingPrefabs = new Set();
          this.propPage = new Map();
          this.pageMats = [];
          this.fallbackMesh = utils.MeshUtils.createMesh(primitives.box({
            width: 1,
            height: 1,
            length: 1
          }));
          this.fallbackMat = null;
          this.goals = [];
          this.goalIdx = 0;
          this.acc = 0;
          this.titleAngle = 0;
          this.camYaw = 0;
          this.heroYaw = Math.PI;
          this.heroHop = 0;
          this.shakeT = 0;
          this.camPos = new Vec3();
          this.camLook = new Vec3();
          this.tmpV = new Vec3();
          this.tmpQ = new Quat();
          this.invBallQ = new Quat();
          this.cullTick = 0;
          this.ready = false;
          this.tablePropIdx = -1;
          this.rotTmp = new Quat();
        }

        createStdMat(defines) {
          var mat = new Material();
          var opts = this.standardEffect ? {
            effectAsset: this.standardEffect
          } : {
            effectName: 'builtin-standard'
          };
          if (defines) opts.defines = defines;
          mat.initialize(opts);
          return mat;
        }

        start() {
          var _this = this;

          return _asyncToGenerator(function* () {
            _this.setupResponsiveScreen();

            _this.stick = _this.node.addComponent(_crd && TouchStick === void 0 ? (_reportPossibleCrUseOfTouchStick({
              error: Error()
            }), TouchStick) : TouchStick);

            _this.stick.onDash = () => {
              if (_this.mode === 'play' && _this.sim) _this.sim.wantDash = true;
            };

            _this.setupSceneObjects();

            _this.hud = new (_crd && GameHud === void 0 ? (_reportPossibleCrUseOfGameHud({
              error: Error()
            }), GameHud) : GameHud)(_this.node, _this.cam, {
              onStart: () => _this.startGame(),
              onRestart: () => _this.restartGame(),
              onPause: p => _this.setPaused(p),
              onDash: () => {
                if (_this.mode === 'play' && _this.sim) _this.sim.wantDash = true;
              },
              onToggleMute: () => {
                _this.muted = !_this.muted;
                if (_this.bgm) _this.bgm.volume = _this.muted ? 0 : 0.5;
                return _this.muted;
              }
            });

            _this.stick.isBlocked = p => _this.hud.isHudButtonHit(p);

            _this.stick.onVisual = (active, ox, oy, dx, dy) => _this.hud.setStickVisual(active, ox, oy, dx, dy);

            _this.hud.setReady(false);

            yield _this.loadBundlesAndInit();
          })();
        }

        setupResponsiveScreen() {
          var applyPolicy = () => {
            var s = screen.windowSize;
            var landscape = s.width > s.height;
            view.setDesignResolutionSize(landscape ? 1334 : 750, landscape ? 750 : 1334, landscape ? ResolutionPolicy.FIXED_HEIGHT : ResolutionPolicy.FIXED_WIDTH);
            if (this.cam) this.cam.fov = landscape ? 46 : 56;
            if (this.hud) this.hud.syncViewport();
          };

          applyPolicy();
          screen.on('window-resize', applyPolicy, this);
          screen.on('orientation-change', applyPolicy, this);
        }

        setupSceneObjects() {
          // 主相机
          this.camNode = new Node('MainCamera');
          this.camNode.parent = this.node;
          this.cam = this.camNode.addComponent(Camera);
          this.cam.clearFlags = Camera.ClearFlag.SOLID_COLOR;
          this.cam.clearColor = new Color(18, 26, 68, 255);
          this.cam.near = 0.01;
          this.cam.far = 420; // 暖色主光 + 补光

          var lightNode = new Node('MainLight');
          lightNode.parent = this.node;
          lightNode.setRotationFromEuler(-52, 34, 0);
          var dir = lightNode.addComponent(DirectionalLight);
          dir.color = new Color(255, 232, 202, 255);
          dir.illuminance = 2.4;
          var fillLightNode = new Node('FillLight');
          fillLightNode.parent = this.node;
          fillLightNode.setRotationFromEuler(-28, -135, 0);
          var fill = fillLightNode.addComponent(DirectionalLight);
          fill.color = new Color(176, 198, 255, 255);
          fill.illuminance = 0.85;
          this.fallbackMat = this.createStdMat({
            USE_INSTANCING: true
          });
          this.fallbackMat.setProperty('albedo', new Color(224, 198, 168, 255));
          this.fallbackMat.setProperty('roughness', 0.86);
          this.fallbackMat.setProperty('metallic', 0.0); // 雪地大地面

          var ground = new Node('GroundSnow');
          ground.parent = this.node;
          ground.setScale(900, 1, 900);
          var gm = ground.addComponent(MeshRenderer);
          gm.mesh = utils.MeshUtils.createMesh(primitives.plane({
            width: 1,
            length: 1
          }));
          var gMat = this.createStdMat({
            USE_ALBEDO_MAP: true
          });
          gMat.setProperty('albedo', new Color(188, 198, 222, 255));
          gMat.setProperty('tilingOffset', new Vec4(120, 120, 0, 0));
          gMat.setProperty('roughness', 0.94);
          gm.setMaterial(gMat, 0);
          ground.name = 'GroundSnow'; // 小院青砖地面

          var yard = new Node('YardBrick');
          yard.parent = this.node;
          yard.setPosition(0, 0.008, 0.2);
          yard.setScale(16, 1, 17.5);
          var ym = yard.addComponent(MeshRenderer);
          ym.mesh = utils.MeshUtils.createMesh(primitives.plane({
            width: 1,
            length: 1
          }));
          var yMat = this.createStdMat({
            USE_ALBEDO_MAP: true
          });
          yMat.setProperty('albedo', new Color(172, 162, 166, 255));
          yMat.setProperty('tilingOffset', new Vec4(8, 8, 0, 0));
          yMat.setProperty('roughness', 0.9);
          ym.setMaterial(yMat, 0); // 庙会街石板路

          var street = new Node('StreetSlab');
          street.parent = this.node;
          street.setPosition(0, 0.012, 114);
          street.setScale(18.5, 1, 200);
          var sm = street.addComponent(MeshRenderer);
          sm.mesh = utils.MeshUtils.createMesh(primitives.plane({
            width: 1,
            length: 1
          }));
          var sMat = this.createStdMat({
            USE_ALBEDO_MAP: true
          });
          sMat.setProperty('albedo', new Color(182, 164, 158, 255));
          sMat.setProperty('tilingOffset', new Vec4(6, 56, 0, 0));
          sMat.setProperty('roughness', 0.9);
          sm.setMaterial(sMat, 0); // 年夜饭大圆桌（带红桌布纹理）

          this.tableNode = new Node('TableTop');
          this.tableNode.parent = this.node;
          this.tableNode.setPosition(0, (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
            error: Error()
          }), TABLE) : TABLE).y - 0.04, 0);
          var tm = this.tableNode.addComponent(MeshRenderer);
          tm.mesh = utils.MeshUtils.createMesh(primitives.cylinder((_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
            error: Error()
          }), TABLE) : TABLE).r, (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
            error: Error()
          }), TABLE) : TABLE).r, 0.08, {
            radialSegments: 48
          }));
          var tMat = this.createStdMat({
            USE_ALBEDO_MAP: true
          });
          tMat.setProperty('albedo', new Color(214, 72, 68, 255));
          tMat.setProperty('tilingOffset', new Vec4(3, 3, 0, 0));
          tMat.setProperty('roughness', 0.88);
          tm.setMaterial(tMat, 0); // 桌裙

          var skirt = new Node('TableSkirt');
          skirt.parent = this.tableNode;
          skirt.setPosition(0, -(_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
            error: Error()
          }), TABLE) : TABLE).y * 0.45, 0);
          var skm = skirt.addComponent(MeshRenderer);
          skm.mesh = utils.MeshUtils.createMesh(primitives.cylinder((_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
            error: Error()
          }), TABLE) : TABLE).r * 0.94, (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
            error: Error()
          }), TABLE) : TABLE).r * 0.98, (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
            error: Error()
          }), TABLE) : TABLE).y * 0.9, {
            radialSegments: 36
          }));
          skm.setMaterial(tMat, 0); // 桌面中心转盘

          this.susanNode = new Node('LazySusan');
          this.susanNode.parent = this.node;
          this.susanNode.setPosition(0, (_crd && TABLE === void 0 ? (_reportPossibleCrUseOfTABLE({
            error: Error()
          }), TABLE) : TABLE).susanY - 0.01, 0);
          var lsm = this.susanNode.addComponent(MeshRenderer);
          lsm.mesh = utils.MeshUtils.createMesh(primitives.cylinder(0.495, 0.495, 0.02, {
            radialSegments: 40
          }));
          var lsMat = this.createStdMat();
          lsMat.setProperty('albedo', new Color(132, 62, 34, 255));
          lsMat.setProperty('roughness', 0.55);
          lsm.setMaterial(lsMat, 0); // 毛线球

          this.ballNode = new Node('YarnBall');
          this.ballNode.parent = this.node;
          var bm = this.ballNode.addComponent(MeshRenderer);
          bm.mesh = utils.MeshUtils.createMesh(primitives.sphere(1, {
            segments: 28
          }));
          this.ballMat = this.createStdMat({
            USE_ALBEDO_MAP: true
          });
          this.ballMat.setProperty('albedo', new Color(218, 52, 54, 255));
          this.ballMat.setProperty('tilingOffset', new Vec4(4, 4, 0, 0));
          this.ballMat.setProperty('roughness', 0.92);
          bm.setMaterial(this.ballMat, 0);
          this.attachedRoot = new Node('AttachedProps');
          this.attachedRoot.parent = this.ballNode; // 主角卷毛小羊「小未」挂载点（始终站在球顶）

          this.heroNode = new Node('HeroSheep');
          this.heroNode.parent = this.node;
          this.propsRoot = new Node('WorldProps');
          this.propsRoot.parent = this.node; // 流式 BGM 播放器

          var bgmNode = new Node('BGM');
          bgmNode.parent = this.node;
          this.bgm = bgmNode.addComponent(AudioSource);
          this.bgm.loop = true;
          this.bgm.volume = 0.5; // 暂存材质给贴图加载完成后绑定

          this.envMats = {
            snow: gMat,
            brick: yMat,
            slab: sMat,
            cloth: tMat,
            wool: this.ballMat
          };
        }

        loadBundlesAndInit() {
          var _this2 = this;

          return _asyncToGenerator(function* () {
            var loadBundle = name => new Promise((ok, fail) => {
              assetManager.loadBundle(name, (err, b) => err ? fail(err) : ok(b));
            }); // 并行加载 UI Logo 和音乐分包


            loadBundle('ui').then(ub => _this2.hud.bindUiBundle(ub)).catch(() => undefined);
            loadBundle('music').then(mb => {
              _this2.musicBundle = mb;

              _this2.playTrack(_this2.mode === 'title' ? 'm_title' : 'm_table');
            }).catch(() => undefined);
            var meta = {};

            try {
              var _metaAsset$json;

              var stage = yield loadBundle('stage');
              _this2.stageBundle = stage;
              var metaAsset = yield new Promise((ok, fail) => {
                stage.load('props_meta', JsonAsset, (e, a) => e ? fail(e) : ok(a));
              });
              meta = (_metaAsset$json = metaAsset.json) != null ? _metaAsset$json : {};

              for (var k in meta) _this2.propPage.set(k, meta[k].page); // 绑定环境材质贴图（雪、砖、石板、红桌布、毛线）


              var envMats = _this2.envMats;

              var _loop = function* _loop(texName) {
                stage.load("textures/" + texName + "/texture", Texture2D, (err, tex) => {
                  if (!err && tex && envMats[texName]) envMats[texName].setProperty('mainTexture', tex);
                });
              };

              for (var texName of ['snow', 'brick', 'slab', 'cloth', 'wool']) {
                yield* _loop(texName);
              } // 4 张道具图集共享材质（GPU Instancing）


              var _loop2 = function* _loop2() {
                var mat = _this2.createStdMat({
                  USE_ALBEDO_MAP: true,
                  USE_INSTANCING: true
                });

                mat.setProperty('roughness', 0.85);
                mat.setProperty('metallic', 0.0);
                stage.load("textures/tex" + p + "/texture", Texture2D, (err, tex) => {
                  if (!err && tex) mat.setProperty('mainTexture', tex);
                });
                _this2.pageMats[p] = mat;
              };

              for (var p = 0; p < 4; p++) {
                yield* _loop2();
              } // 加载主角小羊「小未」GLB 与贴图


              _this2.loadHero(stage); // 预热桌面首批小道具


              var desktopIds = (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
                error: Error()
              }), CATALOG) : CATALOG).filter(c => c.z === 0).slice(0, 36).map(c => c.id);

              for (var id of desktopIds) _this2.ensurePrefab(id);
            } catch (e) {
              console.warn('[CocosBootstrap] stage bundle 加载失败：', e);
            }

            for (var c of _crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
              error: Error()
            }), CATALOG) : CATALOG) {
              var _meta$c$id$half, _meta$c$id;

              var h = (_meta$c$id$half = (_meta$c$id = meta[c.id]) == null ? void 0 : _meta$c$id.half) != null ? _meta$c$id$half : [0.05, 0.05, 0.05];
              _this2.dims[c.id] = {
                hx: h[0],
                hy: h[1],
                hz: h[2]
              };
            }

            _this2.resetWorld();

            _this2.ready = true;

            _this2.hud.setReady(true);

            _this2.syncNearbyProps();
          })();
        }

        loadHero(stage) {
          var heroMat = this.createStdMat({
            USE_ALBEDO_MAP: true
          });
          heroMat.setProperty('roughness', 0.9);
          heroMat.setProperty('metallic', 0.0);
          stage.load('textures/hero/texture', Texture2D, (err, tex) => {
            if (!err && tex) heroMat.setProperty('mainTexture', tex);
          });
          stage.load('models/hero/hero', Prefab, (err, pf) => {
            if (err || !pf) return;
            var model = instantiate(pf);
            model.parent = this.heroNode;

            for (var mr of model.getComponentsInChildren(MeshRenderer)) {
              mr.setMaterial(heroMat, 0);
            }

            this.heroModel = model;
          });
        }

        resetWorld() {
          for (var n of this.propNodes.values()) n.destroy();

          this.propNodes.clear();
          this.propUsesFallback.clear();
          this.attachedRoot.removeAllChildren();
          var placements = (_crd && buildLayout === void 0 ? (_reportPossibleCrUseOfbuildLayout({
            error: Error()
          }), buildLayout) : buildLayout)(this.dims);
          this.world = new (_crd && World === void 0 ? (_reportPossibleCrUseOfWorld({
            error: Error()
          }), World) : World)(this.dims, placements);
          this.sim = new (_crd && Sim === void 0 ? (_reportPossibleCrUseOfSim({
            error: Error()
          }), Sim) : Sim)(this.world);
          this.sim.running = false;
          this.tablePropIdx = -1;

          for (var i = 0; i < this.world.n; i++) {
            if (this.world.T[i] === this.sim.tTable) {
              this.tablePropIdx = i;
              break;
            }
          }

          this.tableNode.active = true;
          this.susanNode.active = true;
          this.stick.enabledInput = false;
          this.stick.reset(); // 构造大目标阶梯

          this.goals = [];

          for (var id of GOALS) {
            var t = (_crd && idx === void 0 ? (_reportPossibleCrUseOfidx({
              error: Error()
            }), idx) : idx)(id);
            if (t < 0) continue;
            var maxS = 0;

            for (var _i = 0; _i < this.world.n; _i++) {
              if (this.world.T[_i] === t && this.world.S[_i] > maxS) maxS = this.world.S[_i];
            }

            if (maxS > 0) this.goals.push({
              t,
              need: maxS / (_crd && TUNE === void 0 ? (_reportPossibleCrUseOfTUNE({
                error: Error()
              }), TUNE) : TUNE).pick
            });
          }

          this.goalIdx = 0;
          this.camYaw = 0;
          this.heroYaw = Math.PI;
          this.acc = 0;
        }

        startGame() {
          if (!this.ready || !this.sim) return;
          this.mode = 'play';
          this.sim.running = true;
          this.stick.reset();
          this.stick.enabledInput = true; // 从当前标题相机平滑过渡，避免从 (0,0,0) 地下猛飞上来

          this.camPos.set(this.camNode.position);
          this.hud.setMode('play');
          this.hud.showBanner('年夜饭桌', '滚起年味，越滚越大！', 2.4);
          this.playTrack('m_table');
        }

        restartGame() {
          this.resetWorld();
          this.syncNearbyProps();
          this.startGame();
        }

        setPaused(p) {
          if (this.mode !== 'play' && this.mode !== 'pause') return;
          this.mode = p ? 'pause' : 'play';
          if (this.sim) this.sim.running = !p;
          this.stick.enabledInput = !p;
          if (p) this.stick.reset();
          this.hud.setMode(this.mode);
        }

        playTrack(name) {
          if (!this.musicBundle || !this.bgm || this.currentTrack === name) return;
          this.currentTrack = name;
          this.musicBundle.load(name, AudioClip, (err, clip) => {
            if (!err && clip && this.bgm && this.currentTrack === name) {
              this.bgm.stop();
              this.bgm.clip = clip;
              this.bgm.volume = this.muted ? 0 : 0.5;
              this.bgm.play();
            }
          });
        }

        update(dt) {
          if (!this.sim || !this.world) return;
          var clampedDt = Math.min(dt, 0.05);

          if (this.mode === 'title') {
            this.titleAngle += clampedDt * 0.35;
            this.susanNode.setRotationFromEuler(0, this.titleAngle * 180 / Math.PI * 0.4, 0);
            this.syncTitleCamera(clampedDt);
            if (++this.cullTick % 15 === 0) this.syncNearbyProps();
            this.hud.update(clampedDt, null);
            return;
          }

          if (this.mode === 'play') {
            // 将摇杆输入按相机朝向转到世界 XZ
            var sinY = Math.sin(this.camYaw);
            var cosY = Math.cos(this.camYaw);
            var ix = this.stick.dir.x;
            var iz = this.stick.dir.y;
            this.sim.inX = ix * cosY + iz * sinY;
            this.sim.inZ = -ix * sinY + iz * cosY;
            this.acc += clampedDt;
            var STEP = 1 / 120;
            var steps = 0;

            while (this.acc >= STEP && steps < 6) {
              this.sim.step(STEP);
              this.acc -= STEP;
              steps++;
            }

            this.handleEvents();
            this.syncBallHeroCamera(clampedDt);

            if (++this.cullTick % 6 === 0) {
              this.syncNearbyProps();
            }
          } // 更新下一个大目标


          while (this.goalIdx < this.goals.length && this.sim.cnt[this.goals[this.goalIdx].t] > 0) {
            this.goalIdx++;
          }

          var g = this.goals[this.goalIdx];
          var nextName = g ? (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
            error: Error()
          }), CATALOG) : CATALOG)[g.t].name : '';
          var nextProg = g ? Math.min(1, this.sim.R / Math.max(g.need, 1e-4)) : 1;
          this.hud.update(clampedDt, {
            R: this.sim.R,
            zone: this.sim.zone,
            picks: this.sim.picks,
            sheep: this.sim.sheep,
            left: this.sim.left,
            charges: this.sim.charges,
            regen: this.sim.regen,
            combo: this.sim.combo,
            nextName,
            nextProg
          });
        }

        handleEvents() {
          if (!this.sim || !this.world) return;
          var events = this.sim.drain();

          for (var ev of events) {
            switch (ev.k) {
              case 'pick':
                {
                  var node = this.propNodes.get(ev.i);

                  if (node) {
                    if (this.attachedRoot.children.length < 56) {
                      Quat.invert(this.invBallQ, this.ballNode.rotation);
                      var rel = new Vec3(node.position.x - this.sim.x, node.position.y - this.sim.y, node.position.z - this.sim.z);
                      Vec3.transformQuat(rel, rel, this.invBallQ);
                      var invR = 1 / Math.max(this.sim.R, 1e-4);
                      rel.multiplyScalar(invR); // 稍微贴紧球面，防止浮空

                      var len = rel.length();
                      if (len > 1.12) rel.multiplyScalar(1.02 / len);
                      Quat.multiply(this.rotTmp, this.invBallQ, node.rotation);
                      node.parent = this.attachedRoot;
                      node.setPosition(rel);
                      node.setRotation(this.rotTmp); // 子模型已经乘过 world.SC[i]，这里只需按球半径反缩放

                      if (this.propUsesFallback.has(ev.i)) {
                        node.setScale(node.scale.x * invR, node.scale.y * invR, node.scale.z * invR);
                      } else {
                        node.setScale(invR, invR, invR);
                      }
                    } else {
                      node.active = false;
                    }

                    this.propNodes.delete(ev.i);
                  }

                  break;
                }

              case 'dash':
                this.shakeT = 0.22;
                this.heroHop = 1.0;
                break;

              case 'combo':
                {
                  var _COMBO_CALL$ev$n;

                  var title = (_COMBO_CALL$ev$n = COMBO_CALL[ev.n]) != null ? _COMBO_CALL$ev$n : '羊气冲天';
                  this.hud.showBanner(title, "\u8FDE\u6EDA " + ev.n, 1.8);
                  break;
                }

              case 'mile':
                {
                  var m = MILE_CALL[ev.r];
                  if (m) this.hud.showBanner(m[0], m[1], 2.2);
                  break;
                }

              case 'zone':
                {
                  var _ev$z, _ZONE_SUB$ev$z;

                  var zn = (_ev$z = (_crd && ZONE_NAMES === void 0 ? (_reportPossibleCrUseOfZONE_NAMES({
                    error: Error()
                  }), ZONE_NAMES) : ZONE_NAMES)[ev.z]) != null ? _ev$z : '新区域';
                  this.hud.showBanner(zn, (_ZONE_SUB$ev$z = ZONE_SUB[ev.z]) != null ? _ZONE_SUB$ev$z : '', 2.8);
                  this.playTrack(TRACKS[Math.min(3, ev.z)]);
                  this.heroHop = 1.0;
                  break;
                }

              case 'sheep':
                this.hud.showBanner("\u6570\u5230\u7B2C " + ev.n + " \u53EA\u7F8A", (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
                  error: Error()
                }), CATALOG) : CATALOG)[ev.t].name, 2.0);
                break;

              case 'nianSee':
                this.hud.showBanner('年兽来了！', '点右下角炮仗吓退它', 2.8);
                break;

              case 'nianStun':
                this.hud.showBanner('吓趴下了！', '它最怕这一声响', 2.4);
                break;

              case 'nianBite':
                this.shakeT = 0.35;
                this.hud.showBanner('被咬了一口', '小了一圈', 2.0);
                break;

              case 'nianCaught':
                this.hud.showBanner('过年啦！', '年兽也滚进来了', 3.0);
                break;

              case 'tableGone':
                this.tableNode.active = false;
                this.susanNode.active = false;
                break;

              case 'end':
                {
                  this.mode = 'result';
                  this.stick.enabledInput = false;
                  this.stick.reset();

                  if (this.sim.R > this.save.best) {
                    this.save.best = this.sim.R;
                    (_crd && putSave === void 0 ? (_reportPossibleCrUseOfputSave({
                      error: Error()
                    }), putSave) : putSave)(this.save);
                  }

                  this.playTrack('m_finale');
                  this.hud.showResult({
                    R: this.sim.R,
                    picks: this.sim.picks,
                    sheep: this.sim.sheep,
                    maxCombo: this.sim.maxCombo,
                    bestR: this.save.best
                  });
                  break;
                }
            }
          }
        }

        syncTitleCamera(dt) {
          var sim = this.sim;
          this.ballNode.setPosition(sim.x, sim.y, sim.z);
          this.ballNode.setScale(sim.R, sim.R, sim.R);
          this.heroNode.setPosition(sim.x, sim.y + sim.R * 0.96, sim.z);
          var heroScale = Math.max(0.036, sim.R * 1.55);
          this.heroNode.setScale(heroScale, heroScale, heroScale);
          this.heroNode.setRotationFromEuler(0, 180 + Math.sin(this.titleAngle * 1.5) * 14, 0);
          var dist = sim.R * 9.5;
          var tx = sim.x + Math.sin(this.titleAngle) * dist;
          var ty = sim.y + sim.R * 4.4;
          var tz = sim.z + Math.cos(this.titleAngle) * dist;
          this.camNode.setPosition(tx, ty, tz);
          this.camLook.set(sim.x, sim.y + sim.R * 0.75, sim.z);
          this.camNode.lookAt(this.camLook);
          void dt;
        }

        syncBallHeroCamera(dt) {
          var sim = this.sim;
          this.susanNode.setRotationFromEuler(0, -sim.susanA * 180 / Math.PI, 0);
          this.ballNode.setPosition(sim.x, sim.y, sim.z);
          this.ballNode.setScale(sim.R, sim.R, sim.R);
          this.tmpQ.set(sim.q[0], sim.q[1], sim.q[2], sim.q[3]);
          this.ballNode.setRotation(this.tmpQ); // 主角小羊踩在球顶，随速度朝向旋转 + 小碎步弹跳

          var sp = Math.hypot(sim.vx, sim.vz);

          if (sp > sim.R * 0.35) {
            var targetYaw = Math.atan2(sim.vx, sim.vz);
            var diff = targetYaw - this.heroYaw;

            while (diff > Math.PI) diff -= Math.PI * 2;

            while (diff < -Math.PI) diff += Math.PI * 2;

            this.heroYaw += diff * (1 - Math.exp(-12 * dt));
          }

          this.heroHop = Math.max(0, this.heroHop - dt * 2.8);
          var bounce = (sp > sim.R * 0.2 ? Math.abs(Math.sin(sim.time * 14)) * sim.R * 0.12 : 0) + Math.sin(this.heroHop * Math.PI) * sim.R * 0.45;
          var heroScale = Math.max(0.034, sim.R * 1.42);
          this.heroNode.setPosition(sim.x, sim.y + sim.R * 0.96 + bounce, sim.z);
          this.heroNode.setScale(heroScale, heroScale, heroScale);
          this.heroNode.setRotationFromEuler(0, this.heroYaw * 180 / Math.PI, 0); // 相机平滑跟随 + 冲刺/受击轻震屏

          var dist = Math.max(0.28, sim.R * 7.4);
          var height = Math.max(0.19, sim.R * 4.2);
          var shake = 0;

          if (this.shakeT > 0) {
            this.shakeT = Math.max(0, this.shakeT - dt);
            shake = Math.sin(this.shakeT * 90) * sim.R * 0.25 * (this.shakeT / 0.35);
          }

          var targetX = sim.x + Math.sin(this.camYaw) * dist + shake;
          var targetY = sim.y + height + Math.abs(shake) * 0.5;
          var targetZ = sim.z + Math.cos(this.camYaw) * dist;
          var k = 1 - Math.exp(-8.5 * dt);
          this.camPos.lerp(this.tmpV.set(targetX, targetY, targetZ), k);
          this.camNode.setPosition(this.camPos);
          this.camLook.set(sim.x, sim.y + sim.R * 0.55, sim.z);
          this.camNode.lookAt(this.camLook);
        }

        syncNearbyProps() {
          var sim = this.sim;
          var w = this.world;
          var viewR = Math.max(2.4, sim.R * 28);
          var viewR2 = viewR * viewR;
          var activeCount = 0;

          for (var i = 0; i < w.n; i++) {
            var existing = this.propNodes.get(i); // i === tablePropIdx 已由 TableTop / LazySusan 渲染，避免重复叠在桌面上遮挡道具

            if (i === this.tablePropIdx || w.ST[i] !== 1) {
              if (existing) existing.active = false;
              continue;
            }

            var dx = w.X[i] - sim.x;
            var dz = w.Z[i] - sim.z;
            var d2 = dx * dx + dz * dz;
            var visible = d2 <= viewR2 && activeCount < 140;

            if (visible) {
              activeCount++;
              var defId = (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
                error: Error()
              }), CATALOG) : CATALOG)[w.T[i]].id;
              this.ensurePrefab(defId);
              var node = existing;

              if (node && this.propUsesFallback.has(i) && this.prefabs.has(defId)) {
                node.destroy();
                this.propNodes.delete(i);
                this.propUsesFallback.delete(i);
                node = undefined;
              }

              if (!node) {
                node = this.spawnPropNode(i);
                this.propNodes.set(i, node);
              }

              node.active = true; // 与原版 Props.bake 完全一致：GLB 几何以中心为原点，需沿自身局部 +Y 抬高 half[1]*sc（躺平物件沿世界 +Y 抬高 half[2]*sc）

              Quat.fromEuler(this.rotTmp, w.PIT[i] * 180 / Math.PI, w.YAW[i] * 180 / Math.PI, w.ROL[i] * 180 / Math.PI);
              node.setRotation(this.rotTmp);
              var dim = w.dims[w.T[i]];
              var sc = w.SC[i];

              if (w.FL[i] & (_crd && FL_LIE === void 0 ? (_reportPossibleCrUseOfFL_LIE({
                error: Error()
              }), FL_LIE) : FL_LIE)) {
                node.setPosition(w.X[i], w.Y[i] + dim.hz * sc, w.Z[i]);
              } else {
                this.tmpV.set(0, dim.hy * sc, 0);
                Vec3.transformQuat(this.tmpV, this.tmpV, this.rotTmp);
                node.setPosition(w.X[i] + this.tmpV.x, w.Y[i] + this.tmpV.y, w.Z[i] + this.tmpV.z);
              }
            } else if (existing && existing.active) {
              existing.active = false;
            }
          }
        }

        ensurePrefab(id) {
          if (!this.stageBundle || this.prefabs.has(id) || this.loadingPrefabs.has(id)) return;
          this.loadingPrefabs.add(id);
          this.stageBundle.load("models/" + id + "/" + id, Prefab, (err, pf) => {
            this.loadingPrefabs.delete(id);

            if (!err && pf) {
              this.prefabs.set(id, pf);
            } else {
              var _this$stageBundle;

              (_this$stageBundle = this.stageBundle) == null || _this$stageBundle.load("models/" + id, Prefab, (err2, pf2) => {
                if (!err2 && pf2) this.prefabs.set(id, pf2);
              });
            }
          });
        }

        spawnPropNode(i) {
          var w = this.world;
          var def = (_crd && CATALOG === void 0 ? (_reportPossibleCrUseOfCATALOG({
            error: Error()
          }), CATALOG) : CATALOG)[w.T[i]];
          var pf = this.prefabs.get(def.id);
          var node = new Node("prop_" + def.id + "_" + i);
          node.parent = this.propsRoot;
          var sc = w.SC[i];

          if (pf) {
            var _this$propPage$get, _this$pageMats$page;

            var model = instantiate(pf);
            model.parent = node;
            model.setScale(sc, sc, sc);
            var page = (_this$propPage$get = this.propPage.get(def.id)) != null ? _this$propPage$get : 0;
            var mat = (_this$pageMats$page = this.pageMats[page]) != null ? _this$pageMats$page : this.fallbackMat;

            if (mat) {
              for (var mr of model.getComponentsInChildren(MeshRenderer)) {
                mr.setMaterial(mat, 0);
              }
            }
          } else {
            this.propUsesFallback.add(i);
            var dim = w.dims[w.T[i]];

            var _mr = node.addComponent(MeshRenderer);

            _mr.mesh = this.fallbackMesh;
            if (this.fallbackMat) _mr.setMaterial(this.fallbackMat, 0);
            node.setScale(dim.hx * 2 * sc, dim.hy * 2 * sc, dim.hz * 2 * sc);
          }

          return node;
        }

      }, (_descriptor = _applyDecoratedDescriptor(_class2.prototype, "standardEffect", [_dec2], {
        configurable: true,
        enumerable: true,
        writable: true,
        initializer: function initializer() {
          return null;
        }
      })), _class2)) || _class));

      _cclegacy._RF.pop();

      _crd = false;
    }
  };
});
//# sourceMappingURL=41fdb752c35f96c359f889e601ec30cfba65788f.js.map