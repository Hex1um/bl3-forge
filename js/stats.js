/* BL3 FORGE - 装备属性提取
 * 说明：BL3 存档的序列号只保存物品构成（balance / 配件 / 等级 / 混乱 / 受福），
 * 并不保存游戏运行时计算出的伤害、射速、弹匣容量等最终数值。
 * 本模块提取所有「存档中真实存在或可由配件路径确定」的属性，并如实标注。
 */
(function (global) {
  'use strict';

  const ZH = global.ZH;

  const ELEMENTS = [
    { re: /Fire|Incendiary|_Ele_Fire|HeatFirerate|FireStorm/i, zh: '火焰', color: '#ff7a3d' },
    { re: /Cryo|Ice|Frost|_Ele_Cryo/i, zh: '冰霜', color: '#79d9f5' },
    { re: /Shock|Electric|ShockWave|_Ele_Shock/i, zh: '电击', color: '#c39bff' },
    { re: /Corrosive|Acid|_Ele_Corrosive/i, zh: '腐蚀', color: '#9fd44b' },
    { re: /Radiation|Rad|_Ele_Radiation/i, zh: '辐射', color: '#7fe08a' },
  ];

  // 制造商特性（来自官方厂商介绍，帮助理解配件带来的行为）
  const MFR_TRAITS = {
    ATL: '可标记敌人并发射追踪子弹',
    JAK: '对弱点命中造成高额伤害，射速较慢',
    TOR: '普通/粘弹双模式，粘弹可引爆',
    DAL: '可在多种射击模式间切换',
    MAL: '元素伤害，可在两种元素间切换',
    CVS: '无限弹匣，持续开火会过热',
    TED: '换弹时像手雷一样扔出武器',
    VLA: '极高射速，可加装战术部件',
    HW: '精度高，瞄准时生成护盾',
    PS: '护盾制造商：高容量与特殊防御',
    AN: '护盾制造商：快速充能与额外属性',
    ERI: '伊瑞德科技：制造者等高能武器',
  };

  const SLOT_LABELS = {
    Barrel: '枪管', Mag: '弹匣', Scope: '瞄具', Stock: '枪托', Grip: '握把',
    Foregrip: '前握把', Body: '枪身', Tracker: '追踪器', Elemental: '元素',
    Prefix: '前缀', Material: '材质', Ability: '技能', Behavior: '行为',
    Augment: '增效', PrimaryStats: '主属性', SecondaryStats: '副属性', Rarity: '稀有度',
  };

  function escapeHtml(text) {
    return String(text == null ? '' : text).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function allPaths(item) {
    const parts = (item.parts || []).map(p => p.path || '').join(' ');
    const generics = (item.generics || []).map(p => p.path || '').join(' ');
    return parts + ' ' + generics;
  }

  function elements(item) {
    const text = allPaths(item);
    return ELEMENTS.filter(e => e.re.test(text)).map(e => ({ zh: e.zh, color: e.color }));
  }

  function slotSummary(item) {
    const out = [];
    for (const part of (item.parts || [])) {
      const path = part.path || '';
      let slot = '';
      for (const key of Object.keys(SLOT_LABELS)) {
        if (new RegExp(key, 'i').test(path)) { slot = SLOT_LABELS[key]; break; }
      }
      if (slot) out.push({ slot, name: part.name || ZH.partName(path, '') });
    }
    // 每个槽位只显示第一个（主要配件）
    const seen = new Set();
    return out.filter(x => (seen.has(x.slot) ? false : (seen.add(x.slot), true))).slice(0, 8);
  }

  function anointments(item) {
    return (item.generics || [])
      .map(p => p.name || p.path || '')
      .filter(n => !/MayhemLevel/i.test(n))
      .slice(0, 6);
  }

  function mayhem(item) {
    const g = (item.generics || []).map(p => p.path || '').join(' ');
    const m = g.match(/MayhemLevel_(\d+)/i);
    return m ? Number(m[1]) : 0;
  }

  // 制造商识别：优先 balance 路径（item.manufacturer 可能是默认占位值），
  // 仅当 balance 无法识别时才回退到 manufacturer 路径
  function mfrCode(item) {
    return ZH.manufacturerCode(item.balance) || ZH.manufacturerCode(item.manufacturer);
  }

  function mfrTrait(item) {
    return MFR_TRAITS[mfrCode(item)] || '';
  }

  // 生成属性面板 HTML
  function panel(item, entry) {
    if (!item) return '';
    const type = (entry && entry.type) || '装备';
    const rarity = ZH.rarityInfo(item.balance, entry && entry.name);
    const mfr = ZH.manufacturerName(mfrCode(item) ? (item.balance || item.manufacturer) : (item.manufacturer || item.balance));
    const els = elements(item);
    const slots = slotSummary(item);
    const anoints = anointments(item);
    const mLevel = mayhem(item);
    const trait = mfrTrait(item);

    const elHtml = els.length
      ? els.map(e => `<span class="stat-element" style="--el:${e.color}">${escapeHtml(e.zh)}</span>`).join('')
      : '<span class="stat-muted">无元素</span>';

    const slotHtml = slots.length
      ? slots.map(s => `<div class="stat-slot"><b>${escapeHtml(s.slot)}</b><span>${escapeHtml(s.name)}</span></div>`).join('')
      : '<div class="stat-muted">无可识别的关键槽位</div>';

    const anointHtml = anoints.length
      ? anoints.map(a => `<div class="stat-anoint">· ${escapeHtml(a)}</div>`).join('')
      : '<div class="stat-muted">无受福 / 通用词条</div>';

    return `
      <div class="stat-panel">
        <div class="stat-panel-head">
          <h4>装备属性</h4>
          <span class="stat-note">存档可解析信息</span>
        </div>
        <div class="stat-grid">
          <div class="stat-cell"><span>物品等级</span><b>${item.level || 1}</b></div>
          <div class="stat-cell"><span>混乱等级</span><b>${mLevel}</b></div>
          <div class="stat-cell"><span>重铸次数</span><b>${item.rerolled || 0}</b></div>
          <div class="stat-cell"><span>稀有度</span><b style="color:${rarity.color}">${escapeHtml(rarity.label)}</b></div>
          <div class="stat-cell"><span>制造商</span><b>${escapeHtml(mfr)}</b></div>
          <div class="stat-cell"><span>配件数量</span><b>${(item.parts || []).length}</b></div>
          <div class="stat-cell"><span>通用词条</span><b>${(item.generics || []).length}</b></div>
          <div class="stat-cell"><span>序列号版本</span><b>v${item.version}</b></div>
        </div>
        <div class="stat-block">
          <div class="stat-block-title">元素属性</div>
          <div class="stat-elements">${elHtml}</div>
        </div>
        <div class="stat-block">
          <div class="stat-block-title">关键配件槽位</div>
          <div class="stat-slots">${slotHtml}</div>
        </div>
        <div class="stat-block">
          <div class="stat-block-title">受福 / 通用词条</div>
          <div class="stat-anoints">${anointHtml}</div>
        </div>
        ${trait ? `<div class="stat-trait"><b>厂商特性</b> ${escapeHtml(trait)}</div>` : ''}
        <div class="stat-disclaimer">伤害、射速、弹匣容量等战斗数值由游戏在读取存档时按配件与等级实时计算，<b>并不保存在存档中</b>，因此无法从存档读出。以上为存档中真实存储或由配件路径确定的信息。</div>
      </div>
    `;
  }

  global.ItemStats = { panel, elements, slotSummary, anointments, mayhem, mfrTrait };
})(window);
