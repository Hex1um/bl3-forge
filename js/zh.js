/* BL3 FORGE - 中文名称与稀有度映射 */
(function (global) {
  'use strict';

  // 译名依据：无主之地3 简中官方/社区通用译名（B站 BWIKI、游侠、17173 一致）
  // Atlas=阿特拉斯  Jakobs=雅各布斯  Torgue=托格  Dahl=达尔  Maliwan=马里旺
  // COV=秘藏之子  Tediore=泰迪尔  Vladof=弗拉多夫  Hyperion=亥伯龙
  // Pangolin=潘戈林  Anshin=安申  Eridian=伊瑞德
  const MANUFACTURERS = {
    ATL: '阿特拉斯', JAK: '雅各布斯', TOR: '托格', DAL: '达尔', MAL: '马里旺',
    COV: '秘藏之子', TED: '泰迪尔', VLA: '弗拉多夫', HW: '亥伯龙', HYP: '亥伯龙',
    PS: '潘戈林', AN: '安申', ERI: '伊瑞德', CVS: '秘藏之子',
  };

  const TYPES = {
    AR: '突击步枪', SR: '狙击步枪', SG: '霰弹枪', SM: '冲锋枪', PS: '手枪',
    HW: '重武器', GRENADE: '手雷', SHIELD: '护盾', COM: '职业模组', ARTIFACT: '神器',
  };

  const SLOT_ZH = {
    StockMod: '枪托模块', Foregrip: '前握把', Barrel: '枪管', Body: '枪身', Grip: '握把',
    Mag: '弹匣', Scope: '瞄具', Stock: '枪托', Tracker: '追踪器', Elemental: '元素',
    Material: '材质', Prefix: '前缀', Rarity: '稀有度', Ability: '技能',
    SecondaryStats: '副属性', PrimaryStats: '主属性', Behavior: '行为', Augment: '增效',
    Skin: '外观', 混乱等级: '混乱等级', 通用: '通用', 未知: '未知', 特殊: '特殊',
  };

  // 稀有度简中标准：传奇 / 史诗 / 稀有 / 罕见 / 普通
  const RARITY = {
    legendary: { label: '传奇', color: '#ff9d2e', glow: '#ffb43a' },
    epic: { label: '史诗', color: '#b06bff', glow: '#b06bff' },
    rare: { label: '稀有', color: '#4f8cff', glow: '#4f8cff' },
    uncommon: { label: '罕见', color: '#6ee7a8', glow: '#6ee7a8' },
    common: { label: '普通', color: '#8b9bb0', glow: '#8b9bb0' },
  };

  const ITEM_OVERRIDES = {
    'Rubber Cheddar Shredder': '橡胶切达碎纸机',
    'Blue Badass Combuster': '蓝色恶棍燃烧者',
    'Blue Vladof Pistol': '蓝色弗拉多夫手枪',
    'Blue COV Pistol': '蓝色 COV 手枪',
    'Blue Dahl Pistol': '蓝色达尔手枪',
    'Blue Dahl Sniper Rifle': '蓝色达尔狙击步枪',
    'Purple Vladof AR': '紫色弗拉多夫突击步枪',
    'The Killing Word': '杀戮箴言',
    'ECHO-2': '回声-2',
    'CustomHead Beastmaster 5': '兽王头饰 5',
    'The Dictator': '独裁者',
    'Hellwalker': '地狱行者',
    'Flakker': '火焰喷射器',
    'Lyuda': '柳德米拉',
    'The Bee': '蜜蜂护盾',
    'Transformer': '变形者护盾',
    'Sand Hawk': '沙鹰',
    'Infinity': '无限手枪',
    'Poor and Greedy': '贫穷与贪婪',
    'Occultation': '秘仪',
    'Monarch': '君主',
    'Recursion': '递归',
    'Reflux': '回流',
    'Plaguebearer': '瘟疫使者',
    'Backburner': '回燃',
    'Cutsman': '切割者',
    'Ten Gallon': '十加仑',
    'Nine Volt': '九伏特',
    'Sledgehammer': '大锤',
    'Unforgiven': '不可饶恕',
    'Wagon Wheel': '马车之轮',
    'The Butcher': '屠夫',
    'Red Line': '红线',
    'Storm': '风暴',
  };

  const WORD_REPLACEMENTS = [
    [/Blue/gi, '蓝色'], [/Purple/gi, '紫色'], [/Red/gi, '红色'], [/Green/gi, '绿色'],
    [/White/gi, '白色'], [/Yellow/gi, '黄色'], [/Orange/gi, '橙色'], [/Black/gi, '黑色'],
    [/Legendary/gi, '传奇'], [/Unique/gi, '专属'], [/Epic/gi, '史诗'], [/Rare/gi, '稀有'],
    [/Uncommon/gi, '罕见'], [/Common/gi, '普通'], [/Badass/gi, '恶棍'],
    [/Assault Rifle/gi, '突击步枪'], [/Sniper Rifle/gi, '狙击步枪'],
    [/Shotgun/gi, '霰弹枪'], [/Pistol/gi, '手枪'], [/Grenade Mod/gi, '手雷模组'],
    [/Grenade/gi, '手雷'], [/Class Mod/gi, '职业模组'], [/Shield/gi, '护盾'],
    [/Artifact/gi, '神器'], [/SMG/gi, '冲锋枪'], [/Heavy/gi, '重武器'],
    [/Atlas/gi, '阿特拉斯'], [/Jakobs/gi, '雅各布斯'], [/Torgue/gi, '托格'],
    [/Dahl/gi, '达尔'], [/Maliwan/gi, '马里旺'], [/Tediore/gi, '泰迪尔'],
    [/Vladof/gi, '弗拉多夫'], [/Hyperion/gi, '亥伯龙'], [/Pangolin/gi, '潘戈林'],
    [/Anshin/gi, '安申'], [/Eridian/gi, '伊瑞德'], [/Children Of The Vault/gi, '秘藏之子'],
  ];

  const MFR_ALIASES = { DAHL: 'DAL', HYP: 'HW', HYPERION: 'HW', COV: 'CVS', CHILDRENOFTHEVAULT: 'CVS', ATLAS: 'ATL', JAKOBS: 'JAK', TORGUE: 'TOR', MALIWAN: 'MAL', TEDIORE: 'TED', VLADOF: 'VLA', PANGOLIN: 'PS', ANSHIN: 'AN', ERIDIAN: 'ERI' };
  const MFR_DIRS = { ATLAS: 'ATL', JAKOBS: 'JAK', TORGUE: 'TOR', DAHL: 'DAL', MALIWAN: 'MAL', COV: 'CVS', TEDIORE: 'TED', VLADOF: 'VLA', HYPERION: 'HW', PANGOLIN: 'PS', ANSHIN: 'AN', ERIDIAN: 'ERI' };

  function manufacturerCode(path) {
    const text = String(path || '');
    // 1) 优先从路径中的厂商目录名判定，避免把槽位码 PS/DAL 误当厂商
    //    （如 /Weapons/Pistols/Tediore/ 中的 PS 是手枪槽位，Tediore 才是厂商）
    const dirs = text.match(/(?:Weapons|Shields|GrenadeMods|ClassMods|Artifacts|Manufacturers)\/[A-Za-z]+\/([A-Za-z]+)/i);
    if (dirs) {
      // 逐级目录检查厂商名
      const segments = text.split('/');
      for (let i = segments.length - 1; i >= 0; i--) {
        const key = segments[i].toUpperCase();
        if (MFR_DIRS[key]) return MFR_DIRS[key];
      }
    }
    const m = text.match(/Manufacturers\/([^/.]+)/i);
    if (m) {
      const key = m[1].toUpperCase();
      // Manufacturers/_Design/Dahl.Dahl 这类路径，目录名是 _Design，
      // 真正厂商名在文件名，先尝试文件名，再回退目录名
      if (MFR_ALIASES[key] && MANUFACTURERS[MFR_ALIASES[key]]) return MFR_ALIASES[key];
      const file = text.split('/').pop().split('.')[0].toUpperCase();
      if (MFR_ALIASES[file] && MANUFACTURERS[MFR_ALIASES[file]]) return MFR_ALIASES[file];
      return MFR_DIRS[file] || '';
    }
    // 2) 文件名中的厂商全名（护盾/手雷路径无厂商目录，如 InvBalD_Shield_Anshin）
    const file = text.split('/').pop();
    for (const [name, code] of Object.entries(MFR_DIRS)) {
      if (new RegExp(name, 'i').test(file)) return code;
    }
    // 3) 回退到 _XX_ 短码，但排除已知槽位码冲突（PS 单独出现时不可靠）
    let code = (text.match(/_([A-Z]{2,4})_/) || [])[1];
    if (code && MANUFACTURERS[code]) return code;
    if (code && MFR_ALIASES[code] && MANUFACTURERS[MFR_ALIASES[code]]) return MFR_ALIASES[code];
    return '';
  }

  function manufacturerName(path) {
    const code = manufacturerCode(path);
    return MANUFACTURERS[code] || code || '未知';
  }

  function typeCode(path) {
    const text = String(path || '').toUpperCase();
    if (/ASSAULTRIFLE|_AR_/.test(text)) return 'AR';
    if (/SNIPER|_SR_/.test(text)) return 'SR';
    if (/SHOTGUN|_SG_/.test(text)) return 'SG';
    if (/SMG|_SM_/.test(text)) return 'SM';
    if (/PISTOL|_PS_/.test(text)) return 'PS';
    if (/HEAVY|_HW_/.test(text)) return 'HW';
    if (/GRENADE/.test(text)) return 'GRENADE';
    if (/SHIELD/.test(text)) return 'SHIELD';
    if (/CLASSMOD/.test(text)) return 'COM';
    if (/ARTIFACT/.test(text)) return 'ARTIFACT';
    return '';
  }

  function slotZh(path) {
    const text = String(path || '');
    for (const key of Object.keys(SLOT_ZH)) {
      if (text.toLowerCase().includes(key.toLowerCase())) return SLOT_ZH[key];
    }
    if (/MayhemLevel/i.test(text)) return '混乱等级';
    return '通用';
  }

  function itemName(raw, path) {
    const name = String(raw || '').trim();
    if (!name) return '未知物品';
    if (ITEM_OVERRIDES[name]) return ITEM_OVERRIDES[name];
    let out = name;
    for (const [re, replacement] of WORD_REPLACEMENTS) out = out.replace(re, replacement);
    if (out === name && path) {
      const mfr = manufacturerName(path);
      const type = TYPES[typeCode(path)];
      if (mfr && type) return mfr + ' ' + type;
    }
    return out;
  }

  function partName(path, raw) {
    const text = String(path || '');
    const friendly = String(raw || '');
    if (friendly && ITEM_OVERRIDES[friendly]) return ITEM_OVERRIDES[friendly];
    if (friendly && /[\u4e00-\u9fa5]/.test(friendly)) return friendly;

    const slot = slotZh(text);
    const mfr = manufacturerName(text);
    const type = TYPES[typeCode(text)];
    const short = text.split('/').pop().split('.')[0].replace(/^Part_/, '');

    // 专属配件：优先显示友好名 + 槽位
    if (friendly && /[\u4e00-\u9fa5]/.test(friendly)) return friendly;
    if (friendly && !/^Part_/.test(friendly) && friendly.length < 30) {
      return friendly + ' · ' + slot;
    }
    const suffix = short.replace(new RegExp('^' + (manufacturerCode(text) || 'ZZZZ') + '_?', 'i'), '');
    return [mfr, type, slot, suffix].filter(Boolean).join(' ');
  }

  function rarity(path, name) {
    const text = ((path || '') + ' ' + (name || '')).toLowerCase();
    if (/legendary|_lgd_|传奇/.test(text)) return 'legendary';
    if (/epic|史诗/.test(text)) return 'epic';
    if (/rare|稀有/.test(text)) return 'rare';
    if (/uncommon|罕见/.test(text)) return 'uncommon';
    if (/_unique\/|unique|专属/.test(text)) return 'legendary';
    return 'common';
  }

  function rarityInfo(path, name) {
    return RARITY[rarity(path, name)];
  }

  global.ZH = {
    MANUFACTURERS, TYPES, SLOT_ZH, RARITY,
    manufacturerCode, manufacturerName, typeCode, slotZh,
    itemName, partName, rarity, rarityInfo,
  };
})(window);
