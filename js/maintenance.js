/*
 * Maintenance plans. plan(scenario, config) returns the steps for that hardware,
 * so hot-swap is a result of the configuration and never assumed.
 * fx on a step names a change to gpu1: drain, off, on, ready.
 */
(function (root) {
  'use strict';
  function st(id, label, detail, fx) { return { id: id, label: label, detail: detail, fx: fx || null }; }
  var DRAIN = st('drain', 'Drain gpu1 at the load balancer', 'LB1 stops sending new requests to gpu1. Requests already running are allowed to finish.', 'drain');
  var WAIT = st('wait', 'Wait for active requests to reach zero', 'LB1 shows 0 active connections on gpu1. All robots now use gpu2.');
  var OFF = st('off', 'Shut down gpu1 and unplug every power cord', 'Shut the operating system down cleanly first. Standby power stays on until the cords are out.', 'off');
  var ON = 'Power on gpu1';
  var READY = st('ready', 'Return gpu1 to the pool', 'Health checks pass and LB1 shares requests between both servers again.', 'ready');

  var DEFAULTS = {
    ram: {},
    drive: { backplane: 'hot', raid: '1' },
    psu: { load: 1100, rating: 1400, units: 2, hotplug: 'yes' }
  };
  var INFO = {
    ram: {
      title: 'Replace faulty RAM',
      symptoms: ['The BMC event log shows corrected ECC errors, rising on DIMM slot A3', 'The kernel log reports memory errors on the same slot', 'The inference service restarts now and then'],
      prerequisites: ['gpu2 is healthy and can carry the full load', 'A replacement DIMM of the same type, size, rank and speed, from the server vendor\'s supported list', 'An anti-static wrist strap and the service manual for this model'],
      verify: ['The BIOS and the operating system both report the full memory size', 'A memory test finishes without errors', 'The corrected-error count stays at zero under load', 'LB1 shows gpu1 UP and both servers take requests']
    },
    drive: {
      title: 'Replace a drive in an array',
      symptoms: ['Amber LED on drive bay 1', 'The RAID controller reports the array as Degraded, or Failed for RAID 0', 'The SMART log shows a failed or failing drive'],
      prerequisites: ['A current backup. RAID is not a backup', 'A replacement of the same type, with equal or greater capacity', 'The slot number confirmed twice. Pulling the wrong drive can destroy the array'],
      verify: ['The array state is Optimal and the rebuild shows 100%', 'The new drive has no SMART errors', 'The hot spare, if there is one, is assigned again', 'The inference service still passes its health check']
    },
    psu: {
      title: 'Replace one failed power supply',
      symptoms: ['Amber LED on power supply 2', 'The BMC reports "power redundancy lost"', 'The server keeps running, if the other supplies can carry the load'],
      prerequisites: ['The same model and wattage as the supplies that stay in', 'The peak server load, read from the BMC', 'Confirmation that the fault is the supply, not its cord, PDU outlet or circuit'],
      verify: ['The new supply shows a green LED for input and output', 'The BMC reports full redundancy', 'Each supply is fed from a different PDU', 'The input power reading matches the load before the fault']
    }
  };

  function psuCheck(c) {
    var left = c.rating * (c.units - 1);
    return { capacity: left, load: c.load, fits: left >= c.load, margin: left - c.load };
  }

  function plan(id, c) {
    if (id === 'ram') return {
      hot: false, headline: 'Cold service: drain, then power down',
      reason: 'DIMMs in this server are not hot-swappable. The server has to be off and unplugged.',
      impact: 'Inference stays up on gpu2. There is no spare server until gpu1 returns.',
      steps: [st('peer', 'Confirm gpu2 is healthy', 'LB1 shows gpu2 UP. If it is not, stop here: draining gpu1 would take inference offline.'), DRAIN, WAIT, OFF,
        st('swap', 'Replace the DIMM in slot A3', 'Wear the wrist strap, open both latches, line up the notch and press evenly until the latches close.'),
        st('test', ON + ' and test the memory', 'The full memory size is back, the memory test passes and no new ECC errors appear.', 'on'), READY]
    };
    if (id === 'drive') {
      var redundant = c.raid !== '0', bay = c.backplane === 'hot', hot = redundant && bay;
      var risk = c.raid === '1' ? 'If the other drive in the mirror fails before the rebuild ends, the array is lost.' : 'RAID 5 survives one failed drive. A second failure before the rebuild ends loses the array.';
      var rebuild = redundant ? st('rebuild', 'Rebuild the array', 'The controller copies or recalculates the missing data onto the new drive. ' + risk) : st('restore', 'Recreate the array and restore the data', 'RAID 0 has nothing to rebuild from. Create the volume again, then restore the image and model files from backup.');
      var locate = st('locate', 'Find the failed drive', 'Turn on the locate LED for bay 1 and match the serial number with the controller log.');
      var swap = st('swap', bay ? 'Swap the drive in bay 1' : 'Open the chassis and swap the drive', bay ? 'Release the caddy, wait for the drive to spin down, then slide the replacement in until it locks.' : 'This bay is wired internally and the backplane does not support removal under power.');
      if (hot) return { hot: true, headline: 'Hot swap: the server keeps running', reason: 'The backplane supports hot-plug and RAID ' + c.raid + ' still has a full copy of the data.', impact: 'No outage. Expect slower disk access during the rebuild.', risk: risk, steps: [locate, swap, rebuild, st('verify', 'Confirm the array is Optimal', 'The controller shows Optimal and the SMART data is clean.')] };
      return {
        hot: false, headline: redundant ? 'Cold service: this bay is not hot-plug' : 'Data loss: RAID 0 has no redundancy',
        reason: redundant ? 'RAID ' + c.raid + ' protects the data, but the hardware does not allow you to pull a drive under power.' : 'One failed drive takes the whole RAID 0 volume with it. A hot-plug bay does not change that.',
        impact: redundant ? 'gpu1 is out of the pool for the swap. gpu2 carries the load.' : 'gpu1 is out of service until it has been restored from backup. gpu2 carries the load.',
        risk: redundant ? risk : '',
        steps: [locate, DRAIN, WAIT, OFF, swap, st('boot', ON, redundant ? 'The array starts Degraded and sees the new drive.' : 'Boot from recovery media, because the volume is gone.', 'on'), rebuild, READY]
      };
    }
    var k = psuCheck(c), hotplug = c.hotplug === 'yes', ok = k.fits && hotplug;
    var check = st('load', 'Compare the load with the remaining supplies', k.capacity + ' W left for a ' + k.load + ' W load. ' + (k.fits ? 'That leaves ' + k.margin + ' W spare.' : 'That is ' + (-k.margin) + ' W short.'));
    var change = st('swap', 'Replace power supply 2', 'Unplug its cord, press the latch, slide it out and seat the new one. Connect the cord and strap it down.');
    var green = st('verify', 'Confirm redundancy', 'Give the server a few seconds to detect the supply. Both LEDs are green and the BMC reports full redundancy.');
    if (ok) return { hot: true, headline: 'Hot swap: the server keeps running', reason: 'The supply is hot-plug and the remaining capacity covers the load.', impact: 'No outage. Until the swap is done, one more power fault would stop gpu1.', steps: [check, change, green] };
    return {
      hot: false, headline: k.fits ? 'Cold service: this supply is not hot-plug' : 'Do not hot swap: the remaining supply cannot carry the load',
      reason: k.fits ? 'There is enough capacity, but this supply cannot be changed under power.' : 'The server may throttle or shut down without warning. Move the load off it first.',
      impact: 'gpu1 leaves the pool in a controlled way. gpu2 carries the load.',
      steps: [check, DRAIN, WAIT, OFF, change, st('boot', ON + ' and confirm redundancy', 'Both LEDs are green and the BMC reports full redundancy.', 'on'), READY]
    };
  }
  var api = { DEFAULTS: DEFAULTS, INFO: INFO, plan: plan, psuCheck: psuCheck };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Maintenance = api;
})(typeof window !== 'undefined' ? window : this);
