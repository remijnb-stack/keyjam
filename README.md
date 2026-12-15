# keyjam

Play drums and synth on your computer keyboard, and loop them.

keyjam is a small music toy to find out whether making beats is fun, before
spending money on software or gear. It runs in the browser (Chrome or Edge),
also on an Android phone; nothing to install.

**Play it:** https://remijnb-stack.github.io/keyjam/

## Playing

Press any key to start, then play the pads:

| Keys | Pads |
| --- | --- |
| `1` `2` `3` `4` | cymbal, conga low, conga high, clave |
| `Q` `W` `E` `R` | closed hat, open hat, maracas, cowbell |
| `A` `S` `D` `F` | rimshot, snare 2, tom low, tom high |
| `Z` `X` `C` `V` | kick, 808 boom, snare, clap |

The grid works like the 4×4 pads on a pad controller. The closed hat cuts off
the open hat, as on a real drum machine.

## Piano

Press `Tab` (or **Piano** at the top) to switch from the pads to a piano;
`Tab` again goes back to drums. The middle rows of the keyboard are the piano
keys, as in GarageBand's Musical Typing:

| Keys | Notes |
| --- | --- |
| `A` `S` `D` `F` `G` `H` `J` `K` `L` `;` | white keys, C up to the E an octave higher |
| `W` `E` `T` `Y` `U` `O` `P` | black keys |
| `Z` `X` | octave down / up |
| `1` … `9` `0` | pick one of the ten instruments |

A note sounds while you hold its key, and you can play chords. You can also
play the piano with the mouse, and slide from key to key.

Pick the instrument in the menu above the piano, or with the number keys;
each keeps its own octave. Each starts on the sound it's named after, and
you can give it any other sound (see below):

| Key | Starts as | |
| --- | --- | --- |
| `1` | Bass | plucky, round bass |
| `2` | Lead | bright, wide lead |
| `3` | E-piano | soft electric piano, dies away while held |
| `4` | Organ | drawbar organ, full while held |
| `5` | Pad | swells in slowly; for long chords |
| `6` | Strings | string section with vibrato |
| `7` | Pluck | short and plucked, even when held |
| `8` | Bells | bright bells that ring on |
| `9` | Sub bass | deep; best on headphones, a phone speaker barely plays it |
| `0` | Acid bass | squelchy, with a resonant filter |

They're all made by a small synth in the browser, so there's nothing to
download. Notes and the keys they light up are colored by what the
instrument is for: purple for bass, green for chords, pink for leads.

In piano mode the **Sound** block in the side bar shows the instrument you
play. Pick the sound it plays, grouped like the pads' samples (click one to
hear it on the scale's root):

| Group | Sounds |
| --- | --- |
| Bass | Bass, **Round bass** (warm, no pluck), **Wobble bass** (the filter opens and closes three times a second), Sub bass, **Dub sub** (soft, hangs on), **Square sub** (growly; a phone still plays some of it), Acid bass, **Square acid** (hollower), **Driven acid** (screams), **808 bass** (deep, drops into the note), **Reese bass** (two saws that churn) |
| Lead | Lead, **Square lead** (hollow, singing), **Screaming lead** (distorted), Pluck, **Soft pluck** (dull and gentle), **Glass pluck** (glassy and short), **Supersaw** (huge and wide), **Melodica** (reedy, with breath) |
| Chords | E-piano, **Bright e-piano** (more bite), **Tremolo e-piano** (the volume goes up and down), Organ, **Rock organ** (distorted, with a key click), **Bubble organ** (short, the reggae bubble), Pad, **Sweep pad** (the filter slowly opens and closes), **Air pad** (light, with breath), Strings, **Pizzicato strings** (plucked), **Slow strings** (a long swell), **Brass** (opens with a "bwah") |
| Guitar | **Clean guitar**, **Muted guitar** (short chops, the reggae skank), **Overdrive guitar** |
| Mallets | Bells, **Music box** (small and high), **Tubular bells** (low and long), **Marimba**, **Kalimba** |

So `4` can be a guitar instead of the organ. The instrument is then named
and colored after its sound, in the menu, the grid and the layer cards.
The guitars, the pizzicato strings and the kalimba are plucked strings the browser works out
itself; they die away while held, as a real string does.

Then shape it:

- **Tone**: duller or brighter (0% is the sound as made).
- **Attack**: how fast a note comes in, from a hard 2 ms to a slow 2 s swell.
- **Release**: how long a note rings on after you let go.
- **Volume**.
- **Drive**: saturation, from a little warmth to a gritty, distorted sound.
- **Reverb**: how much of the instrument goes into the room.
- **Delay**: how much of the instrument echoes, on the beat.

Picking another sound keeps Tone, Volume, Drive, Reverb and Delay, takes
Attack and Release from the new sound, and the octave only moves if the new
sound doesn't go there. Double-click a slider to reset it; **Reset** puts
the instrument back to the sound it's named after, as made. As with the
pads, the sound and the settings belong to the instrument, so notes you
already recorded follow them, and so do the beats. They're remembered in
this browser. The sound you pick isn't part of **Save as beat**, and
`Ctrl+Z` doesn't undo it.

Pick a root note and a scale (major, minor or minor pentatonic) above the
piano. Keys in the scale are bright and the root is yellow; the other keys
are dimmed but still play. It starts in A minor pentatonic, where any keys
you press sound good together. Your choice is remembered in this browser.

To move a whole loop to another key, use **▼** **▲** next to the root note,
or `←` `→` (with `Shift`: an octave). Every note in every layer moves a
semitone, muted layers too, and the root moves along, so A minor becomes
A♯ minor. Drums stay as they are. `Ctrl+Z` undoes a run of transposes in one
go. It works while the loop plays, not while recording, and a step that would
push a note out of range is skipped.

### Chord help

Press `C` (or **Chords** next to the instrument) to let one key play a whole
chord of the key you picked. The white-key row becomes the chords of the
scale, so every key sounds right:

| Keys | Chords | In A minor |
| --- | --- | --- |
| `A` `S` `D` `F` `G` `H` `J` | I to vii | Am, Bdim, C, Dm, Em, F, G |
| `K` `L` `;` | I, ii, iii an octave up | Am, Bdim, C |

Hold `Shift` for a seventh chord (Am7, Cmaj7, G7 …). The black keys rest.
Each white key shows the name of its chord, and while you hold one, a bar
on top of the keys marks the chord's notes. Chords stay within one octave,
turned over where needed, so going from one to the next sounds smooth. In
minor pentatonic the chords come from the full minor scale. Clicking a key
with the mouse plays its chord too. `C` again turns it off; it is
remembered in this browser. Recorded chords become ordinary notes, which you
can change in the grid. Chord help is for the computer keyboard; the phone
plays single notes.

### Chord guide

Above the piano keys, **Chords** picks a progression for the open block.
Only ones that fit its key are listed (six for major, six for minor and
minor pentatonic), shown with their chords, like *Pop · C G Am F* or
*Epic · Am F C G*. The strip then shows a chord per bar, with a playhead.
When the progression has more chords than the block has bars, the chords
get shorter (four chords in two bars: half a bar each); in a longer block it
repeats. Click a chord in the strip to pick another one there; the
progression is then your own. It belongs to the block, is saved with the
project, and `Ctrl+Z` undoes picking or changing it.

It plays nothing by itself; you play, in your own rhythm:

- With chord help on, the key of the chord that is now has a yellow frame,
  and the next one blinks just before it comes. Stopped, the first chord
  counts.
- **Follow** (or `V`) makes every chord key play the chord that is now, so
  you only play the rhythm. `K L ;` play it an octave up and `Shift` makes it
  a seventh chord. A chord played just before a change already gets the new
  one. Follow turns chord help on.

### Find chords for a riff

Record a riff (or draw it in the grid), then press **♫** on its layer card.
keyjam picks, per bar, the chord of the block's key that fits the notes
best: long notes and notes on the beat count most. Where the two halves of a
bar clearly want different chords, it gives each half its own. A bar without
notes keeps the chord before it. The chords become the block's progression,
shown in the chord guide, where you can change any of them; `Ctrl+Z` takes
them away again. The key itself isn't guessed, so set it first.

Notes you play while recording go into the layer, with how long you held
them, and quantize also snaps their length to 1/16 notes. A layer can hold
drums and notes together: switch with `Tab` while recording.

## On a phone

Hold the phone upright and tap to start. Tempo, metronome, **Rec**, **Play**
and **Undo** are on top and the pads fill the rest of the screen; tap a pad
anywhere to play it. Loop length, quantize, **Clear**, **Beats** and the side bar are
below the pads. Tap **✎** on a pad to change its sound.

**Piano** at the top swaps the pads for two rows of piano keys, the low
octave below. Play with several fingers, or slide along the keys; ◀ ▶ move
the octave, and the menu next to them picks the instrument.

Made for Chrome on Android; other phones may work too.

## Changing sounds

Press `Shift` + a pad's key, or click the sound name on a pad, to select it.
The **Sound** block in the side bar then shows that pad:

- Pick any of the 116 TR-808 recordings, grouped by type. Kicks, snares and
  cymbals were sampled at 5 × 5 knob positions on the real machine, so they
  show as a grid (for a kick: tone down, decay across). Click one to hear it.
- **Pitch** (±12 semitones; lower is also longer, like a sampler), **Tone**
  (from dull to as recorded), **Length** (fade the sound out sooner),
  **Volume**, **Drive** (saturation), **Reverb** (how much goes into the
  room) and **Delay** (how much echoes). Double-click a slider to reset it.

Every pad and instrument sends to the same reverb, so everything sounds like
it's played in one room, and to the same delay. The delay echoes a dotted
eighth note later (¾ of a beat), so the echoes bounce across the beat and
follow the tempo; each echo is a little quieter and duller than the last.
The effects are in WAV exports too.

Settings belong to the pad, so they also change what's already recorded on
it. **Reset kit** puts every pad back to its default sound. Close the block
with **✕** or `Esc`.

## Looping

| Key | What it does |
| --- | --- |
| `Space` | Start recording. When stopped, it counts in one bar first. Press again to keep what you played as a layer. |
| `Enter` | Play / stop |
| `Backspace` | Remove the last layer (or the one you're recording) |
| `Ctrl+Z` (`Cmd+Z`) | Undo: brings back edits, deleted layers or a cleared loop |
| `Esc` | Close the layer editor, the Sound block or the Beats block; with all closed, stop and clear everything |
| `M` | Metronome on / off |
| `B` | Open or close the Beats block |
| `↑` `↓` | Tempo ±1 BPM (with `Shift`: ±10) |
| `←` `→` | Transpose every note in the loop a semitone, root included (with `Shift`: an octave) |

Each time you record, your playing becomes a new layer on top of the loop.
The loop is 1, 2, 4, 8 or 16 bars long; pick the length before you record (or
before you fill a layer by hand).

## Beats

Press `B` (or **Beats**) for ready-made beats to start from: House, Techno,
Hip-hop, Trap, Electro, Breakbeat, Reggae and Dub, three of each. 1 is
basic, 2 is how the genre usually sounds, 3 is fuller; Reggae and Dub have
the three classic drum styles, One drop, Rockers and Steppers. Hover a
button to see its name.

Dub is reggae in an echo chamber: slow (72 BPM), with a deep sub bass and
sparse skanks, and the rimshot, snare and skank drifting off into the delay
and the reverb. Picking a Dub beat turns up **Delay** and **Reverb** on the
pads and instrument it uses (nothing else about your sounds changes), and
`Ctrl+Z` turns them back.

Picking a beat replaces your loop: its layers, tempo, loop length,
metronome, and the piano's root and scale. If the loop is playing it
switches at once and stays in time; if it's stopped, the beat starts
playing. `Ctrl+Z` brings back the loop you had (and, for Dub, the effects). You can't pick a beat while
recording.

Each part of a beat is its own layer: Kick, Snare/Clap, Hats, Percussion,
Bass, Chords (Acid in techno). Every layer opens in the editor; bass and
chords show their notes in piano mode. Beats play on your own kit and
instruments, so they follow the sounds you chose.
They leave out a lead, so there's room for you to play one.

**My beats**: name your loop under the built-in beats and press **Save as
beat** to keep it as one of your own: every layer with its mute and solo, the
tempo, loop length, metronome, and the piano's root and scale (not the kit or
how you shaped the instruments). Your beats are listed there and load like the
built-in ones. Saving under a name you already used asks before replacing it;
**✕** deletes one after asking. They're kept in this browser.

## Layers

The **Layers** side bar shows a card per layer with its hits on a mini
timeline. **M** mutes a layer, **S** solos it (only soloed layers play),
**✕** deletes it. Changes are heard at once.

Notes show as short bars on a card.

Click a card to open the layer in the editor below the pads: a column per
1/16 note, with the beat numbers above. In drum mode it has a row per pad.
Click an empty cell to add a hit (you hear it), click a hit to remove it, and
drag up or down (or scroll) on a hit to make it louder or softer. Hits recorded with quantize
off sit in their nearest cell, with a line showing where they really are.

In piano mode (`Tab`) the editor shows the layer's notes instead, on the same
17 rows as the piano, highest at the top; they move with the octave. Rows in
the scale are bright and the root is yellow, and each row shows its note and
the key that plays it. Notes above or below the rows show as **▲ n** or
**▼ n**; change the octave to see them.

- Press on an empty cell and drag right to draw a note (you hear it). A click
  draws one as long as the last note you drew (a beat, to start with).
- Click a note to remove it, drag up or down (or scroll) on it for volume,
  and drag its right edge to make it longer or shorter. A note stops at the
  loop end and at the next note on its row. A recorded note that runs past
  the loop end (it shows in two pieces) has no edge to drag. To move a note,
  remove it and draw it again.
- A note gets the instrument you chose, so one layer can hold several.
  Notes of other instruments show faint and can't be clicked; pick that
  instrument to edit them.

To make a beat with the mouse instead of recording, press **+ Layer**: it adds
an empty layer and opens it in the editor, while the loop plays or is
stopped. An empty layer stays until you delete it. The loop length can
change as long as every layer is empty.

**Quantize 1/16** snaps what you record to the nearest 1/16 note, so loops
sound tight even when your timing isn't. Turn it off to keep your exact timing.

Your projects are saved in this browser as you play, so they're still there
after a reload.

## Projects and blocks

Everything you make belongs to a project. A project has one tempo, its own
kit and instrument sounds, and its own **blocks**. A block is a loop of 1, 2
or 4 bars with its layers and the piano's root and scale. Drums and Piano
always edit the open block; the button left of **Drums | Piano** names the
open project and block, and opens the **Projects** block in the side bar
(`Esc` closes it).

- Click a project or block to open it; the loop stops. **+ Project** starts
  an empty project with the default sounds; **+ Block** adds an empty block
  in the open block's key and opens it.
- **✎** renames, **✕** deletes after asking. A project keeps at least one
  block, and there's always one project.
- Picking a beat fills the open block with a copy of it. Changing the block
  later never changes the beat, and the other way round. To add a beat as a
  new block, press **+ Block** first.
- Changing a sound (the kit or an instrument) changes it in the open project
  only, so another project keeps sounding as you left it.
- Nothing opens while you're recording.

Your loop from before projects existed became **Block 1** of **My project**,
with your kit, instruments and key.

## Song

**Song** (next to **Drums | Piano**) shows the open project's timeline: four
tracks of 16 bars, with the project's blocks above them. The pads or the
piano stay below, so you can play along; `Tab` still swaps them. Blocks on
different tracks sound together; on one track they can't overlap.

- Drag a block from the list onto a track to place it. Drag a placed block to
  move it, or with `Alt` held to copy it. Drag its right edge to make it
  repeat; a line shows where each repeat starts.
- Click a placed block to select it; `Delete` (or `Backspace`) removes it,
  `Ctrl+Z` takes back the last change to the song. Double-click opens the
  block in Drums or Piano.
- **M** and **S** mute and solo a track.
- A selected block gets its own **Placed block** settings in the side bar:
  **Key** ▼ ▲ moves its notes a semitone (drums stay; the block on the
  timeline shows e.g. **A→D**), **Volume** (up to 150%), **Fade in** and
  **Fade out** in beats (shaded on the block), **Pitch** (everything a
  semitone up or down, drums too, without changing the timing), and **Drive**,
  **Reverb** and **Delay**, added to each sound's own. Only that spot changes: the
  block itself, and its other spots, stay as they are. A copy (`Alt`+drag)
  takes the settings along; **Reset** puts them back. Double-click a slider
  to reset it.
- `Enter` (or **Play**) plays from bar 1 to the end of the last block and
  starts over. Click a bar number to play from that bar.
- **Recording over several bars:** drag over empty bars of a track (it rounds
  up to a block length: 1, 2, 4, 8 or 16 bars) and press `Space`. After a
  count-in you hear those bars of the song while you play, and a new block of
  that length lands on the track. `Space` keeps the take and goes on
  recording a new layer, `Enter` stops. `Ctrl+Z` takes it off the timeline;
  the block stays in the list.

Blocks can be 1, 2, 4, 8 or 16 bars long, in Drums and Piano too.

**⤓ WAV** at the top of the Song view saves the whole song as one WAV file,
as you hear it: muted tracks and layers stay silent and the metronome is left
out. It runs from bar 1 to the end of the last block, and on until the last
sound (a reverb, a long note) has rung out. The file is named after the
project, the tempo and the length.

## Saving a loop as a file

**⤓ WAV** in the **Layers** side bar saves one pass of the loop as a WAV
file, as you hear it: muted layers stay silent and the metronome is left out.
Sounds that ring past the end (a cymbal, a long note) are folded back onto
the start, so the file loops without a seam in other music software. On a
phone the file goes to your downloads.

## Latency

Sound reaches your ears a little after you press a key. The number at the
bottom of the page (**Latency … ms**) is what the browser reports for your
speakers or headphones. Wired headphones and laptop speakers are usually
10–40 ms; **Bluetooth is often 150–300 ms**, which makes drumming feel late,
and no app can remove that.

Because you play along with what you hear, keyjam records each hit at the
moment you were *hearing* when you pressed the key, so loops line up even
with some latency. If your recorded hits still land late, move **Latency
offset** to the right; early, to the left. The offset is saved in your
browser.

## Development

```bash
npm install
npm run dev     # local server with hot reload
npm run check   # type-check and tests
npm run build   # production build in dist/
```

Vite + TypeScript, no framework. Sound runs on the Web Audio API.

- `src/looper/looper.ts` is the looper's state and timing (tested, no browser APIs).
- `src/audio/` plays sounds, books loop events slightly ahead on the audio clock,
  and corrects recorded hits for latency (`latency.ts`).
- `src/input/keyboard.ts` maps keys to actions; `src/kit.ts` defines the pads and the
  default kit, `src/library.ts` the samples, `src/sound.ts` a pad's sound settings.
- `src/instruments.ts` has the notes, the ten instruments and how a synth sound is made,
  `src/synthSounds.ts` the sounds an instrument can play, `src/synthSettings.ts` which sound
  each instrument plays and how the player shaped it; `src/audio/synth.ts` plays
  a synth note, `src/audio/string.ts` works out a plucked string, `src/audio/effects.ts`
  makes the drive curve, the reverb's room and the delay's timing, and
  `src/audio/liveTiming.ts` keeps live playing evenly timed.
- `src/beats.ts` holds the built-in beats, written as readable step patterns, and turns
  one into a loop.
- `src/myBeats.ts` keeps the player's own beats in the browser.
- `src/song.ts` places blocks on the timeline, turns the song into sounds and plays it.
- `src/projects.ts` keeps the projects and their blocks in the browser and checks what it
  reads back; `src/storage.ts` checks a saved kit, instruments and loop (and reads the
  session from before projects).
- `src/ui/view.ts` draws the screen; `song.ts` the timeline, `projects.ts`, `beats.ts`, `sound.ts`, `instrument.ts` and `layers.ts` are the side bar,
  `editor.ts` the grid, `piano.ts` the piano.

Merging to `main` publishes the site to GitHub Pages. Plans are in
[`docs/ROADMAP.md`](docs/ROADMAP.md).

## Sounds

The drum sounds are the full set of 116 Roland TR-808 samples recorded by
Michael Fischer in 1994 and shared freely without licensing restrictions (see
[`public/samples/808/TR808.TXT`](public/samples/808/TR808.TXT) for the file
naming). They were trimmed of trailing silence for keyjam. Only the sounds in
use are downloaded.
