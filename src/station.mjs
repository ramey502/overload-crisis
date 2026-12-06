import { DELIVERY_ROUTES } from './delivery-routes.mjs';

export const pages = Object.freeze({
  home: '主大厅',
  'classic-game': '经典装载',
  'classic-result': '经典结算',
  more: '更多',
  'challenge-hub': '其他玩法',
  training: '装货练习',
  orders: '运输订单',
  'challenge-setup': '挑战准备',
  'transport-game': '运输挑战',
  'transport-result': '运输结算',
  garage: '我的车库',
  'activity-hub': '活动与奖励',
  'activity-detail': '活动详情',
  records: '历史成绩',
});
const runPages = new Set(['classic-game', 'classic-result', 'transport-game', 'transport-result']);
const status = { locked: '未达成', ready: '可领取', claimed: '已领取' };

export function createStation(host) {
  const { services, sound } = host;
  const { profile: career, activities, config: catalog } = services;
  const {
    classic: records,
    hauling: haulingRecords,
    skills: skillRecords,
    trips,
  } = services.records;
  const {
    vehicles,
    rounds,
    canUseVehicle,
    skillCards,
    dailyOrder,
    friendOrder,
    currentFriendSeed,
    transportOrders,
  } = catalog;
  let stack = [{ id: 'home' }];
  let modal = null,
    notice = '',
    pending = false;
  const current = () => stack.at(-1);
  const changed = () => host.changed?.();
  function clear() {
    modal = null;
    notice = '';
    changed();
  }
  function tab(id) {
    stack = [{ id: 'home' }];
    if (id === 'activity-hub' || id === 'challenge-hub') stack.push({ id: 'more' });
    if (id !== 'home') stack.push({ id });
    clear();
  }
  function go(id, data = {}) {
    stack.push({ id, ...data });
    clear();
  }
  function back() {
    if (pending) return;
    if (modal) modal = modal.parent ?? null;
    else if (stack.length > 1) stack.pop();
    notice = '';
    changed();
  }
  function output(message) {
    notice = message;
    changed();
  }
  function confirm(title, run, parent = null) {
    modal = {
      title,
      parent,
      actions: [
        action('取消', back),
        action('确认', () => {
          modal = null;
          run();
          changed();
        }),
      ],
    };
    changed();
  }
  const action = (label, run, detail = '', icon, primary = false) => ({
    label,
    run,
    detail,
    icon,
    primary,
  });
  const info = (label, detail) => ({ label, detail });
  function setup(kind, data = {}) {
    go('challenge-setup', {
      kind,
      vehicle: career.snapshot.preferred.vehicle,
      profile: 'gentle',
      ...data,
    });
  }
  function returnFromRun() {
    while (stack.length > 1 && (runPages.has(current().id) || current().id === 'challenge-setup'))
      stack.pop();
    clear();
  }
  function phase(id) {
    if (!runPages.has(id) || !runPages.has(current().id)) return;
    if (current().id !== id) {
      current().id = id;
      clear();
    }
  }
  async function begin(config) {
    if (pending || runPages.has(current().id)) return;
    pending = true;
    go(config.kind === 'transport' ? 'transport-game' : 'classic-game');
    try {
      await host.start(config);
    } catch {
      stack.pop();
      output('暂时无法开工，请重试');
    } finally {
      pending = false;
      changed();
    }
  }
  function pause() {
    if (!['classic-game', 'transport-game'].includes(current().id) || pending) return;
    const pausePanel = { title: '已暂停' };
    const transport = current().id === 'transport-game';
    const exit = () => {
      host.exit(transport);
      if (!transport) returnFromRun();
    };
    const retry = () => host.retry(transport);
    pausePanel.actions = [
      action('继续游戏', back),
      action('重新开始', () => confirm('放弃当前进度并重试？', retry, pausePanel)),
      action('退出本局', () => confirm('放弃本局并返回？', exit, pausePanel)),
    ];
    const toggleAudio = () => {
      sound.toggle();
      audio.label = sound.enabled ? '关闭音效' : '开启音效';
      changed();
    };
    const audio = action(sound.enabled ? '关闭音效' : '开启音效', toggleAudio);
    pausePanel.actions.splice(1, 0, audio);
    if (transport)
      pausePanel.actions.splice(
        1,
        0,
        action('切换落点精调', () => {
          pausePanel.body = host.ride().fineTune() ? '落点精调已开启' : '落点精调已关闭';
          changed();
        }),
        action('切换减少动态效果', () => {
          pausePanel.body = host.ride().reduceMotion() ? '已减少动态效果' : '已恢复动态效果';
          changed();
        }),
      );
    modal = pausePanel;
    changed();
  }
  function chooseDelivery(game, send) {
    if (current().id !== 'classic-game' || pending) return;
    const choices = Object.entries(DELIVERY_ROUTES).map(([id, route]) => {
      const total = game.score + Math.floor(game.score * route.premium);
      const quote = `最高 ¥${total}`;
      return { ...action(`${route.name} · ${quote}`, () => {
        back();
        send(id);
      }, route.detail), name: route.name, quote };
    });
    modal = { kind: 'delivery', title: '这趟走哪条路？', body: game.roadWarning || '只结算留在车上的货',
      actions: [...choices, action(game.offers.length ? '继续装货' : '返回', back)] };
    changed();
  }
  function resultOptions(retry, share) {
    if (current().id !== 'classic-result') return;
    const option = (label, run) => action(label, () => { back(); run(); });
    modal = { title: '本局选项', actions: [
      ...(retry ? [option('同批货再试', retry)] : []),
      option('分享成绩', share),
      action('返回结算', back),
    ] };
    changed();
  }
  function challengeModel(p, car) {
    const list = [],
      kind = p.kind;
    let title,
      description,
      eligible = true,
      config = { ...p };
    if (kind === 'friend') {
      const order = p.order;
      title = '好友同货';
      description = '经典推车 · 固定货组 · 最多 ' + rounds + ' 件';
      list.push(
        info(
          '按最终实收比较',
          order.opponent
            ? '好友实收 ¥' + order.opponent.score
            : '好友将使用相同的供货顺序',
        ),
      );
      eligible = currentFriendSeed(order.seed);
      if (!eligible) list.push(info('好友单已过期', '请好友重新分享'));
    } else if (kind === 'transport') {
      title = '运输挑战';
      description = '同组货物 · 自动行驶，到站停稳后清点';
      list.push(
        action(
          (p.profile === 'gentle' ? '✓ ' : '') + '平缓运输 · 推荐',
          () => {
            p.profile = 'gentle';
            changed();
          },
          '平缓起步，缓慢停车',
        ),
        action(
          (p.profile === 'standard' ? '✓ ' : '') + '标准运输 · 进阶',
          () => {
            p.profile = 'standard';
            changed();
          },
          '更快行驶，更考验装载结构',
        ),
      );
      list.push(
        action(
          '车辆 · ' + car.name,
          () => {
            const usable = vehicles.filter((v) => canUseVehicle(career.snapshot, v.id));
            p.vehicle = usable[(usable.indexOf(car) + 1) % usable.length].id;
            changed();
          },
          '点按切换已解锁车辆',
        ),
      );
      const groups = trips().filter(
        (r) => r.vehicle === car.id && r.profile === p.profile && !r.retained,
      );
      list.push(
        info(
          '初始货组 · 可同组重试',
          groups.length
            ? '该车与工况已记录 ' + groups.length + ' 组送达成绩'
            : '该车与工况暂无送达纪录',
        ),
      );
    } else {
      const token = activities.start(kind);
      title = token?.title ?? '活动已结束';
      description = token?.description ?? '返回活动中心查看本期目标';
      eligible = !!token;
      config.token = token;
      list.push(info('报名车辆', car.name), info('供货规则', '沿用本期活动供货'));
    }
    if (eligible)
      list.push(
        action(kind === 'transport' ? '开始装货' : '开始挑战', () => begin(config), '', null, true),
      );
    return { title, description, list };
  }
  function model() {
    const p = current(),
      state = career.snapshot;
    const car =
      vehicles.find((v) => v.id === (p.vehicle ?? state.preferred.vehicle)) ?? vehicles[0];
    const owned = vehicles.filter((v) => canUseVehicle(state, v.id));
    const sections = () => activities.sections();
    const today = haulingRecords.today();
    const data = { title: pages[p.id], list: [] },
      list = data.list;
    switch (p.id) {
      case 'home':
        return {
          title: car.name,
          hero: car,
          list: [],
          homeActions: [
            action('开始搬运', () => begin({ kind: 'classic', vehicle: car.id }), '', null, true),
            action('换车', () => go('garage')),
            action('更多', () => go('more')),
          ],
        };
      case 'more':
        list.push(
          action('每日搬运单', () => begin({ kind: 'daily', order: dailyOrder() }),
            today ? '今日最佳 ¥' + today.best.score : '每天一组固定货物'),
          action('装货练习', () => go('training'), '搭桥、重心与平衡'),
          action('其他玩法', () => go('challenge-hub')),
          action('活动与奖励', () => go('activity-hub')),
          action('历史成绩', () => go('records')),
        );
        if (catalog.cosmeticsEnabled)
          list.push(action('外观', () => {
            p.vehicle = car.id;
            host.shop(car.id);
          }));
        break;
      case 'challenge-hub':
        list.push(
          action('好友同货', () => setup('friend', { order: p.invite ?? friendOrder() }),
            '用同一组货物比实收'),
          action('运输订单', () => go('orders'), '按要求摆放货物'),
        );
        if (catalog.transportEnabled)
          list.push(action('运输挑战', () => setup('transport')));
        break;
      case 'training':
        for (const { challenge, unlocked, record, vehicle } of skillCards(state, skillRecords.get)) {
          const detail = unlocked
            ? challenge.summary + (record ? ' · 最佳 ¥' + record.best : '')
            : '解锁' + vehicle.name + '后可玩';
          list.push(unlocked
            ? action(challenge.title, () => begin({ kind: 'skill', choice: challenge.id }), detail)
            : info(challenge.title, detail));
        }
        break;
      case 'orders':
        data.description = car.name;
        for (const order of transportOrders(car.id))
          list.push(action(order.title, () => begin({ kind: 'order', vehicle: car.id, choice: order.id }), order.detail));
        break;
      case 'challenge-setup':
        return challengeModel(p, car);
      case 'garage':
        data.description = '累计运费 ¥' + state.total;
        for (const v of vehicles) {
          const currentCar = v.id === state.preferred.vehicle;
          const best = records.best(v.id);
          const detail = owned.includes(v)
            ? [currentCar ? '当前车辆' : v.subtitle, best ? '最佳 ¥' + best : ''].filter(Boolean).join(' · ')
            : '还差 ¥' + (v.unlockAt - state.total) + ' 解锁';
          const select = () => {
            career.prefer({ vehicle: v.id });
            back();
          };
          const row = !owned.includes(v) || currentCar ? info(v.name, detail) : action(v.name, select, detail);
          list.push({ ...row, vehicle: v });
        }
        break;
      case 'activity-hub':
        for (const s of sections())
          list.push(
            action(
              s.title,
              () => go('activity-detail', { section: s.id }),
              s.rows.some((r) => r.status === 'ready') ? '有奖励可领取' : s.subtitle,
              s.id,
            ),
          );
        if (!list.length) list.push(info('暂无开放活动', '开放后可在这里查看任务与奖励'));
        break;
      case 'activity-detail': {
        const section = sections().find((s) => s.id === p.section);
        if (!section) {
          list.push(info('本期活动已结束', '返回活动中心查看当前内容'));
          break;
        }
        data.title = section.title;
        data.description = section.subtitle;
        for (const row of section.rows) {
          const detail = row.description + ' · ' + row.progress + '/' + row.target;
          const reward = status[row.status] + ' · ' + row.rewardLabel;
          const claim =
            row.status === 'ready'
              ? () =>
                  confirm('领取' + row.rewardLabel + '？', () => {
                    output(activities.claim(row.id).message);
                  })
              : undefined;
          list.push({ label: row.title, detail, reward, run: claim, controlLabel: reward });
          if (row.canStart) list.push(action('挑战准备', () => setup(section.id), row.description));
          if (row.canShare)
            list.push(action('分享本周战绩', () => host.share(activities.weeklyShare())));
        }
        break;
      }
      case 'records': {
        for (const v of vehicles) {
          const best = records.best(v.id);
          if (best) list.push(info(v.name, '最佳 ¥' + best));
        }
        for (const s of skillCards(state, skillRecords.get))
          if (s.record) list.push(info(s.challenge.title, '练习最佳 ¥' + s.record.best));
        for (const h of haulingRecords.dailyHistory())
          list.push(info(h.date, '每日最佳 ¥' + h.best.score + ' · 最近 ¥' + h.latest.score));
        for (const h of haulingRecords.friendHistory())
          list.push(info('好友同货 · ' + h.seed, '本局实收 ¥' + h.result.score));
        for (const row of trips()) {
          const vehicle = vehicles.find((v) => v.id === row.vehicle);
          const profile = { gentle: '平缓', standard: '标准' }[row.profile] ?? row.profile;
          list.push(info(vehicle.name + ' · ' + (row.retained ? '中途保留 ¥' : '送达 ¥') + row.amount,
            profile + ' · 货组 ' + row.seed));
        }
        if (!list.length) list.push(info('暂无成绩', '完成一趟搬运后，成绩会显示在这里。'));
        break;
      }
    }
    return data;
  }
  return {
    model,
    back,
    tab,
    phase,
    pause,
    chooseDelivery,
    resultOptions,
    returnFromRun,
    reselect() {
      if (runPages.has(current().id)) stack.pop();
      clear();
    },
    get page() {
      return current().id;
    },
    get vehicle() {
      return current().vehicle;
    },
    get modal() {
      return modal;
    },
    get overlaysClassic() {
      return !!modal && (current().id === 'classic-game' || current().id === 'classic-result');
    },
    get loading() {
      return pending;
    },
    get active() {
      return pending || !!modal || !runPages.has(current().id);
    },
    get notice() {
      return notice;
    },
    get parentLabel() {
      return (
        pages[stack.filter((p) => !runPages.has(p.id) && p.id !== 'challenge-setup').at(-1)?.id] ??
        '主大厅'
      );
    },
    invitation(entry) {
      tab('challenge-hub');
      if (entry.page === 'invite') {
        current().invite = entry.order;
        setup('friend', { order: entry.order });
      }
      if (entry.page === 'invalid') output(entry.message);
    },
  };
}
