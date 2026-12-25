/* Run with: node --test   (Node 18 or later, no packages needed) */
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine.js');
const S = require('../js/subnet.js');
const C = require('../js/cabling.js');
const M = require('../js/maintenance.js');
const run = (tool, s) => E.TOOLS[tool].run(s);

test('healthy request reaches a GPU server and the response returns to the robot', () => {
  const s = E.healthy();
  assert.equal(E.infer(s).http, 200);
  const t = E.traceSteps(s);
  assert.ok(t.every(x => !x.fail));
  assert.deepEqual([...new Set(t.map(x => x.phase))], ['dhcp', 'dns', 'request', 'response']);
  assert.equal(t.at(-1).at, 'robot');
});
test('load balancer alternates between healthy servers', () => {
  const s = E.healthy(); const seen = [];
  for (let i = 0; i < 4; i++) { const r = E.infer(s); seen.push(r.server); E.advance(s, r); }
  assert.deepEqual(seen, ['gpu1', 'gpu2', 'gpu1', 'gpu2']);
});
test('DNS fault: gateway and VIP work, inference by name fails, correct record fixes it', () => {
  const s = E.withFault('dns');
  assert.ok(run('ping', s).ok); assert.ok(run('vip', s).ok); assert.ok(run('links', s).ok);
  assert.match(run('dns', s).text, /10\.40\.0\.80/);
  assert.equal(E.infer(s).ok, false); assert.equal(E.infer(s).at, 'r1');
  s.dnsRecord = '10.40.0.70';
  assert.ok(E.infer(s).ok);
});
test('wrong replacement DNS records still fail, each at the right device', () => {
  const s = E.withFault('dns');
  for (const [ip, at] of [['10.40.0.71', 'fw1'], ['10.40.0.200', 'r1'], ['10.40.0.30', 'sw1'], ['10.40.0.65', 'r1'], ['10.40.0.98', 'r1']]) {
    s.dnsRecord = ip; const r = E.infer(s);
    assert.equal(r.ok, false, ip); assert.equal(r.at, at, ip);
    assert.ok(E.traceSteps(s).at(-1).fail, ip); assert.equal(E.traceSteps(s).at(-1).at, at, ip);
  }
});
test('wrong VLAN: link up, self-assigned address, no gateway', () => {
  const s = E.withFault('vlan');
  assert.match(run('ipconfig', s).text, /169\.254\./);
  assert.equal(run('ping', s).ok, false); assert.match(run('links', s).text, /Gi1\/0\/12\s+connected\s+30/);
  assert.equal(E.infer(s).ok, false);
});
test('one unhealthy GPU server leaves inference available on the other', () => {
  const s = E.withFault('gpu');
  for (let i = 0; i < 3; i++) { const r = E.infer(s); assert.equal(r.server, 'gpu2'); E.advance(s, r); }
  assert.match(run('backends', s).text, /gpu1.*DOWN/);
});
test('both GPU servers unhealthy returns 503 from the load balancer', () => {
  const r = E.infer(E.withFault('pool')); assert.equal(r.http, 503); assert.equal(r.at, 'lb1');
});
test('optic mismatch: robot keeps its lease but the uplink and gateway are down', () => {
  const s = E.withFault('optic');
  assert.ok(run('ipconfig', s).ok); assert.equal(run('ping', s).ok, false); assert.equal(run('links', s).ok, false);
});
test('subnet plan: sizes, ranges and no overlap', () => {
  assert.deepEqual([50, 20, 10].map(S.smallestPrefix), [26, 27, 28]);
  const p = S.PLAN;
  assert.deepEqual([p.robots.mask, p.robots.first, p.robots.last, p.robots.broadcast], ['255.255.255.192', '10.40.0.1', '10.40.0.62', '10.40.0.63']);
  assert.deepEqual([p.servers.mask, p.servers.first, p.servers.last, p.servers.broadcast], ['255.255.255.224', '10.40.0.65', '10.40.0.94', '10.40.0.95']);
  assert.deepEqual([p.mgmt.mask, p.mgmt.first, p.mgmt.last, p.mgmt.broadcast], ['255.255.255.240', '10.40.0.97', '10.40.0.110', '10.40.0.111']);
});
test('exercise accepts another valid plan and rejects bad ones', () => {
  const e = (a, b, c) => ({ robots: { network: a[0], prefix: a[1], gateway: a[2] }, servers: { network: b[0], prefix: b[1], gateway: b[2] }, mgmt: { network: c[0], prefix: c[1], gateway: c[2] } });
  assert.ok(S.checkPlan(e(['10.40.0.128', 26, '10.40.0.129'], ['10.40.0.0', 27, '10.40.0.30'], ['10.40.0.48', 28, '10.40.0.49'])).ok);
  const bad = S.checkPlan(e(['10.40.0.0', 27, '10.40.0.1'], ['10.40.0.16', 27, '10.40.0.17'], ['10.40.0.0', 28, '10.40.0.15']));
  assert.match(bad.rows.robots.errors.join(), /needs 51/);
  assert.match(bad.rows.servers.errors.join(), /boundary/);
  assert.match(bad.rows.mgmt.errors.join(), /Overlaps/);
  assert.match(bad.rows.mgmt.errors.join(), /broadcast/);
});
test('recommended cables pass, common mistakes fail', () => {
  for (const id in C.LINKS) assert.equal(C.checkLink(id, C.LINKS[id].best).status, 'pass', id);
  const c = (id, o) => C.checkLink(id, { ...C.LINKS[id].best, ...o }).status;
  assert.equal(c('rooms', { opticB: 'sr' }), 'fail');
  assert.equal(c('rooms', { connector: 'mpo' }), 'fail');
  assert.equal(c('rooms', { opticA: 'lx', opticB: 'lx' }), 'fail');
  assert.equal(c('rooms', { medium: 'om3', opticA: 'sr', opticB: 'sr' }), 'warn');
  assert.equal(c('rooms', { medium: 'om4', opticA: 'sr', opticB: 'sr' }), 'pass');
  assert.equal(c('rooms', { medium: 'dac', connector: 'fixed', opticA: 'none', opticB: 'none' }), 'fail');
  assert.equal(c('ap', { power: 'af' }), 'fail');
  assert.equal(c('ap', { medium: 'cat5e' }), 'warn');
  assert.equal(c('ap', { medium: 'os2', connector: 'lc' }), 'fail');
});
test('hot swap depends on the hardware configuration', () => {
  assert.equal(M.plan('ram', {}).hot, false);
  assert.ok(M.plan('drive', { backplane: 'hot', raid: '5' }).hot);
  assert.equal(M.plan('drive', { backplane: 'cold', raid: '1' }).hot, false);
  assert.equal(M.plan('drive', { backplane: 'hot', raid: '0' }).hot, false);
  assert.ok(!M.plan('drive', { backplane: 'hot', raid: '0' }).steps.some(s => s.id === 'rebuild'));
  assert.ok(M.plan('psu', { load: 1400, rating: 1400, units: 2, hotplug: 'yes' }).hot);
  assert.equal(M.plan('psu', { load: 1500, rating: 1400, units: 2, hotplug: 'yes' }).hot, false);
  assert.ok(M.plan('psu', { load: 1500, rating: 1400, units: 3, hotplug: 'yes' }).hot);
  const order = M.plan('ram', {}).steps.map(s => s.id);
  assert.ok(order.indexOf('drain') < order.indexOf('off') && order.indexOf('off') < order.indexOf('swap'));
});

const K = require('../js/cases.js');
test('harder cases show their classic misleading symptom', () => {
  const f = E.withFault('fw'); assert.ok(run('ping', f).ok); assert.ok(run('size', f).ok); assert.match(run('vip', f).text, /timed out/); assert.equal(E.infer(f).at, 'fw1');
  const m = E.withFault('mtu'); assert.ok(run('vip', m).ok); assert.equal(run('size', m).ok, false); assert.equal(E.infer(m).ok, false);
  const g = E.withFault('gray'); assert.ok(run('backends', g).ok); assert.match(run('repeat', g).text, /3 of 6/); assert.equal(run('direct', g).ok, false);
  const p = E.withFault('pool50'); assert.match(run('ipconfig', p).text, /169\.254/); assert.match(run('links', p).text, /Gi1\/0\/12\s+connected\s+10/); assert.match(run('dhcp', p).text, /no free leases/);
  const c = E.withFault('cert'); assert.match(run('vip', c).text, /expired/); assert.ok(run('direct', c).ok);
});
test('every fault breaks something, and the trace stops where the request does', () => {
  for (const id of Object.keys(E.FAULTS)) {
    const s = E.withFault(id), r = E.infer(s), t = E.traceSteps(s).at(-1);
    if (id === 'gpu') { assert.ok(r.ok); assert.equal(run('backends', s).ok, false); continue; }
    assert.equal(r.ok, false, id); assert.ok(t.fail, id);
    if (r.stage === 'service') assert.equal(t.at, r.at, id);
  }
});
test('the checks can separate every pair of causes, and hints lead to the right one', () => {
  for (const id of K.ORDER) {
    const path = K.route(id); assert.ok(path.length <= 4, id + ' ' + path);
    assert.deepEqual(K.fits(path.map(tool => ({ tool, text: K.output(tool, id) }))), [id]);
  }
  assert.equal(K.ORDER.length, Object.keys(E.FAULTS).length);
});

const P = require('../js/patrol.js');
test('inspection robot: limits, retry and handover to a person', () => {
  const j = r => P.judge({ conf: 0.95, ...r }).result;
  assert.equal(j({ kind: 'inlet', value: 18 }), 'normal'); assert.equal(j({ kind: 'inlet', value: 27 }), 'normal'); assert.equal(j({ kind: 'inlet', value: 28 }), 'attention');
  assert.equal(j({ kind: 'rise', value: 7 }), 'attention'); assert.equal(j({ kind: 'label', value: 'A', expect: 'B' }), 'attention');
  assert.equal(P.judge({ kind: 'light', value: 'green', conf: 0.6, conf2: 0.9 }).result, 'normal');
  assert.equal(P.judge({ kind: 'light', value: 'green', conf: 0.6, conf2: 0.7 }).result, 'person');
});
test('each patrol exercise has one right answer and the flags it describes', () => {
  for (const [id, p] of Object.entries(P.PATROLS)) {
    assert.equal(p.a.filter(a => a[1]).length, 1, id);
    assert.equal(P.patrol(id).filter(r => P.judge(r).result !== 'normal').length, id === 'normal' ? 0 : 1, id);
  }
});
test('inspection robot sees physical faults and only the effects of the others', () => {
  const flags = id => P.patrol('live', E.withFault(id)).filter(r => P.judge(r).result !== 'normal').map(r => P.STOPS[r.stop] + ':' + r.what);
  assert.ok(flags('optic').includes('Network rack:R1 uplink light') && flags('optic').includes('Network rack:R1 module label'));
  assert.deepEqual(flags('gray'), ['gpu1:Air warmed by']);
  assert.equal(run('inspect', E.withFault('dns')).text, run('inspect', E.withFault('fw')).text);
  assert.deepEqual(P.patrol('live', E.healthy()).filter(r => P.judge(r).result !== 'normal'), []);
});
