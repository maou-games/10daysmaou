/* =========================================================
 * ドット絵スプライト
 * half: 左半分(8列×16行)を描けば左右対称に展開。'.' は透明。
 * rows: 人型テンプレートの一部の行だけ差し替え
 * px:   展開後に [x, y, 色キー] で点を追加（非対称な持ち物など）
 * ========================================================= */
(function (root) {
  'use strict';

  const HUMAN = [
    '........', '........', '.....ooo', '....ohhh', '...ohhhh', '...ohsss', '...oskss', '...ossss',
    '....osss', '..oocccc', '.osccccc', '.osocccc', '..ooaaaa', '...odddo', '...obbbo', '...ooooo'
  ];
  const DEMON = [
    '.o......', '.oo.....', '..oo.ooo', '...oohhh', '...ohhhh', '...ohhhh', '...ohkkh', '...ohhhh',
    '...ohmmm', '..oocccc', '.occcccc', 'occccccc', 'occccccd', '.occcddd', '.occdddd', '.ooooooo'
  ];

  const S = {
    slime: { half: [
      '........', '........', '........', '........', '........', '......oo', '....oogg', '...oggll',
      '..oggggg', '..oggwkg', '.ogggggg', '.ogggggg', '.ogggggm', '..oggggg', '...ooooo', '........'
    ], pal: { o: '#123d1f', g: '#4cd964', l: '#b8ffc8', w: '#ffffff', k: '#111111', m: '#1f6b33' } },

    monkey: { base: HUMAN, rows: {
      2: '........', 3: '....oooo', 4: '..oohhhh', 5: '.ohhhsss', 6: '..ohskss', 7: '...ossss',
      12: '..oohhhh'
    }, px: [[14, 11, 'h'], [15, 10, 'h'], [15, 9, 'h'], [14, 8, 'h']],
      pal: { o: '#2a170c', h: '#8b5a2b', s: '#e8c39e', k: '#111', c: '#a86a32', a: '#6b3e1f', d: '#8b5a2b', b: '#5a3416' } },

    farmer: { base: HUMAN, rows: { 1: '.....ooo', 2: '...otttt', 3: '.ooooooo', 4: '...ohhhh' },
      px: [[15, 4, 'w'], [14, 4, 'w'], [15, 5, 'b'], [15, 6, 'b'], [15, 7, 'b'], [15, 8, 'b'], [15, 9, 'b'], [15, 10, 'b'], [15, 11, 'b'], [15, 12, 'b']],
      pal: { o: '#2b1d0e', t: '#e8c35a', h: '#b8b8b8', s: '#f0c49a', k: '#111', c: '#c0392b', a: '#2e5ea8', d: '#2e5ea8', b: '#6b4423', w: '#cfd6dd' } },

    mage: { base: HUMAN, rows: {
      0: '.......o', 1: '......ot', 2: '.....ott', 3: '....ottt', 4: '..oaaaaa', 5: '...ossss',
      12: '..occccc', 13: '..occccc', 14: '..oddddd', 15: '..oooooo'
    }, px: [[0, 3, 'g'], [0, 4, 'b'], [0, 5, 'b'], [0, 6, 'b'], [0, 7, 'b'], [0, 8, 'b'], [0, 9, 'b'], [0, 10, 'b'], [0, 11, 'b'], [0, 12, 'b'], [0, 13, 'b'], [0, 14, 'b']],
      pal: { o: '#1a1030', t: '#5b3fb5', a: '#ffd84f', s: '#f5cda8', k: '#111', c: '#6f4fd6', d: '#3f2d8a', b: '#8b5a2b', g: '#5ff0ff' } },

    knight: { base: HUMAN, rows: { 3: '....ommm', 4: '...ommmm', 5: '...omsss', 6: '...omkss', 7: '...omsss', 8: '....omss' },
      px: [[0, 9, 'r'], [1, 9, 'r'], [2, 9, 'r'], [0, 10, 'r'], [1, 10, 'y'], [2, 10, 'r'], [0, 11, 'r'], [1, 11, 'y'], [2, 11, 'r'], [0, 12, 'r'], [1, 12, 'r'], [2, 12, 'r'], [1, 13, 'r']],
      pal: { o: '#1b1f2a', m: '#aab4c3', s: '#f2c8a2', k: '#111', c: '#c3ccd8', a: '#c0392b', d: '#6b7485', b: '#4a3524', r: '#c0392b', y: '#ffd84f' } },

    hero: { base: HUMAN,
      px: [[15, 2, 'w'], [15, 3, 'w'], [15, 4, 'w'], [15, 5, 'w'], [15, 6, 'w'], [15, 7, 'w'], [15, 8, 'w'], [14, 9, 'a'], [15, 9, 'a'], [15, 10, 'b']],
      pal: { o: '#151a2e', h: '#f2c14e', s: '#f5c9a0', k: '#111', c: '#2f6fdc', a: '#e0b030', d: '#28325e', b: '#6b3e1f', w: '#e8f0ff' } },

    devil: { base: HUMAN, rows: { 0: '...o....', 1: '...oo...', 2: '....oooo', 8: 'ow..osss', 9: 'wwoocccc', 10: 'wosccccc', 11: '.wsocccc' },
      pal: { o: '#12060a', h: '#1c1c1c', s: '#c0392b', k: '#ffe14f', c: '#3b1f4f', a: '#ffe14f', d: '#24122f', b: '#12060a', w: '#5a2a6b' } },

    dragon: { half: [
      '........', '.o......', '.oo.....', '..oo.ooo', '...ooggg', '..oggggg', '..ogykgg', '..oggggg',
      'ooogggll', 'owwoggll', 'owwwogll', '.owwogll', '..oogggg', '...ogggo', '...oggoo', '...ooo..'
    ], pal: { o: '#1a0a0a', g: '#d9342b', l: '#ffb347', y: '#ffe14f', k: '#111', w: '#8a1f1a' } },

    chick: { half: [
      '........', '........', '........', '........', '........', '.....oww', '....owwo', '....oyyy',
      '...oyyyy', '...oyyky', '...oyyyr', '...oyyyy', '...oyyyy', '....oyyy', '.....oro', '........'
    ], pal: { o: '#3a2a00', y: '#ffd84f', k: '#111', r: '#ff8c1a', w: '#ffffff' } },

    exking: { base: HUMAN, rows: { 1: '....g.g.', 2: '....gggg', 9: '.roocccc', 10: 'rosccccc', 11: 'rosocccc', 12: 'r.ooaaaa', 13: 'r..odddo' },
      pal: { o: '#0d0d14', g: '#ffd84f', h: '#d9d9e6', s: '#b9a6c9', k: '#ff4f4f', c: '#2b2140', a: '#ffd84f', d: '#1a1428', b: '#0d0d14', r: '#8a1020' } },

    /* 魔王（パレットは data.js 側の palette を使う） */
    weak: { base: DEMON, rows: { 0: '........', 1: '..o.....', 2: '...o.ooo' } },
    glutton: { base: DEMON, rows: { 8: '..ommmmm', 9: '.ooccccc', 10: 'occccccc', 13: 'occccddd', 14: 'occddddd' } },
    undying: { base: DEMON, rows: { 6: '...ohkkh', 7: '...ohhoh', 8: '...ohmhm' } },
    fate: { base: DEMON, px: [[7, 4, 'g'], [8, 4, 'g'], [7, 5, 'k'], [8, 5, 'k']] },
    true: { base: DEMON, rows: { 0: 'g.......', 1: 'go......', 2: '.goo.g.g', 3: '...ogggg' } },
    mid: { base: DEMON, rows: { 0: '........', 1: '........', 2: '..oooooo', 3: '..ogggg.', 4: '...ohhhh', 9: '.ooccccc', 10: 'occccccc' } },
    shadow: { base: DEMON, pal: { o: '#000', h: '#000', c: '#000', d: '#000', k: '#ff1f3f', m: '#000', g: '#000', r: '#000' } }
  };

  const ICONS = {
    sword: { p: ['......XX', '.....XXX', '....XXX.', 'Y..XXX..', '.YXXX...', '..YY....', '.Y..Y...', 'Y.......'], c: { X: '#e8f0ff', Y: '#e0b030' } },
    shield: { p: ['XXXXXXXX', 'XYYYYYYX', 'XYYXXYYX', 'XYXXXXYX', 'XYYXXYYX', '.XYYYYX.', '..XYYX..', '...XX...'], c: { X: '#ffd84f', Y: '#2f6fdc' } },
    boot: { p: ['..XXX...', '..XXX...', '..XYX...', '..XYX...', '..XYXXX.', '.XYYYYXX', '.XXXXXXX', '........'], c: { X: '#5a3416', Y: '#b07040' } },
    heart: { p: ['.XX..XX.', 'XYYXXYYX', 'XYYYYYYX', 'XYYYYYYX', '.XYYYYX.', '..XYYX..', '...XX...', '........'], c: { X: '#7a0f1f', Y: '#ff4f6b' } },
    map: { p: ['XXXXXXXX', 'XYYYYYYX', 'XYXYYYYX', 'XYYXYYYX', 'XYYYXYZX', 'XYYYYZYX', 'XYYYYYYX', 'XXXXXXXX'], c: { X: '#6b4423', Y: '#f1dca7', Z: '#d9342b' } },
    coin: { p: ['..XXXX..', '.XYYYYX.', 'XYYXXYYX', 'XYXYYYYX', 'XYXYYYYX', 'XYYXXYYX', '.XYYYYX.', '..XXXX..'], c: { X: '#a8740f', Y: '#ffd84f' } },
    moon: { p: ['...XXX..', '..XYYX..', '.XYYX...', '.XYX....', '.XYX....', '.XYYX...', '..XYYXXX', '...XXXX.'], c: { X: '#4a4a8a', Y: '#fff3a8' } },
    flag: { p: ['.X......', '.XYYYY..', '.XYYYYY.', '.XYYYY..', '.X......', '.X......', '.X......', 'XXX.....'], c: { X: '#8a8a8a', Y: '#4cd964' } },
    star: { p: ['...XX...', '...XX...', 'XXXYYXXX', '.XYYYYX.', '..XYYX..', '.XYXXYX.', '.XX..XX.', '........'], c: { X: '#a8740f', Y: '#ffd84f' } },
    bag: { p: ['..XXXX..', '...XX...', '.XXXXXX.', 'XYYYYYYX', 'XYYZZYYX', 'XYYYYYYX', 'XYYYYYYX', '.XXXXXX.'], c: { X: '#5a3416', Y: '#b07040', Z: '#ffd84f' } },
    book: { p: ['XXXXXXX.', 'XYYYYYXX', 'XYZZZYXX', 'XYYYYYXX', 'XYZZZYXX', 'XYYYYYXX', 'XXXXXXXX', '.XXXXXXX'], c: { X: '#3b1f4f', Y: '#b76bff', Z: '#ffd84f' } },
    shop: { p: ['XXXXXXXX', 'YZYZYZYZ', 'YZYZYZYZ', '.X....X.', '.X.WW.X.', '.X.WW.X.', '.X....X.', 'XXXXXXXX'], c: { X: '#6b4423', Y: '#d9342b', Z: '#ffffff', W: '#ffd84f' } },
    potion: { p: ['...XX...', '...YY...', '..XYYX..', '.XZZZZX.', 'XZZWZZZX', 'XZZZZZZX', 'XZZZZZZX', '.XXXXXX.'], c: { X: '#2a2a3a', Y: '#b07040', Z: '#4cd964', W: '#ffffff' } }
  };

  function expand(def) {
    let rows = (def.half || def.base).slice();
    if (def.rows) for (const k in def.rows) rows[+k] = def.rows[k];
    const grid = rows.map(r => { r = (r + '........').slice(0, 8); return (r + r.split('').reverse().join('')).split(''); });
    if (def.px) for (const [x, y, c] of def.px) grid[y][x] = c;
    return grid;
  }

  const cache = {};
  function draw(grid, pal, scale) {
    const h = grid.length, w = grid[0].length;
    const cv = root.document.createElement('canvas');
    cv.width = w * scale; cv.height = h * scale;
    const ctx = cv.getContext('2d');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = grid[y][x]; if (k === '.' || !pal[k]) continue;
      ctx.fillStyle = pal[k]; ctx.fillRect(x * scale, y * scale, scale, scale);
    }
    return cv.toDataURL();
  }

  const GS = {
    // id: キャラまたは魔王ID / palOverride: 魔王の配色 / silhouette: 未発見用
    sprite(id, palOverride, silhouette) {
      const key = id + (silhouette ? ':sil' : '');
      if (cache[key]) return cache[key];
      const def = S[id]; if (!def) return '';
      let pal = Object.assign({}, def.pal || {}, palOverride || {});
      if (silhouette) { const p = {}; for (const k in pal) p[k] = '#2a2440'; pal = p; }
      return (cache[key] = draw(expand(def), pal, 4));
    },
    icon(name) {
      const key = 'icon:' + name; if (cache[key]) return cache[key];
      const d = ICONS[name]; if (!d) return '';
      return (cache[key] = draw(d.p.map(r => r.split('')), d.c, 4));
    },
    img(src, cls, alt) { return `<img class="px ${cls || ''}" src="${src}" alt="${alt || ''}" draggable="false">`; }
  };
  root.GS = GS;
})(window);
