const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const rect = (x, y, width, height) => ({
  x,
  y,
  left: x,
  top: y,
  width,
  height,
  right: x + width,
  bottom: y + height,
});
export const contains = (r, x, y) => x >= r.x && x <= r.right && y >= r.y && y <= r.bottom;

export function createLayout(info) {
  const width = info.windowWidth,
    height = info.windowHeight;
  const safeTop = info.safeArea?.top || 0;
  const safeBottom = Math.max(0, height - (info.safeArea?.bottom ?? height));
  const top = Math.max(safeTop + 8, (info.capsule?.bottom || 0) + 8);
  const bottom = safeBottom + 9;
  const headerHeight = clamp(height * 0.12, 82, 108);
  const workbenchHeight = clamp(height * 0.23 - 26, 150, 186);
  const inner = width - 20;
  const workbenchY = height - bottom - workbenchHeight;
  const actionsHeight = height <= 680 ? 58 : 60;
  const gap = height <= 680 ? 16 : 18;
  const offerHeight = workbenchHeight - actionsHeight - gap;
  const offerWidth = (inner - 44) / 2;
  const choiceY = workbenchY - 36;
  const choiceHeight = offerHeight + 36;
  const choices = [
    rect(24, choiceY, offerWidth, choiceHeight),
    rect(40 + offerWidth, choiceY, offerWidth, choiceHeight),
  ];
  const actionsY = height - bottom - actionsHeight + (actionsHeight - 52) / 2;
  const actionsWidth = Math.min(324, width - 40);
  const actionsX = (width - actionsWidth) / 2;
  const stage = rect(0, top + headerHeight, width, Math.max(120, workbenchY - top - headerHeight));
  const short = height - top - bottom < 650;
  const receiptWidth = Math.min(340, width - 50);
  const receiptHeight = Math.min(short ? 474 : 516, height - safeTop - safeBottom - 58);
  const receiptY = Math.max(
    safeTop + 38,
    safeTop + (height - safeTop - safeBottom - receiptHeight) / 2,
  );
  const receipt = rect((width - receiptWidth) / 2, receiptY, receiptWidth, receiptHeight);
  const secondaryWidth = Math.min(128, (receiptWidth - 62) / 2);
  const resultControls = (bottom) => ({
    newRun: rect(width / 2 - secondaryWidth - 5, bottom - 44, secondaryWidth, 44),
    share: rect(width / 2 + 5, bottom - 44, secondaryWidth, 44),
    restart: rect((width - 144) / 2, bottom - 108, 144, 58),
  });
  const controls = resultControls(receipt.bottom - 18);
  const { share, restart } = controls;
  const compactH = Math.min(366, receiptHeight);
  const compactReceipt = rect(receipt.x, receipt.y + (receiptHeight - compactH) / 2, receiptWidth, compactH);
  const panelWidth = Math.min(342, width - 28),
    panelHeight = Math.min(486, height - safeTop - safeBottom - 28);
  const panel = rect(
    (width - panelWidth) / 2,
    safeTop + (height - safeTop - safeBottom - panelHeight) / 2,
    panelWidth,
    panelHeight,
  );
  const cardH = (panelHeight - 220) / 2,
    vehicleW = (panelWidth - 38) / 2;
  const skillHeight = Math.min(500, height - safeTop - safeBottom - 26);
  const skillPanel = rect(panel.x, safeTop + (height - safeTop - safeBottom - skillHeight) / 2, panelWidth, skillHeight);
  const skillCardHeight = Math.min(98, (skillHeight - 193) / 3);
  const transportHeight = Math.min(465, height - safeTop - safeBottom - 24);
  const transportPanel = rect(panel.x, safeTop + (height - safeTop - safeBottom - transportHeight) / 2, panelWidth, transportHeight);
  const transportCardHeight = Math.min(53, (transportHeight - 194) / 5);
  return {
    width,
    height,
    top,
    bottom,
    safeTop,
    headerHeight,
    short,
    stage,
    receipt,
    resultRewards: rect(receipt.right - 146, receipt.y + 63 * receipt.height / 516 - 22, 124, 44),
    ...controls,
    compactResult: { receipt: compactReceipt, ...resultControls(compactReceipt.bottom - 16) },
    dispatchPanel: panel,
    dispatchOpen: rect(14, stage.y + 2, 96, 36),
    challengeOpen: rect(width - 120, stage.y + 2, 106, 44),
    p3Live: rect(width / 2 - 40, stage.y + 2, 80, 36),
    p3Garage: rect(panel.right - 195, panel.y + 11, 50, 30),
    dispatchClose: rect(panel.right - 44, panel.y + 8, 36, 36),
    skillOpen: rect(panel.right - 142, panel.y + 11, 92, 30),
    skillPanel,
    skillCards: [0, 1, 2].map((index) =>
      rect(skillPanel.x + 12, skillPanel.y + 68 + index * (skillCardHeight + 8), panelWidth - 24, skillCardHeight),
    ),
    skillStart: rect(width / 2 - 82, skillPanel.bottom - 102, 164, 44),
    skillClose: rect(width / 2 - 77, skillPanel.bottom - 52, 154, 44),
    skillExit: rect(stage.right - 55, stage.y + 8, 45, 36),
    skillQuickRetry: rect(stage.right - 105, stage.y + 8, 45, 36),
    skillRetry: restart,
    skillReturn: rect(width / 2 - 73, share.y, 146, 44),
    dispatchOrders: rect(panel.x + 14, panel.bottom - 64, 112, 44),
    dispatchStart: rect(panel.x + 134, panel.bottom - 69, panel.width - 149, 54),
    transportPanel,
    transportCards: Array.from({ length: 5 }, (_, index) =>
      rect(transportPanel.x + 13, transportPanel.y + 61 + index * (transportCardHeight + 6),
        panelWidth - 26, transportCardHeight)),
    transportStart: rect(width / 2 - 84, transportPanel.bottom - 101, 168, 44),
    transportClose: rect(width / 2 - 84, transportPanel.bottom - 52, 168, 44),
    vehicle0: rect(panel.x + 14, panel.y + 62, vehicleW, cardH),
    vehicle1: rect(panel.x + 24 + vehicleW, panel.y + 62, vehicleW, cardH),
    vehicle2: rect(panel.x + 14, panel.y + 72 + cardH, vehicleW, cardH),
    vehicle3: rect(panel.x + 24 + vehicleW, panel.y + 72 + cardH, vehicleW, cardH),
    logo: rect(14, top, inner * 0.54, headerHeight * 0.67),
    earnings: rect(
      width - inner * 0.35 - 11,
      top + 2,
      inner * 0.35,
      Math.max(39, headerHeight * 0.45),
    ),
    sound: rect(16, top + headerHeight - 38, 38, 38),
    restock: rect(stage.right - 96, stage.y, 90, 44),
    pause: rect(stage.x + 6, stage.y, 60, 44),
    lives: rect(width - 116, top + headerHeight - 34, 99, 31),
    rotate: rect(actionsX, actionsY, 94, 52),
    rotateSolo: rect((width - 94) / 2, actionsY, 94, 52),
    checkout: rect(actionsX + 104, actionsY, actionsWidth - 104, 52),
    checkoutSolo: rect(actionsX, actionsY, actionsWidth, 52),
    choices,
    choiceInfo: choices.map((choice) => {
      const w = Math.min(118, choice.width);
      return rect(choice.x + (choice.width - w) / 2, choice.bottom - 24, w, 24);
    }),
    choiceCanvasTop: 6,
    choiceCanvasHeight: choiceHeight - 32,
    shelf: rect(
      5,
      workbenchY + offerHeight + 14 - clamp(height * 0.08, 52, 72),
      width - 10,
      clamp(height * 0.08, 52, 72),
    ),
    turn: { x: width - 23, y: choiceY - 6 },
  };
}
