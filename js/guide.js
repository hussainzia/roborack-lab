/* Troubleshooter for real problems. Each question gives the commands, each answer records a fact. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var Q = {
    start: { q: 'Does the device have a normal IP address for its network?', cmd: 'Windows:  ipconfig /all\nLinux:    ip addr\nmacOS:    ifconfig', help: 'If you are not sure what is normal, compare it with a device beside it that works. The first parts of the address and the mask should match.', a: [['Yes, it looks right', 'gw', 'The device has a valid IP address.'], ['No, it starts with 169.254 or there is none', 'lease', 'The device has no DHCP lease.'], ['It has an address from a different network', '!wrongnet', 'The device has an address from the wrong network.']] },
    lease: { q: 'Do other devices on the same Wi-Fi name or switch get an address?', cmd: 'Restart the network connection on a second device, then check its address the same way.', help: 'A device that has been online for days does not count. It may be using an old lease.', a: [['Yes, only this one fails', '!port', 'Other devices nearby get an address.'], ['No, new devices fail too', 'scope', 'New devices nearby get no address either.']] },
    scope: { q: 'Does the DHCP server have free addresses in that pool?', cmd: 'Look at the lease list and the log on the DHCP server or router.', help: 'Search the log for the device\'s MAC address. An entry proves that the request arrived.', a: [['No, the pool is full', '!full', 'The DHCP pool is full.'], ['Yes, but the log shows no request', '!relay', 'The pool has free addresses, but the request never arrives.']] },
    gw: { q: 'Can it ping its default gateway?', cmd: 'Windows:        ping 192.0.2.1\nLinux, macOS:   ping -c 4 192.0.2.1', help: 'Replace 192.0.2.1 with the gateway address from the previous step.', a: [['Yes', 'name', 'The device reaches its gateway.'], ['No', 'arp', 'The gateway does not answer ping.']] },
    arp: { q: 'Is there a MAC address for the gateway in the ARP table?', cmd: 'Windows, macOS:  arp -a\nLinux:           ip neigh', help: 'Run this just after the ping. Some gateways ignore ping but still work, and this check shows the difference.', a: [['Yes, there is a MAC address', 'name', 'The gateway answers ARP, so the local link works. It may ignore ping.'], ['No, or it says incomplete', '!link', 'The gateway does not answer ARP.']] },
    name: { q: 'Does the service name give the address you expect?', cmd: 'nslookup service.example.com', help: 'Ask the owner of the service for the right address, or compare with a device that works. A quick answer is not proof that the answer is right.', a: [['Yes', 'port', 'The name returns the right address.'], ['It returns a different address', '!record', 'The name returns the wrong address.'], ['No answer', '!dnsdown', 'The name lookup gets no answer.']] },
    port: { q: 'Can it open the port that the service uses?', cmd: 'Windows PowerShell:  Test-NetConnection service.example.com -Port 443\nLinux, macOS:        nc -vz service.example.com 443', help: 'Use the real port of the service. A working ping does not answer this question.', a: [['Yes, it connects', 'app', 'The TCP port opens.'], ['Refused straight away', '!refused', 'The connection is refused.'], ['It waits and times out', '!filter', 'The connection times out.']] },
    app: { q: 'What happens when you send a real request?', cmd: 'curl -v https://service.example.com/', help: 'Read the first error line in full. It often names the cause.', a: [['Certificate error', '!cert', 'The request fails with a certificate error.'], ['Error 502, 503 or 504', '!backend', 'The service returns a 502, 503 or 504 error.'], ['It works sometimes', '!flaky', 'The request works only some of the time.'], ['Small requests work, large ones hang', '!mtu', 'Small requests work and large ones hang.'], ['Error 401 or 403', '!auth', 'The service refuses the request with 401 or 403.'], ['It works', '!fine', 'A manual request works.']] }
  };
  var O = {
    wrongnet: { t: 'Wrong VLAN, wrong Wi-Fi or an old static address', d: ['Check whether a static address was typed in by hand.', 'Check the VLAN on the switch port, or the VLAN behind the Wi-Fi name.', 'Look for a second DHCP server, such as a home router plugged into the network.'], c: 'vlan' },
    port: { t: 'This device\'s port, cable or Wi-Fi access', d: ['Compare its switch port with a working one: link status, VLAN and port security.', 'Try the working device\'s cable and port.', 'On Wi-Fi, forget the network and join again. Check whether the device is blocked.'], c: 'vlan' },
    full: { t: 'The DHCP pool is full', d: ['Look for devices that do not belong in this pool and release their leases.', 'Make the pool larger, or shorten the lease time for visitors.', 'Set an alert at 80% use.'], c: 'pool50' },
    relay: { t: 'DHCP requests do not reach the server', d: ['If the server is on another network, check the relay (helper address) on the gateway of the client network.', 'Check the switch port and the trunk for the client VLAN.', 'Check that the firewall allows UDP ports 67 and 68.'], c: 'vlan' },
    link: { t: 'The path to the gateway is broken', d: ['Check link lights and port status at both ends of every cable up to the gateway.', 'Check the VLAN on the port and on the trunk.', 'Check the subnet mask, and look for another device with the same IP address.', 'On fibre, check that both optics match.'], c: 'optic' },
    record: { t: 'The DNS record or a cached answer is wrong', d: ['Ask the DNS server directly: nslookup name server-address.', 'Correct the record at its source.', 'Clear the cache (Windows: ipconfig /flushdns) or wait for the TTL.', 'Check the hosts file on the device.'], c: 'dns' },
    dnsdown: { t: 'The device cannot use its DNS server', d: ['Check which DNS server the device was given.', 'Ping that server, then test port 53.', 'Try a second DNS server that your organisation allows. If it works, the first server is the problem.'], c: 'optic' },
    refused: { t: 'The machine answers, but nothing listens on that port', d: ['Check that the service is running on the server.', 'Check the port number.', 'Check that the service listens on the network address and not only on 127.0.0.1.', 'Some firewalls also refuse connections, so read their log.'], c: 'pool' },
    filter: { t: 'A firewall or a missing route', d: ['Ask what changed: new rules, new VLANs, new routes.', 'Read the firewall log or counters for this source, destination and port.', 'Run traceroute (Windows: tracert) to see how far packets get.', 'Check the route back from the server too.'], c: 'fw' },
    cert: { t: 'A certificate problem', d: ['Read the dates in the certificate: openssl s_client -connect name:443', 'Check the clock on the device. A wrong date makes a good certificate look expired.', 'Check that the name in the certificate matches the name you use.', 'Do not turn off certificate checks to get around it.'], c: 'cert' },
    backend: { t: 'The front door works and the servers behind it do not', d: ['Check the health of each server behind the load balancer or proxy.', 'Read the log on the server for the time of the error.', 'If a new version was just installed, roll back one server and compare.'], c: 'pool' },
    flaky: { t: 'One of several servers or paths is bad', d: ['Send ten requests and note which server answers each one.', 'Test each server directly with a real request, not only its health page.', 'Take the bad server out of the pool, then repair it.', 'On Wi-Fi, repeat the test on a cable to rule out the radio.'], c: 'gray' },
    mtu: { t: 'A packet size (MTU) problem', d: ['Send full-size packets that may not be split. Windows: ping -f -l 1472 address. Linux: ping -M do -s 1472 address.', 'Lower the size until ping works. That shows the largest packet the path carries.', 'Check the MTU on tunnels, VPNs and any recently changed port.', 'Allow the ICMP "fragmentation needed" message through firewalls.'], c: 'mtu' },
    auth: { t: 'The network works. This is about access', d: ['Check the account, token or key, and its expiry date.', 'Check whether the service allows only certain addresses.', 'Send the exact error and time to the service owner.'], c: null },
    fine: { t: 'The network and the service work from this device', d: ['Compare your manual request with what the app does: name, port, proxy and account.', 'Restart the app so that it drops old connections and cached names.', 'Read the app log for the first error, not the last one.'], c: null }
  };
  var at, facts;
  function known() {
    $('#known').innerHTML = ''; facts.forEach(function (f) { var li = document.createElement('li'); li.textContent = f.fact; $('#known').appendChild(li); });
    if (!facts.length) $('#known').innerHTML = '<li>Nothing yet. Answer the first question.</li>';
    $('#copy-known').disabled = !facts.length; $('#copy-msg').textContent = '';
  }
  function draw() {
    var h, back = facts.length ? '<button type="button" data-back="1">Back one step</button>' : '';
    if (at[0] === '!') {
      var o = O[at.slice(1)];
      h = '<p>Most likely area</p><h2>' + o.t + '</h2><ol class="calc">' + o.d.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol><p>Change one thing at a time, and test again after each change.</p><div class="row">' + (o.c ? '<button type="button" class="primary" data-case="' + o.c + '">Practise a case like this</button>' : '') + back + '</div>';
    } else {
      var q = Q[at];
      h = '<h2>' + q.q + '</h2><pre><code>' + q.cmd + '</code></pre><p>' + q.help + '</p><div class="answers">' + q.a.map(function (a, i) { return '<button type="button" data-a="' + i + '">' + a[0] + '</button>'; }).join('') + '</div>' + back;
    }
    $('#ask').innerHTML = h; known();
  }
  function restart() { at = 'start'; facts = []; draw(); }
  function init() {
    $('#ask').onclick = function (e) {
      var d = e.target.dataset;
      if (d.a) { var a = Q[at].a[+d.a]; facts.push({ from: at, fact: a[2] }); at = a[1]; draw(); }
      if (d.back) { at = facts.pop().from; draw(); }
      if (d.case) { window.showView('lab'); window.Lab.open(d.case); }
    };
    $('#ask-restart').onclick = restart;
    $('#copy-known').onclick = function () { window.copyText('What I checked:\n' + facts.map(function (f, i) { return (i + 1) + '. ' + f.fact; }).join('\n') + (at[0] === '!' ? '\nMost likely area: ' + O[at.slice(1)].t : ''), $('#copy-msg')); };
    $('#mislead').innerHTML = '<thead><tr><th>What you see</th><th>What people assume</th><th>What it proves</th><th>Better check</th></tr></thead><tbody>' + [
      ['Ping works', 'The network is fine', 'ICMP gets there and back', 'Open the real TCP port'],
      ['The device has an IP address', 'It is online', 'It got a lease at some point', 'Ping the gateway now'],
      ['The name resolves', 'DNS is fine', 'A DNS server answered', 'Compare the address with the right one'],
      ['The health check is green', 'The server works', 'Whatever that check tests', 'Send a real request to each server'],
      ['It works from my laptop', 'The device is broken', 'Your laptop\'s path works', 'Test from the same VLAN as the device'],
      ['One retry succeeded', 'It is fixed', 'One request worked', 'Send several in a row']
    ].map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody>';
    $('#method').innerHTML = ['Identify the problem. Who is affected, since when, and what changed?', 'Form a theory. Start with the simple causes.', 'Test the theory with a check that could prove it wrong.', 'Plan the change, and think about who it could affect.', 'Make one change, or pass it to the person who can.', 'Prove that everything works, then stop it from happening again.', 'Write down the cause, the change and the result.'].map(function (x) { return '<li>' + x + '</li>'; }).join('');
    restart();
  }
  window.Guide = { init: init, Q: Q, O: O };
})();
