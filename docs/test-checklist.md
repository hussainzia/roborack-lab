# Manual test checklist

Open `index.html` directly from disk. Select **Reset the network** between cases.

## Healthy network

| Step | Expected result |
|---|---|
| Open the page with the network disconnected | The page loads fully. The browser console shows no errors. |
| Send a camera request | The marker reaches a GPU server and returns. The camera view shows two boxes. The console shows HTTP 200. |
| Send it again | The other GPU server answers. |
| Select DHCP lease, then step with Next hop | Five hops: Discover, relay, server, Offer, then Request and Ack. |
| Select DNS lookup | Three hops. The answer is 10.40.0.70. |
| Select a device in the diagram | Its role, layer and address appear in the device panel. |

## The robot's job

| Step | Expected result |
|---|---|
| Send a request on a healthy network | The robot drives to the dock, takes a pallet to storage and returns. The pallet count rises by one. |
| Send a request during an outage | The robot stops at the dock and the status says that it is waiting. |

## Cases

For each case, run the checks, make the fix, then select **Send six requests in a row**. The debrief should open.

| Case | Evidence that settles it | Fix |
|---|---|---|
| The robot drives, but sees nothing | Lookup returns 10.40.0.80, the VIP is 10.40.0.70 | DNS record 10.40.0.70 |
| Lost after a switch tidy-up | 169.254.87.23, port Gi1/0/12 in VLAN 30, no DHCP request in the log | VLAN 10 |
| Everyone lost it after a part swap | Uplink notconnect, 10GBASE-LR at one end and 10GBASE-SR at the other | Fit 10GBASE-LR |
| Still working, but an alarm is on | gpu1 DOWN, all six requests succeed | Restart gpu1 |
| An instant error for every robot | HTTP 503, both backends DOWN | Restart both servers |
| One robot cannot rejoin | 169.254.87.23, port in VLAN 10, log says no free leases | Release tablet leases |
| It stopped at midnight | Calling the VIP reports an expired certificate | Renew the certificate |
| Ping works, so is the network fine? | Port 443 times out, firewall deny counter rises | Allow TCP 443 |
| Small requests work, images hang | 1472-byte ping fails, 1372-byte ping works | MTU 1500 |
| Green dashboard, flickering detections | 3 of 6 requests fail, gpu1 returns 500 for a real image | Restart gpu1 |

| Step | Expected result |
|---|---|
| Open a case and send a request | The trace stays closed and does not name the failing device. |
| Follow "What should I check next?" until it says one cause is left | The count shows 1 of 10, and that cause is correct. |
| Name a cause that your evidence contradicts | The lab names the check that does not fit. |
| Run fewer than three checks | Reveal the answer stays disabled. |
| Send six requests before any change | The result counts as evidence and the case stays open. |
| Make a wrong change, then send six requests | The case stays open. |
| Restart only one server when both are down | The lab asks you to restore the spare first. |
| Save 999.1.1.1 as the DNS record | The lab rejects it. |
| Close a case | The debrief lists what each check ruled out. The report can be copied, or selected if copying is blocked. |
| Choose a hidden case | The title is "Hidden case" and no case is highlighted. |

## Inspection robot

| Patrol | Expected flag | Right decision |
|---|---|---|
| All normal | None | Settings are still untested |
| Green light, cool server | gpu1 warms the air by 3 °C | Send a real test image to gpu1 |
| Amber drive light | gpu1 drive lights | Check the slot, array and bay type |
| Amber power supply | gpu2 power supply lights | Compare the load with the other supply |
| Hot air at one rack | gpu2 air in is 31 °C | Look for a missing panel or blocked airflow |
| Unreadable label | R1 module label, 0.55 then 0.61, ask a person | Use a second source |

| Step | Expected result |
|---|---|
| Open the case "Everyone lost it after a part swap", then run the patrol "Current network lab" | The R1 uplink light is off and the label says 10GBASE-SR. |
| Open the case "Ping works, so is the network fine?", then run the same patrol | Only the two cool servers are flagged. The robot does not name the firewall. |
| Select each button on About this project | The matching part of the lab opens. |

## Fix a real problem

| Step | Expected result |
|---|---|
| Answer Yes, Yes, Yes, then "It waits and times out" | The result is a firewall or a missing route. Four facts are listed. |
| Select Back one step | The last question returns and its fact is removed. |
| Select Practise a case like this | The matching case opens in the network lab. |

## Addressing

| Step | Expected result |
|---|---|
| Enter 10.40.0.0/26, 10.40.0.64/27 and 10.40.0.96/28 with gateways .1, .65 and .97 | The plan works. The strip shows three blocks side by side. |
| Change the robot prefix to /27 | Error: 30 usable addresses, 51 needed. |
| Change the management network to 10.40.0.64 | Both servers and management report an overlap. |
| Change the server network to 10.40.0.70 | Error: not a /27 boundary. |
| Set a gateway to the broadcast address | Error: the gateway must be usable. |

## Maintenance

| Step | Expected result |
|---|---|
| RAM: select step 5 first | The lab refuses and names the first step. |
| RAM: do steps 1 to 4, then send a camera request in the network lab | gpu1 is powered off. gpu2 answers. |
| RAM: finish the job | Two servers are available again. |
| RAM: open the case "An instant error for every robot", then select step 1 | The lab stops you, because gpu2 is not healthy. |
| Drive: hot-plug bay with RAID 1 or RAID 5 | Hot swap. The array goes from Degraded to Rebuilding to Optimal. |
| Drive: internal bay | Cold service with a drain and power-down. |
| Drive: RAID 0 | Data loss and a restore from backup. No rebuild. |
| Power supply: 1,100 W load, two 1,400 W supplies | Hot swap with 300 W to spare. |
| Power supply: 1,500 W load, two 1,400 W supplies | Do not hot swap. Short by 100 W. |
| Power supply: 1,500 W load, three 1,400 W supplies | Hot swap. |

## Cabling

| Step | Expected result |
|---|---|
| Select Show my recommendation on each link | All three pass. |
| 300 m link: use SR at one end and LR at the other | Fails on wavelength and fibre mode. |
| 300 m link: OM3 with SR at both ends | Warning: rated to exactly 300 m. |
| 300 m link: OS2 with LR and MPO-12 | Fails. These optics use LC. |
| Access point: fibre | Fails. Fibre cannot carry PoE. |
| Access point: 802.3af | Fails. 13 W is less than 23 W. |

## Access and layout

| Step | Expected result |
|---|---|
| Use the Tab, Enter and Space keys only | Every control and diagram device can be reached and used, with a visible focus ring. |
| Narrow the window to 390 px | No sideways page scroll. Only the diagram and tables scroll sideways. |
| Turn on reduced motion in the operating system | The marker jumps between devices without animating. |
