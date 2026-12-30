import test from 'node:test';
import assert from 'node:assert/strict';
import { rewardConfig } from '../labs/catboat/build.mjs';

const configured = { CATBOAT_REWARDED_AD_ID: ' adunit-test ' };

test('ordinary WeChat builds remain opt-in with a 10% default and a 0% off switch', () => {
  assert.deepEqual(rewardConfig({}), { adUnitId: '', percent: 0 });
  assert.equal(rewardConfig({ CATBOAT_REWARDED_PERCENT: '100' }).percent, 0);
  assert.deepEqual(rewardConfig(configured), { adUnitId: 'adunit-test', percent: 10 });
  assert.equal(rewardConfig({ ...configured, CATBOAT_REWARDED_PERCENT: '0' }).percent, 0);
});

test('the ad build requires an ad unit and a positive allocation before writing anything', () => {
  for (const id of [undefined, '', '   '])
    assert.throws(() => rewardConfig({ CATBOAT_REWARDED_AD_ID: id }, true), /CATBOAT_REWARDED_AD_ID/);
  for (const id of ['appid', 'adunit-', 'adunit-fake unit'])
    assert.throws(() => rewardConfig({ CATBOAT_REWARDED_AD_ID: id }, true), /格式错误/);
  for (const value of ['', '0', '-1', '1.1', '101', 'unknown'])
    assert.throws(() => rewardConfig({ ...configured, CATBOAT_REWARDED_PERCENT: value }, true), /CATBOAT_REWARDED_PERCENT/);
  assert.deepEqual(rewardConfig(configured, true), { adUnitId: 'adunit-test', percent: 100 });
  assert.equal(rewardConfig({ ...configured, CATBOAT_REWARDED_PERCENT: '1' }, true).percent, 1);
});
