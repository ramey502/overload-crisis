const labels = new Map([
  ['square', '方正箱形'],
  ['flat', '低矮铺底'],
  ['long', '长条横搭'],
  ['tall', '高窄箱形'],
  ['small', '小件轻便'],
  ['foam', '大件轻巧'],
  ['heavy', '重量较大'],
  ['toolbox', '小件很重'],
  ['ballast', '加固端偏重'],
  ['stool', '凳腿可跨放'],
  ['pot', '宽口窄底'],
  ['basket', '宽身轻件'],
  ['fridge', '高件家电'],
  ['gramophone', '异形轮廓'],
  ['wedge', '翻转可拼平'],
  ['hex', '双面卡稳'],
  ['hammer', '锤头偏重'],
  ['spool', '遇斜面会滚'],
  ['sack', '软袋会顺缝下沉'],
]);

export function describeFreight({ id, name = '普通货物', value }) {
  const label = labels.get(id) ?? '普通货物';
  return {
    id,
    name,
    label,
    value,
    accessibleName: `${name}，落稳运费${value}元${name === label ? '' : `，${label}`}`,
  };
}
