/* BL3 FORGE - 根据配件与稀有度绘制枪械 / 装备预览图（纯 SVG） */
(function (global) {
  'use strict';

  const ZH = global.ZH;
  let uid = 0;

  const MFR_COLORS = {
    阿特拉斯: ['#b3122e', '#ff6b5e'], 雅各布斯: ['#7b4a23', '#d9a45b'],
    托格: ['#8f1e12', '#ff7a3d'], 达尔: ['#3f6b4a', '#8fd6a0'],
    马里旺: ['#5a2e8a', '#c99bff'], 秘藏之子: ['#8a4b1e', '#ffb066'],
    泰迪尔: ['#176b70', '#5fe0d8'], 弗拉多夫: ['#8e1f1f', '#ff6b6b'],
    亥伯龙: ['#31506b', '#8ab8df'], 潘戈林: ['#6b5526', '#d8c06a'],
    安申: ['#2d6673', '#7bd6e8'], 伊瑞德: ['#3b2f7a', '#a99bff'],
  };

  function esc(text) {
    return String(text == null ? '' : text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function flags(item) {
    const paths = (item.parts || []).map(p => p.path || '').join(' ');
    const generics = (item.generics || []).map(p => p.path || '').join(' ');
    return {
      scope: /Scope/i.test(paths),
      stock: /Stock/i.test(paths),
      tracker: /Tracker/i.test(paths),
      elemental: /Elemental|Ele_/i.test(paths),
      longBarrel: /Barrel_0[23]|Barrel_ETech|Sniper/i.test(paths),
      bigMag: /Mag_0[23]|Mag_Extended/i.test(paths),
      foregrip: /Foregrip/i.test(paths),
      mayhem: /MayhemLevel_(\d+)/i.exec(generics),
    };
  }

  function defs(id, dark, light, rarity) {
    return `<defs>
      <linearGradient id="gp-metal-${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${light}"/><stop offset="55%" stop-color="${dark}"/><stop offset="100%" stop-color="#10151d"/>
      </linearGradient>
      <linearGradient id="gp-rarity-${id}" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="${rarity.color}" stop-opacity=".25"/>
        <stop offset="50%" stop-color="${rarity.color}" stop-opacity=".95"/>
        <stop offset="100%" stop-color="${rarity.color}" stop-opacity=".25"/>
      </linearGradient>
      <filter id="gp-glow-${id}" x="-30%" y="-80%" width="160%" height="260%">
        <feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
      <pattern id="gp-grid-${id}" width="32" height="32" patternUnits="userSpaceOnUse">
        <path d="M32 0H0V32" fill="none" stroke="#ffffff" stroke-opacity=".045"/>
      </pattern>
    </defs>`;
  }

  function mfrLabel(item) {
    // 优先用 balance 路径：item.manufacturer 可能是默认占位值（如 Currency）
    const code = ZH.manufacturerCode(item.balance) || ZH.manufacturerCode(item.manufacturer);
    return ZH.manufacturerName(code ? (item.balance || item.manufacturer) : (item.manufacturer || item.balance));
  }

  function gunSvg(item, entry, id) {
    const mfr = mfrLabel(item);
    const [dark, light] = MFR_COLORS[mfr] || ['#334155', '#94a3b8'];
    const rarity = ZH.rarityInfo(item.balance, entry.name);
    const type = entry.type || '枪械';
    const f = flags(item);
    const barrelEnd = f.longBarrel ? 560 : 520;
    const magH = f.bigMag ? 68 : 52;

    return `<svg class="gun-preview" viewBox="0 0 680 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="枪械预览">
      ${defs(id, dark, light, rarity)}
      <rect width="680" height="250" rx="12" fill="#0b1017"/>
      <rect width="680" height="250" rx="12" fill="url(#gp-grid-${id})"/>
      <g transform="translate(14,22)">
        <!-- 稀有度底光 -->
        <ellipse cx="330" cy="150" rx="270" ry="18" fill="url(#gp-rarity-${id})" opacity=".55" filter="url(#gp-glow-${id})"/>

        ${f.stock ? `
        <path d="M42 96 L118 104 L138 126 L118 150 L42 158 L58 128 Z" fill="url(#gp-metal-${id})" stroke="${light}" stroke-width="2"/>
        <path d="M52 112 L108 118 L118 128 L108 140 L52 146 Z" fill="#0d131b" opacity=".55"/>` : ''}

        <!-- 枪身 -->
        <rect x="136" y="86" width="204" height="64" rx="10" fill="url(#gp-metal-${id})" stroke="${light}" stroke-width="2"/>
        <rect x="154" y="96" width="92" height="16" rx="4" fill="#0b1017" opacity=".65"/>
        <circle cx="315" cy="118" r="13" fill="#0b1017" stroke="${rarity.color}" stroke-width="3"/>
        <text x="315" y="123" text-anchor="middle" fill="${rarity.color}" font-size="11" font-weight="700">${esc(mfr.slice(0, 1))}</text>

        <!-- 握把 -->
        <path d="M186 150 L228 150 L244 205 L204 205 Z" fill="url(#gp-metal-${id})" stroke="${light}" stroke-width="2"/>
        <path d="M200 166 L224 166 L232 194 L208 194 Z" fill="#0b1017" opacity=".5"/>

        <!-- 弹匣 -->
        <rect x="286" y="150" width="44" height="${magH}" rx="6" fill="url(#gp-metal-${id})" stroke="${light}" stroke-width="2"/>
        <path d="M292 170 H324 M292 184 H324 M292 198 H324" stroke="#0b1017" stroke-width="3" opacity=".5"/>

        <!-- 枪管 -->
        <rect x="340" y="101" width="${barrelEnd - 340}" height="20" rx="5" fill="url(#gp-metal-${id})" stroke="${light}" stroke-width="2"/>
        <rect x="${barrelEnd}" y="94" width="30" height="34" rx="5" fill="#151d28" stroke="${light}" stroke-width="2"/>
        <path d="M${barrelEnd + 6} 100 H${barrelEnd + 24} M${barrelEnd + 6} 108 H${barrelEnd + 24} M${barrelEnd + 6} 116 H${barrelEnd + 24}" stroke="${rarity.color}" stroke-width="2" opacity=".8"/>

        ${f.foregrip ? `<path d="M382 122 L410 122 L418 152 L390 152 Z" fill="url(#gp-metal-${id})" stroke="${light}" stroke-width="2"/>` : ''}

        ${f.scope ? `
        <rect x="208" y="58" width="104" height="22" rx="6" fill="#111925" stroke="${light}" stroke-width="2"/>
        <circle cx="220" cy="69" r="10" fill="#0a0f16" stroke="${rarity.color}" stroke-width="2"/>
        <circle cx="300" cy="69" r="10" fill="#0a0f16" stroke="${rarity.color}" stroke-width="2"/>
        <rect x="250" y="48" width="22" height="10" rx="3" fill="#111925" stroke="${light}"/>` : ''}

        ${f.tracker ? `<circle cx="470" cy="70" r="12" fill="#111925" stroke="${light}" stroke-width="2"/><circle cx="470" cy="70" r="5" fill="${rarity.color}"/>` : ''}
        ${f.elemental ? `<path d="M350 132 H${barrelEnd}" stroke="${rarity.color}" stroke-width="6" opacity=".65" filter="url(#gp-glow-${id})"/>` : ''}

        <path d="M136 86 H340" stroke="url(#gp-rarity-${id})" stroke-width="4" filter="url(#gp-glow-${id})"/>
      </g>
      <text x="22" y="238" fill="#8b9bb0" font-size="12">${esc(mfr)} · ${esc(type)} · ${esc(rarity.label)}</text>
      <text x="658" y="238" text-anchor="end" fill="#8b9bb0" font-size="12">${f.mayhem ? '混乱 ' + f.mayhem[1] : '无混乱'} · ${(item.parts || []).length} 个配件</text>
    </svg>`;
  }

  function gearSvg(item, entry, id) {
    const rarity = ZH.rarityInfo(item.balance, entry.name);
    const mfr = mfrLabel(item);
    const type = entry.type || '装备';
    const shape = /护盾/.test(type)
      ? `<path d="M340 40 L470 82 L452 160 L340 208 L228 160 L210 82 Z" fill="url(#gp-metal-${id})" stroke="${rarity.color}" stroke-width="4" filter="url(#gp-glow-${id})"/><path d="M340 70 L420 98 L408 150 L340 180 L272 150 L260 98 Z" fill="#0b1017" opacity=".55"/>`
      : /手雷/.test(type)
        ? `<circle cx="340" cy="124" r="72" fill="url(#gp-metal-${id})" stroke="${rarity.color}" stroke-width="4" filter="url(#gp-glow-${id})"/><path d="M340 52 Q390 20 418 44" fill="none" stroke="${lightStroke(rarity)}" stroke-width="6"/><circle cx="422" cy="42" r="10" fill="none" stroke="${lightStroke(rarity)}" stroke-width="4"/>`
        : /神器/.test(type)
          ? `<path d="M340 34 L430 90 L408 176 L340 212 L272 176 L250 90 Z" fill="url(#gp-metal-${id})" stroke="${rarity.color}" stroke-width="4" filter="url(#gp-glow-${id})"/><path d="M340 34 L340 212 M250 90 L430 90 M272 176 L408 176" stroke="#0b1017" stroke-width="3" opacity=".5"/>`
          : `<path d="M340 34 L446 124 L340 214 L234 124 Z" fill="url(#gp-metal-${id})" stroke="${rarity.color}" stroke-width="4" filter="url(#gp-glow-${id})"/><circle cx="340" cy="124" r="34" fill="#0b1017" stroke="${rarity.color}" stroke-width="3"/>`;

    return `<svg class="gun-preview" viewBox="0 0 680 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="装备预览">
      ${defs(id, '#334155', '#94a3b8', rarity)}
      <rect width="680" height="250" rx="12" fill="#0b1017"/>
      <rect width="680" height="250" rx="12" fill="url(#gp-grid-${id})"/>
      ${shape}
      <text x="22" y="238" fill="#8b9bb0" font-size="12">${esc(mfr)} · ${esc(type)} · ${esc(rarity.label)}</text>
      <text x="658" y="238" text-anchor="end" fill="#8b9bb0" font-size="12">${(item.parts || []).length} 个配件</text>
    </svg>`;
  }

  function lightStroke(rarity) {
    return rarity.glow || rarity.color;
  }

  function svg(item, entry) {
    if (!item) return '';
    const id = ++uid;
    const type = entry && entry.type ? entry.type : '';
    const isGun = /步枪|冲锋|手枪|霰弹|狙击|重武器/.test(type);
    return isGun ? gunSvg(item, entry, id) : gearSvg(item, entry, id);
  }

  global.GunPreview = { svg };
})(window);
