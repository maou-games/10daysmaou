/* =========================================================
 * コンテンツロジック：キャラクター固有の行動とランダムイベント
 * 新キャラ → E.logic[id] を追加 / 新イベント → E.events に push
 * ========================================================= */
(function (root) {
  'use strict';
  const GD = root.GD, E = root.E, R = E.R;
  const STATS = ['atk', 'def', 'spd'];

  /* ---------- キャラクター固有 ---------- */
  E.logic.slime = {
    beforeTrain(s, stat, res) {
      if (R.chance(0.1)) { res.lines.push('野良スライムを吸収した！'); E.gain(s, 'hp', 12, res); }
      return null;
    },
    onMiracle(s, res) {
      if (s.char.evolved) return false;
      s.char.evolved = true;
      for (const k of ['atk', 'def', 'spd', 'maxHp']) s.char[k] = Math.round(s.char[k] * 1.3);
      E.healRate(s, 1);
      res.lines.push('スライムが光に包まれ…「進化」した！ 全能力1.3倍！');
      res.evolve = true;
      return true;
    },
    special(s, res) {
      const two = STATS.concat('hp').sort(() => Math.random() - 0.5).slice(0, 2);
      res.lines.push('ぷるん！ 2匹に分かれて修行した');
      res.outcome = 'success';
      for (const st of two) E.gain(s, st, Math.ceil(GD.TRAIN.gain[st].success * 0.6), res);
    },
    battleSkill(s, b, k) { const h = k.hit((k.pAtk() + b.p.def) * 1.2, b.d.def, k.critP()); k.dmgDemon(h.v, h.crit); }
  };

  E.logic.monkey = {
    beforeTrain(s, stat, res) {
      if (!R.chance(0.15)) return null;
      res.outcome = 'escape'; res.outcomeLabel = '逃亡';
      res.lines.push('猿は修行の途中で逃げ出した！');
      if (R.chance(0.2)) { res.lines.push('…と思ったら、バナナを抱えて戻ってきた'); E.giveConsumable(s, 'herb', res); }
      return res;
    },
    special(s, res) {
      res.outcome = 'success';
      res.lines.push('スルスルと木のてっぺんへ！');
      E.gain(s, 'spd', 6, res);
      if (R.chance(0.3)) E.giveConsumable(s, E.randomConsumable(), res);
      else if (R.chance(0.15)) E.foundGear(s, E.genGear(s, { slot: 'acc' }), res);
    },
    battleSkill(s, b, k) {
      const n = R.int(2, 5);
      k.say(`${n}回ひっかいた！`, 'good');
      for (let i = 0; i < n; i++) { const h = k.hit(k.pAtk() * 0.6, b.d.def * 0.5, k.critP()); k.dmgDemon(h.v, h.crit); }
    }
  };

  E.logic.farmer = {
    workMult: 1.8, restMult: 1.3,
    beforeTrain(s, stat, res) {
      if (!R.chance(0.15)) return null;
      res.outcome = 'farm'; res.outcomeLabel = '畑づくり';
      res.lines.push('おじさんは修行そっちのけで畑を耕しはじめた…');
      res.lines.push(`DAY${s.day + 2}に収穫できそうだ`);
      s.farm.push(s.day + 2);
      return res;
    },
    special(s, res, meta) {
      res.outcome = 'success';
      const g = R.int(40, 70); E.addGold(s, g, meta);
      res.lines.push(`野菜を売って${g}G。野良仕事で体も鍛えられた`);
      E.gain(s, R.pick(['atk', 'def']), 1, res);
      if (R.chance(0.7)) E.giveConsumable(s, 'herb', res);
    },
    battleSkill(s, b, k) {
      const h = k.hit(k.pAtk() * 2, 0, k.critP(), { pierce: true }); k.dmgDemon(h.v, h.crit);
      const hv = Math.min(b.p.max - b.p.hp, Math.round(b.p.max * 0.2)); b.p.hp += hv; k.ev.push({ t: 'heal', who: 'p', v: hv });
    }
  };

  E.logic.mage = {
    special(s, res) {
      if (R.chance(0.5)) { res.outcome = 'great'; res.lines.push('禁断の魔導書を解読した！'); E.gain(s, 'atk', 8, res); }
      else { res.outcome = 'disaster'; const l = E.hurtRate(s, 0.3); res.lines.push(`ドカーン！ 研究室が爆発した。HP-${l}`); }
    },
    battleSkill(s, b, k) {
      if (R.chance(0.7)) { k.say('天地を揺るがす大魔法が炸裂！', 'good'); const h = k.hit(k.pAtk() * 3, b.d.def, k.critP()); k.dmgDemon(h.v, h.crit); }
      else { const v = Math.round(b.p.max * 0.1); b.p.hp = Math.max(1, b.p.hp - v); k.say('…呪文を噛んだ。魔法が暴発した！', 'bad'); k.ev.push({ t: 'dmg', who: 'p', v }); }
    }
  };

  E.logic.knight = {
    special(s, res) {
      res.outcome = 'success';
      res.lines.push('黙々と素振りを千回こなした');
      E.gain(s, 'atk', 2, res); E.gain(s, 'def', 2, res);
    },
    battleSkill(s, b, k) { const h = k.hit(k.pAtk() * 1.3, b.d.def, k.critP()); k.dmgDemon(h.v, h.crit); b.p.shield = true; k.say('盾を構えた（次の被ダメージ半減）', ''); }
  };

  E.logic.hero = {
    special(s, res, meta) {
      if (!s.heroSword && R.chance(0.15)) {
        s.heroSword = true; res.outcome = 'miracle';
        res.lines.push('祈りが天に届いた！ 光の中から剣が降りてくる…');
        E.foundGear(s, E.genGear(s, { slot: 'weapon', minRarity: 3, trait: 'holy', name: '聖剣ルミナス' }), res, meta);
      } else { res.outcome = 'success'; res.lines.push('静かに祈りを捧げた。心が澄んでいく'); E.cond(s, +1, res); E.healRate(s, 0.1); }
    },
    battleSkill(s, b, k) { const h = k.hit(k.pAtk() * 2.2, b.d.def, k.critP()); k.dmgDemon(h.v, h.crit); }
  };

  E.logic.devil = {
    afterTrain(s, stat, o, res) {
      if (!R.chance(0.1)) return;
      s.demonHpMult = Math.max(0.6, s.demonHpMult * 0.95);
      const l = E.hurtRate(s, 0.2);
      s.char.loyalty = Math.max(0, s.char.loyalty - 3);
      res.lines.push(`悪魔は修行に飽きて、勝手に魔王軍の砦を焼き払ってきた！（魔王の最大HP-5%、HP-${l}）`);
    },
    special(s, res) {
      if (s.gold >= 100) {
        s.gold -= 100; res.outcome = 'great';
        res.lines.push('100Gを差し出した。「よかろう、少しだけ本気を出してやる」');
        for (const st of STATS) E.gain(s, st, 3, res);
        s.char.loyalty = Math.min(100, s.char.loyalty + 10);
        res.lines.push('忠誠度+10');
      } else {
        res.outcome = 'fail';
        res.lines.push('「金のない人間に用はない」（100G必要）');
        s.char.loyalty = Math.max(0, s.char.loyalty - 5);
      }
    },
    battleSkill(s, b, k) { const h = k.hit(k.pAtk() * 2.5, b.d.def, k.critP()); k.dmgDemon(h.v, h.crit); }
  };

  E.logic.dragon = {
    workMult: 0.6,
    onMorning(s, lines) {
      if (s.gold >= 20) { s.gold -= 20; lines.push('ドラゴンの朝ごはん代 -20G'); }
      else { E.cond(s, -1); lines.push('ごはんが足りず、ドラゴンは不機嫌だ（調子ダウン）'); }
    },
    special(s, res, meta) { res.outcome = 'great'; const g = R.int(80, 200); E.addGold(s, g, meta); res.lines.push(`巣から財宝を持ってきた！ ${g}G`); },
    battleSkill(s, b, k) { const h = k.hit(k.pAtk() * 2.5, 0, k.critP(), { pierce: true }); k.dmgDemon(h.v, h.crit); }
  };

  E.logic.chick = {
    onEve(s, lines) {
      if (R.chance(0.5)) {
        for (const k of ['atk', 'def', 'spd', 'maxHp']) s.char[k] = Math.round(s.char[k] * 1.6);
        E.healRate(s, 1);
        lines.push('ひよこが炎に包まれた！ 鳳凰に覚醒！ 全能力1.6倍！');
      } else lines.push('ひよこはすやすや眠っている。ぴよ。');
    },
    special(s, res) { res.outcome = 'success'; res.lines.push('ぴよぴよ！'); for (const st of STATS) E.gain(s, st, 1, res); E.gain(s, 'hp', 4, res); },
    battleSkill(s, b, k) {
      const h = k.hit(k.pAtk() * 2, b.d.def, k.critP()); k.dmgDemon(h.v, h.crit);
      const hv = Math.min(b.p.max - b.p.hp, Math.round(b.p.max * 0.2)); b.p.hp += hv; k.ev.push({ t: 'heal', who: 'p', v: hv });
    }
  };

  E.logic.exking = {
    special(s, res, meta) {
      res.outcome = 'success';
      if (!E.addAlly(s, res)) { E.addGold(s, 100, meta); res.lines.push('部下たちが貢ぎ物を置いていった。100G'); }
    },
    battleSkill(s, b, k) { const h = k.hit(k.pAtk() * 2, b.d.def, k.critP()); k.dmgDemon(h.v, h.crit); b.d.atkDown = 2; k.say('魔王はかつての主の威光にひるんだ！', 'good'); }
  };

  /* ---------- ランダムイベント ----------
   * w: 重み / once: 1回きり / char: 専用キャラ / minDay: 発生開始日
   * prepare(s): 選択前の準備 / choices(s): 選択肢（disabled で選べない）
   */
  const ev = (o) => E.events.push(o);
  const fight = (s, base) => E.fightCheck(s, base + s.day * 9);

  ev({
    id: 'merchant', w: 12, title: '謎の商人が現れた',
    prepare(s) {
      const g = E.genGear(s, { minRarity: 1, luck: 1 });
      s.offer = { g, price: Math.round(GD.ITEM_RARITY[g.rarity].price * 1.4) };
    },
    text: (s) => `「ひっひっひ…いい品があるよ」\n【${GD.ITEM_RARITY[s.offer.g.rarity].label}】${s.offer.g.name} — ${s.offer.price}G`,
    choices: (s) => [
      { label: `買う（${s.offer.price}G）`, disabled: s.gold < s.offer.price, run(s, res, m) { s.gold -= s.offer.price; E.foundGear(s, s.offer.g, res, m); } },
      { label: '値切る', hint: '半額 or 決裂', run(s, res, m) {
        const p = Math.round(s.offer.price / 2);
        if (R.chance(0.5) && s.gold >= p) { s.gold -= p; res.lines.push(`「ちっ…持ってけ！」 ${p}Gで買えた！`); E.foundGear(s, s.offer.g, res, m); }
        else res.lines.push('「冷やかしなら帰りな！」 商人は消えてしまった');
      } },
      { label: '立ち去る', run(s, res) { res.lines.push('怪しい商人には関わらないことにした'); } }
    ]
  });

  ev({
    id: 'king', w: 8, once: true, title: '王様からの使者',
    text: (s) => '「勇敢なる者よ、王より褒美を授ける」' + (s.char.id === 'hero' ? '\n（勇者には特別に倍の褒美！）' : ''),
    choices: (s) => [
      { label: '報奨金をもらう', run(s, res, m) { const g = s.char.id === 'hero' ? 200 : 100; E.addGold(s, g, m); res.lines.push(`${g}Gを受け取った！`); } },
      { label: '装備を所望する', run(s, res, m) { E.foundGear(s, E.genGear(s, { minRarity: s.char.id === 'hero' ? 2 : 1 }), res, m); } }
    ]
  });

  ev({
    id: 'bandit', w: 10, title: '盗賊に襲われた！',
    text: (s) => `「金目のものを置いていきな！」\n（戦った場合の勝率 ${Math.round(fight(s, 15) * 100)}%）`,
    choices: (s) => [
      { label: '戦う', run(s, res, m) {
        if (R.chance(fight(s, 15))) { const g = R.int(40, 80); E.addGold(s, g, m); res.lines.push(`盗賊を返り討ちにした！ ${g}Gを奪い返した`); res.outcome = 'great'; if (R.chance(0.4)) E.foundGear(s, E.genGear(s), res, m); }
        else { const lost = Math.floor(s.gold / 2); s.gold -= lost; const l = E.hurtRate(s, 0.2); res.outcome = 'disaster'; res.lines.push(`負けてしまった… ${lost}Gを奪われ、HP-${l}`); }
      } },
      { label: '金を渡す', hint: '所持金-30%', run(s, res) { const lost = Math.floor(s.gold * 0.3); s.gold -= lost; res.lines.push(`${lost}Gを渡して見逃してもらった`); } },
      { label: '逃げる', hint: '素早さ勝負', run(s, res) {
        const e = E.eff(s), p = e.spd / (e.spd + 12 + s.day * 2);
        if (R.chance(p)) res.lines.push('全速力で逃げ切った！'); else { const l = E.hurtRate(s, 0.15); res.lines.push(`追いつかれた！ HP-${l}`); }
      } }
    ]
  });

  ev({
    id: 'sword', w: 5, once: true, minDay: 3, title: '伝説の武器の台座',
    text: () => '森の奥に、剣が突き刺さった台座がある。\n「選ばれし者のみ、この剣を抜けるだろう」',
    choices: (s) => [
      { label: '引き抜く', hint: '攻撃力が高いほど有利', run(s, res, m) {
        const p = 0.25 + E.eff(s).atk / 400;
        if (R.chance(p)) { res.outcome = 'miracle'; res.lines.push('剣がするりと抜けた！！'); E.foundGear(s, E.genGear(s, { slot: 'weapon', minRarity: R.chance(0.1) ? 4 : 3 }), res, m); }
        else { res.outcome = 'disaster'; const l = E.hurtRate(s, 0.15); res.lines.push(`びくともしない。腰を痛めた… HP-${l}`); E.cond(s, -1, res); }
      } },
      { label: '祈りを捧げる', run(s, res) { res.lines.push('剣に祈りを捧げた。不思議な力が満ちてくる'); E.cond(s, +1, res); E.healRate(s, 0.2); } },
      { label: '立ち去る', run(s, res) { res.lines.push('触らぬ剣に祟りなし'); } }
    ]
  });

  ev({
    id: 'sick', w: 7, when: (s) => !s.char.sick, title: '体調を崩した…',
    text: (s) => `${E.charDef(s.char.id).name}が熱を出してしまった。\nこのままでは修行に響きそうだ`,
    choices: (s) => [
      { label: '薬を買う（40G）', disabled: s.gold < 40, run(s, res) { s.gold -= 40; res.lines.push('薬を飲んですっかり良くなった'); } },
      { label: '安静にする', hint: '今日の行動-1', run(s, res) { s.actionsLeft = Math.max(1, s.actionsLeft - 1); E.healRate(s, 0.3); res.lines.push('一日ゆっくり休んで回復した（行動回数-1）'); } },
      { label: '気合いで治す', hint: '40%で成功', run(s, res) {
        if (R.chance(0.4)) { res.lines.push('気合いで治った！ むしろ絶好調だ'); E.cond(s, +2, res); }
        else { s.char.sick = true; res.lines.push('悪化した… 病気状態になった（休息で治る）'); E.cond(s, -1, res); }
      } }
    ]
  });

  ev({
    id: 'awaken', w: 3, once: true, minDay: 2, title: '突然の覚醒！',
    text: (s) => `${E.charDef(s.char.id).name}の体から、まばゆい光があふれ出した！\n力をどこへ注ぐ？`,
    choices: () => [
      { label: '攻撃に注ぐ', run(s, res) { res.outcome = 'miracle'; E.gain(s, 'atk', 12, res); } },
      { label: '守りに注ぐ', run(s, res) { res.outcome = 'miracle'; E.gain(s, 'def', 12, res); E.gain(s, 'hp', 20, res); } },
      { label: '全身に巡らせる', run(s, res) { res.outcome = 'miracle'; for (const st of STATS) E.gain(s, st, 4, res); E.gain(s, 'hp', 15, res); } }
    ]
  });

  ev({
    id: 'raid', w: 8, minDay: 3, title: '魔王軍の襲撃！',
    text: (s) => `魔王軍の先遣隊が村を襲っている！\n（迎え撃った場合の勝率 ${Math.round(fight(s, 28) * 100)}%）`,
    choices: (s) => [
      { label: '迎え撃つ', run(s, res, m) {
        if (R.chance(fight(s, 28))) {
          res.outcome = 'great';
          s.demonHpMult = Math.max(0.6, s.demonHpMult * 0.9);
          res.lines.push('先遣隊を撃退した！ 魔王軍に打撃を与えた（魔王の最大HP-10%）');
          E.revealDemon(s, res); E.addGold(s, 50, m);
        } else { res.outcome = 'disaster'; const l = E.hurtRate(s, 0.4); res.lines.push(`押し返された… HP-${l}`); E.cond(s, -1, res); }
      } },
      { label: '隠れてやり過ごす', run(s, res) {
        if (R.chance(0.2)) { const l = E.hurtRate(s, 0.2); res.lines.push(`見つかってしまった！ HP-${l}`); } else res.lines.push('息をひそめてやり過ごした');
      } }
    ]
  });

  ev({
    id: 'child', w: 6, once: true, title: '迷子の子供',
    text: () => '道端で子供が泣いている。「おうちがわからないの…」',
    choices: () => [
      { label: '家まで送る', hint: '今日の行動-1', run(s, res, m) {
        s.actionsLeft = Math.max(1, s.actionsLeft - 1);
        if (R.chance(0.6)) { E.addGold(s, 150, m); res.lines.push('子供は貴族の娘だった！ お礼に150G'); }
        else { res.outcome = 'miracle'; res.lines.push('振り返ると、子供は光になって消えた。森の精霊だったのだ'); E.addPerk(s, res); }
      } },
      { label: '道だけ教える', run(s, res) { res.lines.push('子供は手を振って走っていった'); if (R.chance(0.3)) E.giveConsumable(s, 'herb', res); } }
    ]
  });

  ev({
    id: 'spring', w: 4, once: true, title: '女神の泉',
    text: () => '泉から女神が現れた。\n「あなたが落としたのは、この神々しい剣ですか？」',
    choices: () => [
      { label: '正直に「違います」', run(s, res, m) { res.lines.push('「正直者には褒美を」'); E.foundGear(s, E.genGear(s, { minRarity: 2 }), res, m); } },
      { label: '「はい、それです」', hint: '一か八か', run(s, res, m) {
        if (R.chance(0.3)) { res.outcome = 'miracle'; res.lines.push('「…まあ、いいでしょう」 なぜか通った！'); E.foundGear(s, E.genGear(s, { minRarity: 4 }), res, m); }
        else { res.outcome = 'disaster'; res.lines.push('「嘘つきには罰を！」'); E.gain(s, R.pick(STATS), -3, res, false); E.cond(s, -2, res); }
      } }
    ]
  });

  ev({
    id: 'star', w: 5, once: true, title: '流れ星',
    text: () => '夜空を大きな流れ星が横切った。\n今なら、ひとつだけ願いが叶う気がする',
    choices: () => [
      { label: '強さを願う', run(s, res) { E.gain(s, R.pick(STATS), 6, res); } },
      { label: '富を願う', run(s, res, m) { E.addGold(s, 150, m); res.lines.push('翌朝、枕元に150Gが置かれていた'); } },
      { label: '仲間を願う', run(s, res, m) { if (!E.addAlly(s, res)) { E.addGold(s, 80, m); res.lines.push('仲間はもういっぱいだ。代わりに80G拾った'); } } }
    ]
  });

  ev({
    id: 'master', w: 5, once: true, minDay: 2, title: '修行の達人',
    text: () => '白ひげの老人が声をかけてきた。\n「お主、筋がいいのう。ワシの弟子にならんか」',
    choices: () => [
      { label: '弟子入りする', hint: '今日の行動-1', run(s, res) {
        s.actionsLeft = Math.max(1, s.actionsLeft - 1);
        res.outcome = 'great';
        const two = STATS.slice().sort(() => Math.random() - 0.5).slice(0, 2);
        for (const st of two) E.gain(s, st, 6, res);
        res.lines.push('厳しい特訓を乗り越えた！');
      } },
      { label: '断る', run(s, res) { res.lines.push('「そうか…気が変わったらいつでも来い」'); } }
    ]
  });

  ev({
    id: 'peace', w: 15, title: '平和な朝',
    text: () => '今日は何も起きなかった。\n小鳥のさえずりが聞こえる',
    choices: () => [
      { label: '朝の散歩', run(s, res) { res.lines.push('気持ちのいい朝だ'); if (R.chance(0.4)) E.cond(s, +1, res); } },
      { label: '二度寝', run(s, res) { const h = E.healRate(s, 0.15); res.lines.push(`ぬくぬく… HP+${h}`); } }
    ]
  });

  /* --- キャラクター専用イベント --- */
  ev({
    id: 'monkey_troop', char: 'monkey', w: 8, once: true, title: '猿の群れ',
    text: () => '山から猿の群れが降りてきた。\nボス猿がこちらをにらんでいる',
    choices: (s) => [
      { label: 'ボスに挑む', hint: `勝率 ${Math.round(fight(s, 10) * 100)}%`, run(s, res) {
        if (R.chance(fight(s, 10))) { res.outcome = 'great'; res.lines.push('ボスを倒した！ 群れの尊敬を集めた'); E.gain(s, 'spd', 8, res); E.gain(s, 'atk', 4, res); }
        else { res.outcome = 'disaster'; const l = E.hurtRate(s, 0.3); res.lines.push(`ボコボコにされた… HP-${l}`); }
      } },
      { label: '一緒にバナナを食べる', run(s, res) { E.healRate(s, 0.4); res.lines.push('ウキウキ！ みんなでバナナを食べた'); E.cond(s, +1, res); } }
    ]
  });
  ev({
    id: 'farmer_fest', char: 'farmer', w: 8, once: true, title: '村の収穫祭',
    text: () => '村で収穫祭が開かれている。\n「おじさん、今年も出るんだろ？」',
    choices: () => [
      { label: '自慢の野菜を出品', run(s, res, m) { const g = R.int(100, 200); E.addGold(s, g, m); res.lines.push(`優勝！ 賞金${g}G`); } },
      { label: '力自慢大会に出る', run(s, res) { res.outcome = 'great'; res.lines.push('長年の野良仕事で鍛えた腕が火を噴く！'); E.gain(s, 'atk', 6, res); E.gain(s, 'def', 4, res); } }
    ]
  });
  ev({
    id: 'devil_offer', char: 'devil', w: 8, once: true, minDay: 4, title: '魔王からの手紙',
    text: () => '悪魔あてに、魔王から手紙が届いた。\n「我が軍に戻れ。望むものを与えよう」',
    choices: () => [
      { label: '悪魔に任せる', hint: '忠誠度-20', run(s, res) {
        s.char.loyalty = Math.max(0, s.char.loyalty - 20);
        res.lines.push('悪魔は魔王城へ出かけ…魔王の力を一部奪って戻ってきた。「交渉とはこうやるのだ」');
        for (const st of STATS) E.gain(s, st, 5, res);
      } },
      { label: '手紙を破り捨てる', hint: '忠誠度+15', run(s, res) { s.char.loyalty = Math.min(100, s.char.loyalty + 15); res.lines.push('「…ふん。人間にしては、悪くない返事だ」'); } }
    ]
  });
  ev({
    id: 'dragon_home', char: 'dragon', w: 6, once: true, title: '竜の里帰り',
    text: () => 'ドラゴンがそわそわしている。\n故郷の山が恋しいようだ',
    choices: () => [
      { label: '送り出す', hint: '今日の行動-1', run(s, res, m) {
        s.actionsLeft = Math.max(1, s.actionsLeft - 1);
        E.addGold(s, 200, m); res.lines.push('ドラゴンはお土産に200Gを持ち帰った');
        if (R.chance(0.5)) E.foundGear(s, E.genGear(s, { minRarity: 3 }), res, m);
      } },
      { label: '引き止める', run(s, res) { res.lines.push('ドラゴンはしょんぼりしている'); E.cond(s, -1, res); } }
    ]
  });
  ev({
    id: 'slime_king', char: 'slime', w: 8, once: true, minDay: 3, title: 'スライムの王',
    text: () => '巨大な王冠スライムが現れた。\n「小さき同胞よ、試練を受けるか？」',
    choices: () => [
      { label: '試練を受ける', hint: '60%で成功', run(s, res) {
        if (R.chance(0.6)) { res.outcome = 'great'; res.lines.push('試練を乗り越えた！ 王の力を分け与えられた'); for (const st of STATS) E.gain(s, st, 4, res); E.gain(s, 'hp', 15, res); }
        else { res.outcome = 'disaster'; const l = E.hurtRate(s, 0.3); res.lines.push(`王に押しつぶされた… HP-${l}`); }
      } },
      { label: 'あいさつだけする', run(s, res) { res.lines.push('「達者でな」 王は薬草をくれた'); E.giveConsumable(s, 'herb2', res); } }
    ]
  });
  ev({
    id: 'mage_rival', char: 'mage', w: 8, once: true, title: 'ライバル魔法使い',
    text: () => '「久しぶりね、自称・最強さん」\nかつてのライバルが勝負を挑んできた',
    choices: () => [
      { label: '魔法勝負！', hint: '50%', run(s, res) {
        if (R.chance(0.5)) { res.outcome = 'great'; res.lines.push('勝った！ やはり我こそ最強！'); E.gain(s, 'atk', 10, res); }
        else { res.outcome = 'disaster'; const l = E.hurtRate(s, 0.2); res.lines.push(`負けた… プライドが粉々だ。HP-${l}`); E.cond(s, -2, res); }
      } },
      { label: '今日は調子が悪いと言う', run(s, res) { res.lines.push('「逃げるの？」 少しへこんだ'); E.cond(s, -1, res); } }
    ]
  });
  ev({
    id: 'knight_test', char: 'knight', w: 8, once: true, title: '騎士団長の試験',
    text: (s) => `騎士団長が見習いの実力を見に来た。\n（合格率 ${Math.round(fight(s, 20) * 100)}%）`,
    choices: (s) => [
      { label: '試験を受ける', run(s, res, m) {
        if (R.chance(fight(s, 20))) { res.outcome = 'great'; res.lines.push('合格！ 正式な鎧を授かった'); E.gain(s, 'def', 5, res); E.foundGear(s, E.genGear(s, { slot: 'armor', minRarity: 2 }), res, m); }
        else { res.outcome = 'fail'; res.lines.push('不合格… 「また来年だな」'); E.cond(s, -1, res); }
      } },
      { label: 'まだ早いと辞退する', run(s, res) { res.lines.push('「謙虚なのはいいことだ」'); E.cond(s, +1, res); } }
    ]
  });
  ev({
    id: 'hero_rumor', char: 'hero', w: 8, once: true, title: '聖剣の噂',
    text: () => '「北の祠に聖剣が眠っている」\n酒場でそんな噂を聞いた',
    choices: () => [
      { label: '探しに行く', hint: '今日の行動-1', run(s, res, m) {
        s.actionsLeft = Math.max(1, s.actionsLeft - 1);
        if (!s.heroSword && R.chance(0.4)) { s.heroSword = true; res.outcome = 'miracle'; res.lines.push('祠の奥で、剣が待っていた！'); E.foundGear(s, E.genGear(s, { slot: 'weapon', minRarity: 3, trait: 'holy', name: '聖剣ルミナス' }), res, m); }
        else { res.lines.push('祠は空っぽだった。薬草だけ拾った'); E.giveConsumable(s, 'herb', res); }
      } },
      { label: '噂は噂だ', run(s, res) { res.lines.push('地道に行こう'); } }
    ]
  });
  ev({
    id: 'chick_egg', char: 'chick', w: 8, once: true, title: '殻のひび',
    text: () => 'ひよこの頭に残った殻が、ほのかに光っている',
    choices: () => [
      { label: 'あたためる', run(s, res) { for (const st of STATS) E.gain(s, st, 3, res); res.lines.push('ぽかぽか。ひよこは少し大きくなった'); } },
      { label: 'そっと見守る', run(s, res) { res.lines.push('ぴよ。'); E.cond(s, +1, res); } }
    ]
  });
  ev({
    id: 'exking_old', char: 'exking', w: 8, once: true, title: 'かつての部下',
    text: () => '魔王軍の兵士が平伏している。\n「ま、まさか先代様…！」',
    choices: () => [
      { label: '叱りつける', run(s, res) { s.demonHpMult = Math.max(0.6, s.demonHpMult * 0.9); res.lines.push('兵士は震えながら魔王軍の弱点を白状した（魔王の最大HP-10%）'); E.revealDemon(s, res); } },
      { label: '許して連れていく', run(s, res, m) { if (!E.addAlly(s, res)) { E.addGold(s, 80, m); res.lines.push('兵士は貢ぎ物を置いて去った。80G'); } } }
    ]
  });
})(typeof window !== 'undefined' ? window : globalThis);
