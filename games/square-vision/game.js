/* Square Vision — chess board square recognition trainer.
   Pure client-side: no build step, no dependencies, deploys as static files. */
(function () {
  "use strict";

  const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
  const RANKS = [1, 2, 3, 4, 5, 6, 7, 8];
  const GAME_DURATION = 60; // seconds
  const STORAGE_KEY = "chessForFaye.squareVision.v1";
  const PREFS_KEY = "chessForFaye.squareVision.prefs.v1";
  const MAX_HISTORY = 50;

  // --- DOM refs ---------------------------------------------------------
  const appEl = document.querySelector(".app");
  const boardWrap = document.querySelector(".board-wrap");
  const boardEl = document.getElementById("board");
  const ranksEl = document.getElementById("ranks");
  const filesEl = document.getElementById("files");
  const timeEl = document.getElementById("time");
  const targetEl = document.getElementById("target");
  const correctEl = document.getElementById("correct");
  const wrongEl = document.getElementById("wrong");

  const startOverlay = document.getElementById("startOverlay");
  const resultOverlay = document.getElementById("resultOverlay");
  const startBtn = document.getElementById("startBtn");
  const againBtn = document.getElementById("againBtn");
  const bestLine = document.getElementById("bestLine");

  const resultTitle = document.getElementById("resultTitle");
  const rCorrect = document.getElementById("rCorrect");
  const rWrong = document.getElementById("rWrong");
  const rAcc = document.getElementById("rAcc");
  const compareLine = document.getElementById("compareLine");
  const chartEl = document.getElementById("chart");
  const bestBadge = document.getElementById("bestBadge");

  const settingsBtn = document.getElementById("settingsBtn");
  const settingsPanel = document.getElementById("settings");
  const optCoords = document.getElementById("optCoords");
  const optFlip = document.getElementById("optFlip");
  const optSound = document.getElementById("optSound");
  const resetStats = document.getElementById("resetStats");

  // --- State ------------------------------------------------------------
  const state = {
    running: false,
    correct: 0,
    wrong: 0,
    timeLeft: GAME_DURATION,
    current: null,
    timer: null,
    flipped: false,
    showCoords: false,
    sound: true,
  };

  // --- Storage helpers --------------------------------------------------
  function loadHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveHistory(history) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(-MAX_HISTORY)));
    } catch (e) {
      /* storage may be unavailable (private mode); game still works in-memory */
    }
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ flipped: state.flipped, showCoords: state.showCoords, sound: state.sound })
      );
    } catch (e) {
      /* ignore */
    }
  }

  // --- Board ------------------------------------------------------------
  function squareColor(fileIndex, rank) {
    // a1 is a dark square; light when (file index + rank) is even.
    return (fileIndex + rank) % 2 === 0 ? "light" : "dark";
  }

  function displayOrder() {
    // Display order: top row first, left column first.
    return {
      ranks: state.flipped ? [...RANKS] : [...RANKS].reverse(),
      files: state.flipped ? [...FILES].reverse() : [...FILES],
    };
  }

  function buildBoard() {
    boardEl.innerHTML = "";
    const { ranks, files } = displayOrder();
    for (const rank of ranks) {
      for (const file of files) {
        const fileIndex = FILES.indexOf(file);
        const sq = document.createElement("button");
        sq.type = "button";
        sq.className = "square " + squareColor(fileIndex, rank);
        sq.dataset.square = file + rank;
        sq.setAttribute("aria-label", file + rank);
        sq.addEventListener("click", onSquareClick);
        boardEl.appendChild(sq);
      }
    }
    buildCoords();
  }

  function buildCoords() {
    // Coordinate labels live in gutters outside the board, aligned to it.
    ranksEl.innerHTML = "";
    filesEl.innerHTML = "";
    const { ranks, files } = displayOrder();
    for (const rank of ranks) {
      const d = document.createElement("div");
      d.className = "coord";
      d.textContent = rank;
      ranksEl.appendChild(d);
    }
    for (const file of files) {
      const d = document.createElement("div");
      d.className = "coord";
      d.textContent = file;
      filesEl.appendChild(d);
    }
  }

  // Size the board to fill the available space (limited by width or height,
  // whichever is smaller) so it never leaves big empty margins on tablets.
  function sizeBoard() {
    const cs = getComputedStyle(appEl);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const padBottom = parseFloat(cs.paddingBottom) || 0;
    const top = boardWrap.getBoundingClientRect().top; // space taken by header + HUD above
    const availW = window.innerWidth - padX;
    const availH = window.innerHeight - top - padBottom;
    const base = Math.min(availW, Math.max(availH, 0));
    const gutter = state.showCoords ? Math.round(Math.min(30, Math.max(15, base * 0.05))) : 0;
    let board = Math.min(availW - gutter, availH - gutter);
    board = Math.floor(Math.max(160, Math.min(board, 960)));
    const root = document.documentElement.style;
    root.setProperty("--board", board + "px");
    root.setProperty("--gutter", gutter + "px");
    root.setProperty("--col", board + gutter + "px");
    root.setProperty("--coord-size", Math.max(10, Math.round(gutter * 0.62)) + "px");
  }

  function squareEl(name) {
    return boardEl.querySelector('[data-square="' + name + '"]');
  }

  function flash(el, cls) {
    if (!el) return;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), 450);
  }

  // --- Sound (tiny Web Audio beep, no assets) ---------------------------
  let audioCtx = null;
  function beep(ok) {
    if (!state.sound) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = ok ? 660 : 180;
      gain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, audioCtx.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.16);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.18);
    } catch (e) {
      /* audio not available */
    }
  }

  // --- Targets ----------------------------------------------------------
  function nextTarget() {
    let next;
    do {
      const f = FILES[Math.floor(Math.random() * 8)];
      const r = RANKS[Math.floor(Math.random() * 8)];
      next = f + r;
    } while (next === state.current);
    state.current = next;
    targetEl.textContent = next;
  }

  // --- Gameplay ---------------------------------------------------------
  function onSquareClick(e) {
    if (!state.running) return;
    const sq = e.currentTarget;
    const name = sq.dataset.square;

    if (name === state.current) {
      state.correct++;
      flash(sq, "flash-correct");
      beep(true);
    } else {
      state.wrong++;
      flash(sq, "flash-wrong");
      flash(squareEl(state.current), "flash-reveal"); // show where it was
      beep(false);
    }
    updateScore();
    nextTarget();
  }

  function updateScore() {
    correctEl.textContent = state.correct;
    wrongEl.textContent = state.wrong;
  }

  function tick() {
    state.timeLeft--;
    timeEl.textContent = state.timeLeft;
    timeEl.classList.toggle("low", state.timeLeft <= 10);
    if (state.timeLeft <= 0) endGame();
  }

  function startGame() {
    state.running = true;
    state.correct = 0;
    state.wrong = 0;
    state.timeLeft = GAME_DURATION;
    state.current = null;
    updateScore();
    timeEl.textContent = state.timeLeft;
    timeEl.classList.remove("low");
    startOverlay.classList.add("hidden");
    resultOverlay.classList.add("hidden");
    nextTarget();
    clearInterval(state.timer);
    state.timer = setInterval(tick, 1000);
  }

  function endGame() {
    clearInterval(state.timer);
    state.running = false;
    targetEl.textContent = "—";

    const total = state.correct + state.wrong;
    const accuracy = total > 0 ? Math.round((state.correct / total) * 100) : 0;
    const result = {
      date: Date.now(),
      correct: state.correct,
      wrong: state.wrong,
      accuracy: accuracy,
    };

    const history = loadHistory();
    const previous = history.length ? history[history.length - 1] : null;
    history.push(result);
    saveHistory(history);

    showResults(result, previous, history);
  }

  // --- Results & progress ----------------------------------------------
  function showResults(result, previous, history) {
    resultOverlay.classList.remove("hidden");
    rCorrect.textContent = result.correct;
    rWrong.textContent = result.wrong;
    rAcc.textContent = result.accuracy + "%";

    const prevGames = history.slice(0, -1);
    const prevBest = prevGames.reduce((m, g) => Math.max(m, g.correct), 0);
    const allBest = Math.max(prevBest, result.correct);
    const isNewBest = history.length > 1 && result.correct > prevBest && result.correct > 0;
    const improved = previous && result.correct > previous.correct;

    // Achievement headline.
    if (isNewBest) resultTitle.textContent = "🏆 New personal best!";
    else if (improved) resultTitle.textContent = "📈 You improved!";
    else if (previous && result.correct === previous.correct && result.correct > 0)
      resultTitle.textContent = "✅ Matched your last game!";
    else resultTitle.textContent = "Time's up!";

    // Comparison vs previous game.
    if (!previous) {
      compareLine.innerHTML = "🎯 First game — this is your baseline. Beat it next time!";
    } else {
      const diff = result.correct - previous.correct;
      if (diff > 0) {
        compareLine.innerHTML =
          '<span class="up">▲ +' + diff + " more</span> than last game (" + previous.correct + ")";
      } else if (diff < 0) {
        compareLine.innerHTML =
          '<span class="down">▼ ' + diff + "</span> vs last game (" + previous.correct + "). Shake it off!";
      } else {
        compareLine.innerHTML = "Same as last game (" + previous.correct + "). Consistent!";
      }
    }

    bestBadge.textContent = "Best: " + allBest + (isNewBest ? " 🏆 NEW!" : "");
    renderChart(history);

    // Celebrate the result.
    if (result.correct > 0) {
      launchConfetti(isNewBest ? { count: 220, duration: 3000, power: 1.3 } : { count: 130, duration: 1900 });
    }
  }

  // --- Confetti (self-contained canvas, no dependencies) ----------------
  function launchConfetti(opts) {
    opts = opts || {};
    const duration = opts.duration || 1900;
    const count = opts.count || 130;
    const power = opts.power || 1;

    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999;";
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);

    const colors = ["#81b64c", "#f2c94c", "#e0594f", "#56a3d9", "#f4f4f2", "#c77dff"];
    const parts = [];
    for (let i = 0; i < count; i++) {
      parts.push({
        x: Math.random() * W,
        y: -20 - Math.random() * H * 0.4,
        size: (4 + Math.random() * 6) * power,
        color: colors[(Math.random() * colors.length) | 0],
        vx: (Math.random() - 0.5) * 2,
        vy: (2 + Math.random() * 3) * power,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        round: Math.random() < 0.5,
      });
    }

    let startTs = null;
    function frame(ts) {
      if (startTs === null) startTs = ts;
      const t = ts - startTs;
      const fade = t > duration ? Math.max(0, 1 - (t - duration) / 500) : 1;
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.04;
        p.rot += p.vr;
        ctx.globalAlpha = fade;
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        }
        ctx.restore();
      }
      if (t < duration + 500) requestAnimationFrame(frame);
      else canvas.remove();
    }
    requestAnimationFrame(frame);
  }

  function renderChart(history) {
    chartEl.innerHTML = "";
    const recent = history.slice(-12);
    const max = Math.max(1, ...recent.map((g) => g.correct));
    recent.forEach((g, i) => {
      const bar = document.createElement("div");
      bar.className = "bar" + (i === recent.length - 1 ? " is-latest" : "");
      bar.style.height = Math.max(3, (g.correct / max) * 100) + "%";
      bar.title = g.correct + " correct";
      if (i === recent.length - 1) {
        const cap = document.createElement("span");
        cap.className = "cap";
        cap.textContent = g.correct;
        bar.appendChild(cap);
      }
      chartEl.appendChild(bar);
    });
  }

  function renderBestLine() {
    const history = loadHistory();
    if (!history.length) {
      bestLine.textContent = "";
      return;
    }
    const best = history.reduce((m, g) => Math.max(m, g.correct), 0);
    bestLine.innerHTML = "Games played: <strong>" + history.length + "</strong> · Best: <strong>" + best + "</strong>";
  }

  // --- Settings & prefs -------------------------------------------------
  function applyPrefs() {
    document.body.classList.toggle("show-coords", state.showCoords);
    optCoords.checked = state.showCoords;
    optFlip.checked = state.flipped;
    optSound.checked = state.sound;
  }

  function initPrefs() {
    const p = loadPrefs();
    state.flipped = !!p.flipped;
    state.showCoords = p.showCoords !== false; // default on
    state.sound = p.sound !== false; // default on
    applyPrefs();
  }

  // --- Wiring -----------------------------------------------------------
  startBtn.addEventListener("click", startGame);
  againBtn.addEventListener("click", startGame);

  settingsBtn.addEventListener("click", () => {
    settingsPanel.classList.toggle("hidden");
    sizeBoard(); // opening/closing the panel changes available height
  });

  optCoords.addEventListener("change", () => {
    state.showCoords = optCoords.checked;
    document.body.classList.toggle("show-coords", state.showCoords);
    sizeBoard(); // gutters appear/disappear
    savePrefs();
  });

  optFlip.addEventListener("change", () => {
    state.flipped = optFlip.checked;
    buildBoard();
    sizeBoard();
    savePrefs();
  });

  optSound.addEventListener("change", () => {
    state.sound = optSound.checked;
    savePrefs();
  });

  resetStats.addEventListener("click", () => {
    if (confirm("Clear all saved progress on this device?")) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (e) {
        /* ignore */
      }
      renderBestLine();
      settingsPanel.classList.add("hidden");
    }
  });

  // --- Boot -------------------------------------------------------------
  initPrefs();
  buildBoard();
  renderBestLine();
  sizeBoard();
  // Re-fit whenever the viewport changes.
  let resizeRaf = null;
  function onResize() {
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(sizeBoard);
  }
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);
})();
