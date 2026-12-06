// Stable IDs are shared with activity configurations. Acquisition and rendering are independent.
const vehicles = ['trolley', 'flatbed', 'tricycle', 'shortbed'];
const cargo = [
  'square',
  'flat',
  'long',
  'tall',
  'heavy',
  'small',
  'foam',
  'toolbox',
  'ballast',
  'stool',
  'pot',
  'basket',
  'fridge',
  'gramophone',
  'wedge',
  'hex',
  'hammer',
  'spool',
  'sack',
];
const rewardLabels = {
  'vehicle-festival': '每周挑战奖励',
  'cargo-carnival': '每日任务或仓库嘉年华奖励',
  'handle-ribbon': '每日任务或成就奖励',
  'decal-star': '每日任务或成就奖励',
  'badge-carnival': '仓库嘉年华限定挑战',
  'badge-bridge': '双点搭桥训练成就',
};
const definitions = [
  ['vehicle-classic', 'vehicle', '工坊经典', '蓝色车身，黄黑警示纹。', 'default', 'factory'],
  ['vehicle-garden', 'vehicle', '田园配送', '青绿搪瓷车板配奶油色小花。', 'free', 'garden'],
  ['vehicle-festival', 'vehicle', '节日庆典', '朱红车漆与金色菱花。', 'live', 'festival'],
  ['vehicle-city', 'vehicle', '城市夜行', '靛蓝车漆与青色反光标。', 'free', 'city'],
  ['cargo-classic', 'cargo', '物流原装', '保留货物的原始包装和标记。', 'default', 'factory'],
  ['cargo-garden', 'cargo', '田园包装', '给货物贴上一枚绿色花纹封签。', 'free', 'garden'],
  ['cargo-gift', 'cargo', '节日礼签', '朱红礼签上印有金色蝴蝶结。', 'free', 'gift'],
  ['cargo-carnival', 'cargo', '仓库纪念贴', '金底星星印记，纪念今日装运。', 'live', 'carnival'],
  ['scene-yard', 'scene', '日间仓库', '晴空下的装货月台。', 'default', 'yard'],
  ['scene-night', 'scene', '灯火夜市', '暖灯照亮集市与前景装货区。', 'free', 'night-market'],
  ['wheel-sun', 'wheel', '暖铜轮毂', '暖铜色金属轮毂装饰。', 'free', 'copper'],
  ['handle-ribbon', 'handle', '嘉年华缠带', '把手上的节庆红金缠带。', 'live', 'ribbon'],
  ['decal-star', 'decal', '金星车贴', '车身正中的金星徽标。', 'live', 'star'],
  ['badge-bridge', 'badge', '搭桥能手', '活动车库展示的技巧徽章。', 'live', 'bridge'],
  ['badge-carnival', 'badge', '仓库嘉年华', '嘉年华参与者的纪念徽章。', 'live', 'carnival'],
];
export const COSMETICS = definitions.map(
  ([cosmeticId, category, displayName, description, source, assetReference]) =>
    Object.freeze({
      cosmeticId,
      category,
      displayName,
      description,
      assetReference,
      compatibleVehicleIds: vehicles,
      cargoIds: category === 'cargo' ? cargo : [],
      acquisitionSources: [source],
      acquisitionLabel: rewardLabels[cosmeticId],
      rarityLabel: source === 'live' ? '纪念' : '常备',
      enabled: true,
      version: 1,
    }),
);
export const DEFAULT_COSMETICS = Object.freeze(
  Object.fromEntries(
    COSMETICS.filter((item) => item.acquisitionSources.includes('default')).map((item) => [
      item.category,
      item.cosmeticId,
    ]),
  ),
);
