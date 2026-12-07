import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

global.window = global;
const require = createRequire(import.meta.url);
require(path.join(root, 'js/data.js'));
require(path.join(root, 'js/bl3.js'));
const B = global.BL3;

function assert(condition, message) {
  if (!condition) throw new Error('断言失败: ' + message);
}

function money(save) {
  for (const field of B.getFields(save.msg, 9)) {
    const inner = B.pbDecode(field.value);
    if (B.getUint(inner, 1) === B.DB.currencyHash.money) return B.getInt(inner, 2);
  }
  return 0;
}

function eridium(save) {
  for (const field of B.getFields(save.msg, 9)) {
    const inner = B.pbDecode(field.value);
    if (B.getUint(inner, 1) === B.DB.currencyHash.eridium) return B.getInt(inner, 2);
  }
  return 0;
}

function setCurrency(save, hash, value) {
  for (const field of B.getFields(save.msg, 9)) {
    const inner = B.pbDecode(field.value);
    if (B.getUint(inner, 1) === hash) {
      B.setInt(inner, 2, value);
      field.value = B.pbEncode(inner);
      return;
    }
  }
}

const fixturePath = path.join(here, 'fixture.sav');
const original = fs.readFileSync(fixturePath);

// 1. 未编辑重存应字节一致
const roundtrip = B.openSave(original);
const rerendered = B.writeSave(roundtrip);
assert(Buffer.from(rerendered).equals(original), '未编辑重存应与原存档字节一致');

// 2. 解析并校验合成存档字段
const save = B.openSave(original);
assert(B.getString(save.msg, 43) === '测试角色', '角色名');
assert(B.levelFromXp(B.getInt(save.msg, 7)) === 30, '角色等级');
assert(B.getInt(save.msg, 49) === 6, '混乱等级');
assert(B.getInt(B.nested(B.getBytes(save.msg, 13)), 1) === 7, '技能点');
assert(money(save) === 12345678, '金钱');
assert(eridium(save) === 234, '镒矿');

const entries = B.items(save);
assert(entries.length === 1, '背包物品数');
const item = entries[0];
assert(!item.error, '物品解析无错误: ' + item.error);
assert(item.level === 30, '物品等级');
assert(item.parsed.canEditParts, '配件可编辑');
assert(item.parsed.parts.length === 6, '配件数');

// 3. 编辑常规字段
B.setString(save.msg, 43, ' forge 测试 ');
B.setInt(save.msg, 7, B.xpForLevel(40, false));
B.setInt(save.msg, 49, 10);
const ability = B.nested(B.getBytes(save.msg, 13));
B.setInt(ability, 1, 12);
B.setBytes(save.msg, 13, B.nestedBytes(ability));
setCurrency(save, B.DB.currencyHash.money, 99999999);
setCurrency(save, B.DB.currencyHash.eridium, 777);

// 4. 编辑物品等级与配件
item.parsed.level = 40;
const alternative = B.DB.serialDb[item.parsed.partInvKey].assets.find(
  p => p && !item.parsed.parts.some(part => part.path === p)
);
assert(alternative, '存在可替换配件');
item.parsed.parts[0] = {
  idx: B.indexOfAsset(item.parsed.partInvKey, alternative),
  path: alternative,
  name: B.partLabel(alternative),
};
item.parsed = B.rebuildSerial(item.parsed, true);
assert(item.parsed.level === 40, '写回后物品等级');
assert(item.parsed.parts[0].path === alternative, '写回后配件');
B.writeItem(item);
B.applyItems(save, entries);

const editedPath = path.join(here, 'fixture_edited.sav');
fs.writeFileSync(editedPath, Buffer.from(B.writeSave(save)));

const result = {
  roundtripIdentical: true,
  original: {
    name: '测试角色',
    level: 30,
    mayhem: 6,
    skillPoints: 7,
    money: 12345678,
    镒矿: 234,
    itemLevel: 30,
    parts: entries[0].parsed.parts.length,
  },
  edited: {
    name: B.getString(save.msg, 43),
    level: B.levelFromXp(B.getInt(save.msg, 7)),
    mayhem: B.getInt(save.msg, 49),
    skillPoints: B.getInt(B.nested(B.getBytes(save.msg, 13)), 1),
    money: money(save),
    镒矿: eridium(save),
    itemLevel: item.parsed.level,
    parts: item.parsed.parts.map(p => p.path),
    itemCode: B.itemCode(item.parsed.serial).slice(0, 40) + '...',
  },
};
fs.writeFileSync(path.join(here, 'smoke_result.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
