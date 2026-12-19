/* =========================================================
 * 画面・演出・操作
 * ========================================================= */
(function () {
  'use strict';
  const { GD, E, GS } = window;
  const R = E.R;
  const $ = (q, el) => (el || document).querySelector(q);
  const app = $('#app'), modalRoot = $('#modal'), fxRoot = $('#fx');
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, fast ? ms * 0.4 : ms));

  let meta, s, screen = 'title', busy = false, fast = false, codexTab = 'chars';

  /* ---------- サウンド（WebAudioで生成。素材ファイル不要） ---------- */
  const SFX = {
    ctx: null,
    init() { if (this.ctx || !meta.sound) return; try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; } },
    tone(f, d, type = 'square', v = 0.06, t0 = 0) {
      if (!meta.sound || !this.ctx) return;
      const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0;
      o.type = type; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.02);
    },
    seq(notes, step = 0.08, type, v) { notes.forEach((f, i) => f && this.tone(f, step * 1.6, type, v, i * step)); },
    play(n) {
      this.init(); if (!this.ctx) return;
      const m = {
        tap: () => this.tone(660, 0.05, 'square', 0.03),
        tick: () => this.tone(880, 0.03, 'square', 0.025),
        good: () => this.seq([523, 659, 784]),
        great: () => this.seq([523, 659, 784, 1047, 1319], 0.07),
        miracle: () => { this.seq([784, 988, 1175, 1568, 1976, 2349], 0.06, 'triangle', 0.08); this.seq([392, 494, 587, 784], 0.12, 'square', 0.03); },
        bad: () => this.seq([330, 262, 196], 0.12, 'sawtooth', 0.05),
        coin: () => this.seq([988, 1319], 0.06),
        hit: () => this.tone(140, 0.12, 'sawtooth', 0.08),
        crit: () => { this.tone(90, 0.2, 'sawtooth', 0.1); this.tone(1200, 0.08, 'square', 0.04); },
        hurt: () => this.tone(110, 0.18, 'square', 0.07),
        heal: () => this.seq([659, 880], 0.07, 'triangle', 0.06),
        summon: () => this.seq([262, 330, 392, 523, 659, 784, 1047], 0.09, 'triangle', 0.07),
        rankup: () => this.seq([784, 1175], 0.06, 'square', 0.05),
        win: () => this.seq([523, 523, 523, 659, 0, 587, 659, 784, 1047], 0.12, 'square', 0.06),
        lose: () => this.seq([392, 370, 349, 330, 262], 0.22, 'triangle', 0.07)
      };
      (m[n] || m.tap)();
    }
  };

  /* ---------- 保存 ---------- */
  function persist() {
    if (s) E.saveRun(s); else E.clearRun();
    E.saveMeta(meta);
    flushTitles();
  }
  function flushTitles() {
    const list = meta._newTitles || []; meta._newTitles = [];
    list.forEach((id, i) => { const t = GD.TITLES.find((x) => x.id === id); if (t) setTimeout(() => toast(`称号「${t.name}」を獲得！`), 400 + i * 1600); });
  }
  function toast(msg) {
    const el = document.createElement('div'); el.className = 'toast'; el.textContent = msg;
    fxRoot.appendChild(el); setTimeout(() => el.remove(), 2600);
  }

  /* ---------- 演出 ---------- */
  function flash(color) {
    const el = document.createElement('div'); el.className = 'flash'; el.style.background = color || '#fff';
    fxRoot.appendChild(el); setTimeout(() => el.remove(), 500);
  }
  function confetti(n = 40, colors) {
    colors = colors || ['#ffd84f', '#ff4f8b', '#4fa3ff', '#59d98e', '#b76bff', '#fff6e0'];
    for (let i = 0; i < n; i++) {
      const el = document.createElement('i'); el.className = 'conf';
      el.style.left = Math.random() * 100 + 'vw'; el.style.background = R.pick(colors);
      el.style.animationDuration = 1.2 + Math.random() * 1.4 + 's'; el.style.animationDelay = Math.random() * 0.4 + 's';
      el.style.setProperty('--dx', (Math.random() * 120 - 60) + 'px');
      fxRoot.appendChild(el); setTimeout(() => el.remove(), 3200);
    }
  }
  function shake(el) { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

  /* ---------- モーダル ---------- */
  function modal(html, cls) {
    modalRoot.innerHTML = `<div class="veil"></div><div class="mbox win ${cls || ''}">${html}</div>`;
    modalRoot.classList.add('on');
    return $('.mbox', modalRoot);
  }
  function closeModal() { modalRoot.classList.remove('on'); modalRoot.innerHTML = ''; }
  // ボタンを押すまで待つ。戻り値は押したボタンの data-v
  function waitChoice(box) {
    return new Promise((res) => {
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-v]'); if (!b || b.disabled) return;
        SFX.play('tap'); res(b.dataset.v);
      });
    });
  }

  /* ---------- 共通パーツ ---------- */
  const rarTag = (r) => { const t = GD.CHAR_RARITY[r]; return `<span class="tag rar" style="color:${t.color}">${t.label}</span>`; };
  const itemColor = (i) => GD.ITEM_RARITY[i].color;
  const demonPal = (id) => (E.demonDef(id) || {}).palette;
  const condTag = (c) => `<span class="tag" style="color:${GD.COND[c].color}">${GD.COND[c].label}</span>`;
  function hpBar(cur, max, cls) {
    const r = max ? cur / max : 0;
    return `<div class="bar ${cls || ''} ${r < 0.25 ? 'crit' : r < 0.5 ? 'low' : ''}"><i style="width:${Math.max(0, Math.min(100, r * 100))}%"></i></div>`;
  }
  function gearLine(g) {
    if (!g) return '<span class="mute">なし</span>';
    const st = ['atk', 'def', 'hp', 'spd'].filter((k) => g[k]).map((k) => `${E.STAT_LABEL[k].replace('最大', '')}${g[k] > 0 ? '+' : ''}${g[k]}`).join(' ');
    const tr = g.trait ? ` <span class="trait">${GD.TRAITS.find((t) => t.id === g.trait).label}</span>` : '';
    return `<b style="color:${itemColor(g.rarity)}">${esc(g.name)}</b> <small class="mute">${st}</small>${tr}`;
  }

  /* =========================================================
   * タイトル
   * ========================================================= */
  function renderTitle() {
    screen = 'title';
    const canContinue = s && s.phase !== 'end';
    app.innerHTML = `
      <div class="title">
        <div class="t-sky">${GS.img(GS.sprite('shadow'), 't-demon')}</div>
        <h1 class="logo"><span class="l1">10日後、</span><span class="l2">魔王を倒す。</span></h1>
        <p class="t-sub">運命の仲間と過ごす、10日間のローグライクRPG</p>
        <div class="t-btns">
          ${canContinue ? `<button class="btn gold" data-a="continue">続きから（DAY ${Math.min(10, s.day)}・${esc(E.charDef(s.char.id).name)}）</button>` : ''}
          <button class="btn ${canContinue ? '' : 'gold'}" data-a="summon">${canContinue ? 'はじめから（運命の召喚）' : '運命の召喚'}</button>
          <button class="btn" data-a="codex">${GS.img(GS.icon('book'))}図鑑・記録</button>
        </div>
        <p class="t-stat">プレイ ${meta.plays} ・ クリア ${meta.clears}${meta.bestTurns ? ` ・ 最短 ${meta.bestTurns}ターン` : ''}</p>
        <p class="t-note">ゲーム内のゴールドや召喚に現金価値はなく、課金要素もありません。</p>
      </div>`;
  }

  /* =========================================================
   * 召喚（キャラクター抽選）
   * ========================================================= */
  function renderSummon() {
    screen = 'summon';
    app.innerHTML = `
      <div class="summon">
        <h2>運命の召喚</h2>
        <p class="mute">10日間を共にする仲間が、ランダムで1人決まる。</p>
        <div class="circle" id="circle"><div class="ring r1"></div><div class="ring r2"></div><div class="pillar" id="pillar"></div></div>
        <button class="btn gold big" data-a="doSummon">召喚する</button>
        <details class="rates"><summary>出現確率</summary>${rateTable()}</details>
      </div>`;
  }
  function rateTable() {
    const pool = E.charPool(meta), tot = pool.reduce((a, x) => a + x.w, 0);
    return `<table class="rt">${pool.map((p) => { const d = E.charDef(p.id); return `<tr><td>${rarTag(d.rarity)}</td><td>${meta.chars[p.id] ? esc(d.name) : '？？？'}</td><td>${(p.w / tot * 100).toFixed(1)}%</td></tr>`; }).join('')}</table>`;
  }
  async function doSummon() {
    if (busy) return; busy = true;
    const id = E.rollChar(meta), d = E.charDef(id), tier = GD.CHAR_RARITY[d.rarity];
    const btn = $('[data-a="doSummon"]'); if (btn) btn.disabled = true;
    const circle = $('#circle'), pillar = $('#pillar');
    circle.classList.add('spin');
    SFX.play('summon');
    // 光の色が段階的に「昇格」していく演出
    const steps = ['N', 'R', 'SR', 'SSR', 'UR'];
    const target = d.rarity === 'EX' ? 5 : steps.indexOf(d.rarity);
    pillar.style.setProperty('--c', GD.CHAR_RARITY.N.color);
    await sleep(900);
    pillar.classList.add('on');
    for (let i = 1; i <= Math.min(target, 4); i++) {
      await sleep(650);
      pillar.style.setProperty('--c', GD.CHAR_RARITY[steps[i]].color);
      SFX.play('rankup'); shake(circle); flash(GD.CHAR_RARITY[steps[i]].color + '66');
    }
    if (target === 5) { await sleep(650); pillar.classList.add('rainbow'); SFX.play('rankup'); flash('#3fe0c588'); }
    if (d.rarity === 'UR' || d.rarity === 'EX') pillar.classList.add('rainbow');
    await sleep(900);
    flash('#fff');
    if (tier.order >= 4) { SFX.play('miracle'); confetti(70); } else if (tier.order >= 3) { SFX.play('great'); confetti(30); } else SFX.play('good');
    s = E.newRun(meta, id);
    persist();
    showCard(d);
    busy = false;
  }
  function showCard(d) {
    const tier = GD.CHAR_RARITY[d.rarity];
    app.innerHTML = `
      <div class="card-wrap">
        <div class="card win r-${d.rarity}" style="--rc:${tier.color}">
          <div class="c-rar" style="color:${tier.color}">${tier.label}</div>
          <div class="c-art"><div class="burst"></div>${GS.img(GS.sprite(d.id), 'c-sprite bob')}</div>
          <h2 class="c-name">${esc(d.name)}</h2>
          <p class="c-flavor">「${esc(d.flavor)}」</p>
          <div class="c-stats">
            <div>HP<b>${d.hp}</b></div><div>攻撃<b>${d.atk}</b></div><div>防御<b>${d.def}</b></div><div>素早さ<b>${d.spd}</b></div>
          </div>
          <dl class="c-info">
            <dt>固有スキル</dt><dd><b>${esc(d.skill)}</b>：${esc(d.skillDesc)}</dd>
            <dt>性格</dt><dd>${esc(d.personality)}　<span class="mute">成長：${esc(d.growthLabel)}（×${d.growth}）</span></dd>
            <dt>特殊イベント</dt><dd>${esc(d.specialEvent)}</dd>
          </dl>
        </div>
        <button class="btn gold big" data-a="startRun">この仲間と10日間を過ごす</button>
      </div>`;
  }

  /* =========================================================
   * メイン画面
   * ========================================================= */
  function renderMain() {
    screen = 'main';
    const c = s.char, d = E.charDef(c.id), e = E.eff(s);
    const dm = E.demonDef(s.demonId);
    const left = 11 - s.day;
    const statRow = (k, label) => {
      const base = k === 'hp' ? c.maxHp : c[k], tot = k === 'hp' ? e.maxHp : e[k], bonus = tot - base;
      return `<div class="st"><span>${label}</span><b>${tot}</b>${bonus ? `<small class="${bonus > 0 ? 'up' : 'dn'}">${bonus > 0 ? '+' : ''}${bonus}</small>` : ''}</div>`;
    };
    app.innerHTML = `
      <header class="top win">
        <div class="day"><small>DAY</small><b>${s.day}</b><small>/10</small></div>
        <div class="tmid">
          <div class="days">${Array.from({ length: 10 }, (_, i) => `<i class="${i + 1 < s.day ? 'past' : i + 1 === s.day ? 'now' : ''}"></i>`).join('')}</div>
          <div class="ap">残り行動 ${Array.from({ length: 3 }, (_, i) => `<i class="${i < s.actionsLeft ? 'on' : ''}"></i>`).join('')}</div>
        </div>
        <div class="gold-v">${GS.img(GS.icon('coin'))}<b>${s.gold}</b>G</div>
      </header>

      <section class="hero win" data-a="charInfo">
        <div class="h-art"><div class="h-plate"></div>${GS.img(GS.sprite(c.id), 'h-sprite bob')}</div>
        <div class="h-body">
          <div class="row"><b class="h-name">${esc(d.name)}</b>${rarTag(d.rarity)}</div>
          <div class="row h-sub">${condTag(c.cond)}${c.sick ? '<span class="tag" style="color:#9be36b">病気</span>' : ''}${c.id === 'devil' ? `<span class="tag" style="color:#e58ad9">忠誠 ${c.loyalty}</span>` : ''}${c.evolved ? '<span class="tag" style="color:#59d98e">進化</span>' : ''}</div>
          <div class="hp-line"><span>HP</span>${hpBar(c.hp, e.maxHp)}<b>${c.hp}/${e.maxHp}</b></div>
          <div class="stats">${statRow('atk', '攻撃')}${statRow('def', '防御')}${statRow('spd', '素早')}</div>
          ${c.perks.length ? `<div class="perks">${c.perks.map((p) => `<span>${esc(GD.PERKS.find((x) => x.id === p).name)}</span>`).join('')}</div>` : ''}
        </div>
      </section>

      <section class="gear win">
        <div class="g-row"><span class="g-k">武器</span><span class="g-v">${gearLine(s.equip.weapon)}</span></div>
        <div class="g-row"><span class="g-k">防具</span><span class="g-v">${gearLine(s.equip.armor)}</span></div>
        <div class="g-row"><span class="g-k">装飾</span><span class="g-v">${gearLine(s.equip.acc)}</span></div>
        <div class="g-row"><span class="g-k">仲間</span><span class="g-v">${s.allies.length ? s.allies.map((a) => { const x = GD.ALLIES.find((y) => y.id === a); return `<span class="ally" style="border-color:${x.color}">${esc(x.name)}</span>`; }).join('') : `<span class="mute">まだいない（最大${GD.RECRUIT.maxAllies}人）</span>`}</span></div>
      </section>

      <section class="foe win" data-a="demonInfo">
        ${GS.img(s.demonRevealed ? GS.sprite(dm.id, dm.palette) : GS.sprite('shadow'), 'f-sprite')}
        <div class="grow">
          <div class="f-name">${s.demonRevealed ? esc(dm.name) : '正体不明の魔王'}</div>
          <div class="mute f-sub">${s.demonRevealed ? '特技：' + esc(dm.skill) : '仲間探しや事件で正体がわかることも'}</div>
          ${s.demonHpMult < 1 ? `<div class="f-dmg">魔王軍に打撃！ 最大HP -${Math.round((1 - s.demonHpMult) * 100)}%</div>` : ''}
        </div>
        <div class="f-count"><small>決戦まで</small><b>${left}</b><small>日</small></div>
        ${!s.midDone && s.day <= GD.MIDBOSS.day ? `<div class="f-mid">DAY${GD.MIDBOSS.day}の夜、四天王が襲来する</div>` : ''}
      </section>

      <section class="acts">
        ${GD.ACTIONS.map((a, i) => {
          const dis = s.actionsLeft <= 0 || (a.id === 'special' && s.specialUsed);
          const label = a.id === 'special' ? d.special.name : a.label;
          const sub = a.id === 'special' ? (s.specialUsed ? '本日使用済み' : '1日1回') : a.desc;
          return `<button class="btn act a-${a.id}" data-a="act" data-id="${a.id}" ${dis ? 'disabled' : ''}><span class="k">${i + 1}</span>${GS.img(GS.icon(a.icon))}<span class="al"><b>${esc(label)}</b><small>${esc(sub)}</small></span></button>`;
        }).join('')}
      </section>

      <section class="tools">
        <button class="btn small" data-a="shop">${GS.img(GS.icon('shop'))}ショップ</button>
        <button class="btn small" data-a="bag">${GS.img(GS.icon('bag'))}持ち物 ${s.bag.length}/8</button>
        <button class="btn small" data-a="codex">${GS.img(GS.icon('book'))}図鑑</button>
        <button class="btn small" data-a="sound" aria-label="サウンド切替">${meta.sound ? '音 ON' : '音 OFF'}</button>
      </section>

      <section class="log win">${s.log.slice(0, 5).map((l) => `<div>${esc(l)}</div>`).join('') || '<div class="mute">10日間の冒険が始まった。</div>'}</section>
    `;
  }

  /* ---------- 修行の能力選択（確率を見せる） ---------- */
  function trainChooser() {
    const w = E.trainWeights(s, true), tot = Object.values(w).reduce((a, b) => a + b, 0);
    const order = ['miracle', 'great', 'success', 'fail', 'disaster'];
    const c = s.char, e = E.eff(s);
    const cost = Math.round(e.maxHp * GD.TRAIN.hpCostRate);
    const box = modal(`
      <h3>何を鍛える？</h3>
      <div class="odds">${order.map((k) => `<i style="width:${w[k] / tot * 100}%;background:${GD.OUTCOME[k].color}"></i>`).join('')}</div>
      <div class="odds-l">${order.map((k) => `<span><i style="background:${GD.OUTCOME[k].color}"></i>${GD.OUTCOME[k].label} ${Math.round(w[k] / tot * 100)}%</span>`).join('')}</div>
      <p class="mute small">HP -${cost}。調子が良いほど大成功しやすく、HPが少ないと大失敗しやすい。</p>
      <div class="tgrid">
        ${GD.TRAIN.stats.map((st) => {
          const g = GD.TRAIN.gain[st.id];
          const cur = st.id === 'hp' ? c.maxHp : c[st.id];
          return `<button class="btn" data-v="${st.id}">${GS.img(GS.icon(st.icon))}<span class="al"><b>${st.label}</b><small>${cur} → 成功+${Math.round(g.success * c.growth)}／大成功+${Math.round(g.great * c.growth)}</small></span></button>`;
        }).join('')}
      </div>
      <button class="btn small" data-v="cancel">やめる</button>`);
    return waitChoice(box);
  }

  /* ---------- 結果表示（リール演出） ---------- */
  const REEL_LABELS = {
    train: () => ['奇跡', '大成功', '成功', '成功', '失敗', '大失敗'],
    adventure: () => GD.ADVENTURE.table.map((x) => x.label),
    work: () => GD.WORK.table.map((x) => x.label),
    recruit: () => GD.RECRUIT.table.map((x) => x.label)
  };
  function outcomeInfo(res) {
    if (res.outcome && GD.OUTCOME[res.outcome]) return GD.OUTCOME[res.outcome];
    const map = {
      chest: ['宝箱発見', '#ffd84f', 'o-great'], battle: [res.win ? '魔物に勝利' : '魔物に敗北', res.win ? '#59d98e' : '#6b6bff', res.win ? 'o-success' : 'o-disaster'],
      trap: ['罠', '#6b6bff', 'o-disaster'], secret: ['秘境発見', '#ff4f8b', 'o-miracle'], nothing: ['何もなし', '#9aa3ad', 'o-fail'],
      jackpot: ['大当たり', '#ffc531', 'o-great'], normal: ['成功', '#59d98e', 'o-success'], fail: ['失敗', '#9aa3ad', 'o-fail'],
      ally: ['仲間加入', '#ffc531', 'o-great'], info: ['情報入手', '#4fa3ff', 'o-success'], trade: ['物々交換', '#59d98e', 'o-success'], none: ['誰もいない', '#9aa3ad', 'o-fail'],
      escape: ['逃亡', '#6b6bff', 'o-disaster'], farm: ['畑づくり', '#a3d96b', 'o-fail']
    };
    const m = map[res.outcome]; if (m) return { label: m[0], color: m[1], cls: m[2] };
    return null;
  }
  async function showResult(res, opts = {}) {
    const info = outcomeInfo(res);
    const reelFn = REEL_LABELS[res.kind];
    const box = modal(`
      <div class="r-title">${esc(res.title)}${res.choice ? `<small>「${esc(res.choice)}」</small>` : ''}${info && reelFn ? '<small class="skip">タップでスキップ</small>' : ''}</div>
      ${info && reelFn ? `<div class="reel"><div class="strip" id="strip"></div><div class="reel-mark"></div></div>` : ''}
      <div class="r-big ${info ? info.cls : ''}" id="rbig" style="${info ? `color:${info.color}` : ''}">${info && !reelFn ? esc(info.label) : ''}</div>
      <div class="r-gains" id="rgains"></div>
      <div class="r-lines" id="rlines"></div>
      <button class="btn gold" data-v="ok" id="rok" style="visibility:hidden">OK</button>`, 'result');
    // リール：候補をぐるぐる回して最後に結果で止める
    if (info && reelFn) {
      const labels = reelFn(), strip = $('#strip');
      const seq = Array.from({ length: 22 }, () => R.pick(labels)); seq.push(info.label); seq.push(R.pick(labels));
      strip.innerHTML = seq.map((l) => `<div>${esc(l)}</div>`).join('');
      const h = 44, end = (seq.length - 2) * h;
      strip.style.transform = 'translateY(0)';
      void strip.offsetWidth;
      const dur = fast ? 600 : res.outcome === 'miracle' || res.evolve ? 1800 : 1100;
      strip.style.transition = `transform ${dur}ms cubic-bezier(.12,.75,.2,1)`;
      strip.style.transform = `translateY(-${end}px)`;
      const ticker = setInterval(() => SFX.play('tick'), 90);
      // タップでリールを飛ばせる
      await new Promise((r) => {
        const t = setTimeout(r, dur);
        box.addEventListener('pointerdown', () => { clearTimeout(t); strip.style.transition = 'none'; strip.style.transform = `translateY(-${end}px)`; r(); }, { once: true });
      });
      clearInterval(ticker);
      strip.children[seq.length - 2].classList.add('hit');
      $('#rbig').textContent = info.label;
    }
    const big = $('#rbig');
    if (info) {
      big.classList.add('pop');
      if (info.cls === 'o-miracle') { flash('#ff4f8b'); confetti(60); SFX.play('miracle'); shake(box); }
      else if (info.cls === 'o-great') { flash('#ffd84f88'); confetti(24); SFX.play('great'); }
      else if (info.cls === 'o-success') SFX.play('good');
      else if (info.cls === 'o-disaster') { SFX.play('bad'); shake(box); }
      else SFX.play('tap');
    }
    await sleep(250);
    const gains = Object.entries(res.gains).filter(([, v]) => v);
    $('#rgains').innerHTML = gains.map(([k, v]) => `<span class="${v > 0 ? 'up' : 'dn'}">${E.STAT_LABEL[k]} ${v > 0 ? '+' : ''}${v}</span>`).join('');
    const lines = $('#rlines');
    for (const l of res.lines) { const p = document.createElement('p'); p.textContent = l; lines.appendChild(p); await sleep(90); }
    if (res.gear) { SFX.play('coin'); }
    const ok = $('#rok'); ok.style.visibility = 'visible'; ok.focus({ preventScroll: true });
    await waitChoice(box);
    closeModal();
    if (res.gear) await gearDecision(res.gear);
  }

  /* ---------- 装備の比較 ---------- */
  async function gearDecision(g) {
    const cur = s.equip[g.slot];
    const diff = (k) => { const v = (g[k] || 0) - ((cur && cur[k]) || 0); return v ? `<span class="${v > 0 ? 'up' : 'dn'}">${E.STAT_LABEL[k].replace('最大', '')} ${v > 0 ? '+' : ''}${v}</span>` : ''; };
    const slotName = { weapon: '武器', armor: '防具', acc: '装飾品' }[g.slot];
    const tr = g.trait ? GD.TRAITS.find((t) => t.id === g.trait) : null;
    const box = modal(`
      <h3>${slotName}を手に入れた</h3>
      <div class="gnew" style="--gc:${itemColor(g.rarity)}">
        <div class="g-rar">${GD.ITEM_RARITY[g.rarity].label}</div>
        <div class="g-name">${esc(g.name)}</div>
        <div>${gearLine(g)}</div>
        ${tr ? `<div class="mute small">特性「${tr.label}」：${tr.desc}</div>` : ''}
        <div class="mute small">性能の振れ幅 ${g.roll}%</div>
      </div>
      <div class="mute small">いまの${slotName}：${cur ? gearLine(cur) : 'なし'}</div>
      <div class="diff">${['atk', 'def', 'hp', 'spd'].map(diff).join('') || '<span class="mute">変化なし</span>'}</div>
      <div class="row"><button class="btn gold grow" data-v="eq">装備する</button><button class="btn grow" data-v="sell">売る（+${E.gearPrice(g)}G）</button></div>`);
    const v = await waitChoice(box);
    closeModal();
    if (v === 'eq') { const old = E.equip(s, g); if (old) { const p = E.gearPrice(old); E.addGold(s, p, meta); toast(`${old.name}を${p}Gで売った`); } }
    else { E.addGold(s, E.gearPrice(g), meta); SFX.play('coin'); }
    persist();
  }

  /* ---------- 行動 ---------- */
  async function act(id) {
    if (busy || s.actionsLeft <= 0) return;
    let arg = null;
    if (id === 'train') { arg = await trainChooser(); closeModal(); if (arg === 'cancel') return; }
    busy = true;
    const res = E.doAction(s, id, arg, meta);
    persist();
    await showResult(res);
    renderMain();
    if (s.actionsLeft <= 0) await nextDay();
    busy = false;
    if (screen === 'main') renderMain();
  }

  async function nextDay() {
    const lines = E.endDay(s, meta);
    persist();
    // 夜→朝の暗転
    const night = document.createElement('div'); night.className = 'night';
    night.innerHTML = s.phase === 'eve' ? '<p>そして、運命の朝が来る――</p>' : s.phase === 'midboss' ? `<p>DAY ${s.day - 1} の夜…</p><small class="warn">魔王軍が攻めてきた！</small>` : `<p>DAY ${s.day - 1} 終了</p><small>zzz…</small>`;
    fxRoot.appendChild(night);
    await sleep(1300);
    night.remove();
    if (s.phase === 'eve') { await eve(); return; }
    if (s.phase === 'midboss') { s.pendingLines = lines; persist(); await midBattle(); return; }
    renderMain();
    await morning(lines);
  }

  async function morning(lines) {
    const left = 11 - s.day;
    const box = modal(`
      <div class="dawn"><small>DAY</small><b>${s.day}</b></div>
      <p class="center">${left === 1 ? '<b class="warn">明日、魔王との決戦だ！</b>' : `魔王との決戦まで、あと<b>${left}</b>日`}</p>
      ${lines && lines.length ? `<div class="r-lines">${lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : ''}
      <button class="btn gold" data-v="ok">朝の出来事へ</button>`, 'morning');
    SFX.play('good');
    await waitChoice(box);
    closeModal();
    await runEvent();
  }

  async function runEvent() {
    let ev = s.eventId ? E.eventDef(s.eventId) : null;
    if (!ev) { ev = E.rollEvent(s, meta); persist(); }
    const choices = ev.choices(s);
    const box = modal(`
      <div class="ev-head"><small>DAY ${s.day} の朝</small><h3>${esc(ev.title)}</h3></div>
      <p class="ev-text">${esc(ev.text(s)).replace(/\n/g, '<br>')}</p>
      <div class="ev-ch">${choices.map((c, i) => `<button class="btn" data-v="${i}" ${c.disabled ? 'disabled' : ''}><span class="al"><b>${esc(c.label)}</b>${c.hint ? `<small>${esc(c.hint)}</small>` : ''}</span></button>`).join('')}</div>`, 'event');
    const v = await waitChoice(box);
    closeModal();
    const res = E.runChoice(s, +v, meta);
    persist();
    if (res) await showResult(res);
    renderMain();
  }

  /* ---------- 決戦前夜 ---------- */
  async function eve() {
    const e = E.eff(s), d = E.charDef(s.char.id);
    s.actionsLeft = 0;
    renderMain();
    const box = modal(`
      <div class="dawn eve"><small>決戦の日</small><b>魔王城</b></div>
      <p class="center">10日間の修行の成果を見せるときだ。</p>
      <div class="eve-sum">
        ${GS.img(GS.sprite(s.char.id), 'bob')}
        <div><b>${esc(d.name)}</b><br>HP ${e.maxHp} ・ 攻撃 ${e.atk} ・ 防御 ${e.def} ・ 素早さ ${e.spd}<br><span class="mute">持ち物 ${s.bag.length}個 ・ 仲間 ${s.allies.length}人</span></div>
      </div>
      <p class="mute small center">決戦前にHPは全回復する。ショップで準備するなら今のうち。</p>
      <div class="row"><button class="btn grow" data-v="shop">ショップ</button><button class="btn red grow" data-v="go">魔王城へ乗り込む</button></div>`, 'eve-m');
    const v = await waitChoice(box);
    closeModal();
    if (v === 'shop') { await shop(); return eve(); }
    await beginBattle();
  }

  /* =========================================================
   * 魔王戦
   * ========================================================= */
  let disp = null;
  async function introModal(dm, lines, note) {
    const box = modal(`
      <div class="boss-in">${GS.img(GS.sprite(dm.id, dm.palette), 'boss-pop')}</div>
      <h3 class="center boss-name">${esc(dm.name)}</h3>
      <p class="center">${esc(dm.intro)}</p>
      <p class="mute small center">特技「${esc(dm.skill)}」：${esc(dm.skillDesc)}</p>
      ${note ? `<p class="small center gold-t">${esc(note)}</p>` : ''}
      ${lines.length ? `<div class="r-lines">${lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : ''}
      <p class="tip small">相手の「次の行動」が大技のときは「ぼうぎょ」。受け止めると相手が体勢を崩す。</p>
      <button class="btn red" data-v="ok">戦う！</button>`, 'boss');
    SFX.play('bad'); flash('#ff1f3f66');
    await waitChoice(box);
    closeModal();
  }
  async function beginBattle() {
    const lines = E.startBattle(s, meta);
    persist();
    await introModal(E.demonDef(s.demonId), lines);
    disp = null;
    renderBattle(['魔王が立ちはだかった！']);
  }
  async function midBattle() {
    const lines = E.startMidBattle(s);
    persist();
    await introModal(GD.MIDBOSS, lines, '勝てば魔王の正体と対策装備が手に入る。負けても冒険は続く。');
    disp = null;
    renderBattle(['四天王が襲いかかってきた！']);
  }
  async function midEnd() {
    const res = E.finishMid(s, meta);
    disp = null;
    persist();
    if (res.outcome === 'great') { SFX.play('win'); confetti(50); } else SFX.play('lose');
    renderMain();
    await showResult(res);
    const lines = s.pendingLines || []; delete s.pendingLines;
    persist();
    renderMain();
    await morning(lines);
    renderMain();
  }

  function renderBattle(msgs) {
    screen = 'battle';
    const b = s.battle, dm = E.enemyOf(s), d = E.charDef(s.char.id);
    if (!disp) disp = { d: b.d.hp, p: b.p.hp };
    const it = E.INTENT[b.d.intent] || E.INTENT.attack;
    app.innerHTML = `
      <div class="bt">
        <div class="bt-top row"><span class="tag" style="color:var(--gold)">TURN ${b.turn}/${GD.BATTLE.maxTurns}</span><span class="grow"></span><button class="btn small" data-a="fast">${fast ? '速度 ×2' : '速度 ×1'}</button></div>
        <div class="bt-foe">
          <div class="bt-fname">${esc(dm.name)}${b.d.phase2 ? ' <span class="tag" style="color:var(--red)">本気</span>' : ''}</div>
          <div class="bt-fhp">${hpBar(disp.d, b.d.max, 'boss')}<small id="dhpT">${disp.d}/${b.d.max}</small></div>
          <div class="bt-stage"><div class="bt-floor"></div>${GS.img(GS.sprite(dm.id, dm.palette), 'bt-boss')}<div class="floats" id="fD"></div></div>
          <div class="intent ${it.cls}" id="intent">次の行動：${esc(it.label)}</div>
        </div>
        <div class="bt-msg win" id="msg">${(msgs || []).map((m) => `<p>${esc(m)}</p>`).join('')}</div>
        <div class="bt-me win" id="me">
          ${GS.img(GS.sprite(s.char.id), 'bt-hero')}
          <div class="grow">
            <div class="row"><b>${esc(d.name)}</b>${b.p.buff ? `<span class="tag" style="color:#ff9a4f">力 ${b.p.buff}</span>` : ''}${b.p.shield ? '<span class="tag" style="color:#4fa3ff">盾</span>' : ''}${b.p.puppy ? '<span class="tag" style="color:#e8c890">子犬</span>' : ''}</div>
            <div class="hp-line"><span>HP</span><span class="grow" id="phpB">${hpBar(disp.p, b.p.max)}</span><b id="phpT">${disp.p}/${b.p.max}</b></div>
          </div>
          <div class="floats" id="fP"></div>
        </div>
        <div class="bt-cmd">
          <button class="btn" data-a="cmd" data-c="attack"><span class="k">1</span>たたかう</button>
          <button class="btn gold" data-a="cmd" data-c="skill" ${b.p.cd > 0 ? 'disabled' : ''}><span class="k">2</span>${esc(d.battleSkill.name)}${b.p.cd > 0 ? `<small>あと${b.p.cd}</small>` : ''}</button>
          <button class="btn" data-a="cmd" data-c="item" ${s.bag.length ? '' : 'disabled'}><span class="k">3</span>どうぐ ${s.bag.length}</button>
          <button class="btn" data-a="cmd" data-c="guard"><span class="k">4</span>ぼうぎょ</button>
        </div>
      </div>`;
  }

  function floatNum(el, text, cls) {
    if (!el) return;
    const n = document.createElement('span'); n.className = 'fnum ' + (cls || ''); n.textContent = text;
    n.style.left = 40 + Math.random() * 20 + '%';
    el.appendChild(n); setTimeout(() => n.remove(), 1100);
  }
  function updBars() {
    const b = s.battle;
    const fh = $('.bt-fhp'); if (fh) fh.innerHTML = `${hpBar(disp.d, b.d.max, 'boss')}<small>${Math.max(0, disp.d)}/${b.d.max}</small>`;
    const pb = $('#phpB'); if (pb) pb.innerHTML = hpBar(disp.p, b.p.max);
    const pt = $('#phpT'); if (pt) pt.textContent = `${Math.max(0, disp.p)}/${b.p.max}`;
  }
  function msg(text, cls) {
    const m = $('#msg'); if (!m) return;
    const p = document.createElement('p'); p.textContent = text; if (cls) p.className = cls;
    m.appendChild(p); while (m.children.length > 4) m.firstChild.remove();
  }

  async function battleCmd(cmd) {
    if (busy || !s.battle || s.battle.over) return;
    let uid = null;
    if (cmd === 'item') { uid = await pickBattleItem(); if (!uid) return; }
    busy = true;
    $('.bt-cmd').classList.add('lock');
    disp = { d: s.battle.d.hp, p: s.battle.p.hp };
    const evs = E.battleTurn(s, cmd, uid, meta);
    persist();
    const $m = $('#msg'); if ($m) $m.innerHTML = '';
    for (const ev of evs) {
      if (ev.t === 'text') { msg(ev.msg, ev.cls); if (ev.cls === 'skill') SFX.play('great'); await sleep(420); }
      else if (ev.t === 'dmg') {
        if (ev.who === 'd') { disp.d -= ev.v; shake($('.bt-boss')); floatNum($('#fD'), ev.v, ev.crit ? 'crit' : ''); SFX.play(ev.crit ? 'crit' : 'hit'); if (ev.crit) flash('#ffffff88'); }
        else { disp.p -= ev.v; shake($('#me')); if (ev.heavy) shake(app); floatNum($('#fP'), ev.v, ev.heavy ? 'hurt crit' : 'hurt'); SFX.play(ev.heavy ? 'crit' : 'hurt'); flash(ev.heavy ? '#ff1f3f88' : '#ff1f3f44'); }
        updBars(); await sleep(380);
      } else if (ev.t === 'heal') {
        if (ev.who === 'd') { disp.d += ev.v; if (!ev.quiet) floatNum($('#fD'), '+' + ev.v, 'heal'); }
        else { disp.p += ev.v; floatNum($('#fP'), '+' + ev.v, 'heal'); SFX.play('heal'); }
        updBars(); await sleep(ev.quiet ? 120 : 320);
      } else if (ev.t === 'fx') {
        if (ev.fx === 'skill') { flash('#ffd84f88'); }
        if (ev.fx === 'wave') { flash('#ff1f3f'); shake(app); }
        if (ev.fx === 'revive') { flash('#4fff9a'); }
        if (ev.fx === 'phase') { flash('#ff1f3f'); shake(app); SFX.play('bad'); const bb = $('.bt-boss'); if (bb) bb.classList.add('enraged'); }
        await sleep(250);
      }
    }
    disp = { d: s.battle.d.hp, p: s.battle.p.hp };
    if (s.battle.over) { await sleep(600); busy = false; return s.battle.kind === 'mid' ? midEnd() : battleEnd(); }
    const keep = Array.from(($('#msg') || { children: [] }).children).map((p) => p.textContent);
    renderBattle(keep);
    busy = false;
  }

  function pickBattleItem() {
    const box = modal(`<h3>どうぐ</h3><div class="ilist">${s.bag.map((it) => { const c = GD.CONSUMABLES[it.id]; return `<button class="btn" data-v="${it.uid}">${GS.img(GS.icon('potion'))}<span class="al"><b>${esc(c.name)}</b><small>${esc(c.desc)}</small></span></button>`; }).join('')}</div><button class="btn small" data-v="cancel">もどる</button>`);
    return waitChoice(box).then((v) => { closeModal(); return v === 'cancel' ? null : v; });
  }

  /* ---------- 決着 ---------- */
  async function battleEnd() {
    const b = s.battle;
    const r = E.finish(s, meta);
    const turns = b.turn, minHp = b.p.hp, maxHp = b.p.max;
    const c = E.charDef(s.char.id), dm = E.demonDef(s.demonId);
    const end = GD.ENDINGS[r.ending];
    const stats = Object.assign({}, s.stats);
    const newTitles = (meta._newTitles || []).slice();
    s = null; disp = null;
    persist();
    screen = 'end';
    if (r.win) { SFX.play('win'); flash('#fff'); confetti(90); }
    else SFX.play('lose');
    app.innerHTML = `
      <div class="end ${r.win ? 'won' : 'lost'}">
        <h1 class="end-h">${r.win ? '魔王討伐！' : '敗北…'}</h1>
        <div class="end-art">${GS.img(GS.sprite(c.id), r.win ? 'bob big' : 'big down')}${GS.img(GS.sprite(dm.id, dm.palette), r.win ? 'down' : 'big')}</div>
        <div class="win end-card">
          <div class="end-tag">ENDING：${esc(end.name)}</div>
          <p>${esc(end.text)}</p>
        </div>
        <div class="win end-stats">
          <div><span>仲間</span><b>${esc(c.name)}</b></div>
          <div><span>魔王</span><b>${esc(dm.name)}</b></div>
          <div><span>決着</span><b>${turns}ターン</b></div>
          <div><span>残りHP</span><b>${Math.max(0, minHp)}/${maxHp}</b></div>
          <div><span>奇跡・大成功・大失敗</span><b>${stats.miracle}・${stats.great}・${stats.disaster}</b></div>
          <div><span>最高装備</span><b style="color:${stats.maxItem >= 0 ? itemColor(stats.maxItem) : 'inherit'}">${stats.maxItem >= 0 ? GD.ITEM_RARITY[stats.maxItem].label : 'なし'}</b></div>
        </div>
        ${newTitles.length ? `<div class="win new-t"><b>新しい称号</b>${newTitles.map((id) => `<span>${esc(GD.TITLES.find((t) => t.id === id).name)}</span>`).join('')}</div>` : ''}
        ${!r.win ? `<p class="hint">ヒント：${esc(R.pick(HINTS))}</p>` : ''}
        <div class="end-btns">
          <button class="btn gold big" data-a="summon">新たな仲間を召喚して再挑戦</button>
          <button class="btn" data-a="title">タイトルへ</button>
        </div>
      </div>`;
  }
  const HINTS = [
    '調子が「絶好調」のときに修行すると大成功しやすい',
    'HPが少ないまま修行すると大失敗しやすい。休息も立派な作戦',
    '仲間探しで魔王の正体がわかれば、対策が立てられる',
    '不死身の魔王には「聖属性」の装備が効く',
    '運命を操る魔王には「幸運」の装備か占い師が効く',
    '素早さが魔王の2倍あると、毎ターン2回攻撃できる',
    'ショップのおまかせ装備はレア以上が確定',
    '魔王軍の襲撃を撃退すると、魔王の最大HPが減る',
    '「力をためている」のを見たら「ぼうぎょ」。受け止めれば相手が体勢を崩す',
    'DAY5の夜の四天王に勝つと、魔王ごとの対策装備が手に入る',
    'HPが半分を切ると魔王は本気を出す。回復は早めに'
  ];

  /* =========================================================
   * ショップ・持ち物・詳細
   * ========================================================= */
  async function shop() {
    for (;;) {
      const box = modal(`
        <h3>ショップ <small class="mute">所持金 <b class="gold-t">${s.gold}G</b></small></h3>
        <p class="mute small">買い物は行動回数を消費しない。</p>
        <div class="ilist">
          <button class="btn" data-v="gear" ${s.gold < GD.SHOP.gear.price ? 'disabled' : ''}>${GS.img(GS.icon('sword'))}<span class="al"><b>${GD.SHOP.gear.label}</b><small>${GD.SHOP.gear.desc}</small></span><b>${GD.SHOP.gear.price}G</b></button>
          ${GD.SHOP.items.map((id) => { const c = GD.CONSUMABLES[id]; return `<button class="btn" data-v="${id}" ${s.gold < c.price || s.bag.length >= 8 ? 'disabled' : ''}>${GS.img(GS.icon('potion'))}<span class="al"><b>${esc(c.name)}</b><small>${esc(c.desc)}</small></span><b>${c.price}G</b></button>`; }).join('')}
        </div>
        <button class="btn small" data-v="close">店を出る</button>`, 'shop-m');
      const v = await waitChoice(box);
      closeModal();
      if (v === 'close') break;
      const res = E.buy(s, v === 'gear' ? 'gear' : 'item', v, meta);
      if (!res) continue;
      SFX.play('coin');
      persist();
      if (res.gear) { await showResult(Object.assign(res, { title: '武器屋のおまかせ' })); }
      else toast(res.lines[0] || '購入した');
    }
    if (screen === 'main') renderMain();
  }

  async function bag() {
    for (;;) {
      const box = modal(`<h3>持ち物 ${s.bag.length}/8</h3>
        <div class="ilist">${s.bag.map((it) => { const c = GD.CONSUMABLES[it.id]; const usable = !c.buff; return `<button class="btn" data-v="${it.uid}" ${usable ? '' : 'disabled'}>${GS.img(GS.icon('potion'))}<span class="al"><b>${esc(c.name)}</b><small>${esc(c.desc)}${usable ? '' : '（戦闘でのみ使える）'}</small></span></button>`; }).join('') || '<p class="mute">何も持っていない</p>'}</div>
        <button class="btn small" data-v="close">閉じる</button>`);
      const v = await waitChoice(box);
      closeModal();
      if (v === 'close') break;
      const m = E.useItem(s, v); if (m) { toast(m); SFX.play('heal'); persist(); }
    }
    renderMain();
  }

  function charInfo() {
    const c = s.char, d = E.charDef(c.id);
    const box = modal(`
      <div class="row">${GS.img(GS.sprite(c.id), 'mini')}<div><b>${esc(d.name)}</b> ${rarTag(d.rarity)}<br><span class="mute small">性格：${esc(d.personality)} ・ 成長 ×${d.growth}</span></div></div>
      <dl class="c-info">
        <dt>固有スキル</dt><dd><b>${esc(d.skill)}</b>：${esc(d.skillDesc)}</dd>
        <dt>戦闘スキル</dt><dd><b>${esc(d.battleSkill.name)}</b>：${esc(d.battleSkill.desc)}（${d.battleSkill.cd}ターン毎）</dd>
        <dt>特殊行動</dt><dd><b>${esc(d.special.name)}</b>：${esc(d.special.desc)}</dd>
        <dt>特殊イベント</dt><dd>${esc(d.specialEvent)}</dd>
        <dt>調子</dt><dd>${GD.COND[c.cond].label}（戦闘の攻撃 ×${GD.COND[c.cond].atk}）</dd>
        ${c.perks.length ? `<dt>習得スキル</dt><dd>${c.perks.map((p) => { const x = GD.PERKS.find((y) => y.id === p); return `${x.name}：${x.desc}`; }).join('<br>')}</dd>` : ''}
        ${s.allies.length ? `<dt>協力者</dt><dd>${s.allies.map((a) => { const x = GD.ALLIES.find((y) => y.id === a); return `${x.name}：${x.desc}`; }).join('<br>')}</dd>` : ''}
      </dl>
      <button class="btn small" data-v="ok">閉じる</button>`);
    waitChoice(box).then(closeModal);
  }
  function demonInfo() {
    const dm = E.demonDef(s.demonId);
    const box = modal(s.demonRevealed ? `
      <div class="row">${GS.img(GS.sprite(dm.id, dm.palette), 'mini')}<div><b>${esc(dm.name)}</b><br><span class="mute small">HP ${Math.round(dm.hp * s.demonHpMult)} ・ 攻撃 ${dm.atk} ・ 防御 ${dm.def} ・ 素早さ ${dm.spd}</span></div></div>
      <p><b>${esc(dm.skill)}</b>：${esc(dm.skillDesc)}</p>
      <button class="btn small" data-v="ok">閉じる</button>` : `
      <div class="row">${GS.img(GS.sprite('shadow'), 'mini')}<div><b>正体不明の魔王</b><br><span class="mute small">5種類のうちどれかが待ち受けている</span></div></div>
      <p>仲間探し・休息中の夢・魔王軍の撃退・占い師などで正体がわかる。</p>
      <button class="btn small" data-v="ok">閉じる</button>`);
    waitChoice(box).then(closeModal);
  }

  /* =========================================================
   * 図鑑・記録
   * ========================================================= */
  function renderCodex() {
    screen = 'codex';
    const tabs = [['chars', 'キャラ'], ['demons', '魔王'], ['items', '装備'], ['titles', '称号'], ['records', '記録']];
    let body = '';
    if (codexTab === 'chars') {
      body = `<div class="cx-grid">${GD.CHARS.map((d) => {
        const m = meta.chars[d.id];
        const locked = d.hidden && !meta.unlocked[d.id] && !m;
        return `<div class="cx-c ${m ? '' : 'unseen'}">${GS.img(GS.sprite(d.id, null, !m), 'cx-s')}
          <div>${rarTag(d.rarity)}</div><b>${m ? esc(d.name) : '？？？'}</b>
          <small class="mute">${m ? `出会い ${m.seen}・勝利 ${m.wins}` : locked ? '解放：' + esc(d.unlockText) : d.hidden ? '解放済み・未遭遇' : '未遭遇'}</small></div>`;
      }).join('')}</div>`;
    } else if (codexTab === 'demons') {
      body = `<div class="cx-grid">${GD.DEMONS.map((d) => {
        const m = meta.demons[d.id];
        return `<div class="cx-c ${m ? '' : 'unseen'}">${GS.img(m ? GS.sprite(d.id, d.palette) : GS.sprite('shadow'), 'cx-s')}
          <b>${m ? esc(d.name) : '？？？'}</b><small class="mute">${m ? `${esc(d.skill)}<br>遭遇 ${m.met}・撃破 ${m.wins}` : d.needClear ? '一度クリアすると出現' : '未遭遇'}</small></div>`;
      }).join('')}</div>`;
    } else if (codexTab === 'items') {
      const all = [];
      for (const slot of ['weapon', 'armor', 'acc']) { GD.GEAR[slot].forEach((g) => all.push(g.name)); GD.MYTHIC_NAMES[slot].forEach((n) => all.push(n)); }
      all.push('聖剣ルミナス');
      const found = all.filter((n) => meta.items[n] != null || meta.items['伝説の' + n] != null).length;
      body = `<p class="mute">発見 ${found}/${all.length}（色は見つけた最高レアリティ）</p><div class="cx-list">${all.map((n) => {
        const r = Math.max(meta.items[n] == null ? -1 : meta.items[n], meta.items['伝説の' + n] == null ? -1 : meta.items['伝説の' + n]);
        return `<div class="${r < 0 ? 'unseen' : ''}" style="${r >= 0 ? `color:${itemColor(r)}` : ''}">${r >= 0 ? esc(n) : '？？？'}${r >= 0 ? `<small>${GD.ITEM_RARITY[r].label}</small>` : ''}</div>`;
      }).join('')}</div>`;
    } else if (codexTab === 'titles') {
      const n = GD.TITLES.filter((t) => meta.titles[t.id]).length;
      body = `<p class="mute">獲得 ${n}/${GD.TITLES.length}</p><div class="cx-titles">${GD.TITLES.map((t) => `<div class="${meta.titles[t.id] ? 'got' : ''}"><b>${meta.titles[t.id] ? esc(t.name) : '？？？'}</b><small>${esc(t.desc)}</small></div>`).join('')}</div>`;
    } else {
      const en = Object.keys(GD.ENDINGS);
      const best = Object.values(GD.CHAR_RARITY).find((r) => r.order === meta.bestRarity);
      body = `<div class="rec">
        <div><span>プレイ回数</span><b>${meta.plays}</b></div>
        <div><span>クリア回数</span><b>${meta.clears}</b></div>
        <div><span>最短攻略</span><b>${meta.bestTurns ? meta.bestTurns + 'ターン' : '—'}</b></div>
        <div><span>最高レアリティ（キャラ）</span><b style="color:${best ? best.color : 'inherit'}">${best ? best.label : '—'}</b></div>
        <div><span>最高レアリティ（装備）</span><b style="color:${meta.bestItem >= 0 ? itemColor(meta.bestItem) : 'inherit'}">${meta.bestItem >= 0 ? GD.ITEM_RARITY[meta.bestItem].label : '—'}</b></div>
        <div><span>エンディング</span><b>${en.filter((k) => meta.endings[k]).length}/${en.length}</b></div>
      </div>
      <h3 class="cx-h">エンディング</h3>
      <div class="cx-titles">${en.map((k) => `<div class="${meta.endings[k] ? 'got' : ''}"><b>${meta.endings[k] ? esc(GD.ENDINGS[k].name) : '？？？'}</b></div>`).join('')}</div>
      <h3 class="cx-h">最近の冒険</h3>
      <div class="hist">${meta.history.map((h) => `<div><span class="${h.win ? 'up' : 'dn'}">${h.win ? '勝利' : '敗北'}</span> ${esc(E.charDef(h.c).name)} vs ${esc(E.demonDef(h.d).name)} <small class="mute">${h.turns}T</small></div>`).join('') || '<p class="mute">まだ記録がない</p>'}</div>
      <button class="btn small danger" data-a="reset">記録をすべて消す</button>`;
    }
    app.innerHTML = `
      <div class="codex">
        <div class="row cx-top"><button class="btn small" data-a="back">もどる</button><h2 class="grow">図鑑・記録</h2></div>
        <div class="tabs">${tabs.map(([k, l]) => `<button class="${k === codexTab ? 'on' : ''}" data-a="tab" data-t="${k}">${l}</button>`).join('')}</div>
        <div class="win cx-body">${body}</div>
      </div>`;
  }

  /* =========================================================
   * 入力
   * ========================================================= */
  let backTo = 'title';
  app.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-a]'); if (!el || el.disabled) return;
    const a = el.dataset.a;
    SFX.init();
    if (a !== 'act' && a !== 'cmd') SFX.play('tap');
    if (a === 'summon') { if (s && s.phase !== 'end' && screen === 'title') { if (!(await confirmBox('進行中の冒険を破棄して、新しく召喚しますか？'))) return; } s = null; E.clearRun(); renderSummon(); }
    else if (a === 'doSummon') doSummon();
    else if (a === 'startRun') { renderMain(); busy = true; await runEvent(); busy = false; renderMain(); }
    else if (a === 'continue') resume();
    else if (a === 'codex') { backTo = screen; renderCodex(); }
    else if (a === 'back') { if (backTo === 'main' && s) renderMain(); else { renderTitle(); } }
    else if (a === 'tab') { codexTab = el.dataset.t; renderCodex(); }
    else if (a === 'title') { renderTitle(); }
    else if (a === 'act') act(el.dataset.id);
    else if (a === 'shop') { if (!busy) shop(); }
    else if (a === 'bag') { if (!busy) bag(); }
    else if (a === 'sound') { meta.sound = !meta.sound; persist(); renderMain(); }
    else if (a === 'charInfo') { if (!busy) charInfo(); }
    else if (a === 'demonInfo') { if (!busy) demonInfo(); }
    else if (a === 'cmd') battleCmd(el.dataset.c);
    else if (a === 'fast') { fast = !fast; el.textContent = fast ? '速度 ×2' : '速度 ×1'; }
    else if (a === 'reset') { if (await confirmBox('図鑑・称号・記録をすべて消去します。よろしいですか？')) { meta = E.newMeta(); s = null; persist(); renderCodex(); } }
  });
  function confirmBox(text) {
    const box = modal(`<p>${esc(text)}</p><div class="row"><button class="btn grow red" data-v="y">はい</button><button class="btn grow" data-v="n">いいえ</button></div>`);
    return waitChoice(box).then((v) => { closeModal(); return v === 'y'; });
  }
  document.addEventListener('keydown', (e) => {
    if (modalRoot.classList.contains('on')) {
      if (e.key === 'Enter') { const ok = $('[data-v="ok"]', modalRoot); if (ok && ok.style.visibility !== 'hidden') ok.click(); }
      else if (/^[1-9]$/.test(e.key)) { const bs = modalRoot.querySelectorAll('.ev-ch [data-v], .tgrid [data-v]'); const b = bs[+e.key - 1]; if (b) b.click(); }
      return;
    }
    if (screen === 'main' && /^[1-6]$/.test(e.key)) { const b = app.querySelectorAll('.act')[+e.key - 1]; if (b && !b.disabled) b.click(); }
    if (screen === 'battle' && /^[1-4]$/.test(e.key)) { const b = app.querySelectorAll('.bt-cmd .btn')[+e.key - 1]; if (b && !b.disabled) b.click(); }
  });

  /* ---------- 再開 ---------- */
  async function resume() {
    if (!s) return renderTitle();
    if (s.phase === 'battle' && s.battle && !s.battle.over) { disp = null; renderBattle(['戦いの続きだ！']); return; }
    if (s.phase === 'battle' && s.battle && s.battle.over) { return s.battle.kind === 'mid' ? midEnd() : battleEnd(); }
    if (s.phase === 'midboss') { renderMain(); busy = true; await midBattle(); busy = false; return; }
    if (s.phase === 'eve') { busy = true; await eve(); busy = false; return; }
    renderMain();
    if (s.phase === 'morning' || s.eventId) { busy = true; await runEvent(); busy = false; renderMain(); }
  }

  /* ---------- 起動 ---------- */
  function start(data) {
    meta = (data && data.meta) || E.loadMeta();
    s = (data && 'run' in data) ? data.run : E.loadRun();
    if (s && s.v !== 1) s = null;
    renderTitle();
  }
  const hot = window.claude && window.claude.hot;
  if (hot) { try { hot.snapshot(() => ({ meta, run: s })); } catch (e) { /* 無視 */ } }
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
})();
