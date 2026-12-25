/* Link compatibility rules. Reach figures come from the data sheets listed in docs/technical-notes.md. */
(function (root) {
  'use strict';
  var MEDIA = {
    cat5e: { name: 'Cat5e copper', kind: 'copper' },
    cat6: { name: 'Cat6 copper', kind: 'copper' },
    cat6a: { name: 'Cat6A copper', kind: 'copper' },
    dac: { name: 'Passive SFP+ direct-attach copper', kind: 'dac' },
    om3: { name: 'OM3 multimode fibre', kind: 'fibre', mode: 'multimode' },
    om4: { name: 'OM4 multimode fibre', kind: 'fibre', mode: 'multimode' },
    os2: { name: 'OS2 single-mode fibre', kind: 'fibre', mode: 'single-mode' }
  };
  var CONNECTORS = { rj45: 'RJ45', lc: 'LC duplex', mpo: 'MPO-12', fixed: 'Fixed SFP+ ends (part of the cable)' };
  var OPTICS = {
    none: { name: 'None needed' },
    sx: { name: 'SFP 1000BASE-SX', form: 'SFP', speed: 1, nm: 850, mode: 'multimode', reach: { om3: 1000, om4: 1000 } },
    lx: { name: 'SFP 1000BASE-LX', form: 'SFP', speed: 1, nm: 1310, mode: 'single-mode', reach: { os2: 10000 } },
    sr: { name: 'SFP+ 10GBASE-SR', form: 'SFP+', speed: 10, nm: 850, mode: 'multimode', reach: { om3: 300, om4: 400 } },
    lr: { name: 'SFP+ 10GBASE-LR', form: 'SFP+', speed: 10, nm: 1310, mode: 'single-mode', reach: { os2: 10000 } },
    t: { name: 'SFP+ 10GBASE-T (RJ45)', form: 'SFP+', speed: 10, copper: true }
  };
  var POWER = { none: { name: 'No PoE', w: 0 }, af: { name: 'PoE 802.3af, 13 W', w: 13 }, at: { name: 'PoE+ 802.3at, 25.5 W', w: 25.5 } };

  var LINKS = {
    rack: {
      title: 'GPU server to rack switch', metres: 2, speed: 10, ports: 'SFP+ cages at both ends', a: 'gpu1 NIC', b: 'SW2',
      best: { medium: 'dac', connector: 'fixed', opticA: 'none', opticB: 'none' },
      why: 'At 2 m, a passive DAC gives 10 Gb/s with no separate transceivers to buy, clean or mismatch.'
    },
    ap: {
      title: 'Switch to access point', metres: 70, speed: 5, ports: 'RJ45 multigigabit ports at both ends', a: 'SW1', b: 'AP1', needsW: 23,
      best: { medium: 'cat6a', connector: 'rj45', opticA: 'none', opticB: 'none', power: 'at' },
      why: 'Copper carries data and power on one cable. Cat6A supports 5 Gb/s now and 10GBASE-T to 100 m later.'
    },
    rooms: {
      title: 'Warehouse room to data centre room', metres: 300, speed: 10, ports: 'SFP+ cages at both ends', a: 'SW1', b: 'R1',
      best: { medium: 'os2', connector: 'lc', opticA: 'lr', opticB: 'lr' },
      why: 'OS2 with 10GBASE-LR is rated to 10 km, so 300 m plus patch panels leaves plenty of margin. The fibre can stay when the optics get faster.'
    }
  };

  function checkLink(id, sel) {
    var L = LINKS[id], m = MEDIA[sel.medium], a = OPTICS[sel.opticA], b = OPTICS[sel.opticB], f = [];
    function bad(t) { f.push({ level: 'fail', text: t }); }
    function warn(t) { f.push({ level: 'warn', text: t }); }
    function good(t) { f.push({ level: 'pass', text: t }); }

    if (id === 'ap') {
      if (m.kind !== 'copper') bad(m.kind === 'fibre' ? 'Fibre cannot carry PoE, and the access point has an RJ45 port.' : 'A DAC does not fit RJ45 ports, does not carry PoE, and passive ones stop at about 5 m.');
      else {
        if (sel.connector !== 'rj45') bad('Twisted-pair copper ends in RJ45 here. ' + CONNECTORS[sel.connector] + ' does not fit.');
        else good('RJ45 matches the ports at both ends.');
        if (sel.medium === 'cat5e') warn('5GBASE-T can run on Cat5e, but in a noisy cable bundle the safe length can drop to 55 m. Test the run or use Cat6A.');
        else good(m.name + ' supports 5 Gb/s at 70 m.' + (sel.medium === 'cat6' ? ' A later move to 10GBASE-T would not fit: Cat6 is limited to about 55 m, or less.' : ''));
      }
      if (sel.opticA !== 'none' || sel.opticB !== 'none') bad('These are fixed RJ45 ports. There is no cage for a transceiver.');
      var p = POWER[sel.power || 'none'];
      if (p.w < L.needsW) bad('The access point needs ' + L.needsW + ' W. ' + (p.w ? p.name + ' is not enough.' : 'It has no power source.'));
      else if (m.kind === 'copper') good(p.name + ' at the device covers the ' + L.needsW + ' W the access point needs. Check the switch PoE budget too.');
    } else if (m.kind === 'dac') {
      if (sel.connector !== 'fixed') bad('A DAC has its SFP+ ends built in. Choose the fixed ends.');
      if (sel.opticA !== 'none' || sel.opticB !== 'none') bad('The DAC plugs straight into the cages. It replaces the transceivers.');
      if (L.metres > 5) bad('Passive SFP+ DACs come in lengths up to about 5 m. This run is ' + L.metres + ' m.');
      else good('2 m is within passive DAC range.');
      if (f.every(function (x) { return x.level === 'pass'; })) good('Both cages are SFP+ and the cable runs at 10 Gb/s. Check that the switch and the NIC vendor both accept this cable.');
    } else if (m.kind === 'copper') {
      if (L.metres > 100) bad('Twisted-pair Ethernet stops at 100 m. This run is ' + L.metres + ' m.');
      if (sel.connector !== 'rj45') bad('Twisted-pair copper needs RJ45.');
      if (!a.copper || !b.copper) bad('An SFP+ cage has no RJ45 socket. Each end needs a 10GBASE-T SFP+ module.');
      if (sel.medium === 'cat5e') bad('Cat5e is not specified for 10GBASE-T.');
      if (!f.length) warn('This runs at 10 Gb/s, but 10GBASE-T modules use more power than a DAC, and not every switch accepts them.');
    } else {
      if (sel.connector === 'mpo') bad('These are duplex optics with LC ports: one fibre each way. MPO is for parallel optics with several lanes.');
      else if (sel.connector !== 'lc') bad('These optics take LC duplex, not ' + CONNECTORS[sel.connector] + '.');
      else good('LC duplex matches duplex SFP and SFP+ optics.');
      [['A', a, L.a], ['B', b, L.b]].forEach(function (e) {
        var o = e[1];
        if (o === OPTICS.none) return bad(e[2] + ' has no transceiver. Bare fibre cannot plug into an SFP+ cage.');
        if (o.copper) return bad(e[2] + ' has an RJ45 module, which cannot take fibre.');
        if (o.mode !== m.mode) return bad(e[2] + ': ' + o.name + ' is made for ' + o.mode + ' fibre, and this is ' + m.mode + '.');
        if (o.reach[sel.medium] < L.metres) bad(e[2] + ': ' + o.name + ' reaches ' + o.reach[sel.medium] + ' m on this fibre.');
        else if (o.reach[sel.medium] === L.metres) warn(e[2] + ': ' + o.name + ' is rated to exactly ' + L.metres + ' m on ' + sel.medium.toUpperCase() + '. Patch panels and slack leave no margin.');
        else good(e[2] + ': ' + o.name + ' is rated to ' + (o.reach[sel.medium] >= 1000 ? o.reach[sel.medium] / 1000 + ' km' : o.reach[sel.medium] + ' m') + ' on ' + sel.medium.toUpperCase() + '.');
      });
      if (a.nm && b.nm) {
        if (a.nm !== b.nm) bad('The ends do not match: ' + a.nm + ' nm at one end and ' + b.nm + ' nm at the other.');
        else if (a.speed !== b.speed) bad('The ends do not match: ' + a.speed + ' Gb/s at one end and ' + b.speed + ' Gb/s at the other.');
        else {
          good('Both ends use ' + a.nm + ' nm at ' + a.speed + ' Gb/s.');
          if (a.speed < L.speed) bad('This is a 1 Gb/s SFP pair. The target is ' + L.speed + ' Gb/s, and the SFP+ ports must also support 1 Gb/s modules.');
          else if (id === 'rack' && !f.some(function (x) { return x.level === 'fail'; })) warn('This works. A DAC does the same job at 2 m with fewer parts.');
        }
      }
    }
    var status = f.some(function (x) { return x.level === 'fail'; }) ? 'fail' : f.some(function (x) { return x.level === 'warn'; }) ? 'warn' : 'pass';
    return { status: status, findings: f };
  }
  var api = { MEDIA: MEDIA, CONNECTORS: CONNECTORS, OPTICS: OPTICS, POWER: POWER, LINKS: LINKS, checkLink: checkLink };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Cabling = api;
})(typeof window !== 'undefined' ? window : this);
