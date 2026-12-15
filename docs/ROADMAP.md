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
- [x] The grid follows Drums | Piano: in piano mode it shows the open layer
      with the piano's 17 rows, moving with the octave; notes outside them
      show as ▲ n / ▼ n
- [x] Place a note with the chosen instrument: click, or drag right for its
      length. Click a note to remove it, drag up or down for volume, drag its
      right edge for length. Notes of other instruments show faint
- [x] Notes stop at the loop end and at the next note on their row; one
      drag is one undo step; changes are heard at once, saved and exported
- [x] Cards with only notes open the grid

**Transpose (v2h)**
- [x] ▼ ▲ next to the root note, or `←` `→` (`Shift`: an octave), move every
      synth note in the loop a semitone, muted layers too; drums stay. The
      notes themselves change, so saving, beats and export follow
- [x] The root moves along (A minor → A♯ minor); the scale stays
- [x] Transposes back to back are one undo step, which also brings back the root
- [x] Works while playing, not while recording; with no notes only the root
      moves. A step that would push a note past MIDI 0–127 is refused and its
      button greyed out

**Sounds for the instruments (v2i)**
- [x] The number keys are ten instruments, like the 16 pads: each plays a
      sound the player picks, and starts on the one it's named after
- [x] The *Sound* block in piano mode picks it, grouped as Bass, Lead,
      Chords, Guitar and Mallets; a click picks the sound and plays the
      scale's root on it. On a phone too
- [x] Ten new sounds: Clean, Muted and Overdrive guitar, 808 bass, Reese
      bass, Supersaw, Melodica, Brass, Marimba and Kalimba. Made in the
      browser: a plucked string (Karplus–Strong), distortion, noise for
      breath and mallets, and a pitch drop
- [x] An instrument is named and colored after its sound: in the menu, the
      grid and the layer cards
- [x] Another sound keeps Tone and Volume, takes Attack and Release from the
      new sound, and moves the octave only if the new sound doesn't go there.
      *Reset* puts the instrument back to its own sound, as made
- [x] As with the pads: remembered in the browser, recorded notes and beats
      follow it, not in *Save as beat*, not undone by `Ctrl+Z`

**More of each sound (v2j)**
- [x] Two variants of each of the first ten sounds, right after it in its
      group: Round and Wobble bass, Dub and Square sub, Square and Driven
      acid, Square and Screaming lead, Soft and Glass pluck, Bright and
      Tremolo e-piano, Rock and Bubble organ, Sweep and Air pad, Pizzicato
      and Slow strings, Music box and Tubular bells. 40 sounds in all
- [x] Two new building blocks in the synth: a wobble (the filter moves up
      and down) and a tremolo (the volume does)
- [x] A note the loop plays that is shorter than its attack now swells in,
      instead of staying silent until it is let go

**Later**
- [ ] More sounds: FM bass, Chiptune, Flute, Rave stab, Dub chord, Choir,
      Vibraphone, Steel drum, Harp, Clavinet
- [ ] Triplets and swing
- [ ] A 1/32 grid
- [ ] Move notes to another beat or pitch
- [ ] The grid on a phone, made for touch
- [ ] Lead and Organ that sound more acoustic (warmer, less electronic)

## v2.5: Beats

Ready-made beats to start from, and saving your own. Two pull requests, in
this order.

**Beats (v2.5a)**
- [x] 21 built-in beats: House, Techno, Hip-hop, Trap, Electro, Breakbeat
      and Reggae, three of each (1 basic, 2 typical, 3 fuller). Reggae:
      1 One drop, 2 Rockers, 3 Steppers, counted fast with an electric
      piano skank
- [x] A *Beats* block in the side bar, opened with `B` or a *Beats* button,
      closed with ✕ or `Esc`. On a phone the button sits below the pads
- [x] Picking a beat replaces the whole loop: layers, tempo, loop length,
      metronome, and the piano's root and scale. `Ctrl+Z` brings the previous
      loop back with all of those. Quantize stays as it is
- [x] A named layer per part: Kick, Snare/Clap, Hats, Percussion, Bass,
      Chords (or Acid). Every layer edits in the grid: drums in drum mode,
      bass and chords in piano mode (since v2g)
- [x] Drums, a bass line and where it fits chords or stabs; no lead, so
      there's room to play. Beats use the player's kit and never change it
- [x] Swing, trap hat rolls and accents are written into the beat
- [x] Playing: switches at once and stays in time; stopped: starts at once.
      Can't be picked while recording

**My beats (v2.5b)**
- [x] *Save as beat* saves the whole loop as it is now under a name (layers,
      mute and solo, tempo, loop length, metronome, root and scale; not the
      kit or the instrument settings)
- [x] Own beats are listed under the built-in ones and load the same way; ✕
      deletes one after a confirm. Kept in this browser

## v3: projects and a timeline

Longer pieces than one loop, built from blocks on a timeline, with a block
able to play in another key. On a computer only (not the phone layout). Five
pull requests, in this order; each is playable on its own.

**Projects and blocks (v3a)**
- [x] Projects are the top level: a name, one tempo, its own kit and
      instrument sounds, and its own blocks. Several projects in this
      browser: new, open, rename, delete
- [x] A block is a loop of 1, 2 or 4 bars with layers and the piano's key.
      Drums and Piano edit the open block, and Play plays only that block.
      Picking a beat (built-in or My beats) fills the open block with a copy
- [x] The loop from before projects becomes Block 1 of a first project, with
      the kit, instruments and key

**Timeline (v3b)**
- [x] A third view, *Song*, in the switch (Drums | Piano | Song): four tracks
      with M and S, up to 16 bars, blocks snap to whole bars. The pads or
      the piano stay below it, so you can play along; `Tab` still swaps them
- [x] Drag a block from the list onto a track; drag a placed block to another
      bar or track; drag its right edge to repeat it; `Alt`+drag copies,
      `Delete` (or `Backspace`) removes, `Ctrl+Z` undoes. Double-click opens
      the block in Drums or Piano
- [x] Enter plays from bar 1 to the end of the last block and starts over;
      clicking a bar number starts there. One tempo for the whole project
- [x] Record in Song: drag over the bars of a track, press Space, hear those
      bars of the song with a count-in, and a new block of that length lands
      on the track. Blocks may also be 8 or 16 bars long (in Drums and Piano too)

**Key, volume and fades (v3c)**
- [x] Per placed block (in the side bar after a click): key ▼ ▲ in semitones
      (notes only, drums stay; the block shows e.g. "A→D"), volume (0–150%),
      fade in and fade out in beats. The block itself doesn't change
- [x] A long note that runs through a fade fades along with it

**Pitch and effects (v3d)**
- [x] Per placed block: pitch ±12 semitones, drums too, without changing the
      tempo; Drive, Reverb and Delay over the whole block, added to each
      sound's own

**Export (v3e)**
- [x] The whole project as one WAV: **⤓ WAV** in the Song view renders the
      song as you hear it (muted tracks silent, no metronome) from bar 1 to
      the end of its last block, and on until the last sound has rung out

**Not in v3:** chord help (one key plays a whole chord), the phone.

## v3.5: chord help

One key plays a whole chord of the chosen key, and help to play chord
progressions. On a computer only (not the phone layout). Three pull
requests, in this order, each merged when its checks pass.

**Chord keys (v3.5a)**
- [x] A *Chords* switch in piano mode, or `C`, for every instrument;
      remembered in this browser
- [x] `A S D F G H J` play the chords on degrees I–vii of the key, `K L ;`
      I ii iii an octave up; the black keys rest. `Shift` makes it a seventh
      chord. Minor pentatonic borrows the chords of the minor scale
- [x] Chords stay within one octave (inversions), no extra bass note. `Z`/`X`
      and `1`–`0` still work; clicking a key with the mouse plays its chord
- [x] The white keys show their chord's name; a held chord marks its notes
- [x] A recorded chord is ordinary notes in the layer; the grid stays notes

**Progressions as a guide (v3.5b)**
- [x] A strip above the piano with the open block's progression: a chord
      name per bar (or half bar) and a playhead. Pick, remove or change a
      chord there; one progression per block, saved with the project, `Ctrl+Z`
- [x] Only progressions that fit the block's key: Pop, Fifties, Sensitive,
      Rock, Jazz and Canon for major; Epic, Andalusian, Rise, Deep, Reggae
      and Dark for minor. In 1 or 2 bars the chords get shorter; in 8 or 16
      bars it repeats. *Save as beat* keeps it too
- [x] Guide: the key of the current chord lights up, the next one blinks
      just before the change. Stopped, the first chord counts as current
- [x] *Follow* (`V`): every chord key plays the current chord, so you only
      play the rhythm. `Shift` and `K L ;` still work
- [x] No chord names on the Song timeline

**Find chords for a riff (v3.5c)**
- [x] *Find chords* (♫ on the layer card) on a layer with notes in the open block
- [x] Per bar (or half bar) the chord of the block's key that fits the notes
      best; long notes and notes on the beat count more. The key itself is
      not guessed
- [x] The result becomes the block's progression, to change in the guide

**Not in v3.5:** rhythms in progressions, sus and other chord variants,
guessing the key, placing chords with the mouse in the grid, the phone.

## v4: RGB keyboard

- [ ] The same lighting on the real keyboard keys, plus a short flash on each press
- [ ] **Open question:** which keyboard (brand, model, operating system, RGB
      software, per-key lighting or zones). This decides the route: vendor
      SDK, OpenRGB with a small local bridge, or WebHID for QMK/VIA keyboards.

## Later

- [ ] Mute and unmute on the next bar (for live performance)
- [ ] Re-record a layer to replace it
- [ ] Save to a file and share
- [ ] A *Swing* knob for everything you play and record
- [x] Drive and reverb on every pad and instrument
- [x] An echo / delay effect
- [x] Dub beats: One drop, Rockers and Steppers at 72 BPM, which set Delay
      and Reverb on the pads and instrument they use (undo puts them back)

- [ ] Switch between drum kits
- [ ] Drop in your own samples
