import { describe, expect, it } from "vitest";
import { DEFAULT_KIT } from "./kit";
import { DEFAULT_INSTRUMENTS } from "./synthSettings";
import { Looper } from "./looper/looper";
import {
  addBlock,
  firstStore,
  freeName,
  nameFree,
  newProject,
  parseProjects,
  type ProjectStore,
  removeBlock,
  removeProject,
  rename,
} from "./projects";
import { DEFAULT_KEY } from "./scales";
import { place } from "./song";
import { parseSession } from "./storage";

const G_MAJOR = { root: 7, scale: "major" as const };

function recordedLoop() {
  const looper = new Looper();
  looper.bpm = 100;
  looper.bars = 1;
  looper.toggleRecord(0);
  looper.hit("kick", looper.timeAt(0));
  looper.noteOn("a", "bass", 40, looper.timeAt(1));
  looper.noteOff("a", looper.timeAt(2));
  looper.toggleRecord(looper.timeAt(3));
  return looper.exportLoop();
}

const fallback = (): ProjectStore => ({ projects: [newProject("Fallback")], current: 0 });

describe("projects", () => {
  it("starts a new project with the default sounds and one empty block", () => {
    const project = newProject("  Song   one ");
    expect(project.name).toBe("Song one");
    expect(project.kit).toEqual(DEFAULT_KIT);
    expect(project.kit).not.toBe(DEFAULT_KIT);
    expect(project.blocks).toHaveLength(1);
    expect(project.blocks[0]).toMatchObject({ name: "Block 1", key: DEFAULT_KEY });
    expect(project.blocks[0].loop.layers).toEqual([]);
    expect(project.open).toBe(0);
  });

  it("turns the loop from before projects into Block 1 of a first project, with its sounds and key", () => {
    const session = { ...parseSession(null), loop: recordedLoop() };
    const store = firstStore(session, G_MAJOR);
    expect(store.current).toBe(0);
    const [project] = store.projects;
    expect(project).toMatchObject({ name: "My project", bpm: 100, open: 0 });
    expect(project.kit).toBe(session.kit);
    expect(project.blocks[0]).toEqual({ id: 1, name: "Block 1", loop: session.loop, key: G_MAJOR });
  });

  it("gives layers from before they kept sounds the sounds their instruments play now", () => {
    const organ = { ...DEFAULT_INSTRUMENTS.bass, sound: "organ" as const };
    const old = recordedLoop();
    for (const layer of old.layers) delete layer.sounds;
    const session = { ...parseSession(null), loop: old, instruments: { ...DEFAULT_INSTRUMENTS, bass: organ } };
    expect(firstStore(session, G_MAJOR).projects[0].blocks[0].loop.layers[0].sounds).toEqual({ bass: organ });

    const project = { ...newProject("Old"), instruments: session.instruments };
    project.blocks[0].loop = old;
    const read = parseProjects(JSON.stringify({ projects: [project], current: 0 }), fallback);
    expect(read.projects[0].blocks[0].loop.layers[0].sounds).toEqual({ bass: organ });
  });

  it("with no loop from before, the first block is empty", () => {
    const store = firstStore(parseSession(null), DEFAULT_KEY);
    expect(store.projects[0].blocks[0].loop.layers).toEqual([]);
    expect(store.projects[0].bpm).toBe(90);
  });

  it("adds a block with a free number in the open block's key and opens it", () => {
    const project = newProject("Song");
    project.blocks[0].key = G_MAJOR;
    project.blocks.push({ ...project.blocks[0], name: "Block 2" });
    rename(project.blocks, 0, "Intro");
    const block = addBlock(project);
    expect(block.name).toBe("Block 1");
    expect(block.key).toEqual(G_MAJOR);
    expect(block.loop.bpm).toBe(project.bpm);
    expect(project.open).toBe(2);
    expect(freeName("Block", project.blocks)).toBe("Block 3");
  });

  it("removes a block but never the last one, and keeps the open block where it can", () => {
    const project = newProject("Song");
    addBlock(project);
    addBlock(project); // Block 1, 2, 3; 3 is open
    expect(removeBlock(project, 0)).toBe(true);
    expect(project.blocks.map((b) => b.name)).toEqual(["Block 2", "Block 3"]);
    expect(project.open).toBe(1);
    expect(removeBlock(project, 1)).toBe(true); // the open one: the one before opens
    expect(project.open).toBe(0);
    expect(removeBlock(project, 0)).toBe(false);
    expect(project.blocks).toHaveLength(1);
  });

  it("removes a project but never the last one", () => {
    const store: ProjectStore = { projects: [newProject("A"), newProject("B")], current: 1 };
    expect(removeProject(store, 1)).toBe(true);
    expect(store.current).toBe(0);
    expect(removeProject(store, 0)).toBe(false);
  });

  it("renames only to a free, non-empty name, ignoring case and spaces", () => {
    const list = [{ name: "Intro" }, { name: "Verse" }];
    expect(rename(list, 1, " intro ")).toBe(false);
    expect(rename(list, 1, "   ")).toBe(false);
    expect(rename(list, 1, "  Chorus  ")).toBe(true);
    expect(list[1].name).toBe("Chorus");
    expect(rename(list, 1, "CHORUS")).toBe(true); // its own name in other case
    expect(nameFree(list, "verse")).toBe(true);
    expect(nameFree(list, "intro")).toBe(false);
  });

  it("reads projects back unchanged", () => {
    const project = newProject("Song", 120);
    project.blocks[0] = { id: 1, name: "Intro", loop: recordedLoop(), key: G_MAJOR };
    place(project.song, 1, 2, 3, 5);
    addBlock(project);
    const store: ProjectStore = { projects: [newProject("Other"), project], current: 1 };
    expect(parseProjects(JSON.stringify(store), fallback)).toEqual(store);
  });

  it("drops broken projects and blocks, and falls back when nothing is left", () => {
    expect(parseProjects(null, fallback).projects[0].name).toBe("Fallback");
    expect(parseProjects("{not json", fallback).projects[0].name).toBe("Fallback");
    expect(parseProjects(JSON.stringify({ projects: [{ name: "" , blocks: [] }] }), fallback).projects[0].name).toBe("Fallback");

    const read = parseProjects(
      JSON.stringify({
        current: 7,
        projects: [
          { name: "Song", bpm: 999, open: 5, blocks: [{ name: "A", loop: recordedLoop() }, { name: "a", loop: recordedLoop() }, 3] },
          { name: "song", blocks: [] },
          { name: "Empty", blocks: [] },
        ],
      }),
      fallback,
    );
    expect(read.current).toBe(0);
    expect(read.projects.map((p) => p.name)).toEqual(["Song", "Empty"]);
    expect(read.projects[0]).toMatchObject({ bpm: 240, open: 0 });
    expect(read.projects[0].blocks.map((b) => b.name)).toEqual(["A"]);
    expect(read.projects[0].blocks[0].key).toEqual(DEFAULT_KEY);
    expect(read.projects[1].blocks.map((b) => b.name)).toEqual(["Block 1"]);
  });

  it("gives blocks from before the timeline an id, and drops placements of blocks that are gone", () => {
    const read = parseProjects(
      JSON.stringify({
        current: 0,
        projects: [
          {
            name: "Song",
            blocks: [{ name: "A", loop: recordedLoop() }, { id: 1, name: "B", loop: recordedLoop() }],
            song: { placements: [{ id: 1, block: 1, track: 0, bar: 0, bars: 2 }, { id: 2, block: 9, track: 1, bar: 0, bars: 2 }] },
          },
        ],
      }),
      fallback,
    );
    const [project] = read.projects;
    expect(project.blocks.map((b) => b.id)).toEqual([2, 1]);
    expect(project.song.placements.map((p) => p.id)).toEqual([1]);
  });

  it("deleting a block takes it off the timeline", () => {
    const project = newProject("Song");
    const second = addBlock(project, 4);
    expect(second.loop.bars).toBe(4);
    place(project.song, second.id, 0, 0, 4);
    place(project.song, project.blocks[0].id, 1, 0, 2);
    removeBlock(project, 1);
    expect(project.song.placements.map((p) => p.block)).toEqual([project.blocks[0].id]);
  });
});
