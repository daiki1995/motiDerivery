const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const stretchBtn = document.getElementById("stretchBtn");
const orderTypeEl = document.getElementById("orderType");
const orderDistanceTextEl = document.getElementById("orderDistanceText");
const statusTextEl = document.getElementById("statusText");
const targetMarkerEl = document.getElementById("targetMarker");
const chargeMeterEl = document.getElementById("chargeMeter");
const scoreValueEl = document.getElementById("scoreValue");
const comboValueEl = document.getElementById("comboValue");
const tipValueEl = document.getElementById("tipValue");
const clockValueEl = document.getElementById("clockValue");
const startScreenEl = document.getElementById("startScreen");
const startGameBtn = document.getElementById("startGameBtn");
const gameOverScreenEl = document.getElementById("gameOverScreen");
const gameOverClockEl = document.getElementById("gameOverClock");
const gameOverScoreEl = document.getElementById("gameOverScore");
const gameOverRankEl = document.getElementById("gameOverRank");
const restartGameBtn = document.getElementById("restartGameBtn");
const bgmAudioEl = document.getElementById("bgmAudio");

const WORLD = {
  width: 960,
  height: 540,
  floorY: 450,
  launchX: 130,
  launchY: 388,
  maxMochiLength: 620,
  stretchSpeed: 420,
};

const CONTENT_SCALE = 1.15;
const SHOP_DAY_SECONDS = 60;
const OPEN_HOUR = 10;
const CLOSE_HOUR = 19;

const MOCHI_TYPES = ["きなこ餅", "ごま餅", "いちご餅", "抹茶餅", "みたらし餅"];
const CUSTOMER_VARIANTS = [
  { name: "せっかちサラリーマン", mood: "impatient", openBase: 1.4 },
  { name: "寝落ち寸前の学生", mood: "sleepy", openBase: 2.3 },
  { name: "散歩帰りマダム", mood: "calm", openBase: 2.0 },
  { name: "ライブ帰りファン", mood: "excited", openBase: 1.7 },
];

const state = {
  phase: "WAITING",
  isHolding: false,
  mochiLength: 0,
  holdTime: 0,
  score: 0,
  combo: 0,
  tips: 0,
  floatTexts: [],
  particles: [],
  messageTimer: 0,
  resultLabel: "",
  customer: null,
  order: null,
  projectile: null,
  dayElapsed: 0,
  clockText: "10:00",
  isStarted: false,
  isClosed: false,
  finalRank: "",
  lastTime: 0,
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function describeDistance(distance) {
  if (distance < 250) return "近め";
  if (distance < 360) return "やや遠め";
  if (distance < 470) return "遠め";
  return "かなり遠め";
}

function createOrder() {
  const targetDistance = rand(170, 530);
  const type = pick(MOCHI_TYPES);
  const customerVariant = pick(CUSTOMER_VARIANTS);

  const customerX = WORLD.launchX + targetDistance;
  const customerY = WORLD.floorY - 95;

  return {
    type,
    targetDistance,
    tolerancePerfect: 22,
    toleranceGood: 52,
    customer: {
      ...customerVariant,
      x: Math.min(860, Math.max(430, customerX)),
      y: customerY,
      hp: 35,
      mouthCycle: 0,
      mouthOpen: true,
      faceState: "tired",
    },
  };
}

function startNextOrder() {
  if (state.isClosed) return;

  const next = createOrder();
  state.order = {
    type: next.type,
    targetDistance: next.targetDistance,
    tolerancePerfect: next.tolerancePerfect,
    toleranceGood: next.toleranceGood,
  };
  state.customer = next.customer;
  state.phase = "WAITING";
  state.isHolding = false;
  state.mochiLength = 0;
  state.holdTime = 0;
  state.projectile = null;
  state.resultLabel = "";
  state.messageTimer = 0;

  orderTypeEl.textContent = `${state.order.type} / ${state.customer.name}`;
  orderDistanceTextEl.textContent = describeDistance(state.order.targetDistance);
  statusTextEl.textContent = "指を置いて、お餅をのばしてください";

  targetMarkerEl.style.left = `${(state.order.targetDistance / WORLD.maxMochiLength) * 100}%`;
  chargeMeterEl.style.width = "0%";
}

function scoreToRank(score) {
  if (score >= 1800) return "伝説のモッチーマスター";
  if (score >= 1300) return "超人気店主";
  if (score >= 900) return "評判の店主";
  if (score >= 550) return "がんばり店主";
  return "見習い店主";
}

function formatClockByElapsed(elapsedSec) {
  const businessMinutes = (CLOSE_HOUR - OPEN_HOUR) * 60;
  const ratio = clamp(elapsedSec / SHOP_DAY_SECONDS, 0, 1);
  const progressedMinutes = Math.floor(businessMinutes * ratio);
  const totalMinutes = OPEN_HOUR * 60 + progressedMinutes;
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  const h = String(hour).padStart(2, "0");
  const m = String(minute).padStart(2, "0");
  return `${h}:${m}`;
}

function closeShop() {
  if (state.isClosed) return;

  state.isClosed = true;
  state.phase = "CLOSED";
  state.isHolding = false;
  state.projectile = null;
  state.resultLabel = "閉店";
  state.finalRank = scoreToRank(state.score);
  state.clockText = `${String(CLOSE_HOUR).padStart(2, "0")}:00`;
  state.messageTimer = 0;

  stretchBtn.classList.remove("holding");
  stretchBtn.disabled = true;

  orderTypeEl.textContent = "本日の営業終了";
  orderDistanceTextEl.textContent = `評価: ${state.finalRank}`;
  setStatus(`閉店しました。最終スコア ${state.score} / ${state.finalRank}`);

  if (gameOverClockEl) gameOverClockEl.textContent = state.clockText;
  if (gameOverScoreEl) gameOverScoreEl.textContent = String(state.score);
  if (gameOverRankEl) gameOverRankEl.textContent = state.finalRank;
  if (gameOverScreenEl) gameOverScreenEl.classList.remove("hidden");
}

function updateBusinessClock(delta) {
  if (state.isClosed) return;

  state.dayElapsed += delta;
  if (state.dayElapsed >= SHOP_DAY_SECONDS) {
    state.dayElapsed = SHOP_DAY_SECONDS;
    state.clockText = `${String(CLOSE_HOUR).padStart(2, "0")}:00`;
    closeShop();
    return;
  }

  state.clockText = formatClockByElapsed(state.dayElapsed);
}

function setStatus(text) {
  statusTextEl.textContent = text;
}

function playBgm() {
  if (!bgmAudioEl) return;

  bgmAudioEl.loop = true;
  bgmAudioEl.volume = 0.45;
  bgmAudioEl.currentTime = 0;
  const playPromise = bgmAudioEl.play();
  if (playPromise && typeof playPromise.catch === "function") {
    playPromise.catch(() => {
      // User interaction outside click can block autoplay in some browsers.
    });
  }
}

function addFloatText(text, x, y, color = "#3d2516") {
  state.floatTexts.push({ text, x, y, color, life: 1.1 });
}

function burstParticles(x, y, palette) {
  for (let i = 0; i < 16; i += 1) {
    const angle = rand(0, Math.PI * 2);
    const speed = rand(42, 160);
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: rand(0.35, 0.9),
      color: palette[Math.floor(Math.random() * palette.length)],
    });
  }
}

function updateHUD() {
  scoreValueEl.textContent = String(state.score);
  comboValueEl.textContent = String(state.combo);
  tipValueEl.textContent = String(state.tips);
  clockValueEl.textContent = state.clockText;
  chargeMeterEl.style.width = `${Math.min(100, (state.mochiLength / WORLD.maxMochiLength) * 100)}%`;
}

function startHold() {
  if (!state.isStarted) return;
  if (state.isClosed) return;
  if (state.phase !== "WAITING") return;
  state.isHolding = true;
  state.phase = "CHARGING";
  state.mochiLength = 0;
  state.holdTime = 0;
  setStatus("のばしてる… いいタイミングで離してください");
  stretchBtn.classList.add("holding");
}

function releaseHold() {
  if (!state.isStarted) return;
  if (state.isClosed) return;
  if (!state.isHolding || state.phase !== "CHARGING") return;
  state.isHolding = false;
  stretchBtn.classList.remove("holding");
  launchMochi();
}

function triggerSnapFailure() {
  state.isHolding = false;
  state.phase = "RESULT";
  stretchBtn.classList.remove("holding");
  state.combo = 0;
  state.resultLabel = "Overlimit! プチンッ";
  setStatus("限界オーバー。お餅が切れてしまった！");
  addFloatText("プチンッ!", WORLD.launchX + 40, WORLD.launchY - 70, "#a82e18");
  burstParticles(WORLD.launchX + 30, WORLD.launchY - 10, ["#fff7df", "#eecf95", "#a82e18"]);
  updateHUD();
  state.messageTimer = 1.6;
}

function launchMochi() {
  state.phase = "FLYING";

  const startX = WORLD.launchX + state.mochiLength;
  const startY = WORLD.launchY - 10;
  const targetX = WORLD.launchX + state.mochiLength;
  const targetY = WORLD.floorY - 6;

  state.projectile = {
    x: startX,
    y: startY,
    vx: 0,
    vy: -150,
    gravity: 580,
    targetX,
    targetY,
  };

  setStatus("発射！ 口元へ届けろ！");
}

function evaluateShot() {
  const customer = state.customer;
  const targetDistance = state.order.targetDistance;
  const diff = Math.abs(state.mochiLength - targetDistance);
  const isTooShort = state.mochiLength + 18 < targetDistance;
  const isTooLong = state.mochiLength - 20 > targetDistance;

  let result = "MISS_SHORT";
  if (diff <= state.order.tolerancePerfect) {
    result = "PERFECT";
  } else if (diff <= state.order.toleranceGood) {
    result = "GOOD";
  } else if (isTooLong) {
    result = "MISS_FACE";
  } else if (isTooShort) {
    result = "MISS_SHORT";
  }

  if (!customer.mouthOpen && (result === "PERFECT" || result === "GOOD")) {
    result = "MISS_FACE";
  }

  const mouthX = customer.x + 22;
  const mouthY = customer.y + 6;

  if (result === "PERFECT") {
    customer.hp = 100;
    customer.faceState = "happy";
    state.combo += 1;
    const gained = 120 + state.combo * 8;
    state.score += gained;
    state.tips += 30 + state.combo * 3;
    state.resultLabel = "Perfect";
    setStatus(`Perfect! 全快! +${gained}満足度`);
    addFloatText("Perfect", mouthX, mouthY - 26, "#2b9a77");
    burstParticles(mouthX, mouthY, ["#fff7df", "#ffd777", "#2b9a77"]);
  } else if (result === "GOOD") {
    customer.hp = Math.min(100, customer.hp + 40);
    customer.faceState = "relieved";
    state.combo += 1;
    const gained = 70 + state.combo * 6;
    state.score += gained;
    state.tips += 14 + state.combo * 2;
    state.resultLabel = "Good";
    setStatus(`Good! そこそこ回復 +${gained}満足度`);
    addFloatText("Good", mouthX, mouthY - 20, "#cc8c26");
    burstParticles(mouthX, mouthY, ["#fff7df", "#f1ca8a", "#cc8c26"]);
  } else if (result === "MISS_FACE") {
    customer.faceState = "angry";
    state.combo = 0;
    state.resultLabel = "Miss (長すぎ)";
    setStatus("Miss! 顔面にべっとり命中して激怒");
    addFloatText("ベタッ", customer.x + 10, customer.y - 10, "#a82e18");
    burstParticles(customer.x + 15, customer.y + 6, ["#fff7df", "#f7deb3", "#a82e18"]);
  } else {
    customer.faceState = "tired";
    state.combo = 0;
    state.resultLabel = "Miss (短すぎ)";
    setStatus("Miss! 手前に落下して届かなかった");
    addFloatText("ポチャン", WORLD.launchX + state.mochiLength, WORLD.floorY - 6, "#5f6e7d");
    burstParticles(WORLD.launchX + state.mochiLength, WORLD.floorY - 5, ["#d7e5f0", "#9db9cf", "#5f6e7d"]);
  }

  updateHUD();
  state.phase = "RESULT";
  state.messageTimer = 1.5;
}

function updateCustomer(delta) {
  const customer = state.customer;
  if (!customer) return;

  customer.mouthCycle += delta;

  const closeBias = customer.mood === "impatient" ? 0.28 : 0;
  const cycle = customer.openBase + closeBias;
  const t = customer.mouthCycle % cycle;
  customer.mouthOpen = t < cycle * 0.72;
}

function updateProjectile(delta) {
  if (!state.projectile) return;

  const p = state.projectile;
  p.vy += p.gravity * delta;
  p.x += p.vx * delta;
  p.y += p.vy * delta;

  if (p.y >= p.targetY) {
    p.y = p.targetY;
    state.projectile = null;
    evaluateShot();
  }
}

function updateEffects(delta) {
  state.floatTexts = state.floatTexts
    .map((f) => ({ ...f, y: f.y - 36 * delta, life: f.life - delta }))
    .filter((f) => f.life > 0);

  state.particles = state.particles
    .map((p) => ({
      ...p,
      x: p.x + p.vx * delta,
      y: p.y + p.vy * delta,
      vy: p.vy + 400 * delta,
      life: p.life - delta,
    }))
    .filter((p) => p.life > 0);

  if (state.messageTimer > 0) {
    state.messageTimer -= delta;
    if (state.messageTimer <= 0) {
      startNextOrder();
    }
  }
}

function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  g.addColorStop(0, "#fdf8ea");
  g.addColorStop(0.45, "#f0dcbc");
  g.addColorStop(1, "#c88d5c");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  ctx.fillStyle = "rgba(188, 116, 57, 0.28)";
  for (let i = 0; i < 8; i += 1) {
    ctx.fillRect(i * 130, 250, 58, 240);
  }

  ctx.fillStyle = "#a46d45";
  ctx.fillRect(0, WORLD.floorY, WORLD.width, WORLD.height - WORLD.floorY);
  ctx.fillStyle = "rgba(60, 33, 18, 0.13)";
  for (let x = 0; x < WORLD.width; x += 48) {
    ctx.fillRect(x, WORLD.floorY + (x / 48) % 2 * 10, 30, 84);
  }
}

function drawKitchen() {
  const s = 1.0;

  ctx.fillStyle = "#8f5e3c";
  ctx.fillRect(40, WORLD.floorY - 70, 180 * s, 76 * s);
  ctx.fillStyle = "#e7cba8";
  ctx.fillRect(50, WORLD.floorY - 60, 160 * s, 50 * s);

  ctx.fillStyle = "#6f432a";
  ctx.beginPath();
  ctx.arc(WORLD.launchX - 44, WORLD.launchY - 72, 25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(WORLD.launchX - 58, WORLD.launchY - 54, 24, 50);

  ctx.fillStyle = "#fff4df";
  ctx.beginPath();
  ctx.ellipse(WORLD.launchX, WORLD.launchY, 34, 22, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawMochiStretch() {
  const len = state.mochiLength;
  if (len <= 1) return;

  const y = WORLD.launchY - 10;
  const h = 36;
  ctx.fillStyle = "#fff6e6";
  ctx.fillRect(WORLD.launchX, y - h / 2, len, h);

  ctx.beginPath();
  ctx.ellipse(WORLD.launchX + len, y, 20, 17, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(237, 191, 132, 0.55)";
  ctx.fillRect(WORLD.launchX + 8, y - h / 2 + 5, Math.max(0, len - 14), 8);
}

function drawProjectile() {
  if (!state.projectile) return;

  const { x, y } = state.projectile;
  ctx.fillStyle = "#fff6e6";
  ctx.beginPath();
  ctx.ellipse(x, y, 21, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(226, 170, 63, 0.6)";
  ctx.beginPath();
  ctx.arc(x - 5, y - 2, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawCustomer() {
  const c = state.customer;
  if (!c) return;

  const faceColor = c.faceState === "angry" ? "#d28868" : "#e8b496";
  const eyeOffsetY = c.faceState === "sleepy" ? 2 : 0;

  ctx.fillStyle = "#74513d";
  ctx.fillRect(c.x - 44, c.y + 32, 94, 68);

  ctx.fillStyle = "#98705b";
  ctx.fillRect(c.x - 62, c.y + 46, 128, 24);

  ctx.fillStyle = faceColor;
  ctx.beginPath();
  ctx.arc(c.x, c.y, 44, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#402719";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(c.x - 18, c.y - 9 + eyeOffsetY);
  ctx.lineTo(c.x - 4, c.y - 9 + eyeOffsetY);
  ctx.moveTo(c.x + 4, c.y - 9 + eyeOffsetY);
  ctx.lineTo(c.x + 18, c.y - 9 + eyeOffsetY);
  ctx.stroke();

  if (c.mouthOpen) {
    ctx.fillStyle = c.faceState === "angry" ? "#7a2323" : "#7d2f2f";
    ctx.beginPath();
    ctx.ellipse(c.x + 8, c.y + 12, 18, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = "#7d2f2f";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(c.x - 4, c.y + 12);
    ctx.lineTo(c.x + 22, c.y + 12);
    ctx.stroke();
  }

  const hpBarW = 116;
  const hpRatio = c.hp / 100;
  ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
  ctx.fillRect(c.x - 56, c.y - 64, hpBarW, 11);
  ctx.fillStyle = hpRatio > 0.6 ? "#4caf6f" : hpRatio > 0.3 ? "#ddb447" : "#c45544";
  ctx.fillRect(c.x - 56, c.y - 64, hpBarW * hpRatio, 11);

  ctx.fillStyle = "#3d2516";
  ctx.font = "16px Zen Maru Gothic";
  ctx.fillText(c.name, c.x - 58, c.y - 76);
}

function drawTargetGuide() {
  const x = WORLD.launchX + state.order.targetDistance;
  ctx.strokeStyle = "rgba(43, 154, 119, 0.4)";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(x, 80);
  ctx.lineTo(x, WORLD.floorY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "rgba(43, 154, 119, 0.85)";
  ctx.font = "bold 18px Zen Maru Gothic";
  ctx.fillText("目標", x - 20, 70);
}

function drawEffects() {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life * 1.4);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const f of state.floatTexts) {
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.fillStyle = f.color;
    ctx.font = "bold 26px Yusei Magic";
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawPhaseText() {
  if ((state.phase !== "RESULT" && state.phase !== "CLOSED") || !state.resultLabel) return;
  ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
  ctx.fillRect(320, 16, 320, 62);
  ctx.strokeStyle = "rgba(61, 37, 22, 0.24)";
  ctx.strokeRect(320, 16, 320, 62);

  ctx.fillStyle = "#3d2516";
  ctx.font = "bold 34px Yusei Magic";
  ctx.fillText(state.resultLabel, 390, 58);
}

function drawCloseOverlay() {
  if (!state.isClosed) return;

  ctx.fillStyle = "rgba(28, 18, 12, 0.58)";
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  ctx.fillStyle = "rgba(255, 246, 230, 0.95)";
  ctx.fillRect(200, 170, 560, 220);
  ctx.strokeStyle = "rgba(61, 37, 22, 0.35)";
  ctx.strokeRect(200, 170, 560, 220);

  ctx.fillStyle = "#3d2516";
  ctx.font = "bold 58px Yusei Magic";
  ctx.fillText("閉店", 410, 250);

  ctx.font = "bold 28px Zen Maru Gothic";
  ctx.fillText(`最終スコア: ${state.score}`, 350, 300);
  ctx.fillText(`本日の評価: ${state.finalRank}`, 300, 344);
}

function drawScaledContent() {
  const offsetX = (WORLD.width * (1 - CONTENT_SCALE)) / 2;
  const offsetY = (WORLD.height * (1 - CONTENT_SCALE)) / 2;

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(CONTENT_SCALE, CONTENT_SCALE);

  if (!state.order || !state.customer) {
    ctx.restore();
    return;
  }

  drawTargetGuide();
  drawKitchen();
  drawCustomer();

  if (state.phase === "CHARGING") {
    drawMochiStretch();
  }

  drawProjectile();
  drawEffects();
  drawPhaseText();
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, WORLD.width, WORLD.height);
  drawBackground();
  drawScaledContent();
  drawCloseOverlay();
}

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  const displayWidth = canvas.clientWidth;
  const displayHeight = Math.floor((displayWidth / WORLD.width) * WORLD.height);

  canvas.width = Math.floor(displayWidth * dpr);
  canvas.height = Math.floor(displayHeight * dpr);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(displayWidth / WORLD.width, displayHeight / WORLD.height);
}

function update(timestamp) {
  if (!state.lastTime) state.lastTime = timestamp;
  const delta = Math.min(0.033, (timestamp - state.lastTime) / 1000);
  state.lastTime = timestamp;

  if (!state.isStarted) {
    updateHUD();
    render();
    requestAnimationFrame(update);
    return;
  }

  updateBusinessClock(delta);

  if (state.isClosed) {
    updateHUD();
    render();
    requestAnimationFrame(update);
    return;
  }

  if (state.isHolding && state.phase === "CHARGING") {
    state.holdTime += delta;
    state.mochiLength += WORLD.stretchSpeed * delta;
    if (state.mochiLength >= WORLD.maxMochiLength) {
      state.mochiLength = WORLD.maxMochiLength;
      triggerSnapFailure();
    }
  }

  updateCustomer(delta);
  updateProjectile(delta);
  updateEffects(delta);
  updateHUD();
  render();

  requestAnimationFrame(update);
}

function attachInput() {
  startGameBtn.addEventListener("click", () => {
    beginGame();
  });

  if (restartGameBtn) {
    restartGameBtn.addEventListener("click", () => {
      beginGame();
    });
  }

  stretchBtn.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    startHold();
  });

  window.addEventListener("pointerup", () => {
    releaseHold();
  });

  window.addEventListener("pointercancel", () => {
    releaseHold();
  });

  window.addEventListener("blur", () => {
    releaseHold();
  });
}

function beginGame() {
  state.isStarted = true;
  state.isClosed = false;
  state.dayElapsed = 0;
  state.clockText = `${String(OPEN_HOUR).padStart(2, "0")}:00`;
  state.score = 0;
  state.combo = 0;
  state.tips = 0;
  state.floatTexts = [];
  state.particles = [];
  state.finalRank = "";
  state.resultLabel = "";
  state.messageTimer = 0;
  state.projectile = null;
  state.isHolding = false;
  state.lastTime = performance.now();

  playBgm();
  stretchBtn.disabled = false;
  startScreenEl.classList.add("hidden");
  if (gameOverScreenEl) gameOverScreenEl.classList.add("hidden");
  setStatus("開店しました。指を置いて、お餅をのばしてください");
  startNextOrder();
}

function boot() {
  attachInput();
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  state.clockText = `${String(OPEN_HOUR).padStart(2, "0")}:00`;
  stretchBtn.disabled = true;
  orderTypeEl.textContent = "開店前";
  orderDistanceTextEl.textContent = "スタート画面を確認してください";
  setStatus("スタート画面でルールを確認して、開店するを押してください");
  updateHUD();
  requestAnimationFrame(update);
}

boot();
