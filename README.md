# RoboRack Lab

**A robot can move and reach the network, but it has stopped receiving object-detection results. Where is the failure?**

**[Open the live lab](https://hussainzia.github.io/roborack-lab/)**

I'm a mechatronics engineering student working in robotics, and I built this lab around that question. It simulates a fleet of 50 warehouse robots, the AI data centre behind them, and a second robot that inspects the racks. The robots send camera frames to a shared GPU inference service in the data centre. You solve ten cases with ordinary network checks, and each case ends with a rule you can use on a real network.

## If you have two minutes

1. Open the network lab and press the yellow button to run the guided demo. A DNS fault stops the robot, and you find it, fix it and prove the fix.
2. Open the case **Green dashboard, flickering detections**. Every second request fails and no alarm is on.
3. Open **Inspection robot** and start the patrol. It finds a server with a green light that does no work.

**About this project** in the menu links each skill to the part of the lab that shows it.

| Skill | What I built to show it |
|---|---|
| Robotics system design | Safety on the robot, shared AI in the data centre, and a perception loop that asks a person when it is unsure |
| Networking | VLANs, routing, DHCP relay, DNS, firewall policy, load balancing and MTU |
| Data centre hardware | RAM, drive and power supply repairs that keep the service running |
| Cabling and optics | Three links chosen against published reach figures |
| Fault diagnosis | Ten cases with evidence tracking, and a troubleshooter for real problems |
| Software | Plain JavaScript, a model kept separate from the interface, and automated tests |

## What the robots do

### Robot 07, in the warehouse

Robot 07 moves pallets from the receiving dock to storage.

| The robot does this itself | It needs the data centre for this |
|---|---|
| Driving and finding its way | Finding the pallet and its fork pockets |
| Slowing down and stopping for people and obstacles | Checking that the storage bay is empty |
| Emergency stop | |

When detections stop, the robot can still drive and stop safely. It reaches the dock, cannot find the pallet, and waits. The job in this lab is to find out why.

### The inspection robot, in the data centre

inspect-01 drives past the racks. It reads status lights and module labels, measures the air going in and coming out, and compares each reading with the inventory. If it is less than 80% sure after two looks, it asks a person.

It never touches the equipment, and it cannot see VLANs, DNS records or firewall rules. It brings evidence, and an engineer makes the decision. It works out its readings on board, so it can finish a patrol while the network is down.

![The inspection robot after a patrol. It flags a server that is powered but cool.](assets/screenshot-inspection.png)

### The engineer

That is you. You read the evidence, find the cause and make the repair.

This is a simulation. It sends no packets and connects to no hardware. Device names, power loads and response times are invented, and all diagnostic output is labelled as simulated.

![The robot waits at the dock because its request stops at the router.](assets/screenshot-lab.png)

## What you can do

- Trace the DHCP lease, the DNS lookup, the inference request and the response, one hop at a time.
- Divide `10.40.0.0/24` into three subnets and have your plan checked.
- Replace RAM, a drive and a power supply. The procedure changes with the hardware you choose.
- Equip three links with cables, connectors and transceivers, and see why a combination fails.
- Work through ten cases, from a wrong DNS record to a GPU server that fails while its health check stays green.
- Send the inspection robot on six patrols and decide what to do with each result, or send it to look at the case you are working on.
- Use **Fix a real problem** on your own network. It asks one question at a time, gives the command for Windows, Linux and macOS, and builds notes for a ticket.

## How a case works

1. Read the ticket. The trace is closed, so you cannot look up the answer.
2. Run checks. Each one costs time while pallets wait. The lab counts how many of the ten causes still fit your evidence.
3. Cross out causes, then name the one that is left. If you are wrong, the lab names the check that contradicts you.
4. Change one thing.
5. Send six requests in a row to prove the fix. One good request can be luck.
6. Read the debrief: what each check ruled out, the shortest route, how to prevent the fault, and an incident report you can copy.

**What should I check next?** suggests the check that separates the remaining causes best. It works this out by running every check against every fault, so the advice always matches the simulator.

| Case | Level | Rule to remember |
|---|---|---|
| Incorrect DNS record | Starter | A lookup that answers can still be wrong. |
| Wrong access VLAN | Starter | A 169.254.x.x address means that no DHCP reply arrived. |
| Incompatible optical link | Starter | Having an address does not prove that the path works. |
| One unhealthy GPU server | Starter | Redundancy hides faults. |
| Both GPU servers unhealthy | Medium | A fast error proves that everything before it works. |
| DHCP pool is full | Medium | The server log tells you whether the request arrived. |
| Expired TLS certificate | Medium | When nothing changed, look for something that expired. |
| Firewall blocks HTTPS | Hard | Ping tests ICMP. Test the port the application uses. |
| MTU too small on one link | Hard | If only large transfers hang, test full-size packets. |
| GPU fails but the health check passes | Hard | Know what a health check tests before you trust it. |

## Topology

```mermaid
flowchart LR
  subgraph W[Warehouse]
    robot["robot-07<br/>10.40.0.23, VLAN 10"]
    ap["AP1<br/>wireless access point"]
    sw1["SW1<br/>access switch"]
  end
  subgraph D[Data centre room]
    r1["R1 router<br/>VLAN gateways, DHCP relay"]
    fw["FW1<br/>firewall, transparent mode"]
    sw2["SW2<br/>rack switch"]
    lb["LB1 load balancer<br/>VIP 10.40.0.70"]
    svc["svc1, DHCP and DNS<br/>10.40.0.66"]
    g1["gpu1<br/>10.40.0.71"]
    g2["gpu2<br/>10.40.0.72"]
    bot["inspect-01<br/>inspection robot, VLAN 30"]
  end
  robot -. Wi-Fi .- ap
  ap ---|70 m Cat6A, PoE+| sw1
  sw1 ---|300 m OS2, 10GBASE-LR| r1
  r1 --- fw --- sw2
  sw2 --- lb
  sw2 --- svc
  sw2 ---|2 m DAC| g1
  sw2 --- g2
  sw2 -. charging dock .- bot
```

The inference request goes robot, AP1, SW1, R1, FW1, SW2, LB1 and then one GPU server. The response takes the same path back. DHCP and DNS go to svc1 and never touch the load balancer.

## Run it

1. Download or clone the repository.
2. Open `index.html` in a browser.

It is plain HTML, CSS and JavaScript. There is nothing to install or build, and it works offline.

## Publish it with GitHub Pages

1. Push these files to the `main` branch of a public repository.
2. On GitHub, open **Settings**, then **Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Choose `main` and the `/ (root)` folder, then save.

The site address appears on the same page after the first deployment. The `.nojekyll` file tells GitHub to serve the files as they are.

## Two-minute demo

The yellow button in the bar at the bottom of the network lab runs each step.

1. Send a camera request. It reaches a GPU server and the boxes appear in the camera view.
2. Introduce the DNS fault. The service name now points to `10.40.0.80`, an address no device uses.
3. Send another request. It stops at the router, and the robot gets no detections.
4. Ping the gateway. It answers, so Wi-Fi, the switch, VLAN 10 and the uplink work.
5. Look up the service name. DNS answers with `10.40.0.80`.
6. Call the VIP without DNS. It returns `200 OK`, so the service works.
7. Correct the record to `10.40.0.70`.
8. Send another request. The robot finds the pallet and stores it.
9. Send six in a row to close the case and open the debrief.

The lookup in step 5 succeeds, which is what makes this fault easy to miss. A DNS server that answers can still give the wrong answer.

## The address plan

| VLAN | Purpose | CIDR prefix | Subnet mask | Network | Usable range | Gateway | Broadcast |
|---|---|---|---|---|---|---|---|
| 10 | Robots (50) | 10.40.0.0/26 | 255.255.255.192 | 10.40.0.0 | 10.40.0.1 to 10.40.0.62 | 10.40.0.1 | 10.40.0.63 |
| 20 | Servers (20) | 10.40.0.64/27 | 255.255.255.224 | 10.40.0.64 | 10.40.0.65 to 10.40.0.94 | 10.40.0.65 | 10.40.0.95 |
| 30 | Management (10) | 10.40.0.96/28 | 255.255.255.240 | 10.40.0.96 | 10.40.0.97 to 10.40.0.110 | 10.40.0.97 | 10.40.0.111 |

For the robot subnet, 50 robots plus a gateway need 51 addresses. Five host bits give 30 usable addresses and six give 62, so I need six. That leaves 26 network bits: a /26.

R1 routes between the VLANs. It also relays DHCP, because a robot's first broadcast cannot leave VLAN 10 and the DHCP server is in VLAN 20. Robots lease addresses from `10.40.0.10` to `10.40.0.59`. The access point and the inspection robot have reservations, and everything else is static. The inspection robot was added after I sized the management subnet for 10 devices. It fits because a /28 has room for 13 devices besides the gateway.

## The three links

| Link | Speed | Cable | Connector | Transceivers |
|---|---|---|---|---|
| GPU server to rack switch, 2 m | 10 Gb/s | Passive SFP+ direct-attach copper | Fixed SFP+ ends | None, they are part of the cable |
| Switch to access point, 70 m | 5 Gb/s with PoE+ | Cat6A | RJ45 | None, the ports are RJ45 |
| Between network rooms, 300 m | 10 Gb/s | OS2 single-mode fibre | LC duplex | SFP+ 10GBASE-LR at both ends |

OM4 with 10GBASE-SR also covers 300 m. OM3 is rated to exactly 300 m, which leaves no margin for patch panels. The cabling view also uses 100 Gb/s optics to show when MPO is needed and why distance alone does not decide the connector.

## Network+ concepts practised

These match the [CompTIA Network+ N10-009 objectives](https://www.comptia.org/en-us/certifications/network/).

| Objective | Topic | Where to practise it |
|---|---|---|
| 1.1 | OSI model | Device panel, trace |
| 1.2 | Networking appliances and functions | Topology |
| 1.4 | Ports, protocols and traffic types | Trace: DHCP, DNS, HTTPS, broadcast and unicast |
| 1.5 | Transmission media and transceivers | Cabling view |
| 1.7 | IPv4 addressing | Addressing view |
| 2.1 | Routing technologies | Trace at R1 |
| 2.2 | Switching, VLANs and MTU | Wrong VLAN case, MTU case |
| 2.4 | Physical installation | Power supplies on separate PDUs |
| 3.4 | IPv4 network services | DHCP scope, reservation and relay, DNS A record |
| 4.1 | Basic security concepts | Expired certificate case |
| 5.1 | Troubleshooting methodology | Every case, from ticket to incident report |
| 5.2 | Cabling and interface issues | Optical link case, PoE budget |
| 5.3 | Network service issues | Wrong VLAN, full DHCP pool, blocked traffic |
| 5.5 | Tools and protocols | `ping`, `nslookup`, `ip`, `arp`, `traceroute`, interface status |

Replacing RAM, drives and power supplies is not in the Network+ objectives. I included it because it is part of running the service.

## How it works

Every symptom comes from one state object in `js/engine.js`. A fault changes a setting, such as a VLAN number or a DNS record, and the trace and the diagnostic tools read the result. This means a wrong fix produces a new, sensible symptom. For example, if you point DNS straight at a GPU server, the firewall drops the connection.

```text
roborack-lab/
├── index.html
├── css/style.css
├── js/
│   ├── engine.js         network state, faults, trace, diagnostic output
│   ├── cases.js          evidence, hints and lessons
│   ├── patrol.js         inspection robot decisions
│   ├── subnet.js         IPv4 arithmetic and plan checking
│   ├── cabling.js        link compatibility rules
│   ├── maintenance.js    hot-swap decisions and procedures
│   ├── topology.js       network diagram
│   ├── floor.js          robot and warehouse strip
│   ├── lab.js            network lab view
│   ├── addressing.js     addressing view
│   ├── rack.js           rack view
│   ├── links.js          cabling view
│   ├── inspector.js      inspection robot view
│   ├── guide.js          troubleshooter for real problems
│   └── main.js           navigation
├── tests/engine.test.js
├── .github/workflows/tests.yml
├── docs/
│   ├── technical-notes.md
│   └── test-checklist.md
├── assets/               screenshots and fonts
├── .nojekyll
├── LICENSE
└── README.md
```

With Node 18 or later you can run the logic tests with `node --test`. GitHub runs them on every push. For the interface, use the [manual test checklist](docs/test-checklist.md).

## Limits

I kept the model small so that each fault stays readable. It has one access point, one router, one firewall and one load balancer, so each of those is a single point of failure. The access point uses an access port with one SSID. In production I would use a trunk and manage it in VLAN 30. Wi-Fi security, spanning tree and IPv6 are not modelled. Each case has one fault, and real incidents can have more. The troubleshooter gives a likely area to look at, not a certain diagnosis.

Design assumptions and sources are in the [technical notes](docs/technical-notes.md). Before real work, use the service manual and compatibility list for your exact hardware.

## Author

**Hussain Zia**, Mechatronics Engineering student, Bahria University, Karachi. [GitHub](https://github.com/hussainzia), [website](https://hussainzia.github.io/), [LinkedIn](https://www.linkedin.com/in/hussain-zia-24470a265)

## Licence

The code is under the [MIT licence](LICENSE). The Barlow fonts are under the [SIL Open Font License](assets/fonts/OFL-LICENSE.txt). This is an independent project and is not endorsed by CompTIA or any vendor.
