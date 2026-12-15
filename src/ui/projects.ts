// The Project block in the side bar: the player's projects, and the blocks of
// the open one. A click opens a project or block; ✎ renames, ✕ deletes after
// a confirm. Opened with the Project button, closed with ✕ or Esc.

import type { ProjectStore } from "../projects";
import { button, h } from "./dom";

export interface ProjectHandlers {
  openProject(index: number): void;
  newProject(): void;
  renameProject(index: number): void;
  removeProject(index: number): void;
  openBlock(index: number): void;
  addBlock(): void;
  renameBlock(index: number): void;
  removeBlock(index: number): void;
  /** Closes the block. */
  close(): void;
}

export class ProjectPanel {
  readonly el: HTMLElement;
  private readonly projects: HTMLElement;
  private readonly blocks: HTMLElement;
  private readonly blocksHead: HTMLElement;
  private recording = false;

  constructor(private readonly handlers: ProjectHandlers) {
    this.projects = h("div", { class: "my-beats" });
    this.blocks = h("div", { class: "my-beats" });
    this.blocksHead = h("h3", { class: "my-beats-head" }, "Blocks");
    this.el = h(
      "section",
      { class: "beats-panel project-panel", "aria-label": "Project" },
      h("div", { class: "beats-head" }, h("h2", {}, "Projects"), button("✕", "Close (Esc)", () => handlers.close(), "small close-panel")),
      this.projects,
      button("+ Project", "Start a new, empty project", () => handlers.newProject(), "add-entry"),
      this.blocksHead,
      this.blocks,
      button("+ Block", "Add an empty block and open it", () => handlers.addBlock(), "add-entry"),
      h(
        "p",
        { class: "beats-hint" },
        "Drums and Piano edit the open block. Pick a beat to fill it with a copy. Each project keeps its own tempo, kit and sounds.",
      ),
    );
    this.el.hidden = true;
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  show(open: boolean): void {
    this.el.hidden = !open;
  }

  /** Lists the projects and the open project's blocks; the open ones are lit. */
  showStore(store: ProjectStore): void {
    const project = store.projects[store.current];
    const row = (
      name: string,
      open: boolean,
      what: string,
      onOpen: () => void,
      onRename: () => void,
      onRemove: () => void,
      canRemove: boolean,
    ) => {
      const pick = button(name, open ? `“${name}” is open` : `Open “${name}”`, onOpen, `my-beat${open ? " on" : ""}`);
      const remove = button("✕", canRemove ? `Delete “${name}”` : `A project needs at least one ${what}`, onRemove, "small");
      if (!canRemove) remove.dataset.keep = "true";
      return h("div", { class: "my-beat-row" }, pick, button("✎", `Rename “${name}”`, onRename, "small"), remove);
    };
    this.projects.replaceChildren(
      ...store.projects.map((p, i) =>
        row(
          p.name,
          i === store.current,
          "project",
          () => this.handlers.openProject(i),
          () => this.handlers.renameProject(i),
          () => this.handlers.removeProject(i),
          store.projects.length > 1,
        ),
      ),
    );
    this.blocksHead.textContent = `Blocks in “${project.name}”`;
    this.blocks.replaceChildren(
      ...project.blocks.map((b, i) =>
        row(
          b.name,
          i === project.open,
          "block",
          () => this.handlers.openBlock(i),
          () => this.handlers.renameBlock(i),
          () => this.handlers.removeBlock(i),
          project.blocks.length > 1,
        ),
      ),
    );
    this.updatePicks();
  }

  /** Nothing opens while recording. */
  setRecording(recording: boolean): void {
    if (recording === this.recording) return;
    this.recording = recording;
    this.updatePicks();
  }

  /** While recording every button but ✕ is off; otherwise only the ✕ of a last project or block. */
  private updatePicks(): void {
    for (const el of this.el.querySelectorAll<HTMLButtonElement>("button:not(.close-panel)")) {
      el.disabled = this.recording || el.dataset.keep === "true";
    }
  }
}
