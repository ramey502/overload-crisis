import { createLocalStationServices } from '../src/station-services.mjs';
import { createStation } from '../src/station.mjs';
import { createStationView } from '../src/station-view.mjs';
import { freshSeed } from '../src/challenge.mjs';

export function installStation(app, art) {
  const { career, records, haulingRecords, skillRecords, p3, sound, wx } = app;
  const nav = createStation({
    services: createLocalStationServices({
      career,
      records,
      haulingRecords,
      skillRecords,
      p3,
      transportEnabled: !!app.transportFactory,
      storage: {
        keys: () => wx.getStorageInfoSync().keys,
        read: (key) => wx.getStorageSync(key),
      },
    }),
    sound,
    start(config) {
      if (config.kind === 'transport') {
        app.openProductTransport(config);
        return;
      }
      app.freeRun = null;
      app.restart(
        freshSeed(app.game.seed),
        { vehicle: config.vehicle },
        config.order ?? (config.kind === 'skill' ? config.choice : null),
        config.kind === 'order' ? config.choice : null,
        config.token ?? null,
      );
    },
    retry: (transport) => (transport ? app.transport.restart() : app.restart()),
    exit: (transport) => {
      if (transport) app.transport.exit();
    },
    ride: () => app.transport,
    share: (title) => wx.shareAppMessage({ title }),
    shop() {
      app.panelPaintedAt = null;
      app.p3.panel.open('mon');
    },
    changed() {
      app.cancelDrag();
      app.pressed.clear();
      app.menuFinger = null;
      app.lastTime = 0;
      app.accumulator = 0;
      app.menuPaintedAt = null;
      app.transport?.cancel();
    },
  });
  app.station = nav;
  app.stationView = createStationView(nav, art, p3.mon);
  if (app.center.invitation) {
    app.center.page = null;
    nav.invitation(app.center.invitation);
  }
}
