/* BL3 FORGE - 界面逻辑 */
(function () {
  'use strict';

  const B = window.BL3;
  const D = B.DB;
  const $ = id => document.getElementById(id);

  const S = {
    save: null,
    kind: 'character',
    fileName: '',
    entries: [],
    selected: -1,
    dirty: false,
    partsLimit: 150,
    picker: null,
  };

  const AMMO_NAMES = { AR: '突击步枪', GRENADE: '手雷', HEAVY: '重武器', PISTOL: '手枪', SMG: '冲锋枪', SHOTGUN: '霰弹枪', SNIPER: '狙击枪' };
  const PROFILE_SDU = [
    { path: '/Game/Pickups/SDU/SDU_LostLoot.SDU_LostLoot', name: '遗失物品', max: 10 },
    { path: '/Game/Pickups/SDU/SDU_Bank.SDU_Bank', name: '银行', max: 28 },
  ];

  /* ---------- 通用 UI ---------- */

  function toast(message, type) {
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = message;
    $('toastStack').appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 250); }, 3200);
  }

  function guard(fn) {
    return function () {
      try { fn.apply(this, arguments); }
      catch (e) { console.error(e); toast(e.message || String(e), 'err'); }
    };
  }

  function markDirty() {
    S.dirty = true;
    $('btnSave').disabled = false;
    $('btnSaveAs').disabled = false;
  }

  function requireCharacter() {
    if (!S.save || S.kind !== 'character') throw new Error('请先打开一个角色存档（数字命名的 .sav）');
    return S.save;
  }

  function requireProfile() {
    if (!S.save || S.kind !== 'profile') throw new Error('请先打开 profile.sav');
    return S.save;
  }

  function download(bytes, name) {
    const blob = new Blob([bytes], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadText(text, name) {
    download(new TextEncoder().encode(text), name);
  }

  function showModal(title, bodyHtml, footHtml) {
    $('modalTitle').textContent = title;
    $('modalBody').innerHTML = bodyHtml;
    $('modalFoot').innerHTML = footHtml || '';
    $('modal').hidden = false;
  }

  function hideModal() {
    $('modal').hidden = true;
    S.picker = null;
  }

  /* ---------- 字段辅助 ---------- */

  function currency(hash) {
    if (!S.save) return 0;
    for (const field of B.getFields(S.save.msg, 9)) {
      const inner = B.pbDecode(field.value);
      if (B.getUint(inner, 1) === hash) return B.getInt(inner, 2);
    }
    return 0;
  }

  function setCurrency(hash, value) {
    for (const field of B.getFields(S.save.msg, 9)) {
      const inner = B.pbDecode(field.value);
      if (B.getUint(inner, 1) === hash) {
        B.setInt(inner, 2, value);
        field.value = B.pbEncode(inner);
        return;
      }
    }
    const inner = [];
    B.setUint(inner, 1, hash);
    B.setInt(inner, 2, value);
    S.save.msg.push({ no: 9, wire: 2, value: B.pbEncode(inner) });
  }

  function ammoValues() {
    const out = new Map();
    for (const field of B.getFields(S.save.msg, 5)) {
      const inner = B.pbDecode(field.value);
      out.set(B.getString(inner, 2), B.getFloat(inner, 1));
    }
    return out;
  }

  function setAmmo(path, value) {
    for (const field of B.getFields(S.save.msg, 5)) {
      const inner = B.pbDecode(field.value);
      if (B.getString(inner, 2) === path) {
        B.setFloat(inner, 1, value);
        field.value = B.pbEncode(inner);
        return;
      }
    }
    const inner = [];
    B.setFloat(inner, 1, value);
    B.setString(inner, 2, path);
    S.save.msg.push({ no: 5, wire: 2, value: B.pbEncode(inner) });
  }

  function sduValues() {
    const out = new Map();
    for (const field of B.getFields(S.save.msg, 29)) {
      const inner = B.pbDecode(field.value);
      out.set(B.getString(inner, 2), B.getInt(inner, 1));
    }
    return out;
  }

  function setSdu(path, value) {
    for (const field of B.getFields(S.save.msg, 29)) {
      const inner = B.pbDecode(field.value);
      if (B.getString(inner, 2) === path) {
        B.setInt(inner, 1, value);
        field.value = B.pbEncode(inner);
        return;
      }
    }
    const inner = [];
    B.setInt(inner, 1, value);
    B.setString(inner, 2, path);
    S.save.msg.push({ no: 29, wire: 2, value: B.pbEncode(inner) });
  }

  function guardian() {
    const bytes = B.getBytes(S.save.msg, S.kind === 'profile' ? 146 : 57);
    return bytes ? B.pbDecode(bytes) : [];
  }

  function writeGuardian(msg) {
    B.setBytes(S.save.msg, S.kind === 'profile' ? 146 : 57, B.pbEncode(msg));
  }

  function setStat(path, value) {
    for (const field of B.getFields(S.save.msg, 8)) {
      const inner = B.pbDecode(field.value);
      if (B.getString(inner, 2) === path) {
        B.setInt(inner, 1, value);
        field.value = B.pbEncode(inner);
        return;
      }
    }
    const inner = [];
    B.setInt(inner, 1, value);
    B.setString(inner, 2, path);
    S.save.msg.push({ no: 8, wire: 2, value: B.pbEncode(inner) });
  }

  function setMayhemPlaythrough(level) {
    B.setUint(S.save.msg, 49, level == null ? 0 : level);
    for (const field of B.getFields(S.save.msg, 53)) {
      const inner = B.pbDecode(field.value);
      B.setInt(inner, 2, level == null ? 0 : level);
      field.value = B.pbEncode(inner);
    }
  }

  /* ---------- 载入 / 保存 ---------- */

  function loadSave(buffer, name) {
    const save = B.openSave(buffer);
    S.save = save;
    S.fileName = name;
    S.entries = [];
    S.selected = -1;
    S.dirty = false;
    S.kind = (save.type || '').includes('profile') ? 'profile' : 'character';

    $('fileName').textContent = name;
    $('fileMeta').textContent = (save.header.sgType || '') + ' · ' + (buffer.byteLength / 1024).toFixed(1) + ' KB';
    $('fileInfo').classList.add('loaded');
    $('btnSave').disabled = true;
    $('btnSaveAs').disabled = true;

    if (S.kind === 'profile') {
      switchTab('profile');
      refreshProfile();
      toast('已载入全局档案', 'ok');
    } else {
      switchTab('general');
      refreshGeneral();
      refreshInventory();
      toast('已载入角色存档 · ' + (B.getString(save.msg, 43) || '未命名'), 'ok');
    }
  }

  function saveCurrent(as) {
    if (!S.save) throw new Error('还没有载入存档');
    const bytes = B.writeSave(S.save);
    let name = S.fileName || 'edited.sav';
    if (as) {
      const input = window.prompt('另存为文件名：', name);
      if (!input) return;
      name = input;
    }
    download(bytes, name);
    S.dirty = false;
    $('btnSave').disabled = true;
    $('btnSaveAs').disabled = true;
    toast('已生成存档文件：' + name, 'ok');
  }

  /* ---------- 常规面板 ---------- */

  function refreshGeneral() {
    const save = requireCharacter();
    const name = B.getString(save.msg, 43);
    const xp = B.getInt(save.msg, 7);
    const level = B.levelFromXp(xp);
    const ability = B.nested(B.getBytes(save.msg, 13));
    const g = guardian();

    $('fName').value = name;
    $('fLevel').value = level;
    $('fLevelRange').value = level;
    $('fXp').value = xp;
    $('fMayhem').value = B.getInt(save.msg, 49);
    $('fSkill').value = B.getInt(ability, 1);
    $('fPlaythrough').value = B.getInt(save.msg, 15);
    $('fGuardian').value = B.getInt(g, 2);
    $('fGuardianToken').value = B.getInt(g, 1);
    $('fMoney').value = currency(D.currencyHash.money);
    $('fEridium').value = currency(D.currencyHash.eridium);
    $('charBadge').textContent = name + ' · Lv.' + level;

    const ammo = ammoValues();
    $('ammoGrid').innerHTML = D.ammo.map(a => `
      <label class="field">${AMMO_NAMES[a.name] || a.name}
        <input type="number" min="0" max="${a.max}" value="${Math.floor(ammo.get(a.path) || 0)}" data-ammo="${a.path}">
      </label>`).join('');
    $('ammoGrid').querySelectorAll('input').forEach(input => {
      input.addEventListener('change', guard(() => { setAmmo(input.dataset.ammo, Number(input.value)); markDirty(); }));
    });

    const sdus = sduValues();
    $('sduGrid').innerHTML = D.sdu.map(s => `
      <div class="sdu-item">
        <label>${s.name}<span>${sdus.get(s.path) || 0} / ${s.max}</span></label>
        <input type="number" min="0" max="${s.max}" value="${sdus.get(s.path) || 0}" data-sdu="${s.path}">
      </div>`).join('');
    $('sduGrid').querySelectorAll('input').forEach(input => {
      input.addEventListener('change', guard(() => {
        setSdu(input.dataset.sdu, Math.max(0, Math.min(127, Number(input.value))));
        refreshGeneral(); markDirty();
      }));
    });
  }

  function applyGeneral() {
    const save = requireCharacter();
    const name = $('fName').value;
    const level = Math.max(1, Math.min(72, Number($('fLevel').value) || 1));
    B.setString(save.msg, 43, name);
    B.setInt(save.msg, 7, D.xp[level - 1]);
    setStat(D.levelStat, level);
    B.setInt(save.msg, 15, Math.max(0, Number($('fPlaythrough').value) || 0));
    setMayhemPlaythrough(Math.max(0, Math.min(10, Number($('fMayhem').value) || 0)));
    const ability = B.nested(B.getBytes(save.msg, 13));
    B.setInt(ability, 1, Math.max(0, Number($('fSkill').value) || 0));
    B.setBytes(save.msg, 13, B.pbEncode(ability));
    const g = guardian();
    B.setInt(g, 1, Math.max(0, Number($('fGuardianToken').value) || 0));
    B.setInt(g, 2, Math.max(0, Number($('fGuardian').value) || 0));
    writeGuardian(g);
    setCurrency(D.currencyHash.money, Math.max(0, Number($('fMoney').value) || 0));
    setCurrency(D.currencyHash.eridium, Math.max(0, Number($('fEridium').value) || 0));
    refreshGeneral();
    markDirty();
  }

  /* ---------- 背包面板 ---------- */

  function refreshInventory() {
    const save = requireCharacter();
    S.entries = B.items(save);
    const types = Array.from(new Set(S.entries.map(e => e.type))).sort();
    $('invFilter').innerHTML = '<option value="all">全部类型</option>' +
      types.map(t => `<option value="${t}">${t}</option>`).join('');
    $('invBadge').textContent = S.entries.length + ' 件物品';
    $('invCount').textContent = S.entries.length;
    renderItemList();
    if (S.selected >= S.entries.length) S.selected = -1;
    if (S.selected >= 0) renderDetail();
    else $('itemDetail').innerHTML = '<div class="empty-state">从左侧选择一件装备开始编辑。</div>';
  }

  function renderItemList() {
    const q = ($('invSearch').value || '').toLowerCase();
    const type = $('invFilter').value;
    const list = S.entries.filter(e => {
      if (type !== 'all' && e.type !== type) return false;
      if (!q) return true;
      const parts = e.parsed ? e.parsed.parts.concat(e.parsed.generics).map(p => p.path + p.name).join(' ') : '';
      return (e.name + ' ' + e.type + ' ' + parts).toLowerCase().includes(q);
    });
    $('itemList').innerHTML = list.map(e => {
      const rarity = ZH.rarityInfo(e.parsed ? e.parsed.balance : '', e.name);
      return `<div class="item-row ${e.index === S.selected ? 'active' : ''}" data-index="${e.index}">
        <div class="rarity" style="background:${rarity.color}" title="${rarity.label}"></div>
        <div class="item-icon">${iconFor(e.type)}</div>
        <div class="item-main">
          <div class="item-name">${escapeHtml(ZH.itemName(e.name, e.parsed && e.parsed.balance))}</div>
          <div class="item-sub">${rarity.label} · ${e.type} · Lv.${e.level}${e.mayhem ? ' · 混乱 ' + e.mayhem : ''}${e.error ? ' · 解析失败' : ''}</div>
        </div>
      </div>`;
    }).join('') || '<div class="empty-state">没有匹配的物品</div>';
    $('itemList').querySelectorAll('.item-row').forEach(row => {
      row.addEventListener('click', () => {
        S.selected = Number(row.dataset.index);
        renderItemList();
        renderDetail();
      });
    });
  }

  function iconFor(type) {
    if (type.includes('步枪') || type.includes('冲锋')) return '⌁';
    if (type.includes('狙击')) return '⌖';
    if (type.includes('霰弹')) return '⋔';
    if (type.includes('手枪')) return '⌐';
    if (type.includes('重武')) return '✹';
    if (type.includes('手雷')) return '✺';
    if (type.includes('护盾')) return '⬡';
    if (type.includes('模组')) return '◈';
    return '◇';
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function mayhemPartIndex(level) {
    const assets = D.serialDb.InventoryGenericPartData.assets;
    for (let i = 0; i < assets.length; i++) {
      const path = assets[i];
      if (!path) continue;
      if (/MayhemLevel_(\d+)/i.test(path) && Number(path.match(/MayhemLevel_(\d+)/i)[1]) === level) return i + 1;
    }
    return 0;
  }

  function setItemMayhem(item, level) {
    item.generics = (item.generics || []).filter(p => !/MayhemLevel_(\d+)/i.test(p.path || ''));
    if (level > 0) {
      const idx = mayhemPartIndex(level);
      if (!idx) throw new Error('数据库中没有混乱等级 ' + level + ' 的配件');
      const path = B.assetAt('InventoryGenericPartData', idx);
      item.generics.push({ idx, path, name: B.partLabel(path) });
    }
  }

  function randomChoice(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function manufacturerIndex(balance) {
    const code = ZH.manufacturerCode(balance);
    const names = { ATL: 'Atlas', JAK: 'Jakobs', TOR: 'Torgue', DAL: 'Dahl', MAL: 'Maliwan', COV: 'CoV', CVS: 'CoV', TED: 'Tediore', VLA: 'Vladof', HW: 'Hyperion', HYP: 'Hyperion', PS: 'Pangolin', AN: 'Anshin', ERI: 'Eridian' };
    const wanted = (names[code] || '').toLowerCase();
    const assets = D.serialDb.ManufacturerData.assets;
    if (wanted) {
      const idx = assets.findIndex(p => p && p.toLowerCase().includes('/' + wanted + '.' + wanted));
      if (idx >= 0) return idx + 1;
    }
    return 1;
  }

  function invDataIndex(balance) {
    const text = balance.toLowerCase();
    const assets = D.serialDb.InventoryData.assets;
    let idx = -1;
    const typeCode = ZH.typeCode(balance);
    const mfr = ZH.manufacturerCode(balance);
    if (['AR', 'SR', 'SG', 'SM', 'PS', 'HW'].includes(typeCode)) {
      idx = assets.findIndex(p => p && p.toUpperCase().includes('WT_' + typeCode + '_' + mfr));
      if (idx < 0) idx = assets.findIndex(p => p && p.toUpperCase().includes('WT_' + typeCode + '_'));
    } else if (text.includes('grenade')) {
      idx = assets.findIndex(p => p && /GM_Default/i.test(p));
    } else if (text.includes('shield')) {
      idx = assets.findIndex(p => p && /Shield_Default/i.test(p));
    } else if (text.includes('classmod')) {
      idx = assets.findIndex(p => p && /ClassModData/i.test(p));
    } else if (text.includes('artifact')) {
      idx = assets.findIndex(p => p && /Artifact_Default/i.test(p));
    }
    return idx >= 0 ? idx + 1 : 1;
  }

  function randomPartsFor(invkey, balance) {
    const assets = D.serialDb[invkey].assets;
    const wantedSlots = /\/Weapons\//i.test(balance)
      ? ['Body', 'Barrel', 'Grip', 'Foregrip', 'Mag', 'Scope', 'Stock', 'Tracker', 'Elemental', 'Prefix', 'Material']
      : ['Rarity', 'Ability', 'SecondaryStats', 'PrimaryStats', 'Behavior', 'Augment', 'Material'];
    const unique = (balance.match(/\_Unique\/([^/]+)\//i) || [])[1];
    const chosen = [];
    const seen = new Set();
    const add = path => {
      if (!path || seen.has(path)) return;
      const idx = B.indexOfAsset(invkey, path);
      if (!idx) return;
      seen.add(path);
      chosen.push({ idx, path, name: B.partLabel(path) });
    };

    if (unique) {
      const uniqueParts = assets.filter(p => p && p.includes('/_Unique/' + unique + '/'));
      uniqueParts.slice(0, 6).forEach(add);
    }
    for (const slot of wantedSlots) {
      const candidates = assets.filter(p => p && p.toLowerCase().includes(slot.toLowerCase()));
      if (candidates.length) add(randomChoice(candidates));
    }
    if (chosen.length < 4) assets.slice(0, Math.min(8, assets.length)).forEach(add);
    return chosen;
  }

  function appendNewItem(serial, rawName, type) {
    const save = requireCharacter();
    const inner = [];
    B.setBytes(inner, 1, serial);
    B.setInt(inner, 2, S.entries.length);
    B.setInt(inner, 3, 0);
    B.setString(inner, 4, '');
    const field = { no: 10, wire: 2, value: B.pbEncode(inner) };
    save.msg.push(field);
    const parsed = B.parseSerial(serial);
    S.entries.push({
      index: S.entries.length, field, inner, parsed, error: '',
      name: ZH.itemName(rawName, parsed.balance), type: type || B.classify(parsed.balance, parsed.partInvKey),
      level: parsed.level, mayhem: B.itemMayhem(parsed), pickup: S.entries.length, flags: 0, skin: '',
    });
    S.selected = S.entries.length - 1;
    refreshInventory();
    markDirty();
    toast('已生成：' + S.entries[S.selected].name, 'ok');
  }

  // 根据平衡项路径判定装备大类（与 ZH.typeCode 对应，供随机生成筛选）
  function balanceType(path) {
    const t = String(path || '');
    const code = ZH.typeCode(t);
    if (code) return code;
    if (/\/GrenadeMods\//i.test(t)) return 'GRENADE';
    if (/\/Shields\//i.test(t)) return 'SHIELD';
    if (/\/ClassMods\//i.test(t)) return 'COM';
    if (/\/Artifacts\//i.test(t)) return 'ARTIFACT';
    return '';
  }

  // 根据平衡项路径与友好名判定稀有度（简中标准：传奇/史诗/稀有/罕见/普通）
  function balanceRarity(path, name) {
    const t = (String(path || '') + ' ' + String(name || '')).toLowerCase();
    if (/_05_legendary|_lgd_|legendary|_unique|传奇|专属/.test(t)) return 'legendary';
    if (/_04_epic|epic|史诗/.test(t)) return 'epic';
    if (/_03_rare|rare|稀有/.test(t)) return 'rare';
    if (/_02_uncommon|uncommon|罕见/.test(t)) return 'uncommon';
    if (/_01_common|common|普通/.test(t)) return 'common';
    return '';
  }

  // 通用随机生成：type 传 'auto' | 'weapon' | AR/SR/SG/SM/PS/HW/GRENADE/SHIELD/COM/ARTIFACT
  // rarity 传 'auto' | legendary/epic/rare/uncommon/common
  function createRandomItem(type, rarity) {
    const save = requireCharacter();
    type = type || 'auto';
    rarity = rarity || 'auto';

    const pool = D.serialDb.InventoryBalanceData.assets.filter(p => {
      if (!p) return false;
      return !!(D.balanceInvKey[p.toLowerCase()] || D.balanceInvKey[B.normBalance(p)]);
    });

    const typeMatches = pool.filter(p => {
      if (type === 'auto') return true;
      const code = balanceType(p);
      if (type === 'weapon') return ['AR', 'SR', 'SG', 'SM', 'PS', 'HW'].includes(code);
      return code === type;
    });

    let candidates = typeMatches.filter(p => {
      if (rarity === 'auto') return true;
      return balanceRarity(p, D.balanceName[B.normBalance(p)] || '') === rarity;
    });

    // 稀有度无精确候选时，回退到该类型全部候选，避免点按钮生成失败
    let fallback = false;
    if (!candidates.length) { candidates = typeMatches; fallback = true; }
    if (!candidates.length) throw new Error('当前条件下没有可用的装备平衡项，请换一个类型或稀有度');

    const balance = randomChoice(candidates);
    const typeLabel = ZH.TYPES[balanceType(balance)] || '装备';
    const rarityLabel = ZH.RARITY[rarity === 'auto' ? (balanceRarity(balance, D.balanceName[B.normBalance(balance)] || '') || 'common') : rarity].label;
    const invkey = D.balanceInvKey[balance.toLowerCase()] || D.balanceInvKey[B.normBalance(balance)];
    const level = B.levelFromXp(B.getInt(save.msg, 7));
    const version = B.maxSerialVersion();
    const parts = randomPartsFor(invkey, balance);
    const generics = [];
    const allowed = D.validGenerics[B.normBalance(balance)] || D.validGenerics[balance.toLowerCase()];
    if (allowed && allowed.length) {
      const anointPath = randomChoice(allowed);
      const anointIdx = B.indexOfAsset('InventoryGenericPartData', anointPath);
      if (anointIdx) generics.push({ idx: anointIdx, path: anointPath, name: B.partLabel(anointPath) });
    }
    if (/\/Weapons\//i.test(balance)) {
      const mayhemIdx = mayhemPartIndex(10);
      if (mayhemIdx) {
        const path = B.assetAt('InventoryGenericPartData', mayhemIdx);
        generics.push({ idx: mayhemIdx, path, name: B.partLabel(path) });
      }
    }
    const item = {
      serial: null,
      outerVersion: 4,
      seed: 0,
      version,
      balanceIdx: B.indexOfAsset('InventoryBalanceData', balance),
      invDataIdx: invDataIndex(balance),
      manufacturerIdx: manufacturerIndex(balance),
      balance,
      invData: B.assetAt('InventoryData', invDataIndex(balance)) || '',
      manufacturer: B.assetAt('ManufacturerData', manufacturerIndex(balance)) || '',
      level,
      remainingBits: [],
      partInvKey: invkey,
      parts,
      generics,
      additional: [],
      rerolled: 0,
      numCustoms: 0,
      canEditParts: true,
      partsWarning: '',
    };
    const newItem = B.rebuildSerial(item, true);
    const rawName = D.balanceName[B.normBalance(balance)] || balance.split('/').pop().split('.')[0];
    appendNewItem(newItem.serial, rawName, B.classify(balance, invkey));
    if (fallback) toast('没有该稀有度的候选，已随机生成同类装备', 'warn');
    return { type: typeLabel, rarity: rarityLabel, balance, parts: parts.length };
  }

  // 兼容旧入口与自动化测试：weaponOnly=true 仅枪械，false 全部类型
  function createRandomLegendary(weaponOnly) {
    return createRandomItem(weaponOnly ? 'weapon' : 'auto', 'legendary');
  }

  function renderDetail() {
    const entry = S.entries[S.selected];
    if (!entry) return;
    const item = entry.parsed;
    const displayName = ZH.itemName(entry.name, item && item.balance);
    $('detailTitle').textContent = displayName;
    $('detailTag').textContent = '#' + (entry.index + 1);

    if (!item) {
      $('itemDetail').innerHTML = `<div class="validation bad">物品解析失败：${escapeHtml(entry.error)}</div>`;
      return;
    }

    const rarity = ZH.rarityInfo(item.balance, entry.name);
    $('detailTag').textContent = rarity.label;
    const validation = validateParts(item);
    const validationHtml = validation.length
      ? `<div class="validation warn">合法性检查：${validation.length} 条提示<br>${validation.slice(0, 5).map(v => '· ' + escapeHtml(v)).join('<br>')}</div>`
      : `<div class="validation ok">合法性检查通过：依赖 / 互斥 / 通用词条均匹配当前数据库。</div>`;

    $('itemDetail').innerHTML = `
      ${window.GunPreview ? GunPreview.svg(item, entry) : ''}
      ${window.ItemStats ? ItemStats.panel(item, entry) : ''}
      <div class="detail-hero">
        <div class="big-icon" style="border-color:${rarity.color};color:${rarity.color}">${iconFor(entry.type)}</div>
        <div>
          <h3>${escapeHtml(displayName)}</h3>
          <p>${escapeHtml(item.balance)}</p>
          <div class="pill-row">
            <span class="pill hot" style="color:${rarity.color}">${rarity.label}</span>
            <span class="pill">${entry.type}</span>
            <span class="pill">${B.manufacturerFromPath(ZH.manufacturerCode(item.balance) ? item.balance : item.manufacturer)}</span>
            <span class="pill">序列号 v${item.version}</span>
            <span class="pill">混乱 ${B.itemMayhem(item)}</span>
          </div>
        </div>
      </div>
      <div class="detail-grid">
        <label class="field">物品等级
          <input type="number" id="dLevel" min="1" max="72" value="${item.level}">
        </label>
        <label class="field">重铸次数
          <input type="number" id="dReroll" min="0" max="255" value="${item.rerolled || 0}" ${item.outerVersion < 4 ? 'disabled' : ''}>
        </label>
        <label class="field">物品类型
          <input type="text" value="${B.balanceInvKey(item.balance) || '未知配件组'}" disabled>
        </label>
      </div>
      <div class="action-row">
        <button class="btn btn-small btn-primary" id="dApplyLevel">应用等级</button>
        <button class="btn btn-small" id="dSyncChar">同步角色等级</button>
        <button class="btn btn-small" id="dCopyCode">复制物品码</button>
        <button class="btn btn-small" id="dDuplicate">复制一件</button>
        <button class="btn btn-small btn-danger" id="dDelete">从背包移除</button>
      </div>
      <div class="part-section">
        <div class="part-section-head"><h4>混乱等级</h4></div>
        <div class="action-row" id="dMayhem"></div>
      </div>
      <div class="part-section">
        <div class="part-section-head"><h4>武器 / 装备配件（${item.parts.length}）</h4>
          <button class="btn btn-small" id="dAddPart" ${item.canEditParts ? '' : 'disabled'}>+ 添加配件</button>
        </div>
        <div id="dParts">${item.parts.length ? item.parts.map((p, i) => partRow(p, i, 'part')).join('') : '<div class="hint">没有可解析的配件</div>'}</div>
      </div>
      <div class="part-section">
        <div class="part-section-head"><h4>通用词条 / 受福（${item.generics.length}）</h4>
          <button class="btn btn-small" id="dAddGeneric" ${item.canEditParts ? '' : 'disabled'}>+ 添加词条</button>
        </div>
        <div id="dGenerics">${item.generics.length ? item.generics.map((p, i) => partRow(p, i, 'generic')).join('') : '<div class="hint">没有通用词条</div>'}</div>
      </div>
      <div class="part-section">${validationHtml}</div>
      ${item.partsWarning ? `<div class="validation warn">${escapeHtml(item.partsWarning)}</div>` : ''}
    `;

    $('dMayhem').innerHTML = Array.from({ length: 11 }, (_, i) =>
      `<button class="btn btn-small ${B.itemMayhem(item) === i ? 'btn-primary' : ''}" data-mayhem="${i}">M${i}</button>`).join('');
    $('dMayhem').querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', guard(() => {
        setItemMayhem(item, Number(btn.dataset.mayhem));
        entry.parsed = B.rebuildSerial(item, true);
        B.writeItem(entry); B.applyItems(S.save, S.entries);
        refreshDetailAndList(); markDirty();
      }));
    });

    $('dApplyLevel').addEventListener('click', guard(() => {
      item.level = Math.max(1, Math.min(72, Number($('dLevel').value) || 1));
      item.rerolled = Math.max(0, Math.min(255, Number($('dReroll').value) || 0));
      entry.parsed = B.rebuildSerial(item, false);
      B.writeItem(entry); B.applyItems(S.save, S.entries);
      refreshDetailAndList(); markDirty();
      toast('物品等级已更新', 'ok');
    }));

    $('dSyncChar').addEventListener('click', guard(() => {
      $('dLevel').value = B.levelFromXp(B.getInt(S.save.msg, 7));
      $('dApplyLevel').click();
    }));

    $('dCopyCode').addEventListener('click', guard(async () => {
      const code = B.itemCode(item.serial);
      await navigator.clipboard.writeText(code);
      toast('物品码已复制', 'ok');
    }));

    $('dDuplicate').addEventListener('click', guard(() => {
      const clone = B.nested(B.pbEncode(entry.inner));
      const cloneSerial = B.getBytes(clone, 1);
      const copy = { index: -1, field: { no: 10, wire: 2, value: B.pbEncode(clone) }, inner: clone, parsed: B.parseSerial(cloneSerial) };
      S.entries.push(copy);
      S.save.msg.push(copy.field);
      S.selected = S.entries.length - 1;
      refreshInventory(); markDirty();
      toast('已复制物品', 'ok');
    }));

    $('dDelete').addEventListener('click', guard(() => {
      const index = entry.index;
      const all = B.getFields(S.save.msg, 10);
      const pos = all.indexOf(entry.field);
      if (pos >= 0) S.save.msg.splice(S.save.msg.indexOf(entry.field), 1);
      for (const equip of B.getFields(S.save.msg, 11)) {
        const e = B.pbDecode(equip.value);
        const current = B.getInt(e, 1, -1);
        if (current === index) B.setInt(e, 1, -1);
        else if (current > index) B.setInt(e, 1, current - 1);
        equip.value = B.pbEncode(e);
      }
      for (const weapon of B.getFields(S.save.msg, 12)) {
        const v = Number(BigInt.asIntN(64, weapon.value));
        if (v === index) weapon.value = BigInt.asUintN(64, -1n);
        else if (v > index) weapon.value = BigInt.asUintN(64, BigInt(v - 1));
      }
      S.selected = -1;
      refreshInventory(); markDirty();
      toast('物品已从背包移除', 'ok');
    }));

    $('dAddPart').addEventListener('click', () => openPicker('part', -1));
    $('dAddGeneric').addEventListener('click', () => openPicker('generic', -1));
    $('itemDetail').querySelectorAll('[data-part-action]').forEach(btn => {
      btn.addEventListener('click', guard(() => {
        const { action, kind: partKind, index } = btn.dataset;
        const target = partKind === 'part' ? item.parts : item.generics;
        if (action === 'replace') openPicker(partKind, Number(index));
        else if (action === 'remove') {
          target.splice(Number(index), 1);
          entry.parsed = B.rebuildSerial(item, true);
          B.writeItem(entry); B.applyItems(S.save, S.entries);
          refreshDetailAndList(); markDirty();
        } else if (action === 'copy') {
          navigator.clipboard.writeText(target[Number(index)].path);
          toast('配件 ID 已复制', 'ok');
        }
      }));
    });
  }

  function partRow(part, index, kind) {
    return `<div class="part-row">
      <div class="part-slot">${B.partSlot(part.path)}</div>
      <div class="part-name"><b>${escapeHtml(part.name)}</b><span>${escapeHtml(part.path)}</span></div>
      <div class="part-actions">
        <button class="icon-btn" title="替换" data-part-action="replace" data-kind="${kind}" data-index="${index}">↻</button>
        <button class="icon-btn" title="复制 ID" data-part-action="copy" data-kind="${kind}" data-index="${index}">⧉</button>
        <button class="icon-btn" title="移除" data-part-action="remove" data-kind="${kind}" data-index="${index}">×</button>
      </div>
    </div>`;
  }

  function refreshDetailAndList() {
    renderItemList();
    renderDetail();
  }

  function validateParts(item) {
    const issues = [];
    const all = new Set(item.parts.map(p => p.path).filter(Boolean));
    for (const part of item.parts) {
      const rule = D.validParts[part.path];
      if (!rule) continue;
      for (const dep of rule.Dependencies || []) {
        if (!all.has(dep)) issues.push('缺少依赖配件：' + B.partLabel(dep));
      }
      for (const ex of rule.Excluders || []) {
        if (all.has(ex)) issues.push('配件互斥：' + B.partLabel(part.path) + ' / ' + B.partLabel(ex));
      }
    }
    const allowed = D.validGenerics[B.normBalance(item.balance)] || D.validGenerics[item.balance.toLowerCase()];
    if (allowed) {
      const allowedSet = new Set(allowed);
      for (const g of item.generics) {
        if (g.path && !allowedSet.has(g.path) && !/MayhemLevel/i.test(g.path)) {
          issues.push('通用词条可能不适用于该物品：' + g.name);
        }
      }
    }
    return issues;
  }

  function openPicker(kind, index) {
    const entry = S.entries[S.selected];
    if (!entry || !entry.parsed) throw new Error('请先选择一个可编辑的物品');
    const item = entry.parsed;
    let assets;
    if (kind === 'part') {
      assets = D.serialDb[item.partInvKey] ? D.serialDb[item.partInvKey].assets : [];
    } else {
      assets = D.serialDb.InventoryGenericPartData.assets.slice();
      const allowed = D.validGenerics[B.normBalance(item.balance)] || D.validGenerics[item.balance.toLowerCase()];
      if (allowed && allowed.length) {
        const set = new Set(allowed);
        const filtered = assets.filter(p => set.has(p) || /MayhemLevel/i.test(p || ''));
        if (filtered.length) assets = filtered;
      }
    }
    S.picker = { kind, index, assets, limit: 120, query: '' };
    showModal(kind === 'part' ? '选择配件' : '选择通用词条 / 受福',
      `<input type="search" id="pickerSearch" placeholder="搜索名称或 ID…">
       <div class="hint" style="margin-top:8px">共 ${assets.length} 个候选，点击即可替换或添加。</div>
       <div class="picker-list" id="pickerList"></div>`,
      '<span>替换配件会按最新序列号版本重建，请留意合法性检查。</span>');
    $('pickerSearch').addEventListener('input', guard(() => {
      S.picker.query = $('pickerSearch').value.toLowerCase();
      S.picker.limit = 120;
      renderPicker();
    }));
    renderPicker();
  }

  function renderPicker() {
    const p = S.picker;
    if (!p) return;
    const q = p.query;
    const matches = p.assets.filter(asset => {
      if (!asset) return false;
      if (!q) return true;
      return (asset + ' ' + B.partLabel(asset)).toLowerCase().includes(q);
    });
    const shown = matches.slice(0, p.limit);
    $('pickerList').innerHTML = shown.map((asset, i) => `
      <div class="picker-row" data-i="${i}">
        <div><b>${escapeHtml(B.partLabel(asset))}</b><span>${escapeHtml(asset)}</span></div>
        <button class="btn btn-small">选择</button>
      </div>`).join('') || '<div class="empty-state">没有匹配项</div>';
    $('pickerList').querySelectorAll('.picker-row').forEach(row => {
      row.addEventListener('click', guard(() => {
        const asset = shown[Number(row.dataset.i)];
        const entry = S.entries[S.selected];
        const item = entry.parsed;
        const category = p.kind === 'part' ? item.partInvKey : 'InventoryGenericPartData';
        const target = p.kind === 'part' ? item.parts : item.generics;
        const idx = B.indexOfAsset(category, asset);
        if (!idx) throw new Error('该配件不在数据库中');
        const part = { idx, path: asset, name: B.partLabel(asset) };
        if (p.index >= 0 && p.index < target.length) target[p.index] = part;
        else target.push(part);
        entry.parsed = B.rebuildSerial(item, true);
        B.writeItem(entry); B.applyItems(S.save, S.entries);
        hideModal();
        refreshDetailAndList(); markDirty();
        toast('配件已更新', 'ok');
      }));
    });
  }

  /* ---------- 配件库 ---------- */

  function buildPartsIndex() {
    const index = [];
    for (const category of Object.keys(D.serialDb)) {
      const cat = D.serialDb[category];
      for (let i = 0; i < cat.assets.length; i++) {
        const path = cat.assets[i];
        if (!path) continue;
        index.push({ category, path, name: B.partLabel(path), slot: B.partSlot(path), manufacturer: B.manufacturerFromPath(path) });
      }
    }
    return index;
  }
  const PARTS_INDEX = buildPartsIndex();

  function initPartsFilters() {
    const cats = Array.from(new Set(PARTS_INDEX.map(p => p.category))).sort();
    const slots = Array.from(new Set(PARTS_INDEX.map(p => p.slot))).sort();
    $('partsCategory').innerHTML = '<option value="all">全部类别</option>' + cats.map(c => `<option value="${c}">${c}</option>`).join('');
    $('partsSlot').innerHTML = '<option value="all">全部槽位</option>' + slots.map(s => `<option value="${s}">${s}</option>`).join('');
    $('partsBadge').textContent = PARTS_INDEX.length + ' 条';
  }

  function renderPartsTable() {
    const q = ($('partsSearch').value || '').toLowerCase();
    const cat = $('partsCategory').value;
    const slot = $('partsSlot').value;
    const matches = PARTS_INDEX.filter(p => {
      if (cat !== 'all' && p.category !== cat) return false;
      if (slot !== 'all' && p.slot !== slot) return false;
      if (!q) return true;
      return (p.name + ' ' + p.path + ' ' + p.manufacturer).toLowerCase().includes(q);
    });
    const shown = matches.slice(0, S.partsLimit);
    $('partsCount').textContent = matches.length + ' 条结果';
    $('partsTable').querySelector('tbody').innerHTML = shown.map(p => `
      <tr>
        <td>${escapeHtml(p.name)}</td>
        <td>${escapeHtml(p.slot)}</td>
        <td>${escapeHtml(p.manufacturer)}</td>
        <td class="path-cell" title="${escapeHtml(p.path)}">${escapeHtml(p.path)}</td>
        <td><button class="btn btn-small" data-copy="${escapeHtml(p.path)}">复制</button></td>
      </tr>`).join('') || '<tr><td colspan="5" class="empty-state">没有匹配项</td></tr>';
    $('partsTable').querySelectorAll('[data-copy]').forEach(btn => {
      btn.addEventListener('click', guard(async () => {
        await navigator.clipboard.writeText(btn.dataset.copy);
        toast('配件 ID 已复制', 'ok');
      }));
    });
    $('btnPartsMore').textContent = shown.length < matches.length ? `加载更多（${shown.length}/${matches.length}）` : '已全部显示';
    $('btnPartsMore').disabled = shown.length >= matches.length;
  }

  /* ---------- Profile ---------- */

  function profileSduValues() {
    const out = new Map();
    for (const field of B.getFields(S.save.msg, 143)) {
      const inner = B.pbDecode(field.value);
      out.set(B.getString(inner, 2), B.getInt(inner, 1));
    }
    return out;
  }

  function setProfileSdu(path, value) {
    for (const field of B.getFields(S.save.msg, 143)) {
      const inner = B.pbDecode(field.value);
      if (B.getString(inner, 2) === path) {
        B.setInt(inner, 1, value);
        field.value = B.pbEncode(inner);
        return;
      }
    }
    const inner = [];
    B.setInt(inner, 1, value);
    B.setString(inner, 2, path);
    S.save.msg.push({ no: 143, wire: 2, value: B.pbEncode(inner) });
  }

  function refreshProfile() {
    const save = requireProfile();
    const g = guardian();
    $('pGuardian').value = B.getInt(g, 3);
    $('pTokens').value = B.getInt(g, 1);
    $('pGuardianXp').value = B.getInt(g, 4);
    $('profileBadge').textContent = '档案已载入';
    const values = profileSduValues();
    $('profileSdu').innerHTML = PROFILE_SDU.map(s => `
      <label class="field">${s.name}
        <input type="number" min="0" max="${s.max}" value="${values.get(s.path) || 0}" data-profile-sdu="${s.path}">
      </label>`).join('');
    $('profileSdu').querySelectorAll('input').forEach(input => {
      input.addEventListener('change', guard(() => {
        setProfileSdu(input.dataset.profileSdu, Math.max(0, Math.min(127, Number(input.value))));
        refreshProfile(); markDirty();
      }));
    });
  }

  function applyProfile() {
    requireProfile();
    const g = guardian();
    B.setInt(g, 3, Math.max(0, Number($('pGuardian').value) || 0));
    B.setInt(g, 1, Math.max(0, Number($('pTokens').value) || 0));
    B.setInt(g, 4, Math.max(0, Number($('pGuardianXp').value) || 0));
    writeGuardian(g);
    refreshProfile(); markDirty();
    toast('Profile 已更新', 'ok');
  }

  /* ---------- JSON 导入导出 ---------- */

  function msgToJson(msg) {
    return msg.map(f => {
      if (f.wire === 0) return { no: f.no, wire: 0, value: f.value.toString() };
      if (f.wire === 2) return { no: f.no, wire: 2, value: B.toBase64(f.value) };
      if (f.wire === 1 || f.wire === 5) return { no: f.no, wire: f.wire, value: B.hex(f.value) };
      throw new Error('不支持导出 group 字段');
    });
  }

  function msgFromJson(json) {
    if (!Array.isArray(json)) throw new Error('JSON 格式不正确：应为字段数组');
    return json.map(f => {
      if (f.wire === 0) return { no: Number(f.no), wire: 0, value: BigInt(f.value) };
      if (f.wire === 2) return { no: Number(f.no), wire: 2, value: B.fromBase64(f.value) };
      if (f.wire === 1 || f.wire === 5) return { no: Number(f.no), wire: f.wire, value: B.fromBase64(B.hexToBase64 ? B.hexToBase64(f.value) : hexToBase64(f.value)) };
      throw new Error('不支持导入 wire type ' + f.wire);
    });
  }

  function hexToBase64(hexText) {
    const bytes = new Uint8Array(hexText.length / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hexText.substr(i * 2, 2), 16);
    return B.toBase64(bytes);
  }

  /* ---------- 事件绑定 ---------- */

  function switchTab(name) {
    document.querySelectorAll('.nav-item').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === name));
    document.querySelectorAll('.tab').forEach(tab => tab.classList.toggle('active', tab.id === 'tab-' + name));
  }

  function bind() {
    document.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
    $('themeBtn').addEventListener('click', guard(() => {
      applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    }));

    $('btnOpen').addEventListener('click', () => $('fileInput').click());
    $('fileInput').addEventListener('change', async e => {
      const file = e.target.files[0];
      if (!file) return;
      try { loadSave(await file.arrayBuffer(), file.name); }
      catch (err) { toast('载入失败：' + err.message, 'err'); }
      e.target.value = '';
    });
    $('btnSave').addEventListener('click', guard(() => saveCurrent(false)));
    $('btnSaveAs').addEventListener('click', guard(() => saveCurrent(true)));

    ['fName', 'fLevel', 'fMayhem', 'fSkill', 'fPlaythrough', 'fGuardian', 'fGuardianToken', 'fMoney', 'fEridium'].forEach(id => {
      $(id).addEventListener('change', guard(applyGeneral));
    });
    $('fXp').addEventListener('change', guard(() => {
      const save = requireCharacter();
      const xp = Math.max(0, Number($('fXp').value) || 0);
      B.setInt(save.msg, 7, xp);
      const level = B.levelFromXp(xp);
      $('fLevel').value = level;
      $('fLevelRange').value = level;
      setStat(D.levelStat, level);
      refreshGeneral(); markDirty();
    }));
    $('fLevelRange').addEventListener('input', guard(() => {
      $('fLevel').value = $('fLevelRange').value;
    }));
    $('fLevelRange').addEventListener('change', guard(applyGeneral));

    $('btnMaxSdu').addEventListener('click', guard(() => {
      requireCharacter();
      D.sdu.forEach(s => setSdu(s.path, s.max));
      refreshGeneral(); markDirty(); toast('全部 SDU 已拉满', 'ok');
    }));
    $('btnMaxAmmo').addEventListener('click', guard(() => {
      requireCharacter();
      D.ammo.forEach(a => setAmmo(a.path, a.max));
      refreshGeneral(); markDirty(); toast('弹药已拉满', 'ok');
    }));
    $('btnItemsToChar').addEventListener('click', guard(() => {
      const save = requireCharacter();
      const level = B.levelFromXp(B.getInt(save.msg, 7));
      const entries = B.items(save);
      let changed = 0;
      for (const entry of entries) {
        if (!entry.parsed) continue;
        entry.parsed.level = level;
        entry.parsed = B.rebuildSerial(entry.parsed, false);
        B.writeItem(entry); changed++;
      }
      B.applyItems(save, entries);
      refreshInventory(); markDirty(); toast(changed + ' 件装备已同步到 Lv.' + level, 'ok');
    }));
    $('btnItemsMayhem10').addEventListener('click', guard(() => {
      const save = requireCharacter();
      const entries = B.items(save);
      let changed = 0;
      for (const entry of entries) {
        if (!entry.parsed || !/步枪|冲锋|手枪|霰弹|狙击|重武器|手雷/.test(entry.type)) continue;
        setItemMayhem(entry.parsed, 10);
        entry.parsed = B.rebuildSerial(entry.parsed, true);
        B.writeItem(entry); changed++;
      }
      B.applyItems(save, entries);
      refreshInventory(); markDirty(); toast(changed + ' 件武器已设为混乱 10', 'ok');
    }));
    $('btnRandomGuid').addEventListener('click', guard(() => {
      const save = requireCharacter();
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      B.setBytes(save.msg, 56, bytes);
      markDirty(); toast('存档 GUID 已随机化', 'ok');
    }));

    $('invSearch').addEventListener('input', guard(renderItemList));
    $('invFilter').addEventListener('change', guard(renderItemList));
    $('btnRefreshInv').addEventListener('click', guard(refreshInventory));
    $('btnRandomItem').addEventListener('click', guard(() => {
      const info = createRandomItem($('randType').value, $('randRarity').value);
      toast('已生成 ' + info.rarity + ' · ' + info.type + '（' + info.parts + ' 个配件）', 'ok');
    }));

    $('btnImportItem').addEventListener('click', guard(async () => {
      requireCharacter();
      const code = window.prompt('粘贴 BL3(...) 物品码：');
      if (!code) return;
      const serial = B.serialFromCode(code);
      const parsed = B.parseSerial(serial);
      const inner = [];
      B.setBytes(inner, 1, serial);
      B.setInt(inner, 2, S.entries.length);
      B.setInt(inner, 3, 0);
      B.setString(inner, 4, '');
      const field = { no: 10, wire: 2, value: B.pbEncode(inner) };
      S.save.msg.push(field);
      const rawName = D.balanceName[B.normBalance(parsed.balance)] || parsed.balance.split('/').pop().split('.')[0];
      S.entries.push({ index: S.entries.length, field, inner, parsed, error: '', name: ZH.itemName(rawName, parsed.balance), type: B.classify(parsed.balance, parsed.partInvKey), level: parsed.level, mayhem: B.itemMayhem(parsed), pickup: S.entries.length, flags: 0, skin: '' });
      S.selected = S.entries.length - 1;
      refreshInventory(); markDirty(); toast('物品已导入', 'ok');
    }));

    $('btnExportItems').addEventListener('click', guard(() => {
      requireCharacter();
      const entries = B.items(S.save);
      const text = entries.map(e => e.parsed ? B.itemCode(e.parsed.serial) + '  // ' + e.name : '').filter(Boolean).join('\n');
      downloadText(text, 'bl3-items.txt');
      toast('物品码已导出', 'ok');
    }));

    $('btnCopyAllCodes').addEventListener('click', guard(async () => {
      requireCharacter();
      const entries = B.items(S.save);
      const text = entries.map(e => e.parsed ? B.itemCode(e.parsed.serial) : '').filter(Boolean).join('\n');
      await navigator.clipboard.writeText(text);
      toast('全部物品码已复制', 'ok');
    }));

    ['partsSearch', 'partsCategory', 'partsSlot'].forEach(id => $(id).addEventListener('input', guard(() => {
      S.partsLimit = 150; renderPartsTable();
    })));
    $('partsCategory').addEventListener('change', guard(() => { S.partsLimit = 150; renderPartsTable(); }));
    $('partsSlot').addEventListener('change', guard(() => { S.partsLimit = 150; renderPartsTable(); }));
    $('btnPartsMore').addEventListener('click', guard(() => { S.partsLimit += 200; renderPartsTable(); }));

    ['pGuardian', 'pTokens', 'pGuardianXp'].forEach(id => $(id).addEventListener('change', guard(applyProfile)));
    $('btnProfileSduMax').addEventListener('click', guard(() => {
      requireProfile(); PROFILE_SDU.forEach(s => setProfileSdu(s.path, s.max)); refreshProfile(); markDirty();
    }));
    $('btnClearBank').addEventListener('click', guard(() => {
      requireProfile(); B.removeField(S.save.msg, 137); markDirty(); toast('银行物品列表已清空', 'ok');
    }));
    $('btnClearLost').addEventListener('click', guard(() => {
      requireProfile(); B.removeField(S.save.msg, 138); markDirty(); toast('遗失物品列表已清空', 'ok');
    }));

    $('btnExportJson').addEventListener('click', guard(() => {
      if (!S.save) throw new Error('还没有载入存档');
      downloadText(JSON.stringify(msgToJson(S.save.msg), null, 2), 'bl3-save-fields.json');
      toast('字段 JSON 已导出', 'ok');
    }));
    $('btnImportJson').addEventListener('click', () => $('jsonInput').click());
    $('jsonInput').addEventListener('change', async e => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        if (!S.save) throw new Error('请先载入一个存档作为基底');
        const json = JSON.parse(await file.text());
        S.save.msg = msgFromJson(json);
        refreshInventory(); markDirty(); toast('JSON 字段已导入，请检查后再保存', 'ok');
      } catch (err) { toast('导入失败：' + err.message, 'err'); }
      e.target.value = '';
    });

    $('btnOpenMemory').addEventListener('click', () => {
      showModal('实时内存修改器（实验性）', `
        <p>浏览器无法直接读写进程内存。请运行项目目录中的：</p>
        <p><code>memory_trainer.py</code>（Windows + Python，零第三方依赖）</p>
        <p>流程：选择游戏进程 → 输入当前金钱值 → 首次扫描 → 改变游戏内数值 → 再次扫描 → 写入新值 / 冻结。</p>
        <p class="hint">这是通用数值扫描器，不依赖版本偏移；首次使用需要多次扫描缩小范围。仅建议离线单机使用。</p>`,
        '<span>双击目录下的「启动内存扫描器.bat」即可打开。</span>');
    });

    $('modalClose').addEventListener('click', hideModal);
    $('modal').addEventListener('click', e => { if (e.target === $('modal')) hideModal(); });

    window.addEventListener('beforeunload', e => {
      if (S.dirty) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $('themeBtn').textContent = theme === 'dark' ? '浅色' : '暗色';
    try { localStorage.setItem('bl3forge-theme', theme); } catch (e) { /* 忽略隐私模式 */ }
  }

  function init() {
    $('statParts').textContent = PARTS_INDEX.length.toLocaleString();
    $('statNames').textContent = Object.keys(D.partName).length.toLocaleString();
    $('statVer').textContent = B.maxSerialVersion();
    $('footerStats').textContent = '本地编辑 · 不上传存档';
    let saved = 'light';
    try { saved = localStorage.getItem('bl3forge-theme') || 'light'; } catch (e) { /* 忽略 */ }
    applyTheme(saved);
    document.querySelectorAll('input[type=number]').forEach(i => { if (!i.max) i.max = 2147483647; });
    initPartsFilters();
    renderPartsTable();
    bind();
  }

  init();

  // 供自动化冒烟测试使用；不会影响正常界面。
  window.BL3_FORGE_TEST = {
    load: loadSave,
    state: S,
    refreshGeneral,
    refreshInventory,
    saveCurrent,
    createRandomLegendary,
    createRandomItem,
    balanceType,
    balanceRarity,
    ItemStats: window.ItemStats,
  };
})();
