/* =========================================================
 * エンジン：抽選・育成・行動・戦闘・セーブ
 * 画面（ui.js）には依存しない。結果は「result」オブジェクトで返す。
 * ========================================================= */
(function (root) {
  'use strict';
  const GD = root.GD;

  /* ---------- 乱数ユーティリティ（確率処理はすべてここを通す） ---------- */
  const R = {
    rnd: () => Math.random(),
    int: (a, b) => Math.floor(Math.random() * (b - a + 1)) + a,
    range: (a, b) => a + Math.random() * (b - a),
    chance: (p) => Math.random() < p,
    pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
    // [{w:..}, ...] から1つ
    weighted(list, key = 'w') {
      const total = list.reduce((a, x) => a + Math.max(0, x[key]), 0);
      let r = Math.random() * total;
      for (const x of list) { r -= Math.max(0, x[key]); if (r < 0) return x; }
      return list[list.length - 1];
    },
    // {a:10, b:20} から key を1つ
    weightedKey(obj) {
      const list = Object.keys(obj).map(k => ({ k, w: obj[k] }));
      return R.weighted(list).k;
    }
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const E = { R, clamp, logic: {}, events: [] };

  /* ---------- 習得スキル（奇跡などで覚える） ---------- */
  GD.PERKS = GD.PERKS || [
    { id: 'critup',  name: '会心の心得', desc: '会心率+10%' },
    { id: 'iron',    name: '鉄壁',       desc: '被ダメージ-15%' },
    { id: 'aura',    name: '闘気',       desc: '戦闘中の攻撃力+12%' },
    { id: 'regen',   name: '自然治癒',   desc: '戦闘中、毎ターンHP3%回復' },
    { id: 'evade',   name: '見切り',     desc: '回避率+8%' }
  ];

  /* ---------- メタ（図鑑・記録）の初期値 ---------- */
  E.newMeta = () => ({
    v: 1, plays: 0, clears: 0, bestTurns: null, bestRarity: 0, bestItem: -1,
    chars: {}, demons: {}, items: {}, titles: {}, endings: {},
    unlocked: {}, history: [], sound: true
  });

  E.charDef = (id) => GD.CHARS.find(c => c.id === id);
  E.demonDef = (id) => GD.DEMONS.find(d => d.id === id);
  E.L = (id) => E.logic[id] || {};

  /* ---------- キャラクター抽選 ---------- */
  E.charPool = function (meta) {
    const pool = [];
    const hidden = GD.CHARS.filter(c => c.hidden && meta.unlocked[c.id]);
    for (const c of GD.CHARS) {
      if (c.hidden) continue;
      const tier = GD.CHAR_RARITY[c.rarity];
      const same = GD.CHARS.filter(x => !x.hidden && x.rarity === c.rarity).length;
      let w = tier.w / same;
      if (c.rarity === 'N') w -= (hidden.length * 2) / same;
      pool.push({ id: c.id, w });
    }
    for (const c of hidden) pool.push({ id: c.id, w: 2 });
    return pool;
  };
  E.rollChar = (meta) => R.weighted(E.charPool(meta)).id;

  E.rollDemon = function (meta) {
    const list = GD.DEMONS.filter(d => !d.needClear || meta.clears > 0);
    return R.weighted(list).id;
  };

  /* ---------- 新しい周回 ---------- */
  E.newRun = function (meta, charId) {
    const d = E.charDef(charId);
    const s = {
      v: 1, day: 1, actionsLeft: 3, gold: 50, phase: 'morning',
      char: {
        id: d.id, hp: d.hp, maxHp: d.hp, atk: d.atk, def: d.def, spd: d.spd,
        growth: d.growth, cond: 2, loyalty: 30, perks: [], evolved: false, sick: false
      },
      equip: { weapon: null, armor: null, acc: null },
      bag: [{ id: 'herb', uid: E.uid() }],
      allies: [], demonId: E.rollDemon(meta), demonRevealed: false, demonHpMult: 1,
      specialUsed: false, farm: [], seenEvents: {}, eventId: null,
      stats: { miracle: 0, great: 0, disaster: 0, trains: 0, items: 0, maxItem: -1 },
      log: []
    };
    // 図鑑
    const mc = meta.chars[d.id] || (meta.chars[d.id] = { seen: 0, wins: 0 });
    mc.seen++;
    meta.plays++;
    meta.bestRarity = Math.max(meta.bestRarity, GD.CHAR_RARITY[d.rarity].order);
    if (d.rarity === 'UR') E.title(meta, 'ur_pull');
    const normals = GD.CHARS.filter(c => !c.hidden);
    if (normals.every(c => meta.chars[c.id])) E.title(meta, 'all_chars');
    return s;
  };

  let _uid = Date.now() % 100000;
  E.uid = () => 'u' + (++_uid).toString(36);

  /* ---------- 能力計算 ---------- */
  E.traits = function (s) {
    const t = new Set();
    for (const k of ['weapon', 'armor', 'acc']) if (s.equip[k] && s.equip[k].trait) t.add(s.equip[k].trait);
    return t;
  };
  E.eff = function (s) {
    const c = s.char;
    const m = s.allies.includes('smith') ? 1.2 : 1;
    const o = { maxHp: c.maxHp, atk: c.atk, def: c.def, spd: c.spd };
    for (const k of ['weapon', 'armor', 'acc']) {
      const g = s.equip[k]; if (!g) continue;
      o.maxHp += Math.round((g.hp || 0) * m);
      o.atk += Math.round((g.atk || 0) * m);
      o.def += Math.round((g.def || 0) * m);
      o.spd += Math.round((g.spd || 0) * m);
    }
    o.atk = Math.max(1, o.atk); o.def = Math.max(0, o.def); o.spd = Math.max(1, o.spd);
    return o;
  };
  E.power = (s) => { const e = E.eff(s); return e.atk + e.def * 0.8 + e.spd * 0.5 + e.maxHp * 0.15; };
  E.fixHp = (s) => { const m = E.eff(s).maxHp; s.char.hp = clamp(Math.round(s.char.hp), 0, m); };

  /* ---------- 結果ビルダー ---------- */
  E.res = (title, kind) => ({ title, kind: kind || 'info', outcome: null, lines: [], gains: {}, gear: null, reel: null });

  /* ---------- 共通操作（イベントやキャラ固有処理からも使う） ---------- */
  const STAT_LABEL = { atk: '攻撃', def: '防御', spd: '素早さ', hp: '最大HP' };
  E.STAT_LABEL = STAT_LABEL;
  E.gain = function (s, stat, base, res, useGrowth = true) {
    const c = s.char;
    let v = base * (useGrowth ? c.growth : 1) * (base > 0 ? R.range(0.8, 1.2) : 1);
    v = base > 0 ? Math.max(1, Math.round(v)) : Math.round(v);
    if (stat === 'hp') {
      c.maxHp = Math.max(10, c.maxHp + v);
      if (v > 0) c.hp += v;
    } else {
      c[stat] = Math.max(1, c[stat] + v);
    }
    E.fixHp(s);
    if (res) res.gains[stat] = (res.gains[stat] || 0) + v;
    return v;
  };
  E.heal = function (s, amt) { const before = s.char.hp; s.char.hp += amt; E.fixHp(s); return s.char.hp - before; };
  E.healRate = (s, r) => E.heal(s, Math.round(E.eff(s).maxHp * r));
  E.hurtRate = function (s, r) { const a = Math.round(E.eff(s).maxHp * r); s.char.hp = Math.max(1, s.char.hp - a); return a; };
  E.cond = function (s, n, res) {
    const b = s.char.cond; s.char.cond = clamp(b + n, 0, 4);
    if (res && s.char.cond !== b) res.lines.push(`調子が「${GD.COND[s.char.cond].label}」になった`);
  };
  E.addGold = function (s, n, meta) { s.gold = Math.max(0, s.gold + Math.round(n)); if (meta && s.gold >= 1000) E.title(meta, 'rich'); };
  E.addPerk = function (s, res) {
    const left = GD.PERKS.filter(p => !s.char.perks.includes(p.id));
    if (!left.length) { E.gain(s, 'atk', 5, res); return null; }
    const p = R.pick(left); s.char.perks.push(p.id);
    if (res) res.lines.push(`新スキル「${p.name}」を習得！（${p.desc}）`);
    return p;
  };
  E.revealDemon = function (s, res) {
    if (s.demonRevealed) return false;
    s.demonRevealed = true;
    const d = E.demonDef(s.demonId);
    if (res) res.lines.push(`魔王の正体は「${d.name}」だ！ 特技：${d.skill}`);
    return true;
  };
  E.addAlly = function (s, res, id) {
    if (s.allies.length >= GD.RECRUIT.maxAllies) return null;
    const left = GD.ALLIES.filter(a => !s.allies.includes(a.id));
    if (!left.length) return null;
    const a = id ? GD.ALLIES.find(x => x.id === id) : R.pick(left);
    if (!a || s.allies.includes(a.id)) return null;
    s.allies.push(a.id);
    if (res) res.lines.push(`「${a.name}」が仲間になった！（${a.desc}）`);
    if (a.id === 'seer') E.revealDemon(s, res);
    return a;
  };
  E.giveConsumable = function (s, id, res) {
    if (s.bag.length >= 8) { if (res) res.lines.push('バッグがいっぱいで持てなかった…'); return null; }
    const it = { id, uid: E.uid() }; s.bag.push(it);
    if (res) res.lines.push(`「${GD.CONSUMABLES[id].name}」を手に入れた`);
    return it;
  };
  E.randomConsumable = () => R.weighted([
    { id: 'herb', w: 45 }, { id: 'herb2', w: 25 }, { id: 'power', w: 15 }, { id: 'seed', w: 10 }, { id: 'elixir', w: 5 }
  ]).id;

  /* ---------- 装備生成 ---------- */
  E.genGear = function (s, opt = {}) {
    const slot = opt.slot || R.pick(['weapon', 'weapon', 'armor', 'armor', 'acc']);
    const luck = opt.luck != null ? opt.luck : (s ? (s.day - 1) / 9 : 0);
    const minR = opt.minRarity || 0;
    const tiers = GD.ITEM_RARITY.map((r, i) => ({ i, w: i < minR ? 0 : r.w * (1 + luck * i * 0.15) }));
    const ri = R.weighted(tiers).i;
    const rar = GD.ITEM_RARITY[ri];
    const base = R.pick(GD.GEAR[slot]);
    const roll = R.range(0.8, 1.25);
    const g = { uid: E.uid(), slot, base: base.name, rarity: ri, roll: Math.round(roll * 100) };
    for (const k of ['atk', 'def', 'hp', 'spd']) {
      if (base[k]) g[k] = base[k] > 0 ? Math.max(1, Math.round(base[k] * rar.mult * roll)) : base[k];
    }
    g.name = ri === 4 ? R.pick(GD.MYTHIC_NAMES[slot]) : (ri === 3 ? '伝説の' + base.name : base.name);
    if (ri >= 2) g.trait = R.pick(GD.TRAITS).id;
    if (opt.trait) g.trait = opt.trait;
    if (opt.name) g.name = opt.name;
    return g;
  };
  E.gearScore = (g) => g ? (g.atk || 0) + (g.def || 0) + (g.hp || 0) / 4 + (g.spd || 0) * 0.7 : 0;
  E.gearPrice = (g) => Math.round(GD.ITEM_RARITY[g.rarity].price * (g.roll / 100));
  E.foundGear = function (s, g, res, meta) {
    res.gear = g;
    s.stats.items++;
    s.stats.maxItem = Math.max(s.stats.maxItem, g.rarity);
    if (meta) {
      meta.items[g.name] = Math.max(meta.items[g.name] == null ? -1 : meta.items[g.name], g.rarity);
      meta.bestItem = Math.max(meta.bestItem, g.rarity);
      if (g.rarity === 4) E.title(meta, 'mythic');
    }
    res.lines.push(`【${GD.ITEM_RARITY[g.rarity].label}】${g.name} を見つけた！`);
  };
  E.equip = function (s, g) { const old = s.equip[g.slot]; s.equip[g.slot] = g; E.fixHp(s); return old; };

  /* ---------- ショップ（行動を消費しない） ---------- */
  E.buy = function (s, kind, id, meta) {
    const res = E.res('ショップ', 'shop');
    if (kind === 'gear') {
      const p = GD.SHOP.gear.price;
      if (s.gold < p) return null;
      s.gold -= p;
      E.foundGear(s, E.genGear(s, { minRarity: GD.SHOP.gear.minRarity }), res, meta);
    } else {
      const c = GD.CONSUMABLES[id];
      if (s.gold < c.price || s.bag.length >= 8) return null;
      s.gold -= c.price;
      E.giveConsumable(s, id, res);
    }
    return res;
  };
  // 戦闘外で消耗品を使う
  E.useItem = function (s, uid) {
    const i = s.bag.findIndex(x => x.uid === uid); if (i < 0) return null;
    const it = s.bag[i], c = GD.CONSUMABLES[it.id];
    if (c.buff) return null;
    s.bag.splice(i, 1);
    if (c.heal) { const h = E.healRate(s, c.heal); return `${c.name}を使った。HP+${h}`; }
    if (c.grow) { s.char.maxHp += 20; s.char.hp += 20; E.fixHp(s); return `${c.name}を食べた。最大HP+20`; }
    return null;
  };

  /* ---------- 行動：修行 ---------- */
  // 修行の抽選重み（画面の確率表示にも使う）。HP消費後の状態で判定する
  E.trainWeights = function (s, afterCost) {
    const c = s.char, d = E.charDef(c.id);
    const w = Object.assign({}, GD.TRAIN.base);
    const add = (mod) => { for (const k in mod) w[k] = (w[k] || 0) + mod[k]; };
    add(GD.COND[c.cond].mod);
    if (d.trainMod) add(d.trainMod);
    if (c.sick) add({ disaster: 10, great: -5 });
    const max = E.eff(s).maxHp;
    const hp = afterCost ? c.hp - Math.round(max * GD.TRAIN.hpCostRate) : c.hp;
    if (hp < max * 0.3) add({ disaster: GD.TRAIN.lowHpDisaster });
    if (d.miracleMult) w.miracle *= d.miracleMult;
    for (const k in w) w[k] = Math.max(0, w[k]);
    return w;
  };
  E.train = function (s, stat, meta) {
    const c = s.char, d = E.charDef(c.id), L = E.L(c.id);
    const res = E.res('修行：' + STAT_LABEL[stat], 'train');
    E.hurtRate(s, GD.TRAIN.hpCostRate);
    s.stats.trains++;
    if (L.beforeTrain) { const r = L.beforeTrain(s, stat, res, meta); if (r) return r; }

    const w = E.trainWeights(s);
    res.weights = Object.assign({}, w);

    const o = R.weightedKey(w);
    res.outcome = o;
    const g = GD.TRAIN.gain[stat];
    if (o === 'success') {
      E.gain(s, stat, g.success, res);
    } else if (o === 'great') {
      s.stats.great++;
      E.gain(s, stat, g.great, res);
      E.cond(s, +1, res);
    } else if (o === 'miracle') {
      s.stats.miracle++;
      if (meta && s.stats.miracle >= 3) E.title(meta, 'miracle3');
      E.gain(s, stat, g.miracle, res);
      if (L.onMiracle && L.onMiracle(s, res)) { /* 固有の奇跡 */ }
      else E.addPerk(s, res);
      E.cond(s, +2, res);
    } else if (o === 'fail') {
      res.lines.push(R.pick(['何も身につかなかった…', '集中できなかった。', '空回りしてしまった。']));
    } else if (o === 'disaster') {
      s.stats.disaster++;
      const lost = E.hurtRate(s, 0.25);
      res.lines.push(`ケガをした！ HP-${lost}`);
      const st = R.pick(['atk', 'def', 'spd']);
      E.gain(s, st, -2, res, false);
      E.cond(s, -1, res);
    }
    if (L.afterTrain) L.afterTrain(s, stat, o, res, meta);
    return res;
  };

  /* ---------- 行動：冒険 ---------- */
  const MONSTERS = ['スライムの群れ', 'ゴブリン', 'オーク', 'ゴーレム', 'ワイバーン', '魔王軍の幹部'];
  E.fightCheck = function (s, enemyPower) {
    const p = E.power(s);
    return clamp(0.5 + (p - enemyPower) / (enemyPower * 1.2), 0.1, 0.95);
  };
  E.adventure = function (s, meta) {
    const res = E.res('冒険', 'adventure');
    E.hurtRate(s, GD.ADVENTURE.hpCostRate);
    const r = R.weighted(GD.ADVENTURE.table);
    res.outcome = r.id; res.outcomeLabel = r.label;
    if (r.id === 'chest') {
      if (R.chance(0.7)) E.foundGear(s, E.genGear(s), res, meta);
      else E.giveConsumable(s, E.randomConsumable(), res);
    } else if (r.id === 'battle') {
      const mi = clamp(Math.floor((s.day - 1) / 2) + R.int(-1, 0), 0, MONSTERS.length - 1);
      const name = MONSTERS[mi];
      const ep = 18 + s.day * 9;
      const p = E.fightCheck(s, ep);
      res.lines.push(`${name}が現れた！（勝率 ${Math.round(p * 100)}%）`);
      if (R.chance(p)) {
        res.win = true;
        const gold = R.int(20, 40) + s.day * 5;
        E.addGold(s, gold, meta);
        res.lines.push(`勝利！ ${gold}Gを手に入れた`);
        if (R.chance(0.4)) E.foundGear(s, E.genGear(s), res, meta);
        if (R.chance(0.3)) { const st = R.pick(['atk', 'def', 'spd']); E.gain(s, st, 2, res); res.lines.push('実戦で腕が上がった！'); }
      } else {
        res.win = false;
        const lost = E.hurtRate(s, 0.3);
        res.lines.push(`敗北… 命からがら逃げ帰った。HP-${lost}`);
      }
    } else if (r.id === 'trap') {
      const lost = E.hurtRate(s, 0.2);
      res.lines.push(`落とし穴だ！ HP-${lost}`);
      if (R.chance(0.3)) E.cond(s, -1, res);
    } else if (r.id === 'secret') {
      res.lines.push('誰も知らない秘境を見つけた！');
      E.foundGear(s, E.genGear(s, { minRarity: 2 }), res, meta);
    } else {
      res.lines.push('静かな森を歩いた。何もなかった。');
      if (R.chance(0.3)) E.giveConsumable(s, 'herb', res);
    }
    const L = E.L(s.char.id);
    if (L.afterAdventure) L.afterAdventure(s, res, meta);
    return res;
  };

  /* ---------- 行動：仕事 ---------- */
  E.work = function (s, meta) {
    const res = E.res('仕事', 'work');
    E.hurtRate(s, GD.WORK.hpCostRate);
    const r = R.weighted(GD.WORK.table);
    res.outcome = r.id; res.outcomeLabel = r.label;
    const L = E.L(s.char.id);
    const cm = L.workMult || 1;
    const g = Math.round(R.int(GD.WORK.min, GD.WORK.max) * r.mult * cm);
    E.addGold(s, g, meta);
    res.goldGain = g;
    if (r.id === 'jackpot') res.lines.push(`大口の依頼が舞い込んだ！ ${g}G獲得！`);
    else if (r.id === 'normal') res.lines.push(`しっかり働いた。${g}G獲得`);
    else res.lines.push('仕事をクビになった… 0G');
    if (cm !== 1 && g > 0) res.lines.push(cm > 1 ? '（豊作ボーナス！）' : '（つまみ食いで報酬が減った）');
    return res;
  };

  /* ---------- 行動：休息 ---------- */
  E.rest = function (s, meta) {
    const res = E.res('休息', 'rest');
    const L = E.L(s.char.id);
    const h = E.healRate(s, GD.REST.healRate * (L.restMult || 1));
    res.lines.push(`ぐっすり眠った。HP+${h}`);
    res.outcome = 'success';
    if (s.char.sick) { s.char.sick = false; res.lines.push('病気が治った！'); }
    if (R.chance(GD.REST.condUpChance)) E.cond(s, +1, res);
    if (s.char.id === 'devil') { s.char.loyalty = clamp(s.char.loyalty + 5, 0, 100); res.lines.push('悪魔は少し機嫌がよさそうだ（忠誠度+5）'); }
    if (!s.demonRevealed && R.chance(GD.REST.dreamChance)) { res.lines.push('不思議な夢を見た…'); E.revealDemon(s, res); }
    return res;
  };

  /* ---------- 行動：仲間探し ---------- */
  const TIPS = {
    weak: '魔王はとても弱いらしい。だが追い詰めると暴れるそうだ',
    glutton: '魔王はとにかく打たれ強い。長期戦の備えを',
    undying: '魔王は聖なる力に弱いという噂だ',
    fate: '魔王は運命をねじ曲げる。幸運の加護があれば…',
    true: '本物の魔王が目覚めたらしい。全てを鍛えろ'
  };
  E.recruit = function (s, meta) {
    const res = E.res('仲間探し', 'recruit');
    let r = R.weighted(GD.RECRUIT.table);
    if (r.id === 'ally' && s.allies.length >= GD.RECRUIT.maxAllies) r = GD.RECRUIT.table[1];
    res.outcome = r.id; res.outcomeLabel = r.label;
    if (r.id === 'ally') {
      E.addAlly(s, res);
    } else if (r.id === 'info') {
      if (!s.demonRevealed && R.chance(0.6)) { res.lines.push('酒場で魔王軍の脱走兵に会った。'); E.revealDemon(s, res); }
      else { res.lines.push('噂：' + TIPS[s.demonId]); const g = R.int(10, 30); E.addGold(s, g, meta); res.lines.push(`情報料のお釣りで${g}G`); }
    } else if (r.id === 'trade') {
      res.lines.push('旅の行商人と物々交換をした');
      E.giveConsumable(s, E.randomConsumable(), res);
    } else {
      res.lines.push('誰も見つからなかった…');
      if (R.chance(0.25)) { E.cond(s, -1, res); }
    }
    return res;
  };

  /* ---------- 行動：特殊行動 ---------- */
  E.special = function (s, meta) {
    const d = E.charDef(s.char.id), L = E.L(s.char.id);
    const res = E.res(d.special.name, 'special');
    s.specialUsed = true;
    if (L.special) L.special(s, res, meta);
    return res;
  };

  /* ---------- 行動の実行と日の進行 ---------- */
  E.doAction = function (s, id, arg, meta) {
    let res;
    if (id === 'train') res = E.train(s, arg, meta);
    else if (id === 'adventure') res = E.adventure(s, meta);
    else if (id === 'work') res = E.work(s, meta);
    else if (id === 'rest') res = E.rest(s, meta);
    else if (id === 'recruit') res = E.recruit(s, meta);
    else if (id === 'special') res = E.special(s, meta);
    s.actionsLeft--;
    E.fixHp(s);
    s.log.unshift(`DAY${s.day} ${res.title}：${res.outcomeLabel || (res.outcome ? (GD.OUTCOME[res.outcome] || {}).label || '' : '')}`);
    s.log = s.log.slice(0, 40);
    return res;
  };

  // 1日の終わり → 翌朝の処理。戻り値：朝の出来事の行
  E.endDay = function (s, meta) {
    s.day++;
    s.actionsLeft = 3;
    s.specialUsed = false;
    const lines = [];
    if (s.day > 10) { s.phase = 'eve'; return lines; }
    // 畑の収穫
    const ready = s.farm.filter(f => f <= s.day);
    if (ready.length) {
      s.farm = s.farm.filter(f => f > s.day);
      for (let i = 0; i < ready.length; i++) {
        const g = R.int(60, 120); E.addGold(s, g, meta);
        lines.push(`畑が実った！ 作物を売って${g}G`);
        if (R.chance(0.5)) { E.giveConsumable(s, 'herb2', { lines }); }
      }
    }
    const L = E.L(s.char.id);
    if (L.onMorning) L.onMorning(s, lines, meta);
    // 夜の間に少し回復
    const h = E.healRate(s, 0.1); if (h > 0) lines.push(`一晩でHPが${h}回復した`);
    s.phase = (s.day === GD.MIDBOSS.day + 1 && !s.midDone) ? 'midboss' : 'morning';
    return lines;
  };

  /* ---------- 朝のイベント抽選 ---------- */
  E.rollEvent = function (s, meta) {
    const list = E.events.filter(ev => {
      if (ev.char && ev.char !== s.char.id) return false;
      if (ev.once && s.seenEvents[ev.id]) return false;
      if (ev.minDay && s.day < ev.minDay) return false;
      if (ev.when && !ev.when(s, meta)) return false;
      return true;
    }).map(ev => ({ ev, w: typeof ev.w === 'function' ? ev.w(s) : ev.w }));
    const pick = R.weighted(list).ev;
    s.seenEvents[pick.id] = (s.seenEvents[pick.id] || 0) + 1;
    s.eventId = pick.id;
    if (pick.prepare) pick.prepare(s, meta);
    return pick;
  };
  E.eventDef = (id) => E.events.find(e => e.id === id);
  E.runChoice = function (s, idx, meta) {
    const ev = E.eventDef(s.eventId);
    const ch = ev.choices(s)[idx];
    if (!ch || ch.disabled) return null;
    const res = E.res(ev.title, 'event');
    res.choice = ch.label;
    ch.run(s, res, meta);
    delete s.offer;
    E.fixHp(s);
    s.eventId = null;
    s.phase = 'day';
    return res;
  };

  /* =========================================================
   * 魔王戦
   * ========================================================= */
  // 戦う相手の定義（魔王 or 中ボス）
  E.enemyOf = (s) => (s.battle && s.battle.kind === 'mid') ? GD.MIDBOSS : E.demonDef(s.demonId);
  E.INTENT = {
    attack: { label: '様子をうかがっている', cls: '' },
    charge: { label: '力をためている！ 次は渾身の一撃', cls: 'warn' },
    devour: { label: '大口を開けている…（捕食の構え）', cls: 'warn' },
    wave:   { label: '終焉の力が集まっていく！', cls: 'warn' },
    stagger:{ label: '体勢を崩している！ 攻撃のチャンス', cls: 'good' }
  };

  function makeBattle(s, kind, enemy, hpMult, fullHeal) {
    const e = E.eff(s);
    const bard = s.allies.includes('bard') ? 1.1 : 1;
    const dMax = Math.round(enemy.hp * hpMult);
    const startHp = fullHeal ? e.maxHp : Math.max(s.char.hp, Math.round(e.maxHp * 0.6));
    s.battle = {
      kind, eid: enemy.id, turn: 1, over: null,
      d: { hp: dMax, max: dMax, atk: enemy.atk, def: enemy.def, spd: enemy.spd, revived: false, atkDown: 0, phase2: false, acts: 0, intent: 'attack', lastCharge: false },
      p: {
        hp: startHp, max: e.maxHp,
        atk: Math.round(e.atk * bard), def: Math.round(e.def * bard), spd: Math.round(e.spd * bard),
        buff: 0, guard: false, cd: 0, unbreak: false, puppy: s.allies.includes('puppy'), shield: false
      },
      minHpRate: 1
    };
    return bard > 1;
  }

  E.startBattle = function (s, meta) {
    const d = E.demonDef(s.demonId);
    const lines = [];
    s.demonRevealed = true;
    const md = meta.demons[d.id] || (meta.demons[d.id] = { met: 0, wins: 0 });
    md.met++;
    const L = E.L(s.char.id);
    if (L.onEve) L.onEve(s, lines, meta);
    if (makeBattle(s, 'boss', d, s.demonHpMult, true)) lines.push('吟遊詩人の勇壮な歌！ 全能力が10%上がった');
    if (s.demonHpMult < 1) lines.push(`これまでの攻撃で、魔王の最大HPが${Math.round((1 - s.demonHpMult) * 100)}%減っている！`);
    s.phase = 'battle';
    return lines;
  };

  // DAY5の夜：中ボス戦
  E.startMidBattle = function (s) {
    const lines = [];
    if (makeBattle(s, 'mid', GD.MIDBOSS, 1, false)) lines.push('吟遊詩人の勇壮な歌！ 全能力が10%上がった');
    s.phase = 'battle';
    return lines;
  };
  // 中ボス戦の決着。勝てば魔王の正体と対策装備、負けても冒険は続く
  E.finishMid = function (s, meta) {
    const b = s.battle, win = b.over === 'win';
    const res = E.res(win ? '四天王撃破！' : '撤退…', 'event');
    s.char.hp = Math.max(1, b.p.hp);
    E.fixHp(s);
    if (win) {
      res.outcome = 'great';
      E.title(meta, 'mid_win');
      s.demonHpMult = Math.max(0.6, s.demonHpMult * 0.9);
      res.lines.push('四天王を倒した！ 魔王軍の戦力が削られた（魔王の最大HP-10%）');
      if (!s.demonRevealed) { res.lines.push('四天王は息絶える前に主の名を漏らした…'); E.revealDemon(s, res); }
      const c = GD.MIDBOSS.counter[s.demonId];
      res.lines.push(`魔王への対策になる装備を奪い取った！`);
      E.foundGear(s, E.genGear(s, { slot: c.slot, minRarity: 2, trait: c.trait }), res, meta);
      E.addGold(s, 100, meta); res.lines.push('100Gを手に入れた');
    } else {
      res.outcome = 'disaster';
      const lost = Math.floor(s.gold * 0.3); s.gold -= lost;
      E.cond(s, -2, res);
      res.lines.push(`命からがら逃げ延びた… ${lost}Gを落としてしまった`);
      res.lines.push('魔王軍の勢いが増している。残り5日で巻き返そう');
    }
    s.battle = null;
    s.midDone = true;
    s.phase = 'morning';
    return res;
  };

  // 敵の次の行動を決める（画面で予告する）
  function nextIntent(s, b) {
    const n = b.d.acts;
    if (b.eid === 'glutton' && n % 4 === 3) return 'devour';
    if (b.eid === 'true' && n % 3 === 2) return 'wave';
    const p = b.d.phase2 ? 0.32 : 0.22;
    if (!b.d.lastCharge && R.chance(p)) return 'charge';
    return 'attack';
  }

  function hit(atk, def, critP, opts = {}) {
    const crit = R.chance(critP) && !opts.noCrit;
    let v = crit ? atk * 1.8 * R.range(0.9, 1.1) - def * 0.25 : atk * R.range(0.85, 1.15) - def * 0.5;
    if (opts.pierce) v = atk * R.range(0.9, 1.1) * (crit ? 1.8 : 1);
    return { v: Math.max(1, Math.round(v)), crit };
  }

  // プレイヤーの行動（cmd: attack/skill/item/guard）→ ログ（演出用イベント配列）
  E.battleTurn = function (s, cmd, itemUid, meta) {
    const b = s.battle; if (!b || b.over) return [];
    const ev = [];
    const say = (msg, cls) => ev.push({ t: 'text', msg, cls });
    const c = s.char, d = E.enemyOf(s), cdef = E.charDef(c.id);
    const tr = E.traits(s);
    const perks = new Set(c.perks);
    const fateBlock = tr.has('lucky') || s.allies.includes('seer');
    const condAtk = GD.COND[c.cond].atk;

    const pAtk = () => {
      let a = b.p.atk * condAtk;
      if (b.p.buff > 0) a *= 1.3;
      if (perks.has('aura')) a *= 1.12;
      if (c.id === 'hero' && b.p.hp <= b.p.max * 0.3) a *= 2;
      if (c.id === 'exking') a *= 1.3;
      return a;
    };
    const critP = () => clamp(0.05 + b.p.spd / 400 + (tr.has('crit') ? 0.1 : 0) + (perks.has('critup') ? 0.1 : 0), 0, 0.45);
    const dmgDemon = (v, crit, label) => {
      b.d.hp = Math.max(0, b.d.hp - v);
      ev.push({ t: 'dmg', who: 'd', v, crit, label });
      if (tr.has('drain')) { const h = Math.max(1, Math.round(v * 0.1)); b.p.hp = Math.min(b.p.max, b.p.hp + h); ev.push({ t: 'heal', who: 'p', v: h }); }
    };
    const demonEvade = () => R.chance(clamp((b.d.spd - b.p.spd) / 200, 0, 0.2));

    const playerAct = (mode) => {
      // 運命改変
      if (b.eid === 'fate' && !fateBlock && R.chance(0.15)) { say('運命がねじ曲げられた！ 攻撃は空を切った', 'bad'); return; }
      if (b.eid === 'true' && !fateBlock && R.chance(0.06)) { say('真・魔王が因果を歪めた！ 攻撃が消えた', 'bad'); return; }
      // 悪魔の命令無視
      if (c.id === 'devil' && mode !== 'guard' && mode !== 'item') {
        const p = Math.max(0.05, 0.3 - c.loyalty / 250);
        if (R.chance(p)) {
          if (R.chance(0.5)) { say('悪魔は命令を無視して暴れだした！', 'warn'); const h = hit(pAtk() * 2, b.d.def, critP()); dmgDemon(h.v, h.crit); }
          else say('悪魔は命令を無視してあくびをした…', 'bad');
          return;
        }
      }
      // 猿の気まぐれ
      if (c.id === 'monkey' && mode === 'attack' && R.chance(0.12)) {
        if (R.chance(0.5)) { say('猿はバナナを全力で投げつけた！', 'warn'); const h = hit(pAtk() * 3, b.d.def, 1); dmgDemon(h.v, true); }
        else say('猿は毛づくろいを始めた…', 'bad');
        return;
      }
      if (mode === 'attack') {
        if (demonEvade()) { say(`${d.name}は攻撃をかわした！`, 'bad'); return; }
        let h = hit(pAtk(), b.d.def, critP());
        if (h.crit && b.eid === 'fate' && !fateBlock && R.chance(0.25)) { h = hit(pAtk(), b.d.def, 0); say('会心の一撃が運命に打ち消された…', 'bad'); }
        say(h.crit ? '会心の一撃！' : `${cdef.name}の攻撃！`, h.crit ? 'good' : '');
        dmgDemon(h.v, h.crit);
      } else if (mode === 'skill') {
        b.p.cd = cdef.battleSkill.cd;
        say(`${cdef.battleSkill.name}！`, 'skill');
        ev.push({ t: 'fx', fx: 'skill' });
        E.L(c.id).battleSkill(s, b, { hit, pAtk, critP, dmgDemon, say, ev });
      }
    };

    const demonAct = () => {
      if (b.d.hp <= 0) return;
      const intent = b.d.intent;
      b.d.acts++;
      b.d.lastCharge = intent === 'charge';
      b.d.intent = nextIntent(s, b);
      if (intent === 'stagger') { say(`${d.name}は体勢を立て直している…`, 'good'); return; }
      let a = b.d.atk * (b.d.phase2 ? 1.2 : 1);
      if (b.d.atkDown > 0) { a *= 0.7; b.d.atkDown--; }
      let label = `${d.name}の攻撃！`, heavy = false;
      if (b.eid === 'weak' && b.d.hp <= b.d.max * 0.3) { a *= 2; label = '最後の悪あがき！ 魔王が暴れ狂う！'; }
      if (intent === 'devour') {
        const h = Math.round(b.d.max * 0.1); b.d.hp = Math.min(b.d.max, b.d.hp + h);
        say('暴食の魔王の「捕食」！ 魔王のHPが回復した', 'bad'); ev.push({ t: 'heal', who: 'd', v: h });
        if (b.p.buff > 0) { b.p.buff = 0; say('力の水の効果も食べられた！', 'bad'); }
        return;
      }
      if (intent === 'wave') { a *= 2; heavy = true; label = '終焉の波動！！'; ev.push({ t: 'fx', fx: 'wave' }); }
      if (intent === 'charge') { a *= 2.3; heavy = true; label = `${d.name}の渾身の一撃！！`; }
      // 回避（大技はかわせない）
      const ev2 = clamp((b.p.spd - b.d.spd) / 200, 0, 0.25) + (perks.has('evade') ? 0.08 : 0);
      if (!heavy && R.chance(ev2)) { say(label, 'bad'); say('ひらりとかわした！', 'good'); return; }
      let { v } = hit(a, b.p.def, heavy ? 0 : 0.05);
      if (perks.has('iron')) v = Math.round(v * 0.85);
      if (b.p.guard) {
        if (heavy) { v = Math.round(v * 0.2); b.d.intent = 'stagger'; }
        else v = Math.round(v * 0.4);
      }
      if (b.p.shield) { v = Math.round(v * 0.5); b.p.shield = false; }
      v = Math.max(1, v);
      say(label, 'bad');
      if (heavy && b.p.guard) say('しっかり受け止めた！ 相手は体勢を崩した', 'good');
      if (b.p.hp - v <= 0) {
        if (b.p.puppy) { b.p.puppy = false; say('子犬が身をていしてかばった！', 'good'); return; }
        if (c.id === 'knight' && !b.p.unbreak) { b.p.unbreak = true; b.p.hp = 1; ev.push({ t: 'dmg', who: 'p', v }); say('見習い騎士は「不屈」で踏みとどまった！', 'good'); return; }
      }
      b.p.hp = Math.max(0, b.p.hp - v);
      ev.push({ t: 'dmg', who: 'p', v, heavy });
    };
    // 第2形態（HP50%を切ると一度だけ）
    const checkPhase = () => {
      if (b.d.phase2 || b.d.hp <= 0 || b.d.hp > b.d.max * 0.5) return;
      b.d.phase2 = true;
      b.d.spd = Math.round(b.d.spd * 1.15);
      ev.push({ t: 'fx', fx: 'phase' });
      say(d.phase2 || `${d.name}が本気を出した！`, 'bad');
      say('攻撃力と素早さが上がった！', 'bad');
    };

    // --- アイテム（行動を消費） ---
    let mode = cmd;
    if (cmd === 'item') {
      const idx = s.bag.findIndex(x => x.uid === itemUid);
      if (idx < 0) return [];
      const it = s.bag.splice(idx, 1)[0];
      const cd = GD.CONSUMABLES[it.id];
      if (cd.heal) { const h = Math.round(b.p.max * cd.heal); const real = Math.min(h, b.p.max - b.p.hp); b.p.hp += real; say(`${cd.name}を使った！`, 'good'); ev.push({ t: 'heal', who: 'p', v: real }); }
      else if (cd.buff) { b.p.buff = 3; say(`${cd.name}を飲んだ！ 力がみなぎる`, 'good'); }
      else if (cd.grow) { b.p.max += 20; b.p.hp += 20; say(`${cd.name}を食べた！ 最大HP+20`, 'good'); }
    }
    if (cmd === 'skill' && b.p.cd > 0) mode = 'attack';
    b.p.guard = cmd === 'guard';
    if (b.p.guard) say('身構えた！', '');

    const pFirst = tr.has('first') || b.p.spd >= b.d.spd;
    const doubleAct = b.p.spd >= b.d.spd * 2;
    const playerPhase = () => {
      if (mode === 'attack' || mode === 'skill') playerAct(mode);
      if (doubleAct && b.d.hp > 0 && mode !== 'guard') { say('素早さで圧倒！ もう一度攻撃！', 'good'); playerAct('attack'); }
      // 協力者
      if (s.allies.includes('archer') && b.d.hp > 0) { const h = hit(pAtk() * 0.3, b.d.def * 0.3, 0.1); say('弓使いの少女の援護射撃！', ''); dmgDemon(h.v, h.crit); }
    };
    if (pFirst) { playerPhase(); checkDemonDown(); if (!b.over) { checkPhase(); demonAct(); } }
    else { demonAct(); if (b.p.hp > 0) { playerPhase(); checkDemonDown(); if (!b.over) checkPhase(); } }

    function checkDemonDown() {
      if (b.d.hp > 0) return;
      if (b.eid === 'undying' && !b.d.revived) {
        b.d.revived = true;
        if (!tr.has('holy') && R.chance(0.5)) {
          b.d.hp = Math.round(b.d.max * 0.5); say('不死身の魔王が蘇った！！', 'bad'); ev.push({ t: 'fx', fx: 'revive' }); ev.push({ t: 'heal', who: 'd', v: b.d.hp }); return;
        } else if (tr.has('holy')) say('聖なる力が再生を封じた！', 'good');
      }
      b.over = 'win';
    }

    if (!b.over && b.d.hp > 0) {
      // ターン終了処理
      if (b.eid === 'undying' && !tr.has('holy')) { const h = Math.round(b.d.max * 0.04); b.d.hp = Math.min(b.d.max, b.d.hp + h); ev.push({ t: 'heal', who: 'd', v: h, quiet: true }); }
      if (b.eid === 'true') { const h = Math.round(b.d.max * 0.02); b.d.hp = Math.min(b.d.max, b.d.hp + h); ev.push({ t: 'heal', who: 'd', v: h, quiet: true }); }
      if (b.p.hp > 0) {
        let r = 0;
        if (s.allies.includes('priest')) r += 0.05;
        if (perks.has('regen')) r += 0.03;
        if (r) { const h = Math.min(b.p.max - b.p.hp, Math.round(b.p.max * r)); if (h > 0) { b.p.hp += h; ev.push({ t: 'heal', who: 'p', v: h }); } }
      }
    }
    if (b.p.buff > 0) b.p.buff--;
    if (b.p.cd > 0 && mode !== 'skill') b.p.cd--;
    b.minHpRate = Math.min(b.minHpRate, b.p.hp / b.p.max);
    if (!b.over && b.p.hp <= 0) b.over = 'lose';
    if (!b.over && b.d.hp <= 0) b.over = 'win';
    if (!b.over) {
      b.turn++;
      if (b.turn > GD.BATTLE.maxTurns) { b.over = 'lose'; say('魔王が完全体に覚醒した… もう手が付けられない！', 'bad'); }
    }
    if (b.over) ev.push({ t: 'over', result: b.over });
    return ev;
  };

  /* ---------- 決着・記録 ---------- */
  E.title = function (meta, id) {
    if (meta.titles[id]) return false;
    meta.titles[id] = Date.now();
    (meta._newTitles = meta._newTitles || []).push(id);
    return true;
  };
  E.finish = function (s, meta) {
    const b = s.battle, win = b.over === 'win';
    const c = s.char, d = E.demonDef(s.demonId);
    let ending = 'lose';
    if (win) {
      meta.clears++;
      meta.chars[c.id].wins++;
      meta.demons[d.id].wins++;
      if (meta.bestTurns == null || b.turn < meta.bestTurns) meta.bestTurns = b.turn;
      E.title(meta, 'first_clear');
      if (c.id === 'slime') { E.title(meta, 'slime_win'); meta.unlocked.chick = true; }
      if (c.id === 'monkey') E.title(meta, 'monkey_win');
      if (c.id === 'farmer') E.title(meta, 'farmer_win');
      if (d.id === 'true') { E.title(meta, 'true_win'); meta.unlocked.exking = true; }
      if (d.id === 'weak') E.title(meta, 'weak_win');
      if (s.stats.disaster >= 5) E.title(meta, 'disaster5');
      if (b.p.hp <= b.p.max * 0.1) E.title(meta, 'comeback');
      if (b.turn <= 5) E.title(meta, 'speed');
      if (meta.clears >= 10) E.title(meta, 'clear10');
      ending = 'normal';
      if (d.id === 'true') ending = 'truewin';
      else if (['slime', 'monkey', 'farmer', 'dragon', 'chick', 'exking'].includes(c.id)) ending = c.id;
      else if (c.id === 'devil' && c.loyalty < 40) ending = 'devil';
      else if (b.p.hp <= b.p.max * 0.1) ending = 'comeback';
    } else {
      E.title(meta, 'first_lose');
    }
    meta.endings[ending] = true;
    meta.history.unshift({ c: c.id, d: d.id, win, turns: b.turn, at: Date.now() });
    meta.history = meta.history.slice(0, 12);
    s.phase = 'end';
    s.ending = ending;
    return { win, ending };
  };

  /* ---------- セーブ（localStorage） ---------- */
  const KEY_META = 'tokaigo_meta_v1', KEY_RUN = 'tokaigo_run_v1';
  E.store = {
    get(k) { try { const v = root.localStorage && root.localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    set(k, v) { try { root.localStorage && root.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 保存不可でも続行 */ } },
    del(k) { try { root.localStorage && root.localStorage.removeItem(k); } catch (e) { } }
  };
  E.loadMeta = () => Object.assign(E.newMeta(), E.store.get(KEY_META) || {});
  E.saveMeta = (m) => { const c = Object.assign({}, m); delete c._newTitles; E.store.set(KEY_META, c); };
  E.loadRun = () => E.store.get(KEY_RUN);
  E.saveRun = (s) => E.store.set(KEY_RUN, s);
  E.clearRun = () => E.store.del(KEY_RUN);

  root.E = E;
})(typeof window !== 'undefined' ? window : globalThis);
