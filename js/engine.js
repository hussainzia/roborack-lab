/*
 * The network model. Every symptom in the lab is worked out from the state object below.
 * A fault is just a changed setting, so fixing that setting by any route restores service.
 * No DOM access, so the same file runs in the browser and in tests/engine.test.js.
 */
(function (root) {
  'use strict';
  var Subnet = (typeof module !== 'undefined' && module.exports) ? require('./subnet.js') : root.Subnet;

  var NAME = 'inference.roborack.internal';
  var IP = {
    robot: '10.40.0.23', robotGw: '10.40.0.1', ap: '10.40.0.2',
    serverGw: '10.40.0.65', svc: '10.40.0.66', lb: '10.40.0.69', vip: '10.40.0.70',
    gpu1: '10.40.0.71', gpu2: '10.40.0.72', oldVip: '10.40.0.80', apipa: '169.254.87.23'
  };

  function healthy() {
    return {
      dnsRecord: IP.vip,
      apPortVlan: 10,
      opticSW1: 'LR',
      opticR1: 'LR',
      gpu: {
        gpu1: { service: 'ok', lb: 'ready', power: 'on' },
        gpu2: { service: 'ok', lb: 'ready', power: 'on' }
      },
      leases: 44,            /* of 50 in the robot pool */
      strayLeases: 0,        /* leases held by devices that are not robots */
      httpsRule: 'allow',    /* FW1: robots to the VIP on TCP 443 */
      linkMtu: 1500,         /* R1 port towards FW1 */
      certValid: true,       /* certificate on the VIP */
      next: 'gpu1'
    };
  }

  var FAULTS = {
    dns: {
      name: 'Incorrect DNS record',
      ticket: 'Robots report no detections. Wi-Fi is connected and the robots still drive.',
      apply: function (s) { s.dnsRecord = IP.oldVip; },
      evidence: 'The gateway answers and the lookup succeeds, but the A record says ' + IP.oldVip + '. The load balancer VIP is ' + IP.vip + '. Calling the VIP directly works, so the network path and the service are both fine.',
      fix: 'Set the A record for ' + NAME + ' to ' + IP.vip + ', then clear the cached answer or wait for the TTL to run out.'
    },
    vlan: {
      name: 'Wrong access VLAN',
      ticket: 'A robot lost detections after someone tidied up the switch ports. It still shows a Wi-Fi association.',
      apply: function (s) { s.apPortVlan = 30; },
      evidence: 'The switch link is up, but the robot holds a 169.254.x.x address with no gateway. SW1 shows port Gi1/0/12 in VLAN 30. There is no DHCP scope or relay for robots there.',
      fix: 'Put SW1 port Gi1/0/12 back in access VLAN 10 and let the robot request a new lease.'
    },
    gpu: {
      name: 'One unhealthy GPU server',
      ticket: 'Monitoring says a backend is down. Robots still get detections, a little slower than usual.',
      apply: function (s) { s.gpu.gpu1.service = 'failed'; s.next = 'gpu2'; },
      evidence: 'IP configuration, gateway, DNS and links are all normal. The load balancer marks gpu1 DOWN after failed health checks and sends every request to gpu2. Service is up, but there is no spare server.',
      fix: 'Restart the inference service on gpu1 and wait for its health checks to pass.'
    },
    pool: {
      name: 'Both GPU servers unhealthy',
      ticket: 'All robots lost detections at once. The service answers straight away, with an error.',
      apply: function (s) { s.gpu.gpu1.service = 'failed'; s.gpu.gpu2.service = 'failed'; },
      evidence: 'The robot reaches the VIP and gets HTTP 503. That proves DNS, routing, the firewall and the load balancer all work. Both backends show DOWN.',
      fix: 'Restart the inference service on at least one GPU server.'
    },
    optic: {
      name: 'Incompatible optical link',
      ticket: 'Every robot in the warehouse lost detections after an optic was swapped in the data centre room.',
      apply: function (s) { s.opticR1 = 'SR'; },
      evidence: 'The robot keeps its lease but cannot reach its gateway. The uplink is down at both ends. SW1 has a 10GBASE-LR module (1310 nm, single-mode) and R1 has a 10GBASE-SR module (850 nm, multimode).',
      fix: 'Fit a 10GBASE-LR module in R1 so both ends match each other and the OS2 fibre.'
    },
    pool50: {
      name: 'DHCP pool is full',
      ticket: 'Robot 07 came back from charging with no detections. Robots that stayed online are fine. The team started using new tablets this morning.',
      apply: function (s) { s.leases = 50; s.strayLeases = 6; },
      evidence: 'The robot has a 169.254.x.x address, just as it would in the wrong VLAN. But the switch port is in VLAN 10, and the DHCP server logged the request and answered "no free leases". Six tablets hold leases meant for robots.',
      fix: 'Release the six tablet leases, then move the tablets to their own network.'
    },
    fw: {
      name: 'Firewall blocks HTTPS',
      ticket: 'All robots lost detections after last night\'s firewall change. The network team can ping the VIP and says the network is fine.',
      apply: function (s) { s.httpsRule = 'deny'; },
      evidence: 'Ping and DNS work, but a connection to TCP 443 times out. FW1 counts denied packets on exactly that flow. Ping proves that a path exists. It says nothing about a TCP port.',
      fix: 'Restore the rule that allows the robot subnet to open TCP 443 to the VIP.'
    },
    mtu: {
      name: 'MTU too small on one link',
      ticket: 'Requests hang and time out since the router was replaced. The health page opens instantly from the same robot.',
      apply: function (s) { s.linkMtu = 1400; },
      evidence: 'Small packets pass and full-size packets vanish. The R1 port has an MTU of 1400 and R1 is set not to send ICMP errors, so the robot never learns that its packets are too big. A health check fits in a small packet. A camera image does not.',
      fix: 'Set the MTU on the R1 port back to 1500, and allow the ICMP "fragmentation needed" message.'
    },
    cert: {
      name: 'Expired TLS certificate',
      ticket: 'Every robot lost detections at 00:00. Nobody changed anything.',
      apply: function (s) { s.certValid = false; },
      evidence: 'The robot reaches the load balancer and then refuses to continue, because the certificate expired at midnight. The network and both GPU servers are healthy.',
      fix: 'Renew the certificate and install it on LB1.'
    },
    gray: {
      name: 'GPU fails but the health check passes',
      ticket: 'Detections come and go. The load balancer dashboard is all green.',
      apply: function (s) { s.gpu.gpu1.service = 'gpuerror'; },
      evidence: 'Every second request fails with HTTP 500. gpu1 answers its health page, so LB1 keeps sending it work, but its GPU has run out of memory. The health check only proves that the web service is alive.',
      fix: 'Restart the inference service on gpu1. Then make the health check run a small test inference.'
    }
  };

  function withFault(id) { var s = healthy(); if (FAULTS[id]) FAULTS[id].apply(s); return s; }

  function uplinkUp(s) { return s.opticSW1 === 'LR' && s.opticR1 === 'LR'; } /* installed fibre is OS2 */

  function backend(s, id) {
    var g = s.gpu[id];
    if (g.power !== 'on') return { eligible: false, status: 'DOWN', why: 'no response, server is powered off' };
    if (g.service === 'failed') return { eligible: false, status: 'DOWN', why: 'GET /healthz returned 500, 3 of 3 checks failed' };
    if (g.lb === 'drain') return { eligible: false, status: 'DRAIN', why: 'healthy, but not taking new requests' };
    return { eligible: true, status: 'UP', why: 'GET /healthz returned 200' };
  }
  function pool(s) { return ['gpu1', 'gpu2'].filter(function (id) { return backend(s, id).eligible; }); }

  function hasLease(s) { return s.apPortVlan === 10 && s.leases < 50; }
  function robotIp(s) {
    if (!hasLease(s)) return { ip: IP.apipa, prefix: 16, gateway: null, dns: null, lease: false };
    return { ip: IP.robot, prefix: 26, gateway: IP.robotGw, dns: IP.svc, lease: true };
  }
  function gatewayReachable(s) { return hasLease(s) && uplinkUp(s); }

  /* What happens to an HTTPS request from the robot to a given address.
     A camera image needs full-size packets and the GPU. A health check needs neither. */
  function connect(s, ip, image) {
    if (!hasLease(s)) return { ok: false, at: 'sw1', error: 'Network is unreachable', why: 'The robot has a link-local address and no default gateway, so it has no route to the server subnet.' };
    if (!uplinkUp(s)) return { ok: false, at: 'sw1', error: 'No route to host', why: 'The robot asks for the gateway MAC address with ARP. The uplink is down, so nobody answers.' };
    if (ip === IP.vip) {
      if (s.httpsRule !== 'allow') return { ok: false, at: 'fw1', error: 'Connection timed out', why: 'A rule on FW1 denies TCP 443 from the robot subnet to the VIP. The firewall drops the packet and sends nothing back.' };
      if (!s.certValid) return { ok: false, at: 'lb1', cert: true, error: 'SSL certificate problem: certificate has expired', why: 'LB1 answers and presents its certificate. The certificate has expired, so the robot ends the connection before it sends the image.' };
      if (image && s.linkMtu < 1500) return { ok: false, at: 'r1', error: 'Operation timed out with 0 bytes received', why: 'The connection opens, because those packets are small. The image needs 1500-byte packets, and the next link takes only ' + s.linkMtu + '. R1 drops them without sending an ICMP error.' };
      var up = pool(s);
      if (!up.length) return { ok: false, at: 'lb1', http: 503, error: 'HTTP 503 Service Unavailable', why: 'The connection reached the load balancer, but it has no healthy server to send the request to.' };
      var server = up.indexOf(s.next) >= 0 ? s.next : up[0];
      if (image && s.gpu[server].service === 'gpuerror') return { ok: false, at: server, http: 500, server: server, error: 'HTTP 500 Internal Server Error', why: server + ' accepts the request, but its GPU is out of memory and the model cannot run.' };
      return { ok: true, http: 200, server: server, latency: up.length === 2 ? 48 : 71 };
    }
    if (Subnet.contains(Subnet.PLAN.robots, ip)) return { ok: false, at: 'sw1', error: 'No route to host', why: ip + ' is inside the robot subnet, so the robot looks for it locally with ARP. No device there answers.' };
    if (ip === IP.serverGw) return { ok: false, at: 'r1', error: 'Connection refused', why: ip + ' is the router. It runs no HTTPS service.' };
    if ([IP.svc, IP.lb, IP.gpu1, IP.gpu2].indexOf(ip) >= 0) return { ok: false, at: 'fw1', error: 'Connection timed out', why: 'The firewall only lets robots open TCP 443 to the VIP, ' + IP.vip + '. It silently drops this connection.' };
    if (Subnet.contains(Subnet.PLAN.servers, ip)) return { ok: false, at: 'r1', error: 'No route to host', why: 'The router asks for ' + ip + ' on VLAN 20 and gets no ARP reply, because no device uses that address. It returns an ICMP host unreachable message.' };
    if (Subnet.contains(Subnet.PLAN.mgmt, ip)) return { ok: false, at: 'r1', error: 'Connection timed out', why: 'Robots are not allowed into the management VLAN. The access list on the router drops the packet.' };
    return { ok: false, at: 'r1', error: 'No route to host', why: 'The router has no route to ' + ip + ' and returns an ICMP host unreachable message.' };
  }

  /* One camera request from the robot, by name. */
  function infer(s) {
    if (!gatewayReachable(s)) { var c = connect(s, IP.vip); c.stage = 'network'; c.error = 'Could not resolve host'; return c; }
    var r = connect(s, s.dnsRecord, true); r.stage = 'service'; r.target = s.dnsRecord; return r;
  }
  function advance(s, result) { if (result.server) s.next = result.server === 'gpu1' ? 'gpu2' : 'gpu1'; }

  /* ---- Trace: an ordered list of hops for the UI ---- */
  function hop(phase, path, title, text, pkt, fail) { return { phase: phase, path: path, at: path[path.length - 1], title: title, text: text, pkt: pkt, fail: !!fail }; }

  function traceSteps(s) {
    var out = [], TO_R = ['robot', 'ap', 'sw1', 'r1'], up = uplinkUp(s);
    var bcast = { src: '0.0.0.0:68', dst: '255.255.255.255:67', proto: 'UDP, DHCP', vlan: s.apPortVlan };

    /* DHCP */
    if (s.apPortVlan !== 10) {
      out.push(hop('dhcp', ['robot', 'ap', 'sw1'], 'Robot asks for an address', 'The robot broadcasts DHCP Discover. The access point bridges it onto the cable, and SW1 places it in VLAN ' + s.apPortVlan + ' because that is how port Gi1/0/12 is set.', bcast));
      out.push(hop('dhcp', ['sw1'], 'Nobody answers', 'The broadcast stays inside VLAN ' + s.apPortVlan + '. The DHCP relay for robots listens on VLAN 10 only. The robot gives up and assigns itself ' + IP.apipa + ', with no gateway and no DNS server.', bcast, true));
      return out;
    }
    if (up && !hasLease(s)) {
      out.push(hop('dhcp', ['robot', 'ap', 'sw1', 'r1'], 'Robot asks for an address', 'The robot broadcasts DHCP Discover in VLAN 10. The relay on R1 picks it up.', bcast));
      out.push(hop('dhcp', ['r1', 'fw1', 'sw2', 'svc1'], 'The server has no address left', 'The request reaches svc1, but all 50 leases in the robot pool are taken. The robot gets no offer and assigns itself ' + IP.apipa + '.', { src: IP.robotGw + ':67', dst: IP.svc + ':67', proto: 'UDP, DHCP relay', vlan: 20 }, true));
      return out;
    }
    if (!up) {
      out.push(hop('dhcp', ['robot'], 'Robot keeps its existing lease', 'The robot got ' + IP.robot + ' before the uplink failed and the lease has not run out. The address looks normal, which can mislead you.', { src: IP.robot, dst: 'none', proto: 'No traffic', vlan: 10 }));
      out.push(hop('dns', ['robot', 'ap', 'sw1'], 'Robot looks for its gateway', 'The DNS server is on another subnet, so the robot needs the gateway MAC address first. Its ARP request reaches SW1 and stops there. The optical uplink to R1 is down.', { src: IP.robot, dst: IP.robotGw, proto: 'ARP', vlan: 10 }, true));
      return out;
    }
    out.push(hop('dhcp', ['robot', 'ap', 'sw1'], 'Discover: the robot asks for an address', 'The robot has no IP address yet, so it broadcasts. The access point bridges the Wi-Fi frame to Ethernet. SW1 puts it in VLAN 10.', bcast));
    out.push(hop('dhcp', ['sw1', 'r1'], 'The router picks up the broadcast', 'Broadcasts do not cross VLANs. R1 has a relay (ip helper-address) on its VLAN 10 interface, so it accepts the Discover and writes 10.40.0.1 in the giaddr field.', bcast));
    out.push(hop('dhcp', ['r1', 'fw1', 'sw2', 'svc1'], 'The relay sends it to the DHCP server', 'The Discover is now ordinary unicast to svc1 in VLAN 20. The server reads giaddr and knows to use the robot pool.', { src: IP.robotGw + ':67', dst: IP.svc + ':67', proto: 'UDP, DHCP relay', vlan: 20 }));
    out.push(hop('dhcp', ['svc1', 'sw2', 'fw1', 'r1', 'sw1', 'ap', 'robot'], 'Offer: the server proposes a lease', 'svc1 replies to the relay, and R1 passes the Offer into VLAN 10. It contains 10.40.0.23, mask 255.255.255.192, gateway 10.40.0.1 and DNS server 10.40.0.66.', { src: IP.svc + ':67', dst: IP.robotGw + ':67', proto: 'UDP, DHCP relay', vlan: '20, then 10' }));
    out.push(hop('dhcp', TO_R.concat(['fw1', 'sw2', 'svc1']), 'Request and Ack: the lease is confirmed', 'The robot requests the offered address and the server acknowledges it by the same route. This happens when the robot joins or renews. It does not repeat for each camera frame.', { src: '0.0.0.0:68', dst: '255.255.255.255:67', proto: 'UDP, DHCP', vlan: '10, then 20' }));

    /* DNS */
    var q = { src: IP.robot, dst: IP.svc + ':53', proto: 'UDP, DNS', vlan: '10, then 20' };
    out.push(hop('dns', TO_R, 'Robot asks for the service address', 'The robot knows the name ' + NAME + ' but needs an IP address. The DNS server is outside 10.40.0.0/26, so the query goes to the gateway.', q));
    out.push(hop('dns', ['r1', 'fw1', 'sw2', 'svc1'], 'The DNS server looks up the A record', 'R1 routes the query to VLAN 20, the firewall allows port 53, and svc1 finds the record.', q));
    out.push(hop('dns', ['svc1', 'sw2', 'fw1', 'r1', 'sw1', 'ap', 'robot'], 'Answer: ' + s.dnsRecord, 'The robot caches this answer for the TTL (30 seconds here) and closes the DNS exchange. No image data has moved yet.' + (s.dnsRecord !== IP.vip ? ' A successful lookup does not prove that the answer is right.' : ''), { src: IP.svc + ':53', dst: IP.robot, proto: 'UDP, DNS', vlan: '20, then 10' }));

    /* Request */
    var ip = s.dnsRecord, r = connect(s, ip, true);
    var p10 = { src: IP.robot, dst: ip + ':443', proto: 'TCP, HTTPS', vlan: 10 }, p20 = { src: IP.robot, dst: ip + ':443', proto: 'TCP, HTTPS', vlan: 20 };
    var local = Subnet.contains(Subnet.PLAN.robots, ip);
    out.push(hop('request', ['robot'], 'Robot prepares the camera frame', 'The robot opens a TCP connection and sends the JPEG as an HTTPS POST. ' + (local ? 'The destination looks local, so it tries to reach it directly.' : 'The destination is outside its /26, so it addresses the Ethernet frame to the gateway MAC.') + ' Motion control and emergency stop run on the robot and do not wait for this reply.', p10));
    out.push(hop('request', ['robot', 'ap'], 'Access point: Wi-Fi to Ethernet', 'AP1 receives the encrypted 802.11 frame and bridges it to its wired port. It works at layer 2 and does not change the IP addresses.', p10));
    out.push(hop('request', ['ap', 'sw1'], 'Switch: choose a port, keep the VLAN', 'SW1 reads the destination MAC address and finds the uplink in its MAC table. The AP port is an access port in VLAN 10. The uplink is a trunk, so the frame leaves with an 802.1Q tag of 10.', p10, r.at === 'sw1'));
    if (r.at === 'sw1') { out[out.length - 1].text += ' ' + r.why; return out; }
    if (r.at === 'r1') { out.push(hop('request', ['sw1', 'r1'], 'Router: the packet stops here', r.why + ' The robot reports "' + r.error + '".', p10, true)); return out; }
    out.push(hop('request', ['sw1', 'r1'], 'Router: from VLAN 10 to VLAN 20', 'R1 is the gateway for every VLAN, so inter-VLAN routing happens here. It matches 10.40.0.64/27, lowers the TTL by one and builds a new Ethernet frame. Source and destination IP addresses stay the same.', p10));
    if (r.at === 'fw1') { out.push(hop('request', ['r1', 'fw1'], 'Firewall: the packet is dropped', r.why, p20, true)); return out; }
    out.push(hop('request', ['r1', 'fw1'], 'Firewall: check the policy', 'FW1 has a rule that lets the robot subnet open TCP 443 to the VIP. It allows the connection and remembers it, so the reply will need no rule of its own.', p20));
    out.push(hop('request', ['fw1', 'sw2', 'lb1'], 'Load balancer: accept the connection', 'SW2 forwards the frame to LB1, which owns the VIP. LB1 ends the robot TLS session here and reads the HTTP request.', p20, r.at === 'lb1'));
    if (r.at === 'lb1') { out[out.length - 1].title = r.cert ? 'Load balancer: certificate expired' : 'Load balancer: no healthy server'; out[out.length - 1].text = r.why + (r.cert ? '' : ' It returns HTTP 503 to the robot.'); return out; }
    var g = r.server, other = g === 'gpu1' ? 'gpu2' : 'gpu1', b = backend(s, other);
    out.push(hop('request', ['lb1', 'sw2', g], 'Load balancer picks ' + g, (b.eligible ? 'Both servers pass their health checks, so LB1 takes turns.' : other + ' is ' + b.status + ', so LB1 leaves it out.') + ' It opens a second connection from its own address, which means the GPU server sees LB1 as the client.', { src: IP.lb, dst: IP[g] + ':8000', proto: 'TCP, HTTP', vlan: 20 }));
    if (r.at === g) { out.push(hop('request', [g], g + ' cannot run the model', r.why + ' LB1 passes HTTP 500 back to the robot.', { src: IP.lb, dst: IP[g] + ':8000', proto: 'TCP, HTTP', vlan: 20 }, true)); return out; }
    out.push(hop('request', [g], 'GPU server runs the model', 'The CPU decodes the JPEG into RAM and copies the image to GPU memory. The GPU runs the detection model and returns boxes, labels and confidence scores.', { src: IP.lb, dst: IP[g] + ':8000', proto: 'TCP, HTTP', vlan: 20 }));

    /* Response */
    var b20 = { src: IP.vip + ':443', dst: IP.robot, proto: 'TCP, HTTPS', vlan: 20 }, b10 = { src: IP.vip + ':443', dst: IP.robot, proto: 'TCP, HTTPS', vlan: 10 };
    out.push(hop('response', [g, 'sw2', 'lb1'], 'Results go back to the load balancer', g + ' answers LB1, because that is who called it. The reply is a small JSON document, far smaller than the image.', { src: IP[g] + ':8000', dst: IP.lb, proto: 'TCP, HTTP', vlan: 20 }));
    out.push(hop('response', ['lb1', 'sw2', 'fw1'], 'Firewall recognises the connection', 'LB1 sends the result over the robot session, from the VIP. FW1 finds the connection in its state table and lets it through.', b20));
    out.push(hop('response', ['fw1', 'r1'], 'Router: back to VLAN 10', 'R1 matches 10.40.0.0/26 and routes the packet into the robot VLAN.', b10));
    out.push(hop('response', ['r1', 'sw1', 'ap'], 'Switch and access point', 'SW1 removes the VLAN tag on the access port. AP1 turns the frame back into Wi-Fi.', b10));
    out.push(hop('response', ['ap', 'robot'], 'Robot uses the detections', 'The robot matches the boxes to the frame it sent and passes them to its planner. Simulated round trip: ' + r.latency + ' ms.', b10));
    return out;
  }

  /* ---- Diagnostic tools: text output, all simulated ---- */
  function pad(t, n) { t = String(t); while (t.length < n) t += ' '; return t; }
  var TOOLS = {
    ipconfig: {
      label: 'Inspect IP configuration', mins: 1, cmd: 'robot-07$ ip addr show wlan0; ip route; cat /etc/resolv.conf',
      run: function (s) {
        var c = robotIp(s);
        var t = 'wlan0: state UP, associated to SSID robots (AP1)\n  inet ' + c.ip + '/' + c.prefix + (c.lease ? ' dynamic (DHCP lease)' : ' scope link (self-assigned)') + '\n';
        t += c.gateway ? 'default via ' + c.gateway + ' dev wlan0\nnameserver ' + c.dns : '(no default route)\n(no nameserver)';
        return { ok: c.lease, text: t, hint: c.lease ? 'Valid address, mask, gateway and DNS server for the robot subnet.' : 'A 169.254.x.x address means that the robot got no DHCP reply.' };
      }
    },
    ping: {
      label: 'Ping the gateway', mins: 1, cmd: 'robot-07$ ping -c 3 ' + IP.robotGw,
      run: function (s) {
        if (!hasLease(s)) return { ok: false, text: 'ping: connect: Network is unreachable', hint: 'The robot has no route to the gateway address.' };
        if (!uplinkUp(s)) return { ok: false, text: 'From ' + IP.robot + ' icmp_seq=1 Destination Host Unreachable\nFrom ' + IP.robot + ' icmp_seq=2 Destination Host Unreachable\nFrom ' + IP.robot + ' icmp_seq=3 Destination Host Unreachable\n3 packets transmitted, 0 received, 100% packet loss', hint: 'The robot gets no ARP reply from the gateway. Look at the links between them.' };
        return { ok: true, text: '64 bytes from ' + IP.robotGw + ': icmp_seq=1 ttl=255 time=3.1 ms\n64 bytes from ' + IP.robotGw + ': icmp_seq=2 ttl=255 time=2.8 ms\n64 bytes from ' + IP.robotGw + ': icmp_seq=3 ttl=255 time=3.4 ms\n3 packets transmitted, 3 received, 0% packet loss', hint: 'Wi-Fi, SW1, VLAN 10 and the uplink all work. This does not test anything past the router.' };
      }
    },
    dns: {
      label: 'Look up the service name', mins: 1, cmd: 'robot-07$ nslookup ' + NAME,
      run: function (s) {
        if (!gatewayReachable(s)) return { ok: false, text: ';; connection timed out; no servers could be reached', hint: 'The robot cannot reach the DNS server. Fix the path before you blame DNS.' };
        return { ok: s.dnsRecord === IP.vip, text: 'Server:   ' + IP.svc + '\nAddress:  ' + IP.svc + '#53\n\nName:     ' + NAME + '\nAddress:  ' + s.dnsRecord, hint: 'DNS answered. Compare the address with the VIP in the address ledger: ' + IP.vip + '.' };
      }
    },
    links: {
      label: 'Inspect link status', mins: 4, cmd: 'console: SW1 and R1, interface status and optics',
      run: function (s) {
        var up = uplinkUp(s), st = up ? 'connected' : 'notconnect';
        var o = { LR: '10GBASE-LR  1310 nm  single-mode', SR: '10GBASE-SR   850 nm  multimode' };
        return {
          ok: up,
          text: pad('Device', 8) + pad('Port', 11) + pad('Status', 12) + pad('VLAN', 7) + pad('Speed', 7) + 'Media\n' +
            pad('SW1', 8) + pad('Gi1/0/12', 11) + pad('connected', 12) + pad(s.apPortVlan, 7) + pad('5G', 7) + 'RJ45, PoE+ to AP1\n' +
            pad('SW1', 8) + pad('Te1/1/1', 11) + pad(st, 12) + pad('trunk', 7) + pad('10G', 7) + o[s.opticSW1] + '\n' +
            pad('R1', 8) + pad('Te0/0/0', 11) + pad(st, 12) + pad('trunk', 7) + pad('10G', 7) + o[s.opticR1] + '\n' +
            'Rx power on uplink: ' + (up ? 'within range at both ends' : 'low alarm at both ends'),
          hint: 'Check that both ends of the uplink use the same optic type, and that the AP port is in the robot VLAN.'
        };
      }
    },
    backends: {
      label: 'Check backend health', mins: 2, cmd: 'console: LB1, pool inference',
      run: function (s) {
        var a = backend(s, 'gpu1'), b = backend(s, 'gpu2'), n = pool(s).length;
        return {
          ok: n === 2,
          text: pad('Server', 8) + pad('Address', 18) + pad('Status', 8) + 'Last check\n' +
            pad('gpu1', 8) + pad(IP.gpu1 + ':8000', 18) + pad(a.status, 8) + a.why + '\n' +
            pad('gpu2', 8) + pad(IP.gpu2 + ':8000', 18) + pad(b.status, 8) + b.why + '\n' +
            'VIP ' + IP.vip + ':443 has ' + n + ' of 2 servers in service',
          hint: n === 2 ? 'Both servers pass their health check. The check asks for a web page. It does not run the model.' : n === 1 ? 'One server still takes requests, so inference stays available.' : 'No server can take requests. LB1 answers 503.'
        };
      }
    },
    vip: {
      label: 'Call the VIP without DNS', mins: 1, cmd: 'robot-07$ curl --resolve ' + NAME + ':443:' + IP.vip + ' https://' + NAME + '/healthz',
      run: function (s) {
        var r = connect(s, IP.vip);
        return { ok: r.ok, text: r.ok ? 'HTTP/1.1 200 OK\n{"status":"ok"}' : r.http ? 'HTTP/1.1 503 Service Unavailable' : r.cert ? 'curl: (60) SSL certificate problem: certificate has expired' : r.at === 'fw1' ? 'curl: (28) Failed to connect to ' + IP.vip + ' port 443: Connection timed out' : 'curl: (7) Failed to connect to ' + IP.vip + ' port 443: ' + r.error, hint: r.ok ? 'A small request works when DNS is out of the picture. It does not send an image or run the model.' : r.http || r.cert ? 'The load balancer answered, so the network path is fine.' : 'The request fails without DNS too, so DNS is not the first problem.' };
      }
    }
  };
  /* Checks for the harder cases. */
  TOOLS.repeat = {
    label: 'Send six requests in a row', mins: 2, cmd: 'robot-07$ for i in 1 2 3 4 5 6; do send one camera frame; done',
    run: function (s) {
      var c = JSON.parse(JSON.stringify(s)), good = 0, t = ''; c.next = 'gpu1';
      for (var i = 1; i <= 6; i++) { var r = infer(c); if (r.ok) good++; t += i + '  ' + (r.ok ? '200 OK' : r.http ? r.error : 'no result (the robot app does not log why)') + '\n'; advance(c, r); }
      return { ok: good === 6, text: t + good + ' of 6 succeeded', hint: good === 6 ? 'Six in a row is better proof than one.' : good ? 'Every second request fails, and two servers take turns. That is worth a closer look.' : 'It fails every time, so this is not an intermittent fault.' };
    }
  };
  TOOLS.size = {
    label: 'Test full-size packets', mins: 2, cmd: 'robot-07$ ping -c 3 -M do -s 1472 ' + IP.vip + '; ping -c 3 -M do -s 1372 ' + IP.vip,
    run: function (s) {
      if (!hasLease(s)) return { ok: false, text: 'ping: connect: Network is unreachable', hint: 'The robot has no route. Packet size is not the first problem.' };
      if (!uplinkUp(s)) return { ok: false, text: '1472 bytes: Destination Host Unreachable\n1372 bytes: Destination Host Unreachable', hint: 'Both sizes fail, so size is not the problem.' };
      var ok = s.linkMtu >= 1500;
      return { ok: ok, text: '1472 bytes (1500 with headers): ' + (ok ? '3 received, 0% packet loss' : '0 received, 100% packet loss') + '\n1372 bytes (1400 with headers): 3 received, 0% packet loss', hint: ok ? 'Full-size packets reach the VIP. Ping uses ICMP, so this says nothing about TCP 443.' : 'Small packets pass and full-size packets disappear. A link on the path has a smaller MTU.' };
    }
  };
  TOOLS.dhcp = {
    label: 'Check the DHCP server', mins: 3, cmd: 'svc1$ show robot pool and recent log',
    run: function (s) {
      var full = s.leases >= 50, seen = s.apPortVlan === 10 && uplinkUp(s);
      return { ok: !full && seen, text: 'Pool 10.40.0.10 to 10.40.0.59: ' + s.leases + ' of 50 leases in use\n' + (s.strayLeases ? 'Leases by host name: 44 robot-*, ' + s.strayLeases + ' tablet-*\n' : '') + 'Log: ' + (!seen ? 'nothing from robot-07 since it reconnected' : full ? 'DHCPDISCOVER from robot-07 via 10.40.0.1: no free leases' : 'DHCPACK on ' + IP.robot + ' to robot-07 via 10.40.0.1'), hint: full && seen ? 'The request arrived, so the path to the server works. The pool is empty.' : seen ? 'The robot asked and got an answer.' : 'The robot\'s messages are not reaching the server. Look at the path between them.' };
    }
  };
  TOOLS.fwlog = {
    label: 'Read the firewall counters', mins: 4, cmd: 'console: FW1, rules for 10.40.0.0/26',
    run: function (s) {
      var seen = gatewayReachable(s), aims = s.dnsRecord === IP.vip, deny = s.httpsRule !== 'allow';
      return { ok: !deny, text: pad('Rule', 38) + 'New hits\n' + pad('allow udp to ' + IP.svc + ' port 53', 38) + (seen ? 'rising' : '0') + '\n' + pad('allow icmp to ' + IP.vip, 38) + (seen ? 'rising' : '0') + '\n' + pad((deny ? 'deny  ' : 'allow ') + 'tcp to ' + IP.vip + ' port 443', 38) + (seen && aims ? 'rising' : '0'), hint: deny ? 'Robots are being denied on the port they need.' : seen && aims ? 'The firewall lets the HTTPS connections through.' : seen ? 'DNS traffic arrives, but no HTTPS traffic for the VIP does.' : 'No robot traffic reaches the firewall.' };
    }
  };
  TOOLS.direct = {
    label: 'Run the model on each server', mins: 3, cmd: 'admin$ curl gpu1:8000/detect; curl gpu2:8000/detect (same test image)',
    run: function (s) {
      var bad = 0, t = ['gpu1', 'gpu2'].map(function (id) {
        var g = s.gpu[id], ok = g.power === 'on' && g.service === 'ok'; if (!ok) bad++;
        return id + '  ' + (g.power !== 'on' ? 'no response' : ok ? '200 OK, 2 detections' : g.service === 'gpuerror' ? '500, log: CUDA out of memory' : '500, log: model failed to load');
      }).join('\n');
      return { ok: !bad, text: t, hint: bad ? 'This tests the real work, so it can disagree with the health check.' : 'Both servers can do the job. The problem is somewhere between them and the robot.' };
    }
  };

  /* What a camera and a thermal sensor could see in the data centre room. */
  function fleetServed(s) { return s.apPortVlan === 10 && uplinkUp(s) && s.dnsRecord === IP.vip && s.httpsRule === 'allow' && s.certValid && s.linkMtu >= 1500; }
  function racks(s) {
    function server(id) {
      var g = s.gpu[id], on = g.power === 'on', busy = fleetServed(s) && backend(s, id).eligible && g.service === 'ok';
      return { led: on ? 'green' : 'off', inlet: 22, exhaust: !on ? 22 : busy ? 37 : 26 };
    }
    return { uplinkLed: uplinkUp(s) ? 'green' : 'off', module: '10GBASE-' + s.opticR1, gpu1: server('gpu1'), gpu2: server('gpu2') };
  }
  TOOLS.inspect = {
    label: 'Send the inspection robot', mins: 5, cmd: 'inspect-01$ patrol data-centre-room --report',
    run: function (s) {
      var r = racks(s), idle = ['gpu1', 'gpu2'].filter(function (id) { return r[id].exhaust - r[id].inlet < 8; });
      function row(id) { return pad(id, 6) + 'status light ' + pad(r[id].led, 7) + 'air in ' + r[id].inlet + ' C, air out ' + r[id].exhaust + ' C'; }
      return { ok: r.uplinkLed === 'green' && !idle.length, text: 'R1    uplink light ' + pad(r.uplinkLed, 7) + 'module label ' + r.module + '\n' + row('gpu1') + '\n' + row('gpu2'),
        hint: r.uplinkLed !== 'green' ? 'The uplink light on R1 is off. Compare the module label with the one in SW1.' : idle.length === 2 ? 'Both servers are powered but cool, so no work is reaching their GPUs. The robot cannot see why.' : idle.length ? idle[0] + ' looks normal but runs cool, so it is not doing any work.' : 'Lights are on and both servers are warm from work. The robot cannot see VLANs, DNS records or firewall rules.' };
    }
  };

  var api = { racks: racks, NAME: NAME, IP: IP, FAULTS: FAULTS, TOOLS: TOOLS, healthy: healthy, withFault: withFault, uplinkUp: uplinkUp, backend: backend, pool: pool, robotIp: robotIp, gatewayReachable: gatewayReachable, connect: connect, infer: infer, advance: advance, traceSteps: traceSteps };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof window !== 'undefined' ? window : this);
