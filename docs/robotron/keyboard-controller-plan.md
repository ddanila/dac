# Robotron keyboard controller: what is proved and what is left

The controller works in the museum as a [functional reference release](../../public/models/robotron-1715m/keyboard-controller-release.json).
Its reference board is fully routed, passes design-rule checks and runs the
standard S600 firmware in the digital model. Two things are not proved: that
the analog circuit meets its device limits, and how the photographed
historical board is wired in every detail.

The [workflow guide](keyboard-controller-progress.md) says where each kind of
fact is kept, and the [simulation guide](keyboard-controller-simulation.md)
explains the choice of tools. Results are in the core's
[analog reports](https://github.com/ddanila/dac-emulation/tree/main/verification/robotron-keyboard/analog/reports),
named here in `code`. Paths marked CAD are in the
[controller directory](https://github.com/ddanila/3d-models/tree/main/models/robotron-1715m/keyboard-controller)
of `3d-models`.

## What is proved

| Requirement | Evidence | Still missing |
| --- | --- | --- |
| Parts and schematic | CAD `evidence.json`, `component-evidence.json`, `generated/connectivity.json` | WR/RD differs between the specimen and published drawings. Substitutions and ROM contents are unknown |
| Reference board | CAD `reference/`, with pad, net and design-rule checks | Package fit, forming tolerances and enclosure fit |
| Historical board | CAD `route-evidence.json` and generated registration reports | Underside registration, unplaced parts, and complete data and clock paths |
| Digital behavior | [CPU bus acceptance](https://github.com/ddanila/dac-emulation/blob/main/verification/robotron-keyboard/digital/reports/cpu-bus/summary.json) and complete S600 captures | Every opcode, and U880 timing on a specimen |
| Host reception | `host-receive-edge`, `host-receiver-timing-review` | Onboard clock and reset, and U856 conditions |
| Coupled analog circuit | The reports below | Convergence, device models, clock, reset and supply recovery |
| Museum views | Manifests, sync checks and browser tests | These checks compare files. They cannot confirm a reading of a photograph |

## What blocks electrical qualification

### Results still change with the timestep

The finest pair of runs must agree within 10 mV at every node, and the
difference must not grow from the previous pair. Compare absolute time over
the whole window, with the same circuit, stimulus and models. Do not align
traces, leave out spans or relax the limit.

Over 1.16 ms after reset, every difference is below 3.2 mV and the firmware
records are identical. The gate still fails because differences grow on D1, D2,
D3, D5 and WR. The largest rises from 0.548 to 0.621 mV on D3
(`postreset-drain-refinements`).

- Letting pending HDL outputs drain at the same tick does not change the
  25 ns trajectory (`postreset-drain-complete`).
- The data-line peaks sit on falling edges. Their timing offsets match the
  sampled threshold crossings within 2.3 fs (`postreset-drain-clamp`). This
  points at delivery timing between ngspice and Icarus. It does not prove
  the cause.
- Logging each delivery leaves the full waveform unchanged
  (`postreset-delivery-complete`). Logging the sampled threshold decisions is
  proved only for the first 20 µs (`adc-decision-board`).

**Next:** record threshold decisions over the full 1.16 ms. Change the entry-time
clamp only if they show the cause, then repeat all three timesteps.

### No device model is admitted

| Part | What fails | What is needed |
| --- | --- | --- |
| Clock oscillator | The reference model misses U880 level or timing limits (`clock-acceptance`) | Switching behavior of the intended family. Keep К555ЛА3, D100D and DL000 separate |
| Reset | Setup time cannot be shown while the clock lacks valid rises (`board-host-rising-full-startup`) | A qualified clock, then reset and recovery tests |
| I8282 bus drivers | Linear drivers miss a minimum-supply guarantee, and both DC-only replacements fail under load (`bus-device-admission`, `bus-switching-candidates`) | Intel's enable-measurement convention and the shape of the internal drive |
| U880 and ROM outputs | CPU drivers fitted only to static limits fail data-valid timing (`u880-output-candidates`) | Independent current, voltage and switching limits |
| Serial driver, filter and cable | Several models fit equally well (`serial-path`) | Reverse recovery and the impedance of filter, cable and host |

`i8282-joint-constraints`, `i8282-slew-candidates` and `u880-slew-candidates`
bound the delays that remain possible. They are limits on a model, not
measurements. Matching firmware output or the emulator's clock frequency
does not admit a model. Neither does agreement between two solvers.

### Rollback of the coupled simulators

ngspice may reject a step after Icarus has advanced. The tests corrupt one
kind of private Icarus state, restore it and require the same waveform and
firmware afterwards.

| Coverage | State kinds |
| --- | --- |
| Full board review passed | Wires, signals, multiplexers, gates, arithmetic, reduction (`*-board-reviewed`) |
| Selected snapshots on the board | Memories, parameters (`memory-continue-controls`, `parameter-continue-controls`) |
| No accepted full board review retained | Raw wire strength, concatenation, resolvers, raw islands, scheduled assignments, callback lists, scopes, ports, continuous memory and parameter observation |

These reviews cover 20 µs. They do not establish general rollback, supply
recovery, or safe reuse of deleted objects.

The remaining kinds are not planned. Each would add evidence about the
simulator, while the failures above are in timing and device models. A run
with a forced retry gives the same firmware records over the full 1.16 ms
(`postreset-drain-complete`). Return to them if a retry changes a result or
a claim needs general rollback.

### Longer runs

Full keyboard-repeat captures are postponed. A single 1.16 ms run took over
two hours, so first settle convergence and measure the memory and disk needed.
A full run must then cover the complete S600 repeat with three timesteps and
forced retries.

Supply recovery needs its own test. Reset must be asserted and released under
rated supply and a valid clock before a restart counts as defined.

## What blocks the historical board

Use existing photographs and published sources first. Another specimen is a
comparison, and nearby traces alone do not assign a pad.

| Question | What to do | Observation that would settle it |
| --- | --- | --- |
| Underside registration | The hole rims cannot choose between the remaining transverse scales (CAD `reference/package-reviews/mount-hole-registration`) | An independent transverse dimension or sharper hole centres |
| BR1 clock link at A5 pin 6 | Follow overlapping photographs | Close-ups of complete joints, or continuity readings |
| BR2 reset link at A5 pin 26 | Match the photographed ends to pins | Joints that tell the two ends apart |
| WR/RD disagreement | Compare whole traces and keep drawing revisions separate | The connection at the CPU pins |
| Serial output to XT1 | Follow both R10 branches through L1 in CAD `review/connection-review.html` | Winding ends and cable contacts |
| R1, R2 and other discrete parts | Find lead entries. Body ends are not hole centres | Close-ups of hidden leads |
| X1 connector | Compare chambers with the EFS drawings | A view of the mating or termination side |
| ROM and timing | Continue with the standard S600 | Repeated ROM reads and raw clock, reset and serial captures |

Once registration passes, work in this order:

1. Correct placements, then recheck routes, joins between sides and clearances.
2. Fix R1's orientation and lead holes, then the A4–R1 SENSE paths.
3. Trace the branches from R1's common lead and the sensing transistors.
4. Finish bus, data, strobe, supply and clock paths, including L1–XT1, WR/RD
   and the ends of BR1 and BR2.

## Rules for new evidence

- Record the board, its orientation, how pins were numbered, the bridge, power
  and cable state, instrument settings, probe points, original files and
  repeated readings. Leave unknown fields unknown.
- Measure resistance and continuity on an unpowered, disconnected board.
  Populated circuits can mislead a continuity buzzer. Record the board with
  its bridges unmodified before opening any.
- Put observations into the CAD evidence files. Settle a terminal's identity
  before changing a pad or net, and keep rejected fits with the reason.
- The KiCad schematic owns parts, pins and nets. Each board variant owns its
  placement and copper. HDL owns chip behavior.
- Repeat an experiment only for a new hypothesis or new evidence.
