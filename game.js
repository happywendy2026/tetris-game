(() => {
  const COLS = 10;
  const ROWS = 20;
  const BLOCK = 30;

  const PIECES = {
    I: { color: "#00e5ff", shape: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]] },
    O: { color: "#ffe066", shape: [[1, 1], [1, 1]] },
    T: { color: "#c77dff", shape: [[0, 1, 0], [1, 1, 1], [0, 0, 0]] },
    S: { color: "#69db7c", shape: [[0, 1, 1], [1, 1, 0], [0, 0, 0]] },
    Z: { color: "#ff6b6b", shape: [[1, 1, 0], [0, 1, 1], [0, 0, 0]] },
    J: { color: "#4dabf7", shape: [[1, 0, 0], [1, 1, 1], [0, 0, 0]] },
    L: { color: "#ff922b", shape: [[0, 0, 1], [1, 1, 1], [0, 0, 0]] },
  };

  const PIECE_KEYS = Object.keys(PIECES);
  const LINE_SCORES = [0, 100, 300, 500, 800];

  const boardCanvas = document.getElementById("board");
  const nextCanvas = document.getElementById("next");
  const boardCtx = boardCanvas.getContext("2d");
  const nextCtx = nextCanvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const levelEl = document.getElementById("level");
  const linesEl = document.getElementById("lines");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayMsg = document.getElementById("overlay-msg");
  const btnStart = document.getElementById("btn-start");

  let grid;
  let current;
  let nextType;
  let score;
  let level;
  let lines;
  let dropInterval;
  let lastTime;
  let acc;
  let state;
  let animId;

  function emptyGrid() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function randomType() {
    return PIECE_KEYS[(Math.random() * PIECE_KEYS.length) | 0];
  }

  function cloneMatrix(m) {
    return m.map((row) => row.slice());
  }

  function rotateMatrix(m) {
    const n = m.length;
    const out = Array.from({ length: n }, () => Array(n).fill(0));
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        out[x][n - 1 - y] = m[y][x];
      }
    }
    return out;
  }

  function createPiece(type) {
    const { color, shape } = PIECES[type];
    const matrix = cloneMatrix(shape);
    const size = matrix.length;
    return {
      type,
      color,
      matrix,
      x: ((COLS - size) / 2) | 0,
      y: 0,
    };
  }

  function collide(piece, offX = 0, offY = 0, mat = piece.matrix) {
    for (let y = 0; y < mat.length; y++) {
      for (let x = 0; x < mat[y].length; x++) {
        if (!mat[y][x]) continue;
        const nx = piece.x + x + offX;
        const ny = piece.y + y + offY;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && grid[ny][nx]) return true;
      }
    }
    return false;
  }

  function mergePiece(piece) {
    piece.matrix.forEach((row, y) => {
      row.forEach((cell, x) => {
        if (!cell) return;
        const gy = piece.y + y;
        const gx = piece.x + x;
        if (gy >= 0) grid[gy][gx] = piece.color;
      });
    });
  }

  function clearLines() {
    let cleared = 0;
    for (let y = ROWS - 1; y >= 0; y--) {
      if (grid[y].every((c) => c)) {
        grid.splice(y, 1);
        grid.unshift(Array(COLS).fill(null));
        cleared++;
        y++;
      }
    }
    if (cleared > 0) {
      lines += cleared;
      score += LINE_SCORES[cleared] * level;
      level = 1 + (lines / 10) | 0;
      dropInterval = Math.max(80, 800 - (level - 1) * 70);
      updateHUD();
    }
  }

  function spawn() {
    current = createPiece(nextType);
    nextType = randomType();
    drawNext();
    if (collide(current)) {
      gameOver();
    }
  }

  function lockPiece() {
    mergePiece(current);
    clearLines();
    spawn();
  }

  function move(dx) {
    if (state !== "playing") return;
    current.x += dx;
    if (collide(current)) current.x -= dx;
  }

  function softDrop() {
    if (state !== "playing") return;
    current.y++;
    if (collide(current)) {
      current.y--;
      lockPiece();
    } else {
      score += 1;
      updateHUD();
    }
    resetDropTimer();
  }

  function hardDrop() {
    if (state !== "playing") return;
    while (!collide(current, 0, 1)) {
      current.y++;
      score += 2;
    }
    lockPiece();
    resetDropTimer();
    updateHUD();
  }

  function rotate() {
    if (state !== "playing") return;
    const rotated = rotateMatrix(current.matrix);
    const kicks = [0, -1, 1, -2, 2];
    for (const k of kicks) {
      if (!collide(current, k, 0, rotated)) {
        current.matrix = rotated;
        current.x += k;
        return;
      }
    }
  }

  function ghostY() {
    const ghost = { ...current, matrix: current.matrix, y: current.y };
    while (!collide(ghost, 0, 1)) ghost.y++;
    return ghost.y;
  }

  function resetDropTimer() {
    acc = 0;
    lastTime = performance.now();
  }

  function updateHUD() {
    scoreEl.textContent = score;
    levelEl.textContent = level;
    linesEl.textContent = lines;
  }

  function drawCell(ctx, x, y, color, size, alpha = 1) {
    const px = x * size;
    const py = y * size;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(px + 1, py + 1, size - 2, size - 2);
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.fillRect(px + 2, py + 2, size - 6, 4);
    ctx.globalAlpha = 1;
  }

  function drawBoard() {
    boardCtx.fillStyle = "#12121f";
    boardCtx.fillRect(0, 0, boardCanvas.width, boardCanvas.height);

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x]) drawCell(boardCtx, x, y, grid[y][x], BLOCK);
      }
    }

    if (current && state === "playing") {
      const gy = ghostY();
      current.matrix.forEach((row, dy) => {
        row.forEach((cell, dx) => {
          if (!cell) return;
          drawCell(boardCtx, current.x + dx, gy + dy, current.color, BLOCK, 0.22);
        });
      });
      current.matrix.forEach((row, dy) => {
        row.forEach((cell, dx) => {
          if (!cell) return;
          drawCell(boardCtx, current.x + dx, current.y + dy, current.color, BLOCK);
        });
      });
    }

    boardCtx.strokeStyle = "rgba(255,255,255,0.04)";
    for (let x = 0; x <= COLS; x++) {
      boardCtx.beginPath();
      boardCtx.moveTo(x * BLOCK, 0);
      boardCtx.lineTo(x * BLOCK, ROWS * BLOCK);
      boardCtx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      boardCtx.beginPath();
      boardCtx.moveTo(0, y * BLOCK);
      boardCtx.lineTo(COLS * BLOCK, y * BLOCK);
      boardCtx.stroke();
    }
  }

  function drawNext() {
    nextCtx.fillStyle = "#12121f";
    nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
    const { shape, color } = PIECES[nextType];
    const cell = 22;
    const w = shape[0].length * cell;
    const h = shape.length * cell;
    const ox = (nextCanvas.width - w) / 2;
    const oy = (nextCanvas.height - h) / 2;
    shape.forEach((row, y) => {
      row.forEach((v, x) => {
        if (!v) return;
        nextCtx.fillStyle = color;
        const px = ox + x * cell;
        const py = oy + y * cell;
        nextCtx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
        nextCtx.fillStyle = "rgba(255,255,255,0.25)";
        nextCtx.fillRect(px + 2, py + 2, cell - 6, 4);
      });
    });
  }

  function loop(now) {
    animId = requestAnimationFrame(loop);
    drawBoard();
    if (state !== "playing") return;

    const dt = now - lastTime;
    lastTime = now;
    acc += dt;
    if (acc >= dropInterval) {
      acc = 0;
      current.y++;
      if (collide(current)) {
        current.y--;
        lockPiece();
      }
    }
  }

  function showOverlay(title, msg, btnText) {
    overlay.classList.remove("hidden");
    overlayTitle.textContent = title;
    overlayMsg.textContent = msg;
    btnStart.textContent = btnText;
  }

  function hideOverlay() {
    overlay.classList.add("hidden");
  }

  function startGame() {
    cancelAnimationFrame(animId);
    grid = emptyGrid();
    score = 0;
    level = 1;
    lines = 0;
    dropInterval = 800;
    nextType = randomType();
    updateHUD();
    drawNext();
    hideOverlay();
    state = "playing";
    spawn();
    resetDropTimer();
    animId = requestAnimationFrame(loop);
  }

  function pauseGame() {
    if (state === "playing") {
      state = "paused";
      showOverlay("已暂停", "按 P 或 Enter 继续", "继续");
    } else if (state === "paused") {
      hideOverlay();
      state = "playing";
      resetDropTimer();
    }
  }

  function gameOver() {
    state = "over";
    showOverlay("游戏结束", `得分 ${score} · 消除 ${lines} 行`, "再来一局");
  }

  btnStart.addEventListener("click", () => {
    if (state === "paused") {
      hideOverlay();
      state = "playing";
      resetDropTimer();
    } else {
      startGame();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.code === "Enter") {
      if (state === "idle" || state === "over") startGame();
      else if (state === "paused") {
        hideOverlay();
        state = "playing";
        resetDropTimer();
      }
      e.preventDefault();
      return;
    }
    if (e.code === "KeyP") {
      if (state === "playing" || state === "paused") pauseGame();
      e.preventDefault();
      return;
    }
    if (state !== "playing") return;

    switch (e.code) {
      case "ArrowLeft":
        move(-1);
        e.preventDefault();
        break;
      case "ArrowRight":
        move(1);
        e.preventDefault();
        break;
      case "ArrowDown":
        softDrop();
        e.preventDefault();
        break;
      case "ArrowUp":
        rotate();
        e.preventDefault();
        break;
      case "Space":
        hardDrop();
        e.preventDefault();
        break;
    }
  });

  document.querySelectorAll(".touch-controls button").forEach((btn) => {
    const action = btn.dataset.action;
    const handler = (e) => {
      e.preventDefault();
      if (state === "idle" || state === "over") {
        startGame();
        return;
      }
      if (state !== "playing") return;
      if (action === "left") move(-1);
      else if (action === "right") move(1);
      else if (action === "down") softDrop();
      else if (action === "rotate") rotate();
      else if (action === "drop") hardDrop();
    };
    btn.addEventListener("click", handler);
  });

  state = "idle";
  nextType = randomType();
  drawNext();
  showOverlay("俄罗斯方块", "按 Enter 或点击开始", "开始游戏");
  animId = requestAnimationFrame(() => {
    drawBoard();
  });
})();
