// Live mode: the window follows the real clock and the real weather of the chosen city.
// The weather comes through Bloom's own API, so the browser never calls the weather service.
// Switched off in Settings, the app goes back to the light and season picked there.
import { API } from './api.js';

const KEY = 'bloom-live-v1';
const readings = {};

export function isLive() {
  if (new URLSearchParams(location.search).get('live') === '0') return false;
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}

export function setLive(on) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* Live mode then lasts for this visit. */ }
}

export async function refresh(region) {
  try {
    const response = await fetch(`${API}/weather/${region}`);
    if (!response.ok) return null;
    readings[region] = { ...(await response.json()), at: Date.now() };
    return readings[region];
  } catch { return null; }
}

export const liveWeather = (region) => (isLive() ? readings[region] || null : null);

// The city's own clock when its weather is known, the device's clock otherwise.
function cityNow(region) {
  const reading = readings[region];
  if (!reading) return new Date();
  return new Date(new Date(reading.local_time).getTime() + Date.now() - reading.at);
}

const hours = (date) => date.getHours() + date.getMinutes() / 60;

export const liveHour = (region) => hours(cityNow(region));

export function liveTime(region) {
  const reading = readings[region];
  const now = liveHour(region);
  const sunrise = reading ? hours(new Date(reading.sunrise)) : 7;
  const sunset = reading ? hours(new Date(reading.sunset)) : 18.5;
  if (now < sunrise - 0.5 || now >= Math.max(sunset + 2.5, 21.5)) return 'night';
  if (now < 10.5) return 'morning';
  if (now < sunset - 1.5) return 'day';
  return 'evening';
}

export function liveSeason(region) {
  const month = cityNow(region).getMonth();
  return ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][month];
}
