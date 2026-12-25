# Technical notes and sources

I checked the claims below against official or vendor pages on 25 December 2026. Data sheets change, so check the current version before you buy or replace anything.

## Exam objectives

The mapping uses the CompTIA Network+ N10-009 (V9) objectives. DHCP and DNS are objective 3.4, and media and transceivers are 1.5. Server hardware, RAID and hot swap do not appear in the objectives.

- [CompTIA Network+ certification page](https://www.comptia.org/en-us/certifications/network/)
- [N10-009 exam objectives, version 6.0 (PDF)](https://lecbyo.files.cmp.optimizely.com/download/35a7403ab73211ef9dcda6f347fbf652)

## Cable reach

| Claim in the lab | Source |
|---|---|
| 10GBASE-SR: 300 m on OM3, 400 m on OM4. 10GBASE-LR: 10 km on single-mode. Both use LC. | [Cisco 10GBASE SFP+ data sheet](https://www.cisco.com/c/en/us/products/collateral/interfaces-modules/transceiver-modules/data_sheet_c78-455693.html) |
| Passive SFP+ copper cables up to 5 m. Active ones are listed at 7 m and 10 m. | Same data sheet |
| 1000BASE-SX is for multimode. 1000BASE-LX reaches 10 km on single-mode. Some 1 Gb/s modules also work in 10 Gb/s ports. | [Cisco SFP data sheet](https://www.cisco.com/c/en/us/products/collateral/interfaces-modules/gigabit-ethernet-gbic-sfp-modules/datasheet-c78-366584.html) |
| 100GBASE-SR4 (MPO-12) and 100G SR1.2 BiDi (LC) both reach 100 m on OM4. PSM4 (MPO-12) and DR (LC) both reach 500 m on single-mode. | [Cisco 100GBASE QSFP data sheet](https://www.cisco.com/c/en/us/products/collateral/interfaces-modules/transceiver-modules/datasheet-c78-736282.html) |
| 10GBASE-T: 100 m on Cat6A. Cat6 is limited to about 55 m, and noise from neighbouring cables can cut that to about 37 m. | [Cisco 10GBASE-T white paper](https://www3-realm.cisco.com/en/US/prod/collateral/switches/ps5718/ps6021/white_paper_c11-609513.pdf), [Oracle switch installation guide](https://docs.oracle.com/cd/E60179_01/html/E60185/z400009b1404667.html) |
| 5 Gb/s: 100 m on Cat6. On Cat5e it can drop to 55 m in a noisy bundle. | [Sophos switch cabling guide](https://docs.sophos.com/nsg/switch/help/en-us/gettingStarted/cablingGuide/index.html) |
| PoE (802.3af) gives a device 13 W. PoE+ (802.3at) gives 25.5 W. | [Cisco and Panduit white paper](https://www.cisco.com/c/en/us/products/collateral/switches/catalyst-9000/nb-06-cat9000-panduit-cables-wp-cte-en.html) |

These are maximum figures. Connector loss, patch panels and dirty fibre ends reduce the usable distance. The 23 W access point is my own example value. The lab treats 1000BASE-SX on OM4 the same as on OM3.

## Hot swap

Hot-swap support belongs to a specific machine and configuration. These examples show how much it varies.

- Power supplies: Dell says that you can remove one supply without shutting down when two are set up as redundant. See [How to remove or replace a PSU](https://www.dell.com/support/kbdoc/en-us/000141313). Some high-power builds need both supplies, so they have no redundancy. Dell mentions this for the [PowerEdge R750xs](https://www.dell.com/support/contents/en-us/videos/videoplayer/how-to-replace-pdb-for-poweredge-r750xs/1703279594725945504).
- Power supplies in a larger GPU system: for the DGX H100 and H200, NVIDIA requires at least four other working supplies before you replace one with the system on. See the [DGX service manual](https://docs.nvidia.com/dgx/dgxh100-service-manual/psu-replacement.html).
- Memory: NVIDIA's [DIMM procedure](https://docs.nvidia.com/dgx/dgxh100-service-manual/dimm-replacement.html) starts with shutting the system down. Dell's [XE7440 procedure](https://dell.com/support/contents/en-et/videos/videoplayer/how-to-replace-the-memory-module-on-the-xe7440-sled-within-a-dell-emc-poweredge-xe7100/1691950146974976158) also powers the sled off and calls for ESD protection.
- Drives: many front bays are hot-swappable, but the DGX H100 [M.2 boot drive procedure](https://docs.nvidia.com/dgx/dgxh100-service-manual/m2-nvme-replacement.html) needs the system shut down. Dell requires a replacement of [equal or greater capacity](https://www.dell.com/support/kbdoc/en-us/000219642/vrtx-disk-replacement-procedere-for-vrtx-chassis).

The lab's rule for drives is hot-plug bay plus surviving redundancy. Its rule for power supplies is hot-plug supply plus enough remaining capacity:

```text
remaining capacity = rating per supply × (supplies fitted − 1)
hot swap allowed   = remaining capacity ≥ peak load, and the supply is hot-plug
```

## Network services

- DHCP relay: `ip helper-address` makes the router forward DHCP broadcasts to a server, and the relay fills in the giaddr field. See [Cisco's DHCP relay guide](https://www.cisco.com/en/US/docs/ios-xml/ios/ipaddr_dhcp/configuration/15-sy/dhcp-relay-agent.html).
- MTU black holes: the TCP handshake uses small packets and passes, then full-size packets disappear when ICMP "fragmentation needed" messages are blocked. See [RFC 2923](https://datatracker.ietf.org/doc/html/rfc2923) and [Cisco Meraki's MTU guide](https://documentation.meraki.com/Platform_Management/Dashboard_Administration/Troubleshooting_and_Support/Troubleshooting/Troubleshooting_MTU_Issues). A 1472-byte ping payload plus 28 bytes of headers makes a 1500-byte packet.
- Shallow and deep health checks: AWS describes [when to use each](https://aws.amazon.com/blogs/networking-and-content-delivery/choosing-the-right-health-check-with-elastic-load-balancing-and-ec2-auto-scaling/). A deep check that depends on something shared can take every server out at once, so I suggest a small local inference.
- Health checks: HAProxy takes a server out of rotation after a set number of failed checks, three by default, and keeps checking it. See the [HAProxy health check guide](https://www.haproxy.com/documentation/haproxy-configuration-tutorials/reliability/health-checks/).

## The robot's job

Finding pallets and fork pockets with cameras is a real task for warehouse robots. See [ifm and Kollmorgen's pallet detection example](https://www.ifm.com/ca/en/shared/successstories/reports/kollmorgen). Camera-based detection is not a safety function by default, as [Ultralytics explains](https://www.ultralytics.com/blog/computer-vision-amr-agv-autonomous-forklift), so in this lab the safety functions stay on the robot. Many real robots also run pallet detection on board. Using a shared service is the design choice that makes this network problem possible.

## The inspection robot

Robots already patrol data centres. Digital Realty has used ANYbotics robots for [visual, thermal and acoustic inspection](https://www.datacenterdynamics.com/en/news/digital-realty-deploying-anybotics-robot-dogs-in-swiss-data-center). IBM Research described a [robot that maps a data centre and monitors its temperature](https://dominoweb.draco.res.ibm.com/reports/rc25123.pdf) in 2011.

- The 18 to 27 °C range for air going into servers is [ASHRAE's recommendation](https://searchdatacenter.techtarget.com/definition/data-center-chiller) for class A1 to A4 equipment. High-density servers can have a narrower range, so check the server's own specification.
- IBM's [general guidelines](https://www.ibm.com/support/knowledgecenter/P8ESS/p8ebe/p8ebe_generalguidelines.htm) recommend filler panels in empty rack space to stop hot air from flowing back to the front.
- The 0.80 confidence limit, the 8 °C rise for a working server and all readings are my own values. A real robot would need limits measured on its own site.

## Design assumptions

- Each case has exactly one fault from a list of ten. "Causes that still fit" counts only those ten.
- Check times, five minutes per change and the number of waiting pallets are invented.
- In the MTU case, R1 is set not to send ICMP unreachable messages.

- Gateways are on R1 as bridge-domain interfaces, so one subnet can span both trunks. A multilayer switch with SVIs would do the same job.
- FW1 is transparent. It filters frames between R1 and the rack and has no gateway address in the robot path.
- LB1 is a reverse proxy with one arm in VLAN 20. It ends the robot's TLS session and opens its own connection to a GPU server, so replies always return through it.
- Firewall policy for robots: allow TCP 443 to `10.40.0.70`, ping to `10.40.0.70`, DNS to `10.40.0.66`, and DHCP to `10.40.0.66`. Drop the rest.
- `.internal` names are for private use and do not exist in public DNS.
- When the VLAN is wrong, the robot assigns itself a 169.254.x.x address. Some Linux network managers leave the interface with no address instead.

## Example configuration

These are illustrations in Cisco IOS style. I have not run them on hardware.

```text
! SW1: access point port
interface GigabitEthernet1/0/12
 description AP1
 switchport mode access
 switchport access vlan 10

! SW1: uplink to R1
interface TenGigabitEthernet1/1/1
 switchport mode trunk
 switchport trunk allowed vlan 10,30

! R1: robot gateway and DHCP relay
interface BDI10
 ip address 10.40.0.1 255.255.255.192
 ip helper-address 10.40.0.66
```
