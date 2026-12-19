/* =========================================================
 * 「10日後、魔王を倒す。」 ゲームデータ
 * ここにある表を書き換える／追加するだけで、
 * キャラクター・イベント・装備・魔王を増やせます。
 * ========================================================= */
(function (root) {
  'use strict';
  const GD = {};

  /* ---------- レアリティ ---------- */
  // キャラクター出現率（合計100）。隠しキャラは解放後、各2%をNから差し引く。
  GD.CHAR_RARITY = {
    N:   { w: 50, label: 'N',   color: '#9aa3ad', order: 1 },
    R:   { w: 28, label: 'R',   color: '#4fa3ff', order: 2 },
    SR:  { w: 15, label: 'SR',  color: '#b76bff', order: 3 },
    SSR: { w: 6,  label: 'SSR', color: '#ffc531', order: 4 },
    UR:  { w: 1,  label: 'UR',  color: '#ff4f8b', order: 5 },
    EX:  { w: 0,  label: '???', color: '#3fe0c5', order: 6 }
  };

  // 装備レアリティ（出現の重み・性能倍率・売値）
  GD.ITEM_RARITY = [
    { id: 'normal',    label: 'ノーマル', w: 60, mult: 1.0, price: 15,  color: '#c9ced4' },
    { id: 'rare',      label: 'レア',     w: 25, mult: 1.4, price: 40,  color: '#4fa3ff' },
    { id: 'epic',      label: 'エピック', w: 10, mult: 1.9, price: 90,  color: '#b76bff' },
    { id: 'legend',    label: 'レジェンド', w: 4, mult: 2.6, price: 200, color: '#ffc531' },
    { id: 'mythic',    label: '神話級',   w: 1,  mult: 4.5, price: 500, color: '#ff4f8b' }
  ];

  /* ---------- 調子 ---------- */
  // 修行の重みを直接ずらす（great/success/fail/disaster）、戦闘の攻撃倍率
  GD.COND = [
    { label: '絶不調', color: '#6b6bff', mod: { great: -8, success: -6, fail: +4, disaster: +10 }, atk: 0.9 },
    { label: '不調',   color: '#5fa8ff', mod: { great: -4, success: -3, fail: +4, disaster: +3 },  atk: 0.95 },
    { label: '普通',   color: '#e7e7e7', mod: {}, atk: 1.0 },
    { label: '好調',   color: '#ffb347', mod: { great: +5, fail: -3, disaster: -2 }, atk: 1.05 },
    { label: '絶好調', color: '#ff5f5f', mod: { great: +10, success: +4, fail: -9, disaster: -5 }, atk: 1.1 }
  ];

  /* ---------- 修行 ---------- */
  GD.TRAIN = {
    hpCostRate: 0.15,          // 最大HPに対する消費
    base: { miracle: 3, great: 12, success: 50, fail: 25, disaster: 10 },
    lowHpDisaster: 15,         // HP30%未満で大失敗+15
    gain: {                    // 上昇量（× 成長補正 × 0.8〜1.2）
      atk: { success: 3, great: 8, miracle: 12 },
      def: { success: 3, great: 8, miracle: 12 },
      spd: { success: 3, great: 8, miracle: 12 },
      hp:  { success: 15, great: 40, miracle: 60 }
    },
    stats: [
      { id: 'atk', label: '攻撃', icon: 'sword' },
      { id: 'def', label: '防御', icon: 'shield' },
      { id: 'spd', label: '素早さ', icon: 'boot' },
      { id: 'hp',  label: '体力', icon: 'heart' }
    ]
  };
  GD.OUTCOME = {
    miracle:  { label: '奇跡',   color: '#ff4f8b', cls: 'o-miracle' },
    great:    { label: '大成功', color: '#ffc531', cls: 'o-great' },
    success:  { label: '成功',   color: '#59d98e', cls: 'o-success' },
    fail:     { label: '失敗',   color: '#9aa3ad', cls: 'o-fail' },
    disaster: { label: '大失敗', color: '#6b6bff', cls: 'o-disaster' }
  };

  /* ---------- 行動 ---------- */
  GD.ACTIONS = [
    { id: 'train',   label: '修行',     desc: '能力を鍛える', icon: 'sword' },
    { id: 'adventure', label: '冒険',   desc: '装備・アイテム', icon: 'map' },
    { id: 'work',    label: '仕事',     desc: 'ゴールド獲得', icon: 'coin' },
    { id: 'rest',    label: '休息',     desc: 'HP回復・調子', icon: 'moon' },
    { id: 'recruit', label: '仲間探し', desc: '協力者・情報', icon: 'flag' },
    { id: 'special', label: '特殊行動', desc: '1日1回', icon: 'star' }
  ];
  GD.ADVENTURE = {
    hpCostRate: 0.10,
    table: [
      { id: 'chest',   w: 35, label: '宝箱発見' },
      { id: 'battle',  w: 35, label: '魔物と遭遇' },
      { id: 'trap',    w: 15, label: '罠' },
      { id: 'secret',  w: 5,  label: '秘境発見' },
      { id: 'nothing', w: 10, label: '何もなし' }
    ]
  };
  GD.WORK = {
    hpCostRate: 0.05,
    table: [
      { id: 'jackpot', w: 10, label: '大当たり', mult: 3 },
      { id: 'normal',  w: 80, label: '成功',     mult: 1 },
      { id: 'fail',    w: 10, label: '失敗',     mult: 0 }
    ],
    min: 40, max: 70
  };
  // ショップ（行動を消費しない）
  GD.SHOP = {
    items: ['herb', 'herb2', 'elixir', 'power', 'seed'],
    gear: { price: 220, minRarity: 1, label: '武器屋のおまかせ装備', desc: 'レア以上の装備がランダムで1つ' }
  };
  GD.REST = { healRate: 0.5, condUpChance: 0.6, dreamChance: 0.05 };
  GD.RECRUIT = {
    table: [
      { id: 'ally',    w: 40, label: '仲間加入' },
      { id: 'info',    w: 25, label: '情報入手' },
      { id: 'trade',   w: 15, label: '物々交換' },
      { id: 'none',    w: 20, label: '誰もいない' }
    ],
    maxAllies: 2
  };

  /* ---------- 協力者 ---------- */
  GD.ALLIES = [
    { id: 'priest', name: '旅の僧侶',     desc: '戦闘中、毎ターンHPを5%回復', color: '#f4f1e1' },
    { id: 'archer', name: '弓使いの少女', desc: '毎ターン攻撃力30%の追撃',    color: '#7ad97a' },
    { id: 'smith',  name: '鍛冶屋のドワーフ', desc: '装備の性能+20%',        color: '#d9915b' },
    { id: 'bard',   name: '吟遊詩人',     desc: '開戦時、全能力+10%',        color: '#e58ad9' },
    { id: 'seer',   name: '占い師',       desc: '魔王の正体を見抜く。運命改変を無効化', color: '#a98aff' },
    { id: 'puppy',  name: '子犬',         desc: '一度だけ致命傷をかばう',    color: '#e8c890' }
  ];

  /* ---------- 消耗品 ---------- */
  GD.CONSUMABLES = {
    herb:   { name: '薬草',       desc: 'HPを30%回復', heal: 0.3, price: 20 },
    herb2:  { name: '上やくそう', desc: 'HPを60%回復', heal: 0.6, price: 50 },
    elixir: { name: 'エリクサー', desc: 'HPを全回復',  heal: 1.0, price: 150 },
    power:  { name: '力の水',     desc: '戦闘中3ターン攻撃+30%', buff: 'atk', price: 60 },
    seed:   { name: '命の木の実', desc: '使うと最大HP+20（戦闘外）', grow: 'hp', price: 80 }
  };

  /* ---------- 装備 ---------- */
  // base: 基本値 / 実際の値 = base × レアリティ倍率 × 0.8〜1.25
  GD.GEAR = {
    weapon: [
      { name: '銅の剣',     atk: 6 },
      { name: '鉄の槍',     atk: 7, spd: -1 },
      { name: '魔導の杖',   atk: 6, spd: 1 },
      { name: '戦斧',       atk: 9, spd: -2 },
      { name: '盗賊の短剣', atk: 5, spd: 3 }
    ],
    armor: [
      { name: '革の鎧',     def: 5, hp: 15 },
      { name: '鉄の盾',     def: 7, hp: 5 },
      { name: '魔法のローブ', def: 4, hp: 25 },
      { name: '鋼の鎧',     def: 8, hp: 10, spd: -1 }
    ],
    acc: [
      { name: '疾風の靴',   spd: 5 },
      { name: '守りの指輪', def: 3, hp: 10 },
      { name: '力の腕輪',   atk: 4 },
      { name: '幸運のお守り', spd: 2, hp: 10 }
    ]
  };
  // 神話級は固有名になる
  GD.MYTHIC_NAMES = {
    weapon: ['神剣ラグナロク', '星砕きの槍', '創世の杖'],
    armor:  ['天空の鎧', '不壊の神盾'],
    acc:    ['時の砂時計', '女神の涙']
  };
  // エピック以上に付く特性
  GD.TRAITS = [
    { id: 'holy',   label: '聖属性', desc: '不死身の魔王の再生を封じる' },
    { id: 'drain',  label: '吸血',   desc: '与ダメージの10%を回復' },
    { id: 'crit',   label: '会心',   desc: '会心率+10%' },
    { id: 'first',  label: '先制',   desc: '必ず先に行動' },
    { id: 'lucky',  label: '幸運',   desc: '運命改変を無効化' }
  ];

  /* ---------- 魔王 ---------- */
  GD.DEMONS = [
    { id: 'weak', name: '最弱の魔王', w: 15, hp: 520, atk: 38, def: 12, spd: 8,
      skill: '最後の悪あがき', skillDesc: 'HP30%以下で攻撃力2倍', phase2: '「ま、まだじゃ…ワシは魔王なんじゃ…！」',
      palette: { o: '#1b1020', h: '#8d7bd1', c: '#5a4a99', d: '#3b2f6b', r: '#ff4f4f', k: '#ff4f4f', m: '#ffffff', g: '#ffd84f' },
      intro: '「ふはは…ワシが…魔王じゃ…ゴホッ」' },
    { id: 'glutton', name: '暴食の魔王', w: 25, hp: 1800, atk: 60, def: 20, spd: 6,
      skill: '捕食', skillDesc: '4回に1回、HP10%回復し、こちらの強化を食べる（予告あり）', phase2: '「まだ食い足りぬ…！」 魔王の腹が鳴り響く',
      palette: { o: '#1a0d08', h: '#c96b3a', c: '#8a3a1f', d: '#5a2010', r: '#ffe14f', k: '#ffe14f', m: '#ffffff', g: '#ffb04f' },
      intro: '「腹が減った…お前の10日間ごと、喰らってやろう」' },
    { id: 'undying', name: '不死身の魔王', w: 25, hp: 1250, atk: 58, def: 26, spd: 12,
      skill: '再生', skillDesc: '毎ターンHP4%回復。倒れても一度だけ50%の確率で蘇る（聖属性で無効）', phase2: '魔王の傷口から黒い霧が噴き出した！',
      palette: { o: '#0b1410', h: '#cfe3d2', c: '#2f5a44', d: '#1c3a2b', r: '#4fff9a', k: '#4fff9a', m: '#0b1410', g: '#9affc9' },
      intro: '「何度でも蘇る。それが我が呪いにして祝福」' },
    { id: 'fate', name: '運命を操る魔王', w: 25, hp: 1350, atk: 56, def: 22, spd: 26,
      skill: '運命改変', skillDesc: '15%でこちらの攻撃をミスにし、会心を25%で打ち消す（幸運・占い師で無効）', phase2: '「この結末は書き換えねばならぬ」 運命の糸が赤く染まる',
      palette: { o: '#0d0b1f', h: '#6a5acd', c: '#2b2266', d: '#1a1440', r: '#ffd700', k: '#ffd700', m: '#ffffff', g: '#ffd700' },
      intro: '「お前が今日ここに来ることも、運命の糸の通りだ」' },
    { id: 'true', name: '真・魔王', w: 10, hp: 2000, atk: 64, def: 28, spd: 28, needClear: true,
      skill: '終焉の波動', skillDesc: '3回に1回、攻撃2倍の大技（予告あり）。毎ターンHP2%回復', phase2: '「よかろう。神の本気を見せてやる」',
      palette: { o: '#000000', h: '#2a2a2a', c: '#5c0010', d: '#2a0008', r: '#ff1f3f', k: '#ff1f3f', m: '#ffffff', g: '#ffcc00' },
      intro: '「十日。人が神に届くには短すぎる時間だ」' }
  ];
  GD.BATTLE = { maxTurns: 30 };

  // DAY5の夜に現れる中ボス。勝つと魔王の正体と、魔王ごとの対策装備（counter）が手に入る
  GD.MIDBOSS = {
    id: 'mid', name: '四天王ガルグ', day: 5, hp: 340, atk: 30, def: 12, spd: 12,
    skill: '剛腕', skillDesc: '力をためて渾身の一撃を放つ（予告あり）',
    phase2: '「人間ごときが…本気で潰す！」',
    palette: { o: '#140a04', h: '#7a8a3a', c: '#4a5a22', d: '#2e3a14', r: '#ff8c1a', k: '#ff8c1a', m: '#ffffff', g: '#c9a227' },
    intro: '「魔王様の手を煩わせるまでもない。ここで終わりだ」',
    counter: {
      weak:    { slot: 'weapon', trait: 'crit' },
      glutton: { slot: 'weapon', trait: 'drain' },
      undying: { slot: 'weapon', trait: 'holy' },
      fate:    { slot: 'acc',    trait: 'lucky' },
      true:    { slot: 'acc',    trait: 'first' }
    }
  };

  /* ---------- キャラクター ----------
   * trainMod: 修行抽選の重みを加算 / miracleMult: 奇跡の重み倍率
   * hooks は engine.js から呼ばれる（E = エンジンAPI）
   */
  GD.CHARS = [
    {
      id: 'slime', name: '最弱のスライム', rarity: 'N',
      hp: 40, atk: 5, def: 4, spd: 6, growth: 1.3,
      skill: 'ぷるぷる進化', skillDesc: '修行の大成功率+8%。奇跡で「進化」し全能力1.3倍',
      personality: 'けなげ', growthLabel: '超晩成',
      trainMod: { great: 8 },
      flavor: 'ぷるぷる。ぼく、がんばる。',
      specialEvent: '修行中、野良スライムを吸収して最大HPが増えることがある',
      special: { name: '分裂修行', desc: '分裂して2つの能力を同時に鍛える' },
      battleSkill: { name: 'のしかかり', desc: '攻撃+防御の合計で押しつぶす', cd: 3 }
    },
    {
      id: 'monkey', name: 'ただの猿', rarity: 'N',
      hp: 50, atk: 8, def: 4, spd: 14, growth: 1.1,
      skill: 'バナナの奇跡', skillDesc: '修行の奇跡率3倍。戦闘で予想外の行動をとる',
      personality: '気まぐれ', growthLabel: '不安定',
      miracleMult: 3,
      flavor: 'ウキッ？',
      specialEvent: '修行中に15%で逃げ出す（たまにバナナを拾ってくる）',
      special: { name: '木登り', desc: '素早さを大きく鍛える。何か拾うかも' },
      battleSkill: { name: 'ひっかき乱舞', desc: '2〜5回の連続攻撃', cd: 3 }
    },
    {
      id: 'farmer', name: '農家のおじさん', rarity: 'N',
      hp: 80, atk: 9, def: 9, spd: 6, growth: 1.35,
      skill: '豊作', skillDesc: '仕事のゴールド1.8倍、休息の回復量+30%',
      personality: 'のんびり', growthLabel: '普通',
      flavor: '魔王？ まあ、畑が終わってからでええかの。',
      specialEvent: '修行中に15%で畑を作り始める（2日後に収穫）',
      special: { name: '畑仕事', desc: 'ゴールドと薬草を得て、攻撃か防御が少し上がる' },
      battleSkill: { name: '大地のクワ', desc: '防御無視の攻撃2倍＋HP20%回復', cd: 3 }
    },
    {
      id: 'mage', name: '自称・最強の魔法使い', rarity: 'R',
      hp: 75, atk: 18, def: 8, spd: 10, growth: 1.15,
      skill: '超大魔法', skillDesc: '戦闘スキルは70%で攻撃3倍、30%で暴発',
      personality: '自信家', growthLabel: '早熟',
      trainMod: { disaster: 5, miracle: 3 },
      flavor: '我こそ最強！ …たぶん。',
      specialEvent: '修行の大失敗も奇跡も起きやすい',
      special: { name: '禁断の研究', desc: '50%で攻撃大幅アップ、50%で爆発' },
      battleSkill: { name: '超大魔法', desc: '70%で攻撃3倍、30%で自分に反動', cd: 3 }
    },
    {
      id: 'knight', name: '見習い騎士', rarity: 'R',
      hp: 85, atk: 12, def: 12, spd: 8, growth: 1.25,
      skill: '不屈', skillDesc: '戦闘で一度だけHP1で踏みとどまる',
      personality: 'まじめ', growthLabel: '堅実',
      trainMod: { fail: -10, success: 10 },
      flavor: '未熟者ですが、命に代えても！',
      specialEvent: '修行で失敗しにくい',
      special: { name: '素振り千回', desc: '攻撃と防御が確実に上がる' },
      battleSkill: { name: '盾撃', desc: '攻撃しつつ次の被ダメージ半減', cd: 3 }
    },
    {
      id: 'hero', name: '勇者', rarity: 'SR',
      hp: 100, atk: 18, def: 14, spd: 14, growth: 1.25,
      skill: '勇者の一撃', skillDesc: 'HP30%以下で攻撃力2倍',
      personality: '正義感', growthLabel: '万能',
      flavor: '10日あれば、十分だ。',
      specialEvent: '王様からの報酬が2倍',
      special: { name: '聖剣の祈り', desc: '15%で聖剣を授かる。それ以外は調子アップ' },
      battleSkill: { name: 'ギガスラッシュ', desc: '攻撃2.2倍の斬撃', cd: 3 }
    },
    {
      id: 'devil', name: '伝説の悪魔', rarity: 'SSR',
      hp: 140, atk: 30, def: 16, spd: 18, growth: 0.9,
      skill: '魔界の契約', skillDesc: '強いが命令を無視することがある（忠誠度で変化）',
      personality: '傲慢', growthLabel: '完成型',
      flavor: '人間よ、我を呼んだ代償は高くつくぞ。',
      specialEvent: '修行中に勝手に魔王軍を襲撃することがある',
      special: { name: '魂の取引', desc: '100Gで全能力アップ＆忠誠度アップ' },
      battleSkill: { name: 'ヘルフレイム', desc: '攻撃2.5倍の業火', cd: 3 }
    },
    {
      id: 'dragon', name: '伝説のドラゴン', rarity: 'UR',
      hp: 200, atk: 34, def: 20, spd: 12, growth: 0.85,
      skill: 'ドラゴンブレス', skillDesc: '圧倒的な攻撃力。ただし大食いで毎日20G消費',
      personality: '尊大', growthLabel: '伝説',
      flavor: '小さき者よ。魔王など、ひと吹きだ。',
      specialEvent: '毎朝の食費20G。払えないと不機嫌（調子ダウン）',
      special: { name: '財宝の巣', desc: '巣から80〜200Gを持ってくる' },
      battleSkill: { name: 'ドラゴンブレス', desc: '攻撃2.5倍、防御無視', cd: 3 }
    },
    {
      id: 'chick', name: '謎のひよこ', rarity: 'EX', hidden: true,
      hp: 20, atk: 3, def: 3, spd: 8, growth: 1.45,
      skill: '覚醒の殻', skillDesc: '決戦前夜、50%で鳳凰に覚醒し全能力1.6倍',
      personality: '無邪気', growthLabel: '???',
      unlockText: 'スライムで魔王を倒す',
      flavor: 'ぴよ。',
      specialEvent: '決戦前夜に覚醒するかもしれない',
      special: { name: 'ぴよぴよ', desc: '全能力が少しずつ上がる' },
      battleSkill: { name: 'フェニックスダイブ', desc: '攻撃2倍＋HP20%回復', cd: 3 }
    },
    {
      id: 'exking', name: '元・魔王', rarity: 'EX', hidden: true,
      hp: 150, atk: 30, def: 20, spd: 18, growth: 0.85,
      skill: '同族嫌悪', skillDesc: '魔王への与ダメージ+30%',
      personality: '隠居', growthLabel: '???',
      unlockText: '真・魔王を倒す',
      flavor: '後輩の不始末は、先輩がつけるものだ。',
      specialEvent: '旧部下を呼び寄せられる',
      special: { name: '旧部下召集', desc: '協力者が1人加わる' },
      battleSkill: { name: '魔王の威光', desc: '攻撃2倍＋魔王の攻撃を2ターン低下', cd: 3 }
    }
  ];

  /* ---------- 称号 ---------- */
  GD.TITLES = [
    { id: 'first_clear', name: '魔王討伐者', desc: '初めて魔王を倒す' },
    { id: 'first_lose',  name: '10日では足りなかった', desc: '初めて敗北する' },
    { id: 'slime_win',   name: 'スライムの奇跡', desc: 'スライムで魔王を倒す' },
    { id: 'monkey_win',  name: '猿でもできる', desc: 'ただの猿で魔王を倒す' },
    { id: 'farmer_win',  name: '鍬は剣より強し', desc: '農家のおじさんで魔王を倒す' },
    { id: 'true_win',    name: '神殺し', desc: '真・魔王を倒す' },
    { id: 'weak_win',    name: '弱い者いじめ', desc: '最弱の魔王を倒す' },
    { id: 'mid_win',     name: '四天王殺し', desc: 'DAY5の夜、四天王を倒す' },
    { id: 'mythic',      name: '神話の担い手', desc: '神話級装備を手に入れる' },
    { id: 'miracle3',    name: '奇跡を呼ぶ者', desc: '1回のプレイで奇跡を3回起こす' },
    { id: 'disaster5',   name: '不屈の魂', desc: '大失敗5回以上でクリア' },
    { id: 'comeback',    name: '大逆転', desc: 'HP10%以下で魔王にとどめを刺す' },
    { id: 'speed',       name: '瞬殺', desc: '5ターン以内に魔王を倒す' },
    { id: 'rich',        name: '大富豪', desc: '所持金1000G以上' },
    { id: 'ur_pull',     name: '天に選ばれし者', desc: 'URキャラクターを引く' },
    { id: 'all_chars',   name: '出会いの達人', desc: '通常キャラクターを全員引く' },
    { id: 'clear10',     name: '歴戦の勇士', desc: '通算10回クリア' }
  ];

  /* ---------- エンディング ---------- */
  GD.ENDINGS = {
    normal:  { name: '平和な朝', text: '魔王は倒れ、世界に朝が戻った。10日間の旅は、きっと語り継がれる。' },
    lose:    { name: '暗黒の時代', text: '魔王の高笑いが響く。だが、運命はまだ終わっていない。もう一度、10日前へ――。' },
    slime:   { name: 'スライムキング', text: '最弱と呼ばれたスライムは、気づけば王冠をかぶっていた。ぷるぷる。' },
    monkey:  { name: '猿の惑星', text: '魔王を倒した猿は、なぜか人々に崇められ、国王になった。ウキッ。' },
    farmer:  { name: '豊作の英雄', text: 'おじさんは魔王城の跡地を耕し、世界一の畑を作った。今年は豊作だ。' },
    devil:   { name: '新たなる魔王', text: '魔王を倒した悪魔は、玉座に腰を下ろした。「契約は果たした。次は我の番だ」' },
    dragon:  { name: '竜王伝説', text: 'ドラゴンは魔王の財宝をすべて巣に持ち帰った。誰も文句は言えなかった。' },
    truewin: { name: '神話の終わり', text: '真・魔王が消えたとき、空に十の星が瞬いた。10日間は、神話になった。' },
    comeback:{ name: '奇跡の逆転', text: 'ボロボロの体で、最後の一撃を放った。立っていたのは、こちらだった。' },
    chick:   { name: '鳳凰の朝', text: 'ひよこは炎の翼を広げ、朝日の中へ飛び去った。ぴよ。' },
    exking:  { name: '先輩の背中', text: '「これで隠居生活に戻れる」元・魔王は、少しだけ嬉しそうだった。' }
  };

  root.GD = GD;
})(typeof window !== 'undefined' ? window : globalThis);
