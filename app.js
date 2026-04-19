const STORAGE_KEY = "neon-hop-save";
const MAX_HISTORY = 6;

const canvas = document.querySelector("#gameCanvas");
const ctx = canvas.getContext("2d");
const stageFrame = document.querySelector("#stageFrame");

const els = {
  startBtn: document.querySelector("#startBtn"),
  resetBtn: document.querySelector("#resetBtn"),
  scoreValue: document.querySelector("#scoreValue"),
  comboValue: document.querySelector("#comboValue"),
  bestValue: document.querySelector("#bestValue"),
  perfectBar: document.querySelector("#perfectBar"),
  feverBar: document.querySelector("#feverBar"),
  perfectValue: document.querySelector("#perfectValue"),
  feverValue: document.querySelector("#feverValue"),
  perfectCountValue: document.querySelector("#perfectCountValue"),
  specialCountValue: document.querySelector("#specialCountValue"),
  rankValue: document.querySelector("#rankValue"),
  statusTitle: document.querySelector("#statusTitle"),
  statusText: document.querySelector("#statusText"),
  historyList: document.querySelector("#historyList"),
  historyItemTemplate: document.querySelector("#historyItemTemplate")
};

const saveState = loadSave();

const game = {
  width: 0,
  height: 0,
  dpr: Math.max(1, window.devicePixelRatio || 1),
  anchorX: 180,
  baseY: 420,
  cameraX: 0,
  cameraTargetX: 0,
  state: "idle",
  running: false,
  time: 0,
  score: 0,
  combo: 0,
  perfectChain: 0,
  perfectCount: 0,
  feverLandings: 0,
  specialCount: 0,
  screenShake: 0,
  flashText: "",
  flashTimer: 0,
  lastTimestamp: 0,
  pointerDown: false,
  charging: 0,
  particles: [],
  platforms: [],
  nextPlatformId: 1,
  currentPlatformId: null,
  targetPlatformId: null,
  player: {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 34,
    squash: 1,
    stretch: 1,
    rotation: 0,
    standPlatformId: null,
    trail: []
  }
};

function loadSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return raw || { bestScore: 0, history: [] };
  } catch {
    return { bestScore: 0, history: [] };
  }
}

function persistSave() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(saveState));
}

function resetRun() {
  game.running = false;
  game.state = "idle";
  game.time = 0;
  game.score = 0;
  game.combo = 0;
  game.perfectChain = 0;
  game.perfectCount = 0;
  game.feverLandings = 0;
  game.specialCount = 0;
  game.screenShake = 0;
  game.flashText = "";
  game.flashTimer = 0;
  game.lastTimestamp = 0;
  game.pointerDown = false;
  game.charging = 0;
  game.particles = [];
  game.platforms = [];
  game.nextPlatformId = 1;
  game.player.trail = [];
  seedPlatforms();
  syncHud();
  setStatus("按开始，先跳第一下", "按住舞台蓄力，松手起跳。稳一点找中心，连续 3 次完美会进入霓虹狂热。");
}

function seedPlatforms() {
  const start = createPlatform({
    centerX: game.anchorX,
    y: game.baseY,
    width: 128,
    type: "normal"
  });
  const second = buildNextPlatform(start);
  const third = buildNextPlatform(second);

  game.platforms = [start, second, third];
  game.currentPlatformId = start.id;
  game.targetPlatformId = second.id;
  game.cameraX = start.centerX - game.anchorX;
  game.cameraTargetX = game.cameraX;

  game.player.x = start.centerX;
  game.player.y = start.y - game.player.size / 2;
  game.player.vx = 0;
  game.player.vy = 0;
  game.player.rotation = 0;
  game.player.standPlatformId = start.id;
  game.player.squash = 1;
  game.player.stretch = 1;
}

function createPlatform(config) {
  return {
    id: game.nextPlatformId++,
    centerX: config.centerX,
    baseCenterX: config.centerX,
    y: config.y,
    width: config.width,
    baseWidth: config.width,
    height: 18,
    type: config.type,
    phase: Math.random() * Math.PI * 2,
    amplitude: config.amplitude || 0,
    speed: config.speed || 0,
    driftY: config.driftY || 0
  };
}

function buildNextPlatform(previous) {
  const typeRoll = Math.random();
  let type = "normal";
  let width = 96 + Math.random() * 34;

  if (typeRoll > 0.82) {
    type = "bonus";
    width = 90 + Math.random() * 18;
  } else if (typeRoll > 0.64) {
    type = "moving";
    width = 82 + Math.random() * 18;
  } else if (typeRoll > 0.48) {
    type = "pulse";
    width = 92 + Math.random() * 16;
  } else if (typeRoll > 0.34) {
    type = "tiny";
    width = 72 + Math.random() * 16;
  }

  const distance = 170 + Math.random() * 135 + Math.min(game.score * 1.5, 70);
  const y = clamp(previous.y + randomBetween(-54, 44), game.height * 0.42, game.height * 0.8);
  const platform = createPlatform({
    centerX: previous.baseCenterX + distance,
    y,
    width,
    type,
    amplitude: type === "moving" ? 24 + Math.random() * 14 : 0,
    speed: type === "moving" ? 1.1 + Math.random() * 1.2 : type === "pulse" ? 2 + Math.random() : 0
  });

  return platform;
}

function startRun() {
  resetRun();
  game.running = true;
  game.state = "ready";
  els.startBtn.textContent = "进行中";
}

function endRun() {
  game.running = false;
  game.state = "gameover";
  els.startBtn.textContent = "再来一局";

  const rank = getRank(game.score);
  setStatus(`结算：${rank}`, `这局拿了 ${game.score} 分。你已经摸到节奏了，但中心点还可以再贪一点。`);

  saveState.history.unshift({
    score: game.score,
    rank,
    combo: game.combo,
    perfectCount: game.perfectCount,
    when: formatTime()
  });
  saveState.history = saveState.history.slice(0, MAX_HISTORY);

  if (game.score > saveState.bestScore) {
    saveState.bestScore = game.score;
    flash("新纪录");
  }

  persistSave();
  syncHud();
  renderHistory();
}

function syncHud() {
  els.scoreValue.textContent = game.score;
  els.comboValue.textContent = game.combo;
  els.bestValue.textContent = saveState.bestScore;
  els.perfectValue.textContent = `${Math.min(game.perfectChain, 3)} / 3`;
  els.feverValue.textContent = game.feverLandings;
  els.perfectCountValue.textContent = game.perfectCount;
  els.specialCountValue.textContent = game.specialCount;
  els.rankValue.textContent = getRank(game.score);
  els.perfectBar.style.width = `${Math.min(game.perfectChain / 3, 1) * 100}%`;
  els.feverBar.style.width = `${Math.min(game.feverLandings / 6, 1) * 100}%`;
}

function renderHistory() {
  els.historyList.innerHTML = "";

  if (!saveState.history.length) {
    els.historyList.classList.add("empty");
    const li = document.createElement("li");
    li.textContent = "还没有战绩，先跳一局。";
    els.historyList.appendChild(li);
    return;
  }

  els.historyList.classList.remove("empty");
  saveState.history.forEach((entry) => {
    const fragment = els.historyItemTemplate.content.cloneNode(true);
    fragment.querySelector(".history-score").textContent = `${entry.score} 分`;
    fragment.querySelector(".history-meta").textContent = `${entry.when} · 完美 ${entry.perfectCount} · 收尾连跳 ${entry.combo}`;
    fragment.querySelector(".history-rank").textContent = entry.rank;
    els.historyList.appendChild(fragment);
  });
}

function setStatus(title, text) {
  els.statusTitle.textContent = title;
  els.statusText.textContent = text;
}

function pointerStart() {
  if (!game.running || game.state !== "ready") {
    return;
  }

  game.state = "charging";
  game.pointerDown = true;
  game.charging = 0;
  setStatus("蓄力中", "松手那一刻就决定了你是英雄还是路人。");
}

function pointerEnd() {
  game.pointerDown = false;

  if (!game.running || game.state !== "charging") {
    return;
  }

  launchPlayer();
}

function launchPlayer() {
  const power = clamp(game.charging, 0.08, 1.18);
  game.state = "jumping";
  game.player.standPlatformId = null;
  game.player.vx = 180 + power * 132;
  game.player.vy = -(330 + power * 170);
  game.player.rotation = 0;
  game.player.squash = 0.9;
  game.player.stretch = 1.18;
  setStatus("空中提交中", "祈祷距离刚刚好。");
}

function update(dt) {
  game.time += dt;
  game.screenShake = Math.max(0, game.screenShake - dt * 4);
  game.flashTimer = Math.max(0, game.flashTimer - dt);

  updatePlatforms();
  updateParticles(dt);

  if (!game.running) {
    draw();
    return;
  }

  if (game.state === "charging") {
    game.charging = Math.min(1.2, game.charging + dt * 0.72);
    game.player.squash = 1 - game.charging * 0.22;
    game.player.stretch = 1 + game.charging * 0.08;
  } else if (game.state === "ready") {
    game.player.squash += (1 - game.player.squash) * 0.16;
    game.player.stretch += (1 - game.player.stretch) * 0.16;
  } else if (game.state === "jumping" || game.state === "dying") {
    const scale = game.state === "dying" ? 0.28 : 1;
    applyPhysics(dt * scale);
  } else if (game.state === "scrolling") {
    const delta = game.cameraTargetX - game.cameraX;
    game.cameraX += delta * Math.min(1, dt * 8);
    game.player.squash += (1 - game.player.squash) * 0.14;
    game.player.stretch += (1 - game.player.stretch) * 0.14;

    if (Math.abs(delta) < 0.6) {
      game.cameraX = game.cameraTargetX;
      game.state = "ready";
      setStatus("继续", game.feverLandings > 0 ? "狂热还在，下一跳继续翻倍。" : "手感到了就别停。");
    }
  }

  draw();
}

function updatePlatforms() {
  const standing = getPlatformById(game.player.standPlatformId);

  game.platforms.forEach((platform) => {
    const previousCenter = platform.centerX;
    const previousWidth = platform.width;

    if (platform.type === "moving") {
      platform.centerX = platform.baseCenterX + Math.sin(game.time * platform.speed + platform.phase) * platform.amplitude;
    } else {
      platform.centerX = platform.baseCenterX;
    }

    if (platform.type === "pulse") {
      platform.width = platform.baseWidth + Math.sin(game.time * platform.speed + platform.phase) * 18;
    } else {
      platform.width = platform.baseWidth;
    }

    if (standing && standing.id === platform.id && (game.state === "ready" || game.state === "charging" || game.state === "scrolling")) {
      game.player.x += platform.centerX - previousCenter;
      if (previousWidth !== platform.width) {
        game.player.x = clamp(game.player.x, platform.centerX - platform.width / 2 + 8, platform.centerX + platform.width / 2 - 8);
      }
      game.player.y = platform.y - game.player.size / 2;
    }
  });
}

function applyPhysics(dt) {
  const gravity = 940;
  const previousY = game.player.y;
  const previousBottom = previousY + game.player.size / 2;

  game.player.vy += gravity * dt;
  game.player.x += game.player.vx * dt;
  game.player.y += game.player.vy * dt;
  game.player.rotation += dt * 3.8;
  game.player.trail.push({ x: game.player.x, y: game.player.y, alpha: 0.8 });
  game.player.trail = game.player.trail.slice(-10);

  const landed = detectLanding(previousBottom);
  if (landed) {
    return;
  }

  const target = getPlatformById(game.targetPlatformId);
  const offBottom = game.player.y > game.height + 220;
  const tooLow = target && game.player.y > target.y + 180;

  if ((offBottom || tooLow) && game.state !== "dying") {
    game.state = "dying";
    game.screenShake = 1;
    setStatus("慢镜头下坠", "这一跳交代了。下一把把落点再往中心贪一点。");
    flash("碎了");
  }

  if (game.state === "dying" && game.player.y > game.height + 120) {
    endRun();
  }
}

function detectLanding(previousBottom) {
  const currentBottom = game.player.y + game.player.size / 2;

  if (game.player.vy < 0) {
    return false;
  }

  for (const platform of game.platforms) {
    const left = platform.centerX - platform.width / 2;
    const right = platform.centerX + platform.width / 2;
    const crossingTop = previousBottom <= platform.y && currentBottom >= platform.y;
    const insideX = game.player.x >= left && game.player.x <= right;

    if (!crossingTop || !insideX) {
      continue;
    }

    if (platform.id === game.targetPlatformId) {
      landOnTarget(platform);
      return true;
    }

      if (platform.id === game.currentPlatformId) {
        game.state = "ready";
        game.player.vx = 0;
        game.player.vy = 0;
        game.player.rotation = 0;
        game.player.trail = [];
        game.player.standPlatformId = platform.id;
        game.player.y = platform.y - game.player.size / 2;
        game.combo = 0;
        game.perfectChain = 0;
        setStatus("原地尬跳", "力道不够，白给一次。继续。");
      syncHud();
      return true;
    }
  }

  return false;
}

function landOnTarget(platform) {
  const perfectWindow = Math.max(10, platform.width * 0.12);
  const perfect = Math.abs(game.player.x - platform.centerX) <= perfectWindow;
  const special = platform.type !== "normal";
  let addScore = 1 + Math.floor(game.combo / 3);

  if (platform.type === "moving" || platform.type === "tiny") {
    addScore += 1;
  } else if (platform.type === "bonus") {
    addScore += 2;
  } else if (platform.type === "pulse") {
    addScore += 1;
  }

  game.combo += 1;
  if (special) {
    game.specialCount += 1;
  }

  if (perfect) {
    game.perfectChain += 1;
    game.perfectCount += 1;
    addScore += 2;
    flash("Perfect");
    spawnBurst(platform.centerX, platform.y - 8, "#d8ff3e");
    setStatus("完美落点", "踩在中心会更赚，也更容易把狂热点亮。");
  } else {
    game.perfectChain = 0;
    setStatus("落地成功", special ? "这块平台带额外收益，别浪费它。" : "继续，下一块可以更贪。");
  }

  if (game.perfectChain >= 3 && game.feverLandings === 0) {
    game.feverLandings = 6;
    game.perfectChain = 0;
    flash("Fever");
    setStatus("霓虹狂热", "接下来 6 次成功落地分数翻倍。");
  }

  if (game.feverLandings > 0) {
    addScore *= 2;
    game.feverLandings -= 1;
  }

  game.score += addScore;
  game.player.vx = 0;
  game.player.vy = 0;
  game.player.rotation = 0;
  game.player.trail = [];
  game.player.standPlatformId = platform.id;
  game.player.y = platform.y - game.player.size / 2;
  game.player.squash = 1.12;
  game.player.stretch = 0.92;

  game.currentPlatformId = platform.id;
  ensureFuturePlatforms();

  const currentIndex = game.platforms.findIndex((item) => item.id === platform.id);
  const nextPlatform = game.platforms[currentIndex + 1];
  game.targetPlatformId = nextPlatform ? nextPlatform.id : null;
  game.cameraTargetX = platform.centerX - game.anchorX;
  game.state = "scrolling";
  prunePlatforms();
  syncHud();
}

function ensureFuturePlatforms() {
  while (game.platforms[game.platforms.length - 1].centerX < getPlatformById(game.currentPlatformId).centerX + game.width + 240) {
    const previous = game.platforms[game.platforms.length - 1];
    game.platforms.push(buildNextPlatform(previous));
  }
}

function prunePlatforms() {
  const current = getPlatformById(game.currentPlatformId);
  game.platforms = game.platforms.filter((platform) => {
    if (platform.id === current.id || platform.id === game.targetPlatformId) {
      return true;
    }
    return platform.centerX > current.centerX - 260;
  });
}

function getPlatformById(id) {
  return game.platforms.find((platform) => platform.id === id) || null;
}

function spawnBurst(x, y, color) {
  for (let i = 0; i < 14; i += 1) {
    game.particles.push({
      x,
      y,
      vx: randomBetween(-80, 80),
      vy: randomBetween(-140, -30),
      life: 0.7 + Math.random() * 0.4,
      maxLife: 1.1,
      color
    });
  }
}

function updateParticles(dt) {
  game.particles.forEach((particle) => {
    particle.life -= dt;
    particle.vy += 280 * dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
  });
  game.particles = game.particles.filter((particle) => particle.life > 0);
}

function flash(text) {
  game.flashText = text;
  game.flashTimer = 0.9;
}

function draw() {
  ctx.clearRect(0, 0, game.width, game.height);

  const shakeX = game.screenShake > 0 ? Math.sin(game.time * 40) * game.screenShake * 9 : 0;
  const shakeY = game.screenShake > 0 ? Math.cos(game.time * 36) * game.screenShake * 6 : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);

  drawBackdrop();
  drawPlatforms();
  drawPrediction();
  drawPlayer();
  drawParticles();
  drawOverlayText();

  ctx.restore();
}

function drawBackdrop() {
  const gradient = ctx.createLinearGradient(0, 0, 0, game.height);
  gradient.addColorStop(0, "rgba(120, 90, 255, 0.08)");
  gradient.addColorStop(1, "rgba(0, 0, 0, 0.05)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, game.width, game.height);

  ctx.fillStyle = "rgba(255,255,255,0.04)";
  for (let i = 0; i < 12; i += 1) {
    const x = (i * 130 - (game.cameraX * 0.2) % 130);
    ctx.fillRect(x, game.height * 0.16, 1, game.height * 0.64);
  }

  ctx.fillStyle = "rgba(255,255,255,0.03)";
  ctx.fillRect(0, game.height * 0.82, game.width, game.height * 0.2);
}

function drawPlatforms() {
  const target = getPlatformById(game.targetPlatformId);

  game.platforms.forEach((platform) => {
    const x = platform.centerX - platform.width / 2 - game.cameraX;
    const y = platform.y;

    if (x + platform.width < -80 || x > game.width + 80) {
      return;
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = platformFill(platform.type);
    roundRect(ctx, 0, 0, platform.width, platform.height, 10);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.18)";
    roundRect(ctx, 8, 4, platform.width - 16, 5, 3);
    ctx.fill();

    if (target && target.id === platform.id) {
      const perfectRadius = Math.max(12, platform.width * 0.12);
      ctx.strokeStyle = "rgba(216,255,62,0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(platform.width / 2, 0, perfectRadius, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(216,255,62,0.16)";
      ctx.fillRect(platform.width / 2 - 1, -14, 2, 14);
    }

    ctx.restore();
  });
}

function drawPrediction() {
  if (game.state !== "charging") {
    return;
  }

  const power = clamp(game.charging, 0.05, 1.18);
  const vx = 180 + power * 132;
  const vy = -(330 + power * 170);
  const gravity = 940;
  let x = game.player.x;
  let y = game.player.y;
  let px = vx;
  let py = vy;

  ctx.save();
  for (let i = 0; i < 10; i += 1) {
    px += 0;
    py += gravity * 0.06;
    x += vx * 0.06;
    y += py * 0.06;
    const sx = x - game.cameraX;
    const alpha = 0.9 - i * 0.08;
    ctx.fillStyle = `rgba(76,230,255,${alpha})`;
    ctx.beginPath();
    ctx.arc(sx, y, Math.max(3, 7 - i * 0.4), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlayer() {
  const screenX = game.player.x - game.cameraX;
  const screenY = game.player.y;

  game.player.trail.forEach((node, index) => {
    const alpha = (index + 1) / game.player.trail.length * 0.18;
    ctx.fillStyle = `rgba(255,95,210,${alpha})`;
    ctx.beginPath();
    ctx.arc(node.x - game.cameraX, node.y, 12 - index * 0.6, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.save();
  ctx.translate(screenX, screenY);
  ctx.rotate(game.player.rotation);
  ctx.scale(game.player.stretch, game.player.squash);
  ctx.fillStyle = game.feverLandings > 0 ? "#ffd65a" : "#f5f2eb";
  roundRect(ctx, -game.player.size / 2, -game.player.size / 2, game.player.size, game.player.size, 10);
  ctx.fill();

  ctx.fillStyle = "#08111d";
  ctx.beginPath();
  ctx.arc(-6, -3, 2.4, 0, Math.PI * 2);
  ctx.arc(6, -3, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-7, 7, 14, 3);
  ctx.restore();
}

function drawParticles() {
  game.particles.forEach((particle) => {
    const alpha = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.fillStyle = hexToRgba(particle.color, alpha);
    ctx.beginPath();
    ctx.arc(particle.x - game.cameraX, particle.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawOverlayText() {
  if (game.flashTimer > 0 && game.flashText) {
    ctx.save();
    ctx.globalAlpha = Math.min(game.flashTimer, 1);
    ctx.fillStyle = "rgba(0,0,0,0.32)";
    roundRect(ctx, game.width / 2 - 88, 70, 176, 42, 999);
    ctx.fill();
    ctx.fillStyle = "#f5f2eb";
    ctx.font = "700 20px Space Grotesk";
    ctx.textAlign = "center";
    ctx.fillText(game.flashText, game.width / 2, 97);
    ctx.restore();
  }

  if (!game.running && game.state === "idle") {
    ctx.fillStyle = "rgba(245,242,235,0.88)";
    ctx.font = "700 24px Space Grotesk";
    ctx.textAlign = "center";
    ctx.fillText("按开始，然后在舞台上按住蓄力", game.width / 2, game.height * 0.28);
  }
}

function platformFill(type) {
  if (type === "moving") {
    return "#4ce6ff";
  }
  if (type === "pulse") {
    return "#ff5fd2";
  }
  if (type === "bonus") {
    return "#ffd65a";
  }
  if (type === "tiny") {
    return "#d8ff3e";
  }
  return "#ff6a3d";
}

function roundRect(targetCtx, x, y, width, height, radius) {
  targetCtx.beginPath();
  targetCtx.moveTo(x + radius, y);
  targetCtx.arcTo(x + width, y, x + width, y + height, radius);
  targetCtx.arcTo(x + width, y + height, x, y + height, radius);
  targetCtx.arcTo(x, y + height, x, y, radius);
  targetCtx.arcTo(x, y, x + width, y, radius);
  targetCtx.closePath();
}

function getRank(score) {
  if (score >= 80) {
    return "霓虹统治者";
  }
  if (score >= 55) {
    return "落点猎手";
  }
  if (score >= 32) {
    return "开始上头";
  }
  if (score >= 14) {
    return "有点手感";
  }
  return "围观群众";
}

function formatTime() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function hexToRgba(hex, alpha) {
  const value = hex.replace("#", "");
  const bigint = Number.parseInt(value, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function resizeCanvas() {
  const rect = stageFrame.getBoundingClientRect();
  const width = Math.max(320, Math.round(rect.width));
  const height = Math.max(440, Math.round(canvas.clientHeight));
  game.dpr = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = width * game.dpr;
  canvas.height = height * game.dpr;
  ctx.setTransform(game.dpr, 0, 0, game.dpr, 0, 0);
  game.width = width;
  game.height = height;
  game.anchorX = Math.round(width * 0.24);
  game.baseY = Math.round(height * 0.78);
  if (!game.running) {
    resetRun();
  }
}

function frame(timestamp) {
  if (!game.lastTimestamp) {
    game.lastTimestamp = timestamp;
  }
  const dt = Math.min((timestamp - game.lastTimestamp) / 1000, 0.033);
  game.lastTimestamp = timestamp;
  update(dt);
  requestAnimationFrame(frame);
}

function clearHistory() {
  saveState.bestScore = 0;
  saveState.history = [];
  persistSave();
  syncHud();
  renderHistory();
  resetRun();
}

els.startBtn.addEventListener("click", startRun);

els.resetBtn.addEventListener("click", clearHistory);

canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  if (canvas.setPointerCapture) {
    canvas.setPointerCapture(event.pointerId);
  }
  pointerStart();
});

canvas.addEventListener("pointerup", (event) => {
  if (canvas.hasPointerCapture && canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }
  pointerEnd();
});

window.addEventListener("pointerup", pointerEnd);
window.addEventListener("pointercancel", pointerEnd);
window.addEventListener("blur", pointerEnd);

window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    if (!game.running) {
      startRun();
      return;
    }
    if (game.state === "ready") {
      pointerStart();
    }
  }
});

window.addEventListener("keyup", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    pointerEnd();
  }
});

window.addEventListener("resize", resizeCanvas);

renderHistory();
resizeCanvas();
syncHud();
requestAnimationFrame(frame);
