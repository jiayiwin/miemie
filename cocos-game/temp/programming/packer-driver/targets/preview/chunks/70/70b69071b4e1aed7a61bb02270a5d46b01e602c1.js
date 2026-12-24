System.register(["cc"], function (_export, _context) {
  "use strict";

  var _cclegacy, _crd, I, WARM, L, CATALOG, ID, idx, SHEEP_IDS, ZONE_NAMES;

  function _extends() { _extends = Object.assign ? Object.assign.bind() : function (target) { for (var i = 1; i < arguments.length; i++) { var source = arguments[i]; for (var key in source) { if (Object.prototype.hasOwnProperty.call(source, key)) { target[key] = source[key]; } } } return target; }; return _extends.apply(this, arguments); }

  return {
    setters: [function (_cc) {
      _cclegacy = _cc.cclegacy;
    }],
    execute: function () {
      _crd = true;

      _cclegacy._RF.push({}, "422cfNSnuJLB7wWB5DEk1Oz", "catalog", undefined);
      /** 物件总表：名字、俏皮话、碰撞和手感。真实尺寸来自 assets-src/ai/list.py，打包后写进 props.json。 */
      // 桌面 / 小院 / 街市 / 全城


      I = function I(id, zone, name, line, snd, x) {
        if (x === void 0) {
          x = {};
        }

        return _extends({
          id,
          zone,
          name,
          line,
          snd
        }, x);
      };

      WARM = [1, 0.46, 0.16, 1];

      L = function L(r, c) {
        if (c === void 0) {
          c = WARM;
        }

        return [c[0], c[1], c[2], r];
      };

      _export("CATALOG", CATALOG = [// 桌面
      I('seed', 0, '瓜子', '嗑第一颗之前，请先想好退路。', 'tick'), I('peanut', 0, '花生', '好事花生。', 'tick'), I('jujube', 0, '红枣', '枣上好。虽然现在是半夜。', 'tick'), I('pistachio', 0, '开心果', '没开口的，都留到了最后。', 'tick'), I('walnut', 0, '核桃', '以形补形，小未滚完聪明了一点。', 'wood'), I('candy_red', 0, '水果糖', '小孩抓一把，大人抓两把。', 'paper'), I('candy_blue', 0, '奶糖', '糖纸比糖更舍不得扔。', 'paper'), I('coin', 0, '铜钱', '压岁的，不是压秤的。', 'metal', {
        col: 'flat'
      }), I('dice', 0, '骰子', '六六大顺。再来一次。', 'tick', {
        col: 'box'
      }), I('mahjong_yang', 0, '麻将', '三缺一，就等你。', 'clay', {
        col: 'box'
      }), I('mahjong_fa', 0, '发财', '这张别打，留着。', 'clay', {
        col: 'box'
      }), I('mahjong_zhong', 0, '红中', '摸到它的人，今晚嘴角压不住。', 'clay', {
        col: 'box'
      }), I('card', 0, '扑克', '王炸要留到最后。', 'paper', {
        col: 'flat'
      }), I('chopstick', 0, '筷子', '总有一根，会掉到桌子底下。', 'wood', {
        col: 'flat',
        k: 0.8
      }), I('hongbao', 0, '红包', '妈妈说，先替你存着。', 'paper', {
        col: 'flat'
      }), I('tangyuan', 0, '汤圆', '滚来滚去这件事，它才是前辈。', 'soft'), I('dumpling', 0, '饺子', '包着硬币的那只，已经被你滚走了。', 'soft'), I('orange', 0, '砂糖橘', '吃到手指发黄，才算过年。', 'soft'), I('apple', 0, '苹果', '平平安安，一口一个。', 'soft'), I('springroll', 0, '春卷', '把春天卷起来，炸一下。', 'soft'), I('winecup', 0, '小酒盅', '我干了，你随意。', 'glass'), I('teacup', 0, '茶杯', '续了八次水，还有颜色。', 'clay'), I('bowl', 0, '米饭', '再添一碗。奶奶说的，不算问句。', 'clay'), I('spoon', 0, '瓷勺', '掉地上也别慌：碎碎平安。', 'clay', {
        col: 'flat'
      }), I('tanghulu', 0, '糖葫芦', '第一颗最甜，最后一颗最舍不得。', 'soft'), I('phone', 0, '手机', '99+ 条祝福，全是群发。', 'glass', {
        col: 'box',
        light: L(0.35, [0.35, 0.6, 1, 1])
      }), I('remote', 0, '遥控器', '一晚上没人敢换台。', 'clay', {
        col: 'box'
      }), I('soda', 0, '橘子汽水', '小孩那桌的酒。', 'glass'), I('baijiu', 0, '白酒', '大舅准备讲两句。', 'glass'), I('teapot', 0, '茶壶', '肚子大，脾气好，开了会叫。', 'clay'), I('dumplings', 0, '一盘饺子', '锅里还有。', 'clay'), I('fish', 0, '年年有鱼', '只许看，不许吃完。', 'clay'), I('chicken', 0, '大吉大利', '今晚真的吃鸡。', 'clay'), I('crab', 0, '大闸蟹', '横着走了一辈子，头一回滚着走。', 'soft'), I('babaofan', 0, '八宝饭', '数了数，只有七宝。', 'clay'), I('hotpot', 0, '铜火锅', '全家都围着它，它心里热。', 'metal', {
        light: L(0.9)
      }), I('lambroll', 0, '羊肉卷', '……小未沉默了一会儿。', 'clay'), I('candle', 0, '红蜡烛', '线头，就系在它身上。', 'soft', {
        light: L(2.1)
      }), I('snackbox', 0, '攒盒', '最好吃的那一格，永远先空。', 'wood'), I('glasses', 0, '老花镜', '爷爷正戴着另一副，找这一副。', 'glass'), I('sheep_tangyuan', 0, '汤圆羊', '芝麻馅的，咩。', 'sheep', {
        sheep: true,
        anim: 'hop'
      }), I('sheep_dumpling', 0, '饺子羊', '捏了十八个褶，每个都是羊毛卷。', 'sheep', {
        sheep: true,
        anim: 'hop'
      }), I('sheep_orange', 0, '橘子羊', '剥开是八瓣，合上是一只。', 'sheep', {
        sheep: true,
        anim: 'hop'
      }), // 小院
      I('cracker', 1, '小鞭炮', '点着就跑，别回头。', 'boom'), I('crackers', 1, '一挂鞭', '红红火火，噼里啪啦。', 'boom', {
        charge: true
      }), I('cake', 1, '礼花箱', '一百响。邻居数过。', 'boom', {
        col: 'box',
        cake: true
      }), I('rocket', 1, '窜天猴', '同行，久仰。', 'boom', {
        charge: true
      }), I('erti', 1, '二踢脚', '第一响在地上，第二响在天上。', 'boom'), I('lantern', 1, '红灯笼', '挂歪了。爸爸在底下看了一下午。', 'paper', {
        anim: 'sway',
        light: L(2.6)
      }), I('stool', 1, '圆凳', '加个凳子，挤一挤。', 'wood'), I('bench', 1, '小板凳', '坐着它，看完了小时候所有的动画片。', 'wood', {
        col: 'box'
      }), I('slipper', 1, '棉拖鞋', '另一只，永远在床底最里面。', 'soft'), I('thermos', 1, '暖水瓶', '结婚那年买的，还保温。', 'metal'), I('basin', 1, '搪瓷盆', '洗菜、和面、接雨，全能选手。', 'metal'), I('cabbage', 1, '大白菜', '囤了一冬天的安全感。', 'soft'), I('giftbox', 1, '年货礼盒', '从你家送到他家，又送回了你家。', 'paper', {
        col: 'box'
      }), I('milkbox', 1, '牛奶箱', '拎着它，就能进任何一家的门。', 'paper', {
        col: 'box'
      }), I('fruitbasket', 1, '果篮', '最上面那个菠萝，是撑场面的。', 'soft'), I('parcel', 1, '快递箱', '停运前的最后一单。', 'paper', {
        col: 'box'
      }), I('suitcase', 1, '行李箱', '来时是空的，走时坐上去都合不拢。', 'clay', {
        col: 'box'
      }), I('hen', 1, '老母鸡', '躲过了年夜饭，没躲过你。', 'animal', {
        anim: 'hop'
      }), I('cat', 1, '橘猫', '没睡着，是不想理你。', 'animal', {
        anim: 'breath'
      }), I('dog', 1, '大黄', '它认得每一个回家的脚步声。', 'animal', {
        anim: 'breath'
      }), I('snowman', 1, '雪人', '鼻子是从年夜饭里借的。', 'soft'), I('kumquat', 1, '金桔树', '大吉大利，就是有点酸。', 'soft'), I('jar', 1, '大水缸', '司马光，请冷静。', 'clay'), I('broom', 1, '扫帚', '初一不能扫地，它也放假。', 'wood'), I('bike', 1, '二八大杠', '爸爸用它载过妈妈。', 'metal', {
        col: 'box'
      }), I('scooter', 1, '小电驴', '还剩一格电，够到家。', 'metal', {
        col: 'box'
      }), I('millstone', 1, '石磨', '转了一辈子，没见过比你更能转的。', 'clay'), I('sausage', 1, '腊肠架', '风吹了一个月，就等今天。', 'wood', {
        col: 'box'
      }), I('tv', 1, '电视机', '压轴节目还没唱，观众先睡了。', 'glass', {
        col: 'box',
        light: L(2.4, [1, 0.25, 0.2, 1])
      }), I('speaker', 1, '广场舞音响', '全小区最有号召力的领导。', 'clay', {
        col: 'box'
      }), I('fu', 1, '福字', '到了。这次是真的到了。', 'paper', {
        col: 'flat'
      }), I('couplet', 1, '春联', '上联追上了下联。横批：别滚我。', 'paper', {
        col: 'flat'
      }), I('grandma', 1, '奶奶', '你脚下这团红毛线，就是她织剩的。', 'person', {
        person: true,
        anim: 'breath'
      }), I('grandpa', 1, '爷爷', '没睡，就是眼睛眯一下。', 'person', {
        person: true,
        anim: 'breath'
      }), I('auntie', 1, '二姨', '醒来第一句：有对象了吗？', 'person', {
        person: true,
        anim: 'breath'
      }), I('uncle', 1, '大舅', '话还没讲完，人先倒了。', 'person', {
        person: true,
        anim: 'breath'
      }), I('kid', 1, '小侄女', '新衣服说好初一才穿，她没等住。', 'person', {
        person: true,
        anim: 'breath'
      }), I('coder', 1, '表哥', '说改完这个 bug 就上桌。三小时前说的。', 'person', {
        person: true,
        anim: 'breath'
      }), I('woodpile', 1, '柴火垛', '一整个冬天的存款。', 'wood', {
        col: 'box'
      }), I('wall', 1, '院墙', '翻过去，就是隔壁二叔家。', 'clay', {
        col: 'box'
      }), I('table', 1, '年夜饭桌', '桌子空了，才算吃完。', 'wood'), I('gate', 1, '院门', '出了这道门，你就是大羊了。', 'wood', {
        light: L(3.5)
      }), I('plumtree', 1, '梅树', '全村就它不怕冷。', 'wood', {
        k: 0.7
      }), I('sheep_snow', 1, '雪羊', '不敢靠近火锅。', 'sheep', {
        sheep: true,
        anim: 'hop'
      }), I('sheep_lantern', 1, '灯笼羊', '肚子里有光。', 'sheep', {
        sheep: true,
        anim: 'hop',
        light: L(1.6)
      }), I('sheep_cotton', 1, '棉羊', '绵羊的绵，棉花的棉。', 'sheep', {
        sheep: true,
        anim: 'hop'
      }), // 街市
      I('stall_food', 2, '小吃摊', '吃着这个想那个，最后哪个都没吃完。', 'wood', {
        col: 'box',
        light: L(6)
      }), I('stall_goods', 2, '年货摊', '老板说最后三天清仓，说了三年。', 'wood', {
        col: 'box',
        light: L(5)
      }), I('stall_lantern', 2, '灯笼摊', '把一整条街的月亮都挂出来了。', 'wood', {
        col: 'box',
        light: L(8)
      }), I('hawstand', 2, '糖葫芦靶子', '草船借箭，借的是甜的。', 'wood', {
        k: 0.85
      }), I('vendor', 2, '摆摊大爷', '“不用找了。”……他真睡着了。', 'person', {
        person: true,
        anim: 'breath'
      }), I('drum', 2, '大鼓', '咚。', 'boom'), I('lion', 2, '舞狮', '里面两位师傅，也睡着了。', 'soft', {
        anim: 'breath'
      }), I('lamppost', 2, '灯杆', '站了一夜岗。', 'metal', {
        k: 0.7,
        light: L(9)
      }), I('pine', 2, '雪松', '抖一抖，又是一场雪。', 'soft', {
        k: 0.85
      }), I('stonelion', 2, '石狮子', '守门三百年，今晚请假。', 'clay'), I('car', 2, '小汽车', '堵了九个小时，到家先找充电线。', 'metal', {
        col: 'box'
      }), I('van', 2, '面包车', '核载七人，实载七人和两只鸡。', 'metal', {
        col: 'box'
      }), I('trike', 2, '三轮车', '倒车，请注意。', 'metal', {
        col: 'box'
      }), I('bus', 2, '大巴', '终点站：家。', 'metal', {
        col: 'box',
        light: L(9)
      }), I('parkbench', 2, '长椅', '雪先坐下了。', 'wood', {
        col: 'box'
      }), I('lamp_rabbit', 2, '兔子灯', '拖着走，别让它翻车。', 'paper', {
        light: L(5, [1, 0.62, 0.55, 1])
      }), I('lamp_fish', 2, '鲤鱼灯', '今晚的年年有余，是亮的。', 'paper', {
        light: L(5)
      }), I('lamp_horse', 2, '马灯', '去年的主角，来交班的。', 'paper', {
        light: L(6)
      }), I('lamp_dragon', 2, '龙灯', '三年前它是主角，现在专心发光。', 'paper', {
        light: L(11, [0.5, 1, 0.4, 1])
      }), I('arch', 2, '牌坊', '从这儿过，都得抬头。', 'wood', {
        light: L(9)
      }), I('stage', 2, '戏台', '角儿睡了，锣鼓还惦记着。', 'wood', {
        col: 'box',
        light: L(14)
      }), I('shop', 2, '小卖部', '找零不够，给你两颗糖。', 'big', {
        col: 'box',
        light: L(10)
      }), I('nian', 2, '年兽', '过年啦！', 'big'), I('sheep_stone', 2, '石羊', '站久了，成文物了。', 'sheep', {
        sheep: true
      }), I('sheep_dance', 2, '舞羊', '狮子请假，它替的班。', 'sheep', {
        sheep: true,
        anim: 'hop'
      }), I('sheep_lamp', 2, '花灯羊', '今年的主角，亮一点是应该的。', 'sheep', {
        sheep: true,
        light: L(6, [1, 0.6, 0.35, 1])
      }), // 全城
      I('house', 3, '平房', '亮着灯的，都在等人。', 'big', {
        col: 'box',
        k: 0.86,
        light: L(12)
      }), I('house2', 3, '二层小楼', '二楼是留给你的，一直空着。', 'big', {
        col: 'box',
        k: 0.88,
        light: L(13)
      }), I('apartment', 3, '居民楼', '一百个窗口，一百桌年夜饭。', 'big', {
        col: 'box',
        light: L(26)
      }), I('oldblock', 3, '筒子楼', '谁家炖肉，全楼都知道。', 'big', {
        col: 'box',
        light: L(24)
      }), I('pagoda', 3, '宝塔', '数到第七层，困了。', 'big', {
        light: L(28)
      }), I('drumtower', 3, '鼓楼', '零点的钟，本来该它敲。', 'big', {
        col: 'box',
        light: L(30)
      }), I('temple', 3, '大殿', '头香，已经排到了山脚。', 'big', {
        col: 'box',
        light: L(26)
      }), I('ferris', 3, '摩天轮', '转到最高点的时候，记得许愿。', 'big', {
        col: 'box',
        light: L(30, [0.9, 0.5, 0.9, 1])
      }), I('tvtower', 3, '电视塔', '信号满格，人都睡着了。', 'big', {
        k: 0.8,
        light: L(30, [1, 0.3, 0.3, 1])
      }), I('train', 3, '绿皮火车', '站了一夜，也是回家。', 'big', {
        col: 'box',
        light: L(14)
      }), I('loco', 3, '高铁', '前方到站：明年。', 'big', {
        col: 'box',
        light: L(14, [0.6, 0.8, 1, 1])
      }), I('bridge', 3, '石拱桥', '从它身上走过的人，比你走过的路还多。', 'big', {
        col: 'box'
      }), I('watertower', 3, '水塔', '小时候觉得，它通到天上。', 'big'), I('billboard', 3, '广告牌', '广告位招租，羊年优先。', 'big', {
        col: 'box',
        light: L(10)
      }), I('boat', 3, '画舫', '湖面结了冰，它在等开春。', 'big', {
        col: 'box',
        light: L(14)
      }), I('citywall', 3, '城墙', '挡过千军万马，没挡过一团毛线。', 'big', {
        col: 'box',
        light: L(9)
      }), I('citygate', 3, '城门楼', '开门，迎年。', 'big', {
        col: 'box',
        light: L(34)
      }), I('grove', 3, '松林', '风一吹，整片都在说悄悄话。', 'soft'), I('hill', 3, '小山', '看着远，滚着近。', 'big'), I('sheep_cloud', 3, '云羊', '天上那朵。数过的人都说像。', 'sheep', {
        sheep: true,
        anim: 'float'
      }), I('sheep_hill', 3, '山羊', '山羊。字面意思。', 'sheep', {
        sheep: true
      })]);

      _export("ID", ID = new Map(CATALOG.map((d, i) => [d.id, i])));

      _export("idx", idx = id => {
        var v = ID.get(id);
        if (v === undefined) throw new Error('未知物件 ' + id);
        return v;
      });

      _export("SHEEP_IDS", SHEEP_IDS = CATALOG.filter(d => d.sheep).map(d => d.id));

      _export("ZONE_NAMES", ZONE_NAMES = ['年夜饭桌', '小院', '庙会街', '全城']);

      _cclegacy._RF.pop();

      _crd = false;
    }
  };
});
//# sourceMappingURL=70b69071b4e1aed7a61bb02270a5d46b01e602c1.js.map