# Roadmap

keyjam is built in phases. Each phase is a separate, playable version and
its own pull request.

## v1: drums and looper (this version)

- [x] 16 drum pads on `1234 / QWER / ASDF / ZXCV` (TR-808 samples)
- [x] Metronome, tempo 40–240 BPM (default 90)
- [x] Looper: 1, 2 or 4 bars, one-bar count-in, layers, undo, clear
- [x] Quantize to 1/16 notes (on by default, can be turned off)
- [x] Published on GitHub Pages

## v1.5: latency, layers and kit

Three pull requests, in this order.

**Latency**
- [x] Show the latency the browser reports; warn when it's high (Bluetooth)
- [x] Ask for the smallest audio buffer; soft clipper instead of a compressor (no look-ahead delay)
- [x] Record hits where the player heard them (latency + handler delay), with a
      saved ±100 ms latency offset
- [ ] **Open question:** does the "build-up" on sounds go away with wired
      headphones or speakers instead of Bluetooth?

**Layers (v1.5a)**
- [x] Side bar *Layers* next to the pads (below them on narrow screens): a card
      per layer with name, mini timeline of hits, mute (M), solo (S), delete (✕).
      Mute works at once
- [x] Click a layer to edit it in a full-width grid below: 16 pad rows × 1/16
      columns, playhead. Click to add or remove a hit; scroll or drag on a hit to
      change its volume. Off-grid hits show in the nearest cell with a marker
- [x] `Ctrl+Z` undoes edits and deleted layers; `Backspace` still removes the last layer

**Kit (v1.5b)**
- [x] `Shift`+key or clicking a pad's name selects it; a *Sound* block in the side
      bar shows its settings
- [x] Choose any of the 116 TR-808 samples per pad, grouped by type, with preview
- [x] Per pad: Pitch (±12 semitones), Tone, Length, Volume. Settings apply to
      recorded hits too
- [x] Kit and last loop saved in the browser (layers, hit volumes, mute/solo,
      tempo, loop length, latency offset), with *Reset kit*

## v1.6: mobile

Play and loop on an Android phone (Chrome), held upright, through the phone
speaker. The desktop layout and keys stay as they are. Two pull requests, in
this order; each is tested on the live site after merging.

**Touch pads and phone layout (v1.6a)**
- [x] A tap anywhere on a pad plays it. On touch screens a small ✎ button in
      the pad's corner selects its sound (the sound's name used to cover the
      middle of the pad, so a tap there selected instead of played)
- [x] Phone layout (screens up to 600 px wide): tempo −/+, metronome, Rec,
      Play, Undo and the count-in/status bar in a compact bar on top; the 16
      pads fill the rest of the screen. Loop length, quantize, Clear, Sound,
      Layers and latency go below
- [x] Sound starts on the first tap (on release too, not only on press) and
      comes back after switching apps
- [x] Tapped hits are recorded with the tap's timestamp, like key presses
- [x] No keyboard text on touch-only screens: key letters on pads, the key
      list, "Press any key", "Press Space", "Shift + key"
- [x] No zoom, text selection or long-press menu when tapping fast

**Home screen and screen on (v1.6b)**
- [ ] Add to home screen: icon, opens full screen, upright (needs internet)
- [ ] The screen stays on while the loop plays or records
- [ ] **Open question:** what latency does the phone speaker give on the real
      phone, and does recording line up without changing the offset?

**Later on mobile**
- [ ] Layer editor by touch: bigger cells, swipe to scroll, volume per hit
- [ ] Sound block by touch: reset a slider without double-clicking
- [ ] iPhone (Safari): sound with the silent switch on, starting sound, latency
- [ ] Landscape layout, and offline use

## v2: melody

For the computer and the phone alike. Three pull requests, in this order,
each merged when its checks pass.

**Piano and synth (v2a)**
- [x] `Tab`, or a Drums | Piano switch at the top, swaps the pads for a piano
- [x] Piano keys as in Musical Typing: `A S D F G H J K L ;` white,
      `W E T Y U O P` black, `Z`/`X` octave down/up
- [x] On a phone: two rows of one octave, the low one below; ◀ ▶ for the
      octave. Several fingers at once, and sliding from key to key
- [x] Simple synth with two sounds, bass and lead, each with its own octave.
      A note sounds while the key is held; chords work
- [x] Notes are recorded into layers with their length (quantized to 1/16
      with quantize on), saved, and shown on the layer cards; the piano
      lights up the notes the loop plays
- [x] Live keys and taps sound a steady time after the press, so timing
      feels even (also for the pads)

**Scales (v2b)**
- [x] Choose a root note and scale (major, minor, minor pentatonic). Keys in
      the scale light up on screen, the root in its own color; others are
      dimmed but playable. Starts in A minor pentatonic; remembered in the browser

**Export (v2c)**
- [x] Export a loop as WAV: one pass as you hear it (no metronome), with
      ringing sounds folded back onto the start so it loops without a seam

**Instruments (v2d)**
- [x] Eight more synth instruments next to Bass and Lead: E-piano, Organ,
      Pad, Strings, Pluck, Bells, Sub bass, Acid bass. Made in the browser,
      nothing to download
- [x] Pick one in a menu above the piano (on a phone too), or with `1`–`9`
      and `0` in piano mode; each keeps its own octave
- [x] Notes and keys colored by role: bass, chords (keys) or lead
- [x] A note let go during a slow attack (Pad, Strings) fades out from where
      it was, instead of staying silent

**Shape the instrument (v2e)**
- [x] In piano mode the *Sound* block shows the chosen instrument with
      sliders: Tone (dull to bright), Attack (soft start), Release (ring on
      after letting go) and Volume. Double-click resets a slider
- [x] Settings belong to the instrument, so recorded notes follow them, as
      with the pads. Saved in the browser, with *Reset* per instrument

**Compose with the mouse (v2f)**
- [x] *+ Layer* in the Layers side bar adds an empty layer and opens it in
      the grid, playing or stopped (not while recording). It stays until
      deleted, is saved, and `Ctrl+Z` takes it away again
- [x] The loop length can change while every layer is empty
- [x] Beat numbers `1 2 3 4` per bar above the grid
- [x] Clicking an empty cell plays the sound once, at full volume

**Notes in the grid (v2g)**
- [ ] The grid follows Drums | Piano: in piano mode it shows the open layer
      with the piano's 17 rows, moving with the octave; notes outside them
      show as ▲ n / ▼ n
- [ ] Place a note with the chosen instrument: click, or drag right for its
      length. Click a note to remove it, drag up or down for volume, drag its
      right edge for length. Notes of other instruments show faint
- [ ] Cards with only notes open the grid

**Later**
- [ ] Triplets and swing
- [ ] A 1/32 grid
- [ ] Move notes and hits to another beat or pitch
- [ ] The grid on a phone, made for touch

## v3: RGB keyboard

- [ ] The same lighting on the real keyboard keys, plus a short flash on each press
- [ ] **Open question:** which keyboard (brand, model, operating system, RGB
      software, per-key lighting or zones). This decides the route: vendor
      SDK, OpenRGB with a small local bridge, or WebHID for QMK/VIA keyboards.

## Later

- [ ] Mute and unmute on the next bar (for live performance)
- [ ] Re-record a layer to replace it
- [ ] Save to a file and share

- [ ] Switch between drum kits
- [ ] Drop in your own samples
