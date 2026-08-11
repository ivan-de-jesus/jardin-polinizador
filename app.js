// ==========================================================
// Jardín Polinizador - Dashboard de bomba
// Versión inicial: funciona en modo local con localStorage.
// Después sustituiremos setPumpState() por Firebase RTDB.
// ==========================================================

const STORAGE_KEY = "jardinPolinizadorPump_v1";

const powerButton = document.getElementById("powerButton");
const pumpStatusPill = document.getElementById("pumpStatusPill");
const powerInstruction = document.getElementById("powerInstruction");
const currentRuntime = document.getElementById("currentRuntime");
const startsToday = document.getElementById("startsToday");
const runtimeToday = document.getElementById("runtimeToday");
const lastStart = document.getElementById("lastStart");
const statusMetric = document.getElementById("statusMetric");
const eventList = document.getElementById("eventList");
const clearHistory = document.getElementById("clearHistory");
const todayLabel = document.getElementById("todayLabel");
const startsBar = document.getElementById("startsBar");
const minutesBar = document.getElementById("minutesBar");
const startsBarValue = document.getElementById("startsBarValue");
const minutesBarValue = document.getElementById("minutesBarValue");

let timerId = null;

function defaultState() {
  return {
    isOn: false,
    startedAt: null,
    lastStartAt: null,
    daily: {},
    events: []
  };
}

function loadState() {
  try {
    return {
      ...defaultState(),
      ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}")
    };
  } catch {
    return defaultState();
  }
}

let state = loadState();

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function localDayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function ensureToday() {
  const key = localDayKey();
  if (!state.daily[key]) {
    state.daily[key] = {
      starts: 0,
      runtimeMs: 0
    };
  }
  return state.daily[key];
}

function formatClock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(total / 3600)).padStart(2, "0");
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function formatRuntime(ms) {
  const totalMin = Math.floor(ms / 60000);

  if (totalMin < 60) {
    return `${totalMin} min`;
  }

  const h = Math.floor(totalMin / 60);
  const min = totalMin % 60;
  return `${h} h ${min} min`;
}

function formatDateTime(timestamp) {
  if (!timestamp) return "Sin registro";

  return new Intl.DateTimeFormat("es-MX", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(timestamp));
}

function formatTime(timestamp) {
  return new Intl.DateTimeFormat("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).format(new Date(timestamp));
}

function addEvent(type, timestamp = Date.now()) {
  state.events.unshift({
    type,
    timestamp
  });

  // Guardamos solo los últimos 30 eventos.
  state.events = state.events.slice(0, 30);
}

function getLiveRuntimeToday() {
  const today = ensureToday();
  let total = today.runtimeMs;

  if (state.isOn && state.startedAt) {
    total += Date.now() - state.startedAt;
  }

  return total;
}

function renderEvents() {
  if (!state.events.length) {
    eventList.innerHTML = `
      <div class="empty-state">
        Aún no hay eventos registrados.
      </div>
    `;
    return;
  }

  eventList.innerHTML = state.events.slice(0, 8).map(event => {
    const on = event.type === "ON";
    return `
      <div class="event-item ${on ? "on" : "off"}">
        <span class="event-state"></span>
        <div class="event-copy">
          <strong>${on ? "Bomba encendida" : "Bomba apagada"}</strong>
          <span>${on ? "Inicio de riego" : "Fin de riego"}</span>
        </div>
        <span class="event-time">${formatTime(event.timestamp)}</span>
      </div>
    `;
  }).join("");
}

function render() {
  const today = ensureToday();
  const liveRuntime = getLiveRuntimeToday();

  powerButton.classList.toggle("on", state.isOn);
  powerButton.classList.toggle("off", !state.isOn);
  powerButton.setAttribute("aria-pressed", String(state.isOn));
  powerButton.setAttribute(
    "aria-label",
    state.isOn ? "Apagar bomba" : "Encender bomba"
  );

  pumpStatusPill.textContent = state.isOn ? "ENCENDIDA" : "APAGADA";
  pumpStatusPill.classList.toggle("on", state.isOn);
  pumpStatusPill.classList.toggle("off", !state.isOn);

  powerInstruction.textContent = state.isOn
    ? "Presiona para apagar"
    : "Presiona para encender";

  statusMetric.textContent = state.isOn ? "Encendida" : "Apagada";
  startsToday.textContent = today.starts;
  runtimeToday.textContent = formatRuntime(liveRuntime);
  lastStart.textContent = formatDateTime(state.lastStartAt);

  currentRuntime.textContent =
    state.isOn && state.startedAt
      ? formatClock(Date.now() - state.startedAt)
      : "00:00:00";

  startsBarValue.textContent = today.starts;
  minutesBarValue.textContent = Math.floor(liveRuntime / 60000);

  // Escalas visuales iniciales:
  // 10 encendidos = 100% y 120 minutos = 100%.
  startsBar.style.width = `${Math.min(100, (today.starts / 10) * 100)}%`;
  minutesBar.style.width = `${Math.min(100, (liveRuntime / 60000 / 120) * 100)}%`;

  todayLabel.textContent = new Intl.DateTimeFormat("es-MX", {
    weekday: "short",
    day: "2-digit",
    month: "short"
  }).format(new Date());

  renderEvents();
}

async function setPumpState(nextState) {
  // ========================================================
  // AQUÍ conectaremos Firebase.
  //
  // Ejemplo futuro:
  //
  // await set(ref(db, "jardinPolinizador/bomba/comando"), nextState);
  //
  // El ESP32 leerá ese valor y responderá con:
  // jardinPolinizador/bomba/estado = true/false
  // ========================================================

  const now = Date.now();
  const today = ensureToday();

  if (nextState && !state.isOn) {
    state.isOn = true;
    state.startedAt = now;
    state.lastStartAt = now;
    today.starts += 1;
    addEvent("ON", now);
  }

  if (!nextState && state.isOn) {
    if (state.startedAt) {
      today.runtimeMs += now - state.startedAt;
    }

    state.isOn = false;
    state.startedAt = null;
    addEvent("OFF", now);
  }

  saveState();
  render();
}

powerButton.addEventListener("click", async () => {
  powerButton.disabled = true;

  try {
    await setPumpState(!state.isOn);
  } finally {
    // Pequeña protección contra doble clic accidental.
    setTimeout(() => {
      powerButton.disabled = false;
    }, 350);
  }
});

clearHistory.addEventListener("click", () => {
  state.events = [];
  saveState();
  render();
});

// Actualiza contadores mientras la bomba está encendida.
timerId = setInterval(() => {
  if (state.isOn) {
    render();
  }
}, 1000);

render();
