/* Inspection logic: turns raw readings into "normal", "needs attention" or "ask a person". No DOM access. */
(function (root) {
  'use strict';
  var E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : root.Engine;
  var LIMITS = { confidence: 0.8, inletMin: 18, inletMax: 27, minRise: 8 };

  /* reading: {kind, value, expect, conf, conf2}. conf2 is the confidence of a second, closer look. */
  function judge(r) {
    var retried = r.conf < LIMITS.confidence, conf = retried ? r.conf2 : r.conf;
    if (retried && !(conf >= LIMITS.confidence)) return { result: 'person', retried: true, text: 'Not sure after two looks. Ask a person' };
    var bad = '';
    if (r.kind === 'light' && r.value !== 'green') bad = 'Light is ' + r.value;
    if (r.kind === 'label' && r.value !== r.expect) bad = 'Inventory says ' + r.expect;
    if (r.kind === 'inlet' && (r.value < LIMITS.inletMin || r.value > LIMITS.inletMax)) bad = 'Outside ' + LIMITS.inletMin + ' to ' + LIMITS.inletMax + ' °C';
    if (r.kind === 'rise' && r.value < LIMITS.minRise) bad = 'Powered, but not working hard';
    return { result: bad ? 'attention' : 'normal', retried: retried, text: bad || 'Normal' };
  }
  function read(stop, what, kind, value, extra) { var r = { stop: stop, what: what, kind: kind, value: value, conf: 0.96 }; for (var k in extra) r[k] = extra[k]; return r; }

  var STOPS = ['Network rack', 'Services rack', 'gpu1', 'gpu2'];
  function readings(state, change) {
    var v = E.racks(state), out = [
      read(0, 'R1 uplink light', 'light', v.uplinkLed), read(0, 'R1 module label', 'label', v.module, { expect: '10GBASE-LR', conf: 0.93 }), read(0, 'Air in', 'inlet', 21),
      read(1, 'SW2, LB1 and svc1 lights', 'light', 'green'), read(1, 'Air in', 'inlet', 21)];
    ['gpu1', 'gpu2'].forEach(function (id, i) {
      var g = v[id];
      out.push(read(2 + i, 'Status light', 'light', g.led), read(2 + i, 'Drive lights', 'light', g.led), read(2 + i, 'Power supply lights', 'light', g.led), read(2 + i, 'Air in', 'inlet', g.inlet), read(2 + i, 'Air warmed by', 'rise', g.exhaust - g.inlet));
    });
    if (change) out.forEach(change);
    return out;
  }
  function when(stop, what, set) { return function (r) { if (r.stop === stop && r.what === what) for (var k in set) r[k] = set[k]; }; }

  var PATROLS = {
    normal: { name: 'All normal', q: 'Every reading is normal, but the warehouse robots still get no detections. What does this patrol tell you?', a: [
      ['The data centre is fine, so the fault is in the warehouse', 0, 'The robot cannot see settings. A wrong DNS record or firewall rule in this room looks exactly like this.'],
      ['Lights, labels and temperatures are fine. Settings are still untested', 1, 'Right. Physical evidence rules out physical causes only. Check DNS, VLANs and firewall rules next.'],
      ['The inspection robot must be broken', 0, 'Nothing suggests that. The readings are clear, and they answer a different question.']] },
    idle: { name: 'Green light, cool server', change: when(2, 'Air warmed by', { value: 3 }), q: 'gpu1 has a green light, but it warms the air by only 3 °C. gpu2 warms it by 15 °C. What do you do first?', a: [
      ['Ignore it. The light is green', 0, 'The light shows that the hardware has power. It does not show that the model runs.'],
      ['Send a real test image straight to gpu1', 1, 'Right. The light and the heat disagree, so test the work itself. This is how the robot can catch a fault that the health check misses.'],
      ['Replace the GPU', 0, 'Too early. The load balancer may have drained this server, or the software may have stopped.']] },
    drive: { name: 'Amber drive light', change: when(2, 'Drive lights', { value: 'amber' }), q: 'A drive light on gpu1 is amber. What do you do first?', a: [
      ['Pull out the drive with the amber light', 0, 'Not yet. You do not know whether the array is redundant or whether the bay is hot-plug.'],
      ['Match the slot with the RAID controller log, then check the array and the bay type', 1, 'Right. Confirm the slot, the array state and hot-plug support, and check the backup before you touch the drive.'],
      ['Restart gpu1 to clear the light', 0, 'A restart puts more stress on a degraded array and fixes nothing.']], open: 'rack' },
    psu: { name: 'Amber power supply', change: when(3, 'Power supply lights', { value: 'amber' }), q: 'One power supply light on gpu2 is amber. What do you do first?', a: [
      ['Compare the peak load with what the other supply can deliver', 1, 'Right. If the other supply can carry the load and the unit is hot-plug, the server can stay on. If not, drain it first.'],
      ['Swap the supply straight away, because servers have two', 0, 'Two supplies are redundant only when one can carry the whole load.'],
      ['Leave it, because the server still runs', 0, 'The server has lost its safety margin. One more power fault could stop it.']], open: 'rack' },
    hot: { name: 'Hot air at one rack', change: when(3, 'Air in', { value: 31 }), q: 'The air going into gpu2 is 31 °C. At every other rack it is 21 or 22 °C. What do you do first?', a: [
      ['Make the whole room colder', 0, 'Only one rack is warm. Cooling the whole room costs energy and hides the cause.'],
      ['Look near gpu2 for a missing blanking panel or blocked airflow', 1, 'Right. One warm rack points to a local problem, often hot air that flows back to the front of the rack.'],
      ['Restart gpu2', 0, 'The heat comes from the air going in. A restart does not change that.']] },
    label: { name: 'Unreadable label', change: when(0, 'R1 module label', { value: '10GBASE-?R', conf: 0.55, conf2: 0.61 }), q: 'The robot could not read the module label on R1, even from closer. What do you do first?', a: [
      ['Take the most likely reading', 0, 'LR and SR differ by one letter, and they do not work together. A guess here can cause an outage.'],
      ['Read the module type from the console on R1, or send a person', 1, 'Right. The robot was not sure and said so. Use a second source before you act.'],
      ['Replace the module with a new one', 0, 'The link is up. A swap would take every warehouse robot offline to fix a dirty label.']], open: 'cabling' }
  };
  function patrol(id, state) { return readings(id === 'live' ? state : E.healthy(), id === 'live' ? null : PATROLS[id].change); }
  var api = { LIMITS: LIMITS, STOPS: STOPS, PATROLS: PATROLS, judge: judge, patrol: patrol };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Patrol = api;
})(typeof window !== 'undefined' ? window : this);
