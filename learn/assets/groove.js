// Groove-grid: een stappenraster van 1 maat (16 zestienden) dat drums speelt
// met een kleine synth in de browser. Herbruikbaar in elke les:
//
//   Groove.mount(element, {
//     bpm: 90,
//     rows: ["hat", "snare", "kick"],          // bovenste rij eerst, zoals in keyjam
//     pattern: { kick: [1, 11] },              // stappen 1–16 die aan staan
//     target: { kick: [1, 11], snare: [5, 13] }, // optioneel: controleer tegen dit doel
//     editable: true,                          // klikken zet stappen aan/uit
//     click: true,                             // metronoomtik op elke tel
//     bars: 2,                                 // 1 (standaard) of 2 maten; stappen lopen dan 1–32
//     soft: { snare: [8] },                    // stappen die zacht klinken (ghost notes)
//     dynamics: true,                          // klikken wisselt: uit → hard → zacht → uit
//   });                                        // target mag ook targetSoft hebben
(function () {
  const ROWS = {
    kick: { label: "Kick", key: "Z" },
    snare: { label: "Snare", key: "C" },
    hat: { label: "Hi-hat", key: "Q" },
    clap: { label: "Clap", key: "V" },
    openhat: { label: "Open hat", key: "W" },
  };
  const COUNT = ["1", "e", "en", "a", "2", "e", "en", "a", "3", "e", "en", "a", "4", "e", "en", "a"];

  let ctx = null;
  function audio() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  let noiseBuf = null;
  function noise(c) {
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = c.createBufferSource();
    s.buffer = noiseBuf;
    return s;
  }
  let vel = 1; // volume van de hit die nu gemaakt wordt
  function env(c, t, peak, decay) {
    peak *= vel;
    const g = c.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    g.connect(c.destination);
    return g;
  }
  const RAW = {
    kick(c, t) {
      const o = c.createOscillator();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      o.connect(env(c, t, 1, 0.45));
      o.start(t); o.stop(t + 0.5);
    },
    snare(c, t) {
      const n = noise(c), f = c.createBiquadFilter();
      f.type = "highpass"; f.frequency.value = 1200;
      n.connect(f); f.connect(env(c, t, 0.6, 0.2));
      n.start(t); n.stop(t + 0.25);
      const o = c.createOscillator();
      o.frequency.setValueAtTime(220, t);
      o.connect(env(c, t, 0.4, 0.1));
      o.start(t); o.stop(t + 0.12);
    },
    clap(c, t) {
      for (const dt of [0, 0.01, 0.022]) {
        const n = noise(c), f = c.createBiquadFilter();
        f.type = "bandpass"; f.frequency.value = 1500;
        n.connect(f); f.connect(env(c, t + dt, 0.5, 0.12));
        n.start(t + dt); n.stop(t + dt + 0.15);
      }
    },
    hat(c, t) {
      const n = noise(c), f = c.createBiquadFilter();
      f.type = "highpass"; f.frequency.value = 7000;
      n.connect(f); f.connect(env(c, t, 0.25, 0.05));
      n.start(t); n.stop(t + 0.06);
    },
    openhat(c, t) {
      const n = noise(c), f = c.createBiquadFilter();
      f.type = "highpass"; f.frequency.value = 6500;
      n.connect(f); f.connect(env(c, t, 0.22, 0.35));
      n.start(t); n.stop(t + 0.4);
    },
    click(c, t, accent) {
      const o = c.createOscillator();
      o.frequency.value = accent ? 1600 : 1000;
      o.connect(env(c, t, 0.15, 0.03));
      o.start(t); o.stop(t + 0.04);
    },
  };

  const VOICES = {};
  Object.keys(RAW).forEach((k) => (VOICES[k] = (c, t, v) => {
    vel = k === "click" ? 1 : (v ?? 1);
    RAW[k](c, t, k === "click" ? v : undefined);
    vel = 1;
  }));

  function mount(el, opts) {
    const bpm = opts.bpm || 90;
    const rows = opts.rows || ["hat", "snare", "kick"];
    const bars = opts.bars || 1;
    const N = 16 * bars;
    // state[r]: Map stap → "X" (hard) of "o" (zacht)
    const state = {};
    rows.forEach((r) => {
      state[r] = new Map();
      ((opts.pattern && opts.pattern[r]) || []).forEach((s) => state[r].set(s, "X"));
      ((opts.soft && opts.soft[r]) || []).forEach((s) => state[r].set(s, "o"));
    });
    let click = !!opts.click;

    el.classList.add("groove");
    if (opts.editable) el.classList.add("edit");
    const head = document.createElement("div");
    head.className = "row head";
    head.style.gridTemplateColumns = `4.5rem repeat(${N}, 1fr)`;
    head.innerHTML = "<span></span>" + Array.from({ length: N }, (_, i) => {
      const c = COUNT[i % 16];
      const label = bars > 1 && i % 16 === 0 ? `${i / 16 + 1}.1` : c;
      return `<span class="${i % 4 === 0 ? "beat" : ""}">${bars > 1 && i % 4 !== 0 ? "" : label}</span>`;
    }).join("");
    el.appendChild(head);

    const cells = {};
    rows.forEach((r) => {
      const row = document.createElement("div");
      row.className = "row";
      row.style.gridTemplateColumns = `4.5rem repeat(${N}, 1fr)`;
      const info = ROWS[r];
      row.innerHTML = `<span class="label">${info.label}<kbd>${info.key}</kbd></span>`;
      cells[r] = [];
      for (let s = 1; s <= N; s++) {
        const b = document.createElement("button");
        b.className = "cell" + ((s - 1) % 4 === 0 ? " down" : "") + (bars > 1 && s === 17 ? " bar" : "");
        b.dataset.v = r;
        b.setAttribute("aria-label", `${info.label} stap ${s} (${COUNT[(s - 1) % 16]})`);
        if (opts.editable) {
          b.addEventListener("click", () => {
            const cur = state[r].get(s);
            let nxt = cur ? null : "X";
            if (opts.dynamics && cur === "X") nxt = "o";
            if (nxt) { state[r].set(s, nxt); VOICES[r](audio(), audio().currentTime, nxt === "o" ? 0.3 : 1); }
            else state[r].delete(s);
            paint(); clearCheck();
          });
        } else b.tabIndex = -1;
        cells[r].push(b);
        row.appendChild(b);
      }
      el.appendChild(row);
    });

    const controls = document.createElement("div");
    controls.className = "controls";
    const play = document.createElement("button");
    play.className = "primary";
    play.textContent = "▶ Speel";
    controls.appendChild(play);
    const clickLbl = document.createElement("label");
    clickLbl.innerHTML = `<input type="checkbox" ${click ? "checked" : ""}> metronoom`;
    clickLbl.querySelector("input").addEventListener("change", (e) => (click = e.target.checked));
    controls.appendChild(clickLbl);
    const tempo = document.createElement("span");
    tempo.textContent = `${bpm} BPM`;
    controls.appendChild(tempo);
    let checkBtn = null;
    if (opts.target) {
      checkBtn = document.createElement("button");
      checkBtn.textContent = "Controleer";
      controls.appendChild(checkBtn);
      const reset = document.createElement("button");
      reset.textContent = "Leeg";
      reset.addEventListener("click", () => { rows.forEach((r) => state[r].clear()); paint(); clearCheck(); });
      controls.appendChild(reset);
    }
    el.appendChild(controls);
    const result = document.createElement("div");
    result.className = "result";
    el.appendChild(result);

    function paint() {
      rows.forEach((r) => cells[r].forEach((b, i) => {
        b.classList.toggle("on", state[r].has(i + 1));
        b.classList.toggle("soft", state[r].get(i + 1) === "o");
      }));
    }
    function clearCheck() {
      rows.forEach((r) => cells[r].forEach((b) => b.classList.remove("miss", "extra")));
      result.textContent = ""; result.className = "result";
    }
    if (checkBtn) {
      checkBtn.addEventListener("click", () => {
        clearCheck();
        let wrong = 0;
        rows.forEach((r) => {
          const want = new Map();
          (opts.target[r] || []).forEach((s) => want.set(s, "X"));
          ((opts.targetSoft && opts.targetSoft[r]) || []).forEach((s) => want.set(s, "o"));
          const strict = !!opts.dynamics;
          for (let s = 1; s <= N; s++) {
            const w = want.get(s), h = state[r].get(s);
            if (w && !h) { cells[r][s - 1].classList.add("miss"); wrong++; }
            else if (!w && h) { cells[r][s - 1].classList.add("extra"); wrong++; }
            else if (w && h && strict && w !== h) { cells[r][s - 1].classList.add("miss"); wrong++; }
          }
        });
        if (wrong === 0) { result.textContent = opts.okText || "Klopt precies. Luister er nog eens naar."; result.className = "result ok"; }
        else { result.textContent = `${wrong} ${wrong === 1 ? "vakje klopt" : "vakjes kloppen"} nog niet (rood omrand). Luister en probeer opnieuw.`; result.className = "result bad"; }
      });
    }
    paint();

    // Afspelen: stappen een fractie vooruit inplannen op de audioklok.
    let timer = null, next = 0, step = 0;
    const stepDur = 60 / bpm / 4;
    function tick() {
      const c = audio();
      while (next < c.currentTime + 0.1) {
        const s = step + 1;
        rows.forEach((r) => state[r].has(s) && VOICES[r](c, next, state[r].get(s) === "o" ? 0.3 : 1));
        if (click && step % 4 === 0) VOICES.click(c, next, step % 16 === 0);
        const at = next, idx = step;
        setTimeout(() => {
          rows.forEach((r) => cells[r].forEach((b, i) => b.classList.toggle("now", i === idx)));
        }, Math.max(0, (at - c.currentTime) * 1000));
        next += stepDur; step = (step + 1) % N;
      }
    }
    function stop() {
      clearInterval(timer); timer = null; play.textContent = "▶ Speel";
      rows.forEach((r) => cells[r].forEach((b) => b.classList.remove("now")));
    }
    play.addEventListener("click", () => {
      if (timer) return stop();
      document.dispatchEvent(new CustomEvent("groove:stop-others", { detail: el }));
      const c = audio(); next = c.currentTime + 0.05; step = 0;
      timer = setInterval(tick, 25); tick(); play.textContent = "■ Stop";
    });
    document.addEventListener("groove:stop-others", (e) => { if (e.detail !== el && timer) stop(); });
    return { state, stop };
  }

  window.Groove = { mount };
  // Automatisch: <div data-groove='{"bpm":90,...}'></div>
  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-groove]").forEach((el) => mount(el, JSON.parse(el.dataset.groove)));
  });
})();
