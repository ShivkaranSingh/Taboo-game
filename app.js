// --- 1. GAME STATE ---
const state = {
  allCards: [],
  deck: [],
  currentIndex: 0,
  teams: [
    { name: "Off the Record", score: 0 },
    { name: "Word Warriors", score: 0 }
  ],
  activeTeam: 0, // 0 for Team A, 1 for Team B
  mode: "catchphrase", // "classic" or "catchphrase",
  roundDuration: 60,
  timeLeft: 60,
  timerId: null,
  roundHistory: [] // { word, outcome: 'correct' | 'taboo' | 'skip', delta }
};

// --- AUDIO (Web Audio API) ---
let audioCtx = null;

function initAudio() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
  }
  // Mobile browsers suspend audio until a user tap
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function playTick() {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = "triangle";
  osc.frequency.setValueAtTime(800, audioCtx.currentTime); // crisp clock-tick pitch

  gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.04); // 40ms click

  osc.connect(gain);
  gain.connect(audioCtx.destination);

  osc.start();
  osc.stop(audioCtx.currentTime + 0.04);
}

function playBuzzer() {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(150, audioCtx.currentTime); // low buzzer tone

  gain.gain.setValueAtTime(0.25, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.6); // 600ms buzz

  osc.connect(gain);
  gain.connect(audioCtx.destination);

  osc.start();
  osc.stop(audioCtx.currentTime + 0.6);
}

// --- 2. DOM REFERENCES ---
const screens = {
  setup: document.getElementById("setup-screen"),
  intermission: document.getElementById("intermission-screen"),
  game: document.getElementById("game-screen"),
  summary: document.getElementById("summary-screen")
};

const els = {
  teamAInput: document.getElementById("team-a-input"),
  teamBInput: document.getElementById("team-b-input"),
  modeSelect: document.getElementById("mode-select"),
  durationGroup: document.getElementById("duration-group"),
  durationSelect: document.getElementById("duration-select"),
  categoryFilters: document.getElementById("category-filters"),

  scoreLabelA: document.getElementById("score-label-a"),
  scoreValA: document.getElementById("score-val-a"),
  scoreLabelB: document.getElementById("score-label-b"),
  scoreValB: document.getElementById("score-val-b"),
  nextTeamName: document.getElementById("next-team-name"),

  activeTeamName: document.getElementById("active-team-name"),
  timerDisplay: document.getElementById("timer-display"),
  roundScore: document.getElementById("round-score"),
  cardCategory: document.getElementById("card-category"),
  mainWord: document.getElementById("main-word"),
  tabooList: document.getElementById("taboo-list"),

  roundRecapScore: document.getElementById("round-recap-score"),
  roundHistoryList: document.getElementById("round-history-list")
};

// --- 3. INITIALIZATION ---
async function init() {
  const res = await fetch("taboo_cards.json");
  state.allCards = await res.json();
  renderCategoryCheckboxes();
}

function renderCategoryCheckboxes() {
  const categories = [...new Set(state.allCards.map(c => c.category))];
  categories.forEach(cat => {
    const label = document.createElement("label");
    label.innerHTML = `<input type="checkbox" value="${cat}" checked /> ${cat}`;
    els.categoryFilters.appendChild(label);
  });
}

// --- 4. UTILITIES ---
function showScreen(screenKey) {
  Object.values(screens).forEach(s => s.classList.add("hidden"));
  screens[screenKey].classList.remove("hidden");
}

// Fisher-Yates shuffle
function shuffle(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// --- 5. GAME FLOW ---
function startGame() {
  const selectedCats = Array.from(
    els.categoryFilters.querySelectorAll("input:checked")
  ).map(cb => cb.value);

  if (selectedCats.length === 0) {
    alert("Pick at least one category!");
    return;
  }

  state.teams[0].name = els.teamAInput.value.trim() || "Team A";
  state.teams[1].name = els.teamBInput.value.trim() || "Team B";
  state.teams[0].score = 0;
  state.teams[1].score = 0;
  state.activeTeam = 0;
  state.roundDuration = Number(els.durationSelect.value);
  state.mode = els.modeSelect.value;

  const filtered = state.allCards.filter(c => selectedCats.includes(c.category));
  state.deck = shuffle(filtered);
  state.currentIndex = 0;

  showIntermission();
}

function showIntermission() {
  els.scoreLabelA.textContent = state.teams[0].name;
  els.scoreValA.textContent = state.teams[0].score;
  els.scoreLabelB.textContent = state.teams[1].name;
  els.scoreValB.textContent = state.teams[1].score;
  els.nextTeamName.textContent = state.teams[state.activeTeam].name;
  showScreen("intermission");
}

function startTurn() {

  initAudio(); // Must run inside a click handler so mobile browsers allow sound

  const isCatchphrase = state.mode === "catchphrase";

  // Random integer between 10 and 60 (inclusive)
  state.timeLeft = isCatchphrase
    ? Math.floor(Math.random() * 51) + 10
    : state.roundDuration;

  state.roundHistory = [];

  els.activeTeamName.textContent = state.teams[state.activeTeam].name;
  els.timerDisplay.textContent = state.timeLeft;
  updateRoundScoreDisplay();
  renderCurrentCard();
  showScreen("game");

  playTick(); // First tick immediately on start

  state.timerId = setInterval(() => {
    state.timeLeft--;
    els.timerDisplay.textContent = state.timeLeft;
    if (state.timeLeft <= 0) {
      endTurn();
    } else {
      playTick();
    }
  }, 1000);
}

function renderCurrentCard() {
  // Reshuffle if we run out of cards
  if (state.currentIndex >= state.deck.length) {
    state.deck = shuffle(state.deck);
    state.currentIndex = 0;
  }

  const card = state.deck[state.currentIndex];
  els.cardCategory.textContent = card.category;
  els.mainWord.textContent = card.word;
  els.tabooList.innerHTML = card.taboo.map(word => `<li>${word}</li>`).join("");
}

function handleAction(outcome) {
  const delta = outcome === "correct" ? 1 : outcome === "taboo" ? -1 : 0;
  const card = state.deck[state.currentIndex];

  state.teams[state.activeTeam].score += delta;
  state.roundHistory.push({ word: card.word, outcome, delta });

  state.currentIndex++;
  updateRoundScoreDisplay();
  renderCurrentCard();
}

function updateRoundScoreDisplay() {
  const roundTotal = state.roundHistory.reduce((sum, item) => sum + item.delta, 0);
  els.roundScore.textContent = `Round: ${roundTotal >= 0 ? "+" : ""}${roundTotal}`;
}

function endTurn() {
  clearInterval(state.timerId);

  playBuzzer();

  const roundTotal = state.roundHistory.reduce((sum, item) => sum + item.delta, 0);
  els.roundRecapScore.textContent = `Round points: ${roundTotal >= 0 ? "+" : ""}${roundTotal}`;

  els.roundHistoryList.innerHTML = state.roundHistory
    .map(item => `<li class="outcome-${item.outcome}">${item.word} (${item.outcome})</li>`)
    .join("");

  showScreen("summary");
}

function nextTurn() {
  state.activeTeam = state.activeTeam === 0 ? 1 : 0;
  showIntermission();
}

// --- 6. EVENT LISTENERS ---

document.getElementById("start-game-btn").addEventListener("click", startGame);
document.getElementById("start-turn-btn").addEventListener("click", startTurn);
document.getElementById("btn-correct").addEventListener("click", () => handleAction("correct"));
document.getElementById("btn-taboo").addEventListener("click", () => handleAction("taboo"));
document.getElementById("btn-skip").addEventListener("click", () => handleAction("skip"));
document.getElementById("next-turn-btn").addEventListener("click", nextTurn);

els.modeSelect.addEventListener("change", () => {
  const isCatchphrase = els.modeSelect.value === "catchphrase";
  els.durationGroup.classList.toggle("hidden", isCatchphrase);
});

init();
