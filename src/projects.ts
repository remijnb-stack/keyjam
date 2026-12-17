// Projects: the top level above the looper. A project has a name, one tempo,
// its own kit and instrument sounds, and its own blocks. A block is a loop of
// 1, 2 or 4 bars with layers and the piano's key, like a beat; Drums and Piano
// always edit the open block. Picking a beat fills the open block with a copy,
// so changing a block never touches My beats, and the other way round.
//
// Every project is kept in this browser under one key. What comes back is
// checked field by field, like the session; a broken project is dropped.

import { copyKit, DEFAULT_KIT, type Kit } from "./kit";
import { type MusicalKey, parseKey } from "./settings";
import type { SavedLoop } from "./looper/looper";
import { MAX_BPM, MIN_BPM, withLayerSounds } from "./looper/looper";
import { cleanName } from "./myBeats";
import { DEFAULT_KEY } from "./scales";
import { emptySong, parseSong, removeBlockFrom, type Song } from "./song";
import { parseInstruments, parseKit, parseLoop, type Session } from "./storage";
import { copyInstruments, DEFAULT_INSTRUMENTS, type Instruments } from "./synthSettings";

const KEY = "keyjam.projects.v1";
const DEFAULT_BPM = 90;

export interface Block {
  /** Never changes and never repeats within a project; the song refers to blocks by it. */
  id: number;
  name: string;
  loop: SavedLoop;
  /** The piano's root and scale while this block is open. */
  key: MusicalKey;
}

export interface Project {
  name: string;
  /** One tempo for the whole project: every block plays at it. */
  bpm: number;
  kit: Kit;
  instruments: Instruments;
  /** Never empty. */
  blocks: Block[];
  /** Index of the block Drums and Piano edit. */
  open: number;
  /** The blocks placed on the timeline. */
  song: Song;
}

export interface ProjectStore {
  /** Never empty. */
  projects: Project[];
  /** Index of the open project. */
  current: number;
}

const sameName = (a: string, b: string) => cleanName(a).toLowerCase() === cleanName(b).toLowerCase();
const clampBpm = (bpm: number) => Math.round(Math.min(MAX_BPM, Math.max(MIN_BPM, bpm)));

/** "Block 3": the first `base N` not taken yet. */
export function freeName(base: string, taken: readonly { name: string }[]): string {
  for (let n = 1; ; n++) {
    const name = `${base} ${n}`;
    if (!taken.some((t) => sameName(t.name, name))) return name;
  }
}

/** An empty loop of two bars at `bpm`. */
export function emptyLoop(bpm: number): SavedLoop {
  return { bpm, bars: 2, quantize: true, metronome: true, nextNumber: 1, layers: [] };
}

export function emptyBlock(id: number, name: string, bpm: number, key: MusicalKey = DEFAULT_KEY): Block {
  return { id, name, loop: emptyLoop(bpm), key: { ...key } };
}

/** An id no block in the project has. */
export function nextBlockId(project: Pick<Project, "blocks">): number {
  return Math.max(0, ...project.blocks.map((b) => b.id)) + 1;
}

/** A new project: the default kit and instrument sounds, and one empty block. */
export function newProject(name: string, bpm = DEFAULT_BPM): Project {
  return {
    name: cleanName(name),
    bpm,
    kit: copyKit(DEFAULT_KIT),
    instruments: copyInstruments(DEFAULT_INSTRUMENTS),
    blocks: [emptyBlock(1, "Block 1", bpm)],
    open: 0,
    song: emptySong(),
  };
}

/**
 * The first project, for a player who had a loop before projects existed:
 * their loop becomes Block 1, and their kit, instrument sounds and key come along.
 */
export function firstStore(session: Session, key: MusicalKey): ProjectStore {
  const bpm = session.loop?.bpm ?? DEFAULT_BPM;
  const loop = session.loop ? withLayerSounds(session.loop, session.instruments) : emptyLoop(bpm);
  const block: Block = { id: 1, name: "Block 1", loop, key: { ...key } };
  const project: Project = {
    name: "My project",
    bpm,
    kit: session.kit,
    instruments: session.instruments,
    blocks: [block],
    open: 0,
    song: emptySong(),
  };
  return { projects: [project], current: 0 };
}

/** Adds an empty block of `bars` bars at the end, in the key of the open one, and opens it. */
export function addBlock(project: Project, bars: SavedLoop["bars"] = 2): Block {
  const block = emptyBlock(nextBlockId(project), freeName("Block", project.blocks), project.bpm, project.blocks[project.open]?.key);
  block.loop.bars = bars;
  project.blocks.push(block);
  project.open = project.blocks.length - 1;
  return block;
}

/**
 * Removes a block, and takes it off the timeline; the last one can't go. When
 * it was open, the block before it opens (the next one for the first). False
 * when refused.
 */
export function removeBlock(project: Project, index: number): boolean {
  const block = project.blocks[index];
  if (project.blocks.length <= 1 || !block) return false;
  project.blocks.splice(index, 1);
  removeBlockFrom(project.song, block.id);
  if (project.open > index || project.open >= project.blocks.length) project.open = Math.max(0, project.open - 1);
  return true;
}

/** Removes a project; the last one can't go. The open one moves like a removed block's. */
export function removeProject(store: ProjectStore, index: number): boolean {
  if (store.projects.length <= 1 || !store.projects[index]) return false;
  store.projects.splice(index, 1);
  if (store.current > index || store.current >= store.projects.length) store.current = Math.max(0, store.current - 1);
  return true;
}

/**
 * Renames one of a list (blocks or projects). Refused (false) for an empty
 * name or one another entry already has, ignoring case and spaces.
 */
export function rename(list: { name: string }[], index: number, name: string): boolean {
  const clean = cleanName(name);
  if (!clean || !list[index]) return false;
  if (list.some((other, i) => i !== index && sameName(other.name, clean))) return false;
  list[index].name = clean;
  return true;
}

/** Whether a new entry may take this name in the list: not empty, not taken. */
export function nameFree(list: readonly { name: string }[], name: string): boolean {
  const clean = cleanName(name);
  return clean !== "" && !list.some((other) => sameName(other.name, clean));
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

function parseProject(value: unknown): Project | null {
  if (!isObject(value) || typeof value.name !== "string" || !Array.isArray(value.blocks)) return null;
  const name = cleanName(value.name);
  if (!name) return null;
  const bpm = clampBpm(typeof value.bpm === "number" && Number.isFinite(value.bpm) ? value.bpm : DEFAULT_BPM);
  const blocks: Block[] = [];
  for (const entry of value.blocks) {
    if (!isObject(entry) || typeof entry.name !== "string") continue;
    const blockName = cleanName(entry.name);
    const loop = parseLoop(entry.loop);
    if (!blockName || !loop || blocks.some((b) => sameName(b.name, blockName))) continue;
    // Blocks saved before the timeline (v3a) have no id.
    const saved = typeof entry.id === "number" && Number.isInteger(entry.id) && entry.id > 0 ? entry.id : 0;
    const id = saved && !blocks.some((b) => b.id === saved) ? saved : 0;
    blocks.push({ id, name: blockName, loop, key: parseKey(entry.key) });
  }
  for (const block of blocks) if (!block.id) block.id = nextBlockId({ blocks });
  if (blocks.length === 0) blocks.push(emptyBlock(1, "Block 1", bpm));
  const open = typeof value.open === "number" && Number.isInteger(value.open) && blocks[value.open] ? value.open : 0;
  const song = parseSong(value.song, new Set(blocks.map((b) => b.id)));
  const instruments = parseInstruments(value.instruments);
  // Layers saved before they kept their own sounds keep the ones they play now.
  for (const block of blocks) block.loop = withLayerSounds(block.loop, instruments);
  return { name, bpm, kit: parseKit(value.kit), instruments, blocks, open, song };
}

/** Projects from stored text; with nothing usable, `fallback` makes the first one. */
export function parseProjects(text: string | null, fallback: () => ProjectStore): ProjectStore {
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!isObject(data) || !Array.isArray(data.projects)) return fallback();
  const projects: Project[] = [];
  for (const entry of data.projects) {
    const project = parseProject(entry);
    if (project && !projects.some((p) => sameName(p.name, project.name))) projects.push(project);
  }
  if (projects.length === 0) return fallback();
  const current = typeof data.current === "number" && Number.isInteger(data.current) && projects[data.current] ? data.current : 0;
  return { projects, current };
}

export function loadProjects(fallback: () => ProjectStore): ProjectStore {
  try {
    return parseProjects(localStorage.getItem(KEY), fallback);
  } catch {
    return fallback();
  }
}

/** False when the browser wouldn't store them (private window, storage full). */
export function saveProjects(store: ProjectStore): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}
