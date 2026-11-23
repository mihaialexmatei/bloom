// The line under the window: one small, kind suggestion picked from the time and the weather.
const LINES = {
  rain: {
    morning: 'A rainy start. Something warm before you head out.',
    day: 'Rain outside. A good hour for tea and a stretch.',
    evening: 'Rain on the window. Soup weather tonight.',
    night: 'Rain on the roof. Let it carry you to sleep.',
  },
  snow: {
    morning: 'Snow this morning. Wrap up warm and take it slow.',
    day: 'Snow outside. A short walk, then something hot.',
    evening: 'A snowy evening. Stay in, eat warm.',
    night: 'Quiet snow outside. Time to rest.',
  },
  cold: {
    morning: 'A cold morning. Start with something warm.',
    day: 'Cold and bright. A brisk walk wakes you up.',
    evening: 'A cold evening. Something warm on the stove?',
    night: 'Cold out, warm in. Time to wind down.',
  },
  warm: {
    morning: 'A warm morning. Fill your water bottle first.',
    day: 'A warm day. Keep a glass of water close.',
    evening: 'A warm evening. Eat light, walk slow.',
    night: 'A warm night. Window open, screens off.',
  },
  cloudy: {
    morning: 'A soft grey morning. Breakfast first.',
    day: 'A grey, gentle day. Stretch your legs for ten minutes.',
    evening: 'A quiet evening. Something warm and simple.',
    night: 'Lights low. Tomorrow can wait.',
  },
  clear: {
    morning: 'A bright morning. Open the window for a minute.',
    day: 'It is dry out. A short walk between classes?',
    evening: 'A calm evening. A slow dinner, no screens?',
    night: 'The day is done. Rest is part of training.',
  },
};

export function nudge(time, weather) {
  if (!weather) return LINES.cloudy[time];
  if (weather.kind === 'rain' || weather.kind === 'snow') return LINES[weather.kind][time];
  if (weather.temperature_c <= 5) return LINES.cold[time];
  if (weather.temperature_c >= 25) return LINES.warm[time];
  return LINES[weather.kind][time];
}
