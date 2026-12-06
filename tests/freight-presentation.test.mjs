import test from 'node:test';
import assert from 'node:assert/strict';
import { SHAPES, FREIGHT_TIERS } from '../src/shapes.mjs';
import { describeFreight } from '../src/freight-presentation.mjs';

test('the nine offered shapes have distinct short labels and use the actual offer price', () => {
  const expected = {
    square: '方正箱形',
    flat: '低矮铺底',
    long: '长条横搭',
    tall: '高窄箱形',
    small: '小件轻便',
    foam: '大件轻巧',
    heavy: '重量较大',
    toolbox: '小件很重',
    ballast: '加固端偏重',
  };
  const offered = [...new Set(FREIGHT_TIERS.flatMap((tier) => tier.pool))];
  assert.deepEqual(offered.map(({ id }) => id).sort(), Object.keys(expected).sort());
  for (const shape of offered) {
    const description = describeFreight(shape);
    assert.equal(description.id, shape.id);
    assert.equal(description.name, shape.name);
    assert.equal(description.label, expected[shape.id]);
    assert.ok(description.label.length <= 5);
    assert.equal(description.value, shape.value);
    assert.equal(
      description.accessibleName,
      `${shape.name}，落稳运费${shape.value}元，${description.label}`,
    );
  }
  assert.equal(new Set(offered.map((shape) => describeFreight(shape).label)).size, 9);
  assert.equal(describeFreight({ ...SHAPES[0], value: 99 }).value, 99);
});

test('enabled irregular freight has specific labels and unknown shapes keep neutral presentation', () => {
  const newLabels = ['凳腿可跨放', '宽口窄底', '宽身轻件', '高件家电', '异形轮廓', '翻转可拼平', '双面卡稳', '锤头偏重', '遇斜面会滚', '软袋会顺缝下沉'];
  for (const [index, shape] of SHAPES.slice(9).entries()) {
    assert.equal(describeFreight(shape).label, newLabels[index]);
    assert.equal(describeFreight(shape).name, shape.name);
    assert.equal(describeFreight(shape).value, shape.value);
  }
  assert.deepEqual(describeFreight({ id: '__proto__', value: 7 }), {
    id: '__proto__',
    name: '普通货物',
    label: '普通货物',
    value: 7,
    accessibleName: '普通货物，落稳运费7元',
  });
});
