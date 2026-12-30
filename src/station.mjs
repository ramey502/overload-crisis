import { playStack, portLog, stackRecords } from './stack-play.mjs';
import { playRush } from './rush-play.mjs';
import { rescuePlay } from './rescue-play.mjs';
import { createGarage, trialScores } from './fleet.mjs';
import { SHOPS, nextShop, shopSwap } from './shops.mjs';
import { freshSeed } from './challenge.mjs';
import { nextPrize, restockChoices } from './bundles.mjs';
import { DELIVERY_ROUTES } from './delivery-routes.mjs';

export const pages = Object.freeze({
  home: '主大厅',
  rush: '小橘快跑',
  rescue: '小橘别翻车',
  stack: '叠箱快运',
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
    bundleStars,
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
  const scores = trialScores(services.storage);
  const stackScores=stackRecords(services.storage);
  const ports=portLog(services.storage);
  const preferred = () => {
    const id = career.snapshot.preferred.vehicle;
    return vehicles.find(v=>v.id === id) ?? vehicles[0];
  };
  const changed = () => host.changed?.();
  function clear() {
    modal = null;
    notice = '';
    changed();
  }
  const openStack = () => startStack(false);
  const openHook = () => startStack(true);
  function openRush() {
    if (current().id !== 'home' || modal || pending) return;
    const rush = playRush({
      storage: services.storage, vehicle: preferred(), sound, feedback: host.feedback,
      exit() {
        if (current().rush !== rush) return;
        stack.pop();
        clear();
      },
    });
    go('rush', { rush });
  }
  function replayLast() {
    const prior = stackScores.previous(preferred().id);
    if (prior) startStack(false, false, 'dynamic', prior);
  }
  function startStack(lastHook, showChart = false, mode = 'dynamic', rematch) {
    const allowed = ['home', 'more'].includes(current().id);
    if (!allowed || modal || pending || !host.Matter) return;
    const game = playStack({
      Matter: host.Matter,
      vehicle: lastHook ? vehicles.find(v => v.id === 'trolley') : preferred(),
      sound, career, lastHook, mode, log: ports, rematch,
      feedback: host.feedback,
      records: stackScores,
      exit() {
        if (current().stackGame !== game) return;
        game.destroy();
        stack.pop();
        if (mode === 'challenge' && game.receipt && current().id === 'more') stack.pop();
        if (mode === 'dynamic' && !lastHook && current().id === 'more') stack.pop();
        clear();
      },
    });
    if (game.game.dynamic) {
      game.driveReward = () => {
        const reward = game.receipt?.newVehicle;
        if (current().stackGame !== game || !reward || !canUseVehicle(career.snapshot, reward.id)) return;
        career.prefer({ vehicle: reward.id });
        game.leave();
        openStack();
      };
    }
    if (showChart) game.routes();
    go('stack', { stackGame: game });
  }
  function openRescue() {
    if (current().id !== 'home' || modal || !host.Matter) return;
    sound.unlock();
    go('rescue', { run: rescuePlay(host.Matter, services.storage, sound, host.feedback, {
      book: career.rescue,
      current: preferred,
      open: openGarage,
      reward: (before, after) => vehicles.find(v => before < v.rescueGoal &&
        after >= v.rescueGoal && career.snapshot.total < v.unlockAt),
    }) });
  }
  function openGarage(focus) {
    if (!['home','rescue'].includes(current().id) || pending || modal) return;
    const parent=current();
    parent.run?.pause();
    sound.unlock();
    sound.play('select');
    const active = preferred().id;
    const garage = createGarage({
      vehicles, scores, sound, Matter:host.Matter, active, selected:focus?.id ?? active,
      choose(v) {
        if(current().garage !== garage || garage.trial || !canUseVehicle(career.snapshot,v.id))return;
        if(v.id !== active) {
          sound.unlock();
          career.prefer({vehicle:v.id});
          sound.play('stable');
          host.feedback?.();
        }
        back();
        if(parent.run){
          parent.run.unlockedCar=null;
          if(parent.run.game.canTap) {
            parent.run.message = career.saved ? v.name+'，准备出发！' : '本次已换车，暂时无法保存';
            parent.run.until = parent.run.time+1.45;
          }
        }
      },
      back,
      earn(){
        back();
        if(parent.id==='home')openRescue();
      },
    });
    go('garage',{garage});
  }
  function tab(id) {
    for(const item of stack) {
      item.garage?.stopTrial();
      item.run?.destroy();
      item.stackGame?.destroy();
    }
    stack = [{ id: 'home' }];
    if(id==='garage')return openGarage();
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
    if(current().rush)return current().rush.back();
    if(current().stackGame)return current().stackGame.back();
    if(current().garage?.trial){
      current().garage.stopTrial();
      changed();
      return;
    }
    if (current().run?.map) return current().run.select();
    current().run?.destroy();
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
    go(config.kind === 'transport' ? 'transport-game' : 'classic-game', { bundle: config.kind === 'bundle' });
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
  function chooseShop(vehicle, nextLoad) {
    if (pending || modal) return;
    const start = shop => {
      back();
      if (nextLoad) nextLoad(shop);
      else begin({ kind: 'bundle', vehicle, shop });
    };
    const options = [...Object.values(SHOPS), null];
    modal = {
      kind: 'shops',
      title: '这车送去哪？',
      actions: [
        ...options.map(shop => ({
          ...action(shop?.name ?? '同款拼单', () => start(shop?.id)),
          shop,
          stars: bundleStars.get(vehicle, shop),
        })),
        action('返回', back),
      ],
    };
    changed();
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
    const shop = host.shopOrder?.();
    if (current().bundle) {
      pausePanel.actions.splice(1, 0, action('拼单玩法', () => {
        modal = {
          title: shop?.name ?? '十二手，拼三单',
          parent: pausePanel,
          lines: shop ? [
            shop.rule+'。',
            '点同一件两次自动摆放，也能拖动和旋转。',
            '凑够后点红键交货，不占手数。也可继续攒。',
            '交货会抽走支撑，其他货物会落下。',
            '掉三件收工。余货发车有运费，不算店铺交货。',
            '这辆车的三颗星可以分局拿。',
            `交 ${shop.target} 件、一次交 ${shop.minimum+1}${shop.unit}、12 件全交。`,
          ] : [
            '点同一件货两次自动摆放，也能拖动和旋转。',
            '同款凑齐三件就发走。抽走底层，上面会落下。',
            '留意下批货。连续两手发货，多赚 ¥24。',
            '车上有一对却缺第三件？补单能替代本手。',
            '掉三件就收工，已送达的运费保留。',
            '三颗星可以分局拿，每辆车单独记录。',
            '送达三单、连续两手发货、不补单全清。',
          ],
          actions: [action('返回暂停', back)],
        };
        changed();
      }));
    }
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
  function chooseRestock(game, onUsed) {
    if (current().id !== 'classic-game' || pending || modal) return;
    const choices = restockChoices(game);
    if (!choices.length) return;
    const prize = nextPrize(game);
    modal = {
      kind: 'restock',
      title: '补哪一单？',
      body: '每车一次，替代本手选货，立即发走三件',
      actions: [
        ...choices.map(shape => action(`${shape.name} · 发货奖 ¥${prize}`, () => {
          if (game.restock(shape)) onUsed();
          back();
        })),
        action('留到后面用', back),
      ],
    };
    changed();
  }
  function chooseDelivery(game, send) {
    if (current().id !== 'classic-game' || pending) return;
    const choices = Object.entries(DELIVERY_ROUTES).map(([id, route]) => {
      const total = game.score + Math.floor(game.freightScore * route.premium);
      const quote = `最高 ¥${total}`;
      return { ...action(`${route.name} · ${quote}`, () => {
        back();
        send(id);
      }, route.detail), name: route.name, quote };
    });
    const secured = game.bundles?.banked;
    modal = { kind: 'delivery', title: '这趟走哪条路？', body: secured ?
      `已送达 ¥${secured} · 近路只给余货加价` : game.roadWarning || '只结算留在车上的货',
      actions: [...choices, action(game.offers.length ? '继续装货' : '返回', back)] };
    changed();
  }
  function shopActions(game, restart) {
    const vehicle = game.vehicle.id;
    const pick = action('接新订单', () => chooseShop(vehicle, shop =>
      restart(freshSeed(game.seed), { vehicle, bundleRun: true, shop })));
    const swap = shopSwap(game, restart);
    const repeat = swap && action('同批货换到' + swap.name, swap.run);
    return nextShop(game) ? { main: repeat, extra: pick } : { main: pick, extra: repeat };
  }
  function resultOptions(retry, share, extra) {
    if (current().id !== 'classic-result') return;
    const option = (label, run) => action(label, () => { back(); run(); });
    modal = { title: '本局选项', actions: [
      ...(retry ? [option('同批货再试', retry)] : []),
      ...(extra ? [option(extra.label, extra.run)] : []),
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
    const data = { title: pages[p.id], list: [] },
      list = data.list;
    switch (p.id) {
      case 'home':
        return {
          title: car.name,
          hero: car,
          stars: {
            count: stackScores.get(car.id).stars,
            next: '海岛图鉴  ' + ports.state.seen.reduce((n, k) => n + k, 0) + '/18',
          },
          showChart: () => startStack(false, true),
          rematch: stackScores.previous(car.id) && replayLast,
          list: [],
          homeActions: [
            action('小橘快跑', openRush, '', null, true),
            action('换车', () => openGarage()),
            action('更多', () => go('more')),
          ],
        };
      case 'more': {
        const today = haulingRecords.today();
        list.push(action('开始搬运', openStack, '叠箱快运 · 同号合成，收集三冠'));
        if (stackScores.previous(car.id)) list.push(action('再战上局', replayLast, '重玩上次的叠箱货物'));
        list.push(
          action('同款拼单', () => begin({kind:'bundle',vehicle:car.id}), '十二手，凑齐三件同款发货'),
          action('30 手挑战', () => startStack(false, false, 'challenge'), '限 30 手集齐三冠，送达后可连航'),
          action('最后一钩', openHook, '残局练习 · 剩一颗心，合出皇冠小橘'),
          action('接店铺订单', () => chooseShop(car.id), '百货铺收不同款，批发站收成对的货'),
          action('自由搬运', () => begin({ kind: 'classic', vehicle: car.id }), '不限件数，自选路线发车'),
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
      }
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
        data.garage = p.garage;
        data.total = state.total;
        data.stars = state.rescueStars ?? 0;
        data.fromRun = stack.at(-2)?.id === 'rescue';
        if (p.cards) {
          data.list = p.cards;
          for (const item of p.cards) item.trial=scores.best(item.vehicle.id);
          break;
        }
        p.cards=list;
        for (const v of vehicles) {
          const currentCar = v.id === state.preferred.vehicle;
          const best = records.best(v.id);
          const detail = owned.includes(v)
            ? [currentCar ? '当前车辆' : v.subtitle, best ? '最佳 ¥' + best : ''].filter(Boolean).join(' · ')
            : '还差 ¥' + (v.unlockAt - state.total) + ' 或 ' + (v.rescueGoal-data.stars) + ' 星';
          const select = () => {
            p.garage.browse(vehicles.indexOf(v));
            p.garage.equip();
          };
          const row = !owned.includes(v) || currentCar ? info(v.name, detail) : action(v.name, select, detail);
          list.push({ ...row, vehicle: v, owned:owned.includes(v), best, stackBest:stackScores.get(v.id).best, trial:scores.best(v.id), stars: owned.includes(v) ? bundleStars.get(v.id) : null });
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
          const stackRow=stackScores.get(v.id);
          if(stackRow.best) list.push(info('叠箱 · '+v.name, '最佳 ¥'+stackRow.best+' · 最高 '+stackRow.chain+' 连 · '+stackRow.stars+'/3 星'));
          if (best) {
            const stars = bundleStars.get(v.id);
            list.push(info(v.name, `最佳 ¥${best} · 拼单 ${stars.count}/3 星 · ${stars.next}`));
          }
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
    openRush,
    openRescue,
    openStack,
    openHook,
    openGarage,
    get stackGame(){return current().stackGame;},
    get rush(){return current().rush;},
    get garage() { return current().garage; },
    get animated() { return current().rush ?? current().stackGame ?? current().garage ?? current().run; },
    get rescue() { return current().id === 'rescue' ? current().run : null; },
    back,
    tab,
    phase,
    pause,
    chooseDelivery,
    chooseRestock,
    chooseShop,
    shopActions,
    finishBundles: bundleStars.finish,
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
