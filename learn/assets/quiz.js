// Quiz: meerkeuzevragen met directe feedback. Herbruikbaar in elke les:
//
//   <div class="quiz" data-quiz='[{"q":"Vraag?","opts":["a","b","c"],"answer":1,"why":"Uitleg"}]'></div>
//
// Houd alle antwoorden even lang en wissel de plek van het goede antwoord.
(function () {
  function mount(el, questions) {
    el.classList.add("quiz");
    questions.forEach((item, qi) => {
      const q = document.createElement("div");
      q.className = "q";
      q.innerHTML = `<p><strong>${qi + 1}.</strong> ${item.q}</p>`;
      const opts = document.createElement("div");
      opts.className = "opts";
      const why = document.createElement("div");
      why.className = "why";
      item.opts.forEach((text, oi) => {
        const b = document.createElement("button");
        b.textContent = text;
        b.addEventListener("click", () => {
          opts.querySelectorAll("button").forEach((x) => x.classList.remove("ok", "bad"));
          if (oi === item.answer) { b.classList.add("ok"); why.textContent = "Goed. " + (item.why || ""); }
          else { b.classList.add("bad"); why.textContent = "Nog niet. Probeer een ander antwoord."; }
        });
        opts.appendChild(b);
      });
      q.appendChild(opts);
      q.appendChild(why);
      el.appendChild(q);
    });
  }
  window.Quiz = { mount };
  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-quiz]").forEach((el) => mount(el, JSON.parse(el.dataset.quiz)));
  });
})();
