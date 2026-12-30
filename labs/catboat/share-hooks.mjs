// The same cached illustration works for every turn of the menu. The cat
// calls from the beach and the crew answers in the WeChat title.
export function islandMenuCopy({ scene }, index = 0) {
  const titles = ['别跳啊啊啊！船要翻啦！', '再来一只，稳得住吗？',
    scene.night ? '大半夜还来挤船？' : '坐满了！别跳啊！'];
  return { caption: '等等我！', title: titles[index % titles.length] };
}

// A playable handoff can start earlier than the moment of defeat. Use its
// passengers, not the total boarded or the cats visible at the later finish.
export function rescueHooks(score) {
  const choices = [];
  if (score.handoff?.sleeping ?? score.sleepingOrange) choices.push('快救大橘！');
  if (score.flooded) choices.push('进水了！往哪滑？');
  if (score.record && !score.delivered) choices.push('新纪录！快救船！');
  if (score.handoff?.count) choices.push('快救这' + score.handoff.count + '只猫！');
  choices.push('快翻了！往哪滑？', '这船你救得回来吗？', '敢多撑一秒吗？');
  return choices;
}
