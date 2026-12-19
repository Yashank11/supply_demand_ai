// Live 16-day weather for the ten hubs from Open-Meteo (free, no key), cached for 3 hours.

import { HUBS } from './catalog.js';
import { dayOf } from './time.js';

const KEY = 'scout.weather.v1';
const TTL = 3 * 3600 * 1000;

function parse(json) {
  const arr = Array.isArray(json) ? json : [json];
  const out = {};
  arr.forEach((loc, i) => {
    const h = HUBS[i];
    const d = loc?.daily;
    if (!h || !d?.time) return;
    out[h.id] = {
      days: d.time.map(dayOf),
      iso: d.time,
      tmax: d.temperature_2m_max,
      tmin: d.temperature_2m_min,
      rain: d.precipitation_sum,
      pop: d.precipitation_probability_max,
      code: d.weather_code,
    };
  });
  return Object.keys(out).length === HUBS.length ? out : null;
}

export function cachedWeather() {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (c?.data) return { data: parse(c.data), at: c.at, fresh: Date.now() - c.at < TTL };
  } catch {
    /* ignore */
  }
  return null;
}

export async function loadWeather({ force = false } = {}) {
  const c = cachedWeather();
  if (c?.data && c.fresh && !force) return { data: c.data, at: c.at, source: 'cache' };
  const lat = HUBS.map((h) => h.lat).join(',');
  const lon = HUBS.map((h) => h.lon).join(',');
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,weather_code' +
    '&timezone=Asia%2FKolkata&forecast_days=16';
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const data = parse(json);
    if (!data) throw new Error('unexpected response');
    const at = Date.now();
    try {
      localStorage.setItem(KEY, JSON.stringify({ at, data: json }));
    } catch {
      /* storage full: fine */
    }
    return { data, at, source: 'live' };
  } catch (e) {
    if (c?.data) return { data: c.data, at: c.at, source: 'stale', error: String(e.message || e) };
    return { data: null, at: null, source: 'climatology', error: String(e.message || e) };
  }
}

export const WMO = {
  0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog', 51: 'Drizzle', 53: 'Drizzle', 55: 'Drizzle',
  61: 'Rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Snow', 73: 'Snow', 75: 'Snow',
  80: 'Showers', 81: 'Showers', 82: 'Violent showers', 95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm',
};
