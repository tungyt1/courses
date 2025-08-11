const capitals = [
  { city: "Canberra", state: "ACT", lat: -35.282, lon: 149.128, tz: "Australia/Sydney" },
  { city: "Sydney", state: "NSW", lat: -33.8688, lon: 151.2093, tz: "Australia/Sydney" },
  { city: "Melbourne", state: "VIC", lat: -37.8136, lon: 144.9631, tz: "Australia/Melbourne" },
  { city: "Brisbane", state: "QLD", lat: -27.4698, lon: 153.0251, tz: "Australia/Brisbane" },
  { city: "Adelaide", state: "SA", lat: -34.9285, lon: 138.6007, tz: "Australia/Adelaide" },
  { city: "Perth", state: "WA", lat: -31.9523, lon: 115.8613, tz: "Australia/Perth" },
  { city: "Hobart", state: "TAS", lat: -42.8821, lon: 147.3272, tz: "Australia/Hobart" },
  { city: "Darwin", state: "NT", lat: -12.4634, lon: 130.8456, tz: "Australia/Darwin" },
];

const cardsContainer = document.getElementById("cardsContainer");
const loadingEl = document.getElementById("loading");
const statusEl = document.getElementById("status");
const statusTextEl = document.getElementById("statusText");
const dateInput = document.getElementById("dateInput");
const refreshBtn = document.getElementById("refreshBtn");

// Prefer forecast, fallback to archive for historical dates
const FORECAST_BASE = "https://api.open-meteo.com/v1/forecast";
const ARCHIVE_BASE = "https://archive-api.open-meteo.com/v1/archive";

function formatDateInputValue(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function showStatus(message, kind = "info") {
  statusTextEl.textContent = message;
  statusEl.classList.remove("hidden");
  statusEl.classList.toggle("text-red-600", kind === "error");
}

function hideStatus() {
  statusEl.classList.add("hidden");
}

function createSkeletonCards() {
  const skeleton = document.createElement("template");
  skeleton.innerHTML = capitals
    .map(
      () => `
    <div class="glass border border-white/40 dark:border-white/10 rounded-2xl p-5 shadow-sm animate-pulse">
      <div class="h-6 w-40 bg-slate-200 dark:bg-slate-700 rounded mb-3"></div>
      <div class="grid grid-cols-2 gap-3 text-sm">
        <div class="h-4 w-24 bg-slate-200 dark:bg-slate-700 rounded"></div>
        <div class="h-4 w-20 bg-slate-200 dark:bg-slate-700 rounded"></div>
        <div class="h-4 w-28 bg-slate-200 dark:bg-slate-700 rounded"></div>
        <div class="h-4 w-16 bg-slate-200 dark:bg-slate-700 rounded"></div>
      </div>
    </div>`
    )
    .join("");
  return skeleton.content;
}

function weatherCodeToText(code) {
  // Open-Meteo WMO weather interpretation codes
  const map = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    56: "Light freezing drizzle",
    57: "Dense freezing drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    66: "Light freezing rain",
    67: "Heavy freezing rain",
    71: "Slight snow",
    73: "Moderate snow",
    75: "Heavy snow",
    77: "Snow grains",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    85: "Slight snow showers",
    86: "Heavy snow showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
  };
  return map[code] ?? "Unknown";
}

function buildDailyParams(lat, lon, date, tz) {
  return new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily: [
      "weathercode",
      "temperature_2m_max",
      "temperature_2m_min",
      "precipitation_sum",
      "windspeed_10m_max",
    ].join(","),
    start_date: date,
    end_date: date,
    timezone: tz,
    temperature_unit: "celsius",
    windspeed_unit: "kmh",
    precipitation_unit: "mm",
  });
}

function buildDailyUrl(baseUrl, lat, lon, date, tz) {
  return `${baseUrl}?${buildDailyParams(lat, lon, date, tz).toString()}`;
}

async function fetchDailyForCity(cityInfo, dateStr) {
  const attempt = async (baseUrl) => {
    const url = buildDailyUrl(baseUrl, cityInfo.lat, cityInfo.lon, dateStr, cityInfo.tz);
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    const d = json.daily;
    if (!d || !d.time || d.time.length === 0) return null;
    const i = 0;
    return {
      city: cityInfo.city,
      state: cityInfo.state,
      date: d.time[i],
      code: d.weathercode?.[i] ?? null,
      tMax: d.temperature_2m_max?.[i] ?? null,
      tMin: d.temperature_2m_min?.[i] ?? null,
      precip: d.precipitation_sum?.[i] ?? null,
      windMax: d.windspeed_10m_max?.[i] ?? null,
    };
  };

  // Try forecast first; if empty, try archive
  let result = await attempt(FORECAST_BASE);
  if (!result) {
    result = await attempt(ARCHIVE_BASE);
  }
  if (!result) {
    throw new Error("No data for the selected date");
  }
  return result;
}

function renderCard(result) {
  const codeText = result.code != null ? weatherCodeToText(result.code) : "—";
  const temp = [
    result.tMax != null ? `${Math.round(result.tMax)}°C` : "—",
    result.tMin != null ? `${Math.round(result.tMin)}°C` : "—",
  ];
  const precip = result.precip != null ? `${result.precip.toFixed(1)} mm` : "—";
  const wind = result.windMax != null ? `${Math.round(result.windMax)} km/h` : "—";

  const card = document.createElement("div");
  card.className = "glass border border-white/40 dark:border-white/10 rounded-2xl p-5 shadow-sm";
  card.innerHTML = `
    <div class="flex items-baseline justify-between">
      <h3 class="text-lg font-semibold">${result.city}, ${result.state}</h3>
      <span class="text-xs text-slate-500">${result.date}</span>
    </div>
    <div class="mt-3 grid grid-cols-2 gap-3 text-sm">
      <div class="rounded-xl bg-white/60 dark:bg-slate-800/60 border border-white/40 dark:border-white/10 p-3">
        <div class="text-xs opacity-70">Conditions</div>
        <div class="mt-1 font-medium">${codeText}</div>
      </div>
      <div class="rounded-xl bg-white/60 dark:bg-slate-800/60 border border-white/40 dark:border-white/10 p-3">
        <div class="text-xs opacity-70">Temp (max/min)</div>
        <div class="mt-1 font-medium">${temp[0]} / ${temp[1]}</div>
      </div>
      <div class="rounded-xl bg-white/60 dark:bg-slate-800/60 border border-white/40 dark:border-white/10 p-3">
        <div class="text-xs opacity-70">Precipitation</div>
        <div class="mt-1 font-medium">${precip}</div>
      </div>
      <div class="rounded-xl bg-white/60 dark:bg-slate-800/60 border border-white/40 dark:border-white/10 p-3">
        <div class="text-xs opacity-70">Max wind</div>
        <div class="mt-1 font-medium">${wind}</div>
      </div>
    </div>
  `;
  return card;
}

function renderErrorCard(cityInfo, message) {
  const card = document.createElement("div");
  card.className = "glass border border-white/40 dark:border-white/10 rounded-2xl p-5 shadow-sm";
  card.innerHTML = `
    <div class="flex items-baseline justify-between">
      <h3 class="text-lg font-semibold">${cityInfo.city}, ${cityInfo.state}</h3>
    </div>
    <div class="mt-2 text-sm text-red-600">${message}</div>
  `;
  return card;
}

async function load(dateStr) {
  hideStatus();
  loadingEl.classList.remove("hidden");
  cardsContainer.innerHTML = "";
  cardsContainer.appendChild(createSkeletonCards());

  try {
    const results = await Promise.all(
      capitals.map(async (info) => {
        try {
          return await fetchDailyForCity(info, dateStr);
        } catch (e) {
          return { error: true, info, message: e.message };
        }
      })
    );

    cardsContainer.innerHTML = "";
    for (const r of results) {
      if (r.error) {
        cardsContainer.appendChild(
          renderErrorCard(r.info, r.message || "Failed to load")
        );
      } else {
        cardsContainer.appendChild(renderCard(r));
      }
    }
  } catch (e) {
    showStatus(`Something went wrong: ${e.message}`, "error");
  } finally {
    loadingEl.classList.add("hidden");
  }
}

function init() {
  const today = new Date();
  // Input constraints: archive supports from 1979; forecast roughly ~14 days ahead
  dateInput.min = "1979-01-01";
  const maxDate = new Date(today);
  maxDate.setDate(maxDate.getDate() + 14);
  dateInput.max = formatDateInputValue(maxDate);

  dateInput.value = formatDateInputValue(today);

  refreshBtn.addEventListener("click", () => {
    load(dateInput.value);
  });
  dateInput.addEventListener("change", () => load(dateInput.value));
  load(dateInput.value);
}

init();