/* AVERA — 天氣：使用免金鑰的 Open-Meteo API；離線時可手動輸入 */
(function (global) {
  'use strict';
  const CITIES = {
    taipei: ['台北', 25.033, 121.565], newtaipei: ['新北', 25.012, 121.465], taoyuan: ['桃園', 24.993, 121.301],
    hsinchu: ['新竹', 24.804, 120.971], taichung: ['台中', 24.148, 120.674], tainan: ['台南', 22.999, 120.227],
    kaohsiung: ['高雄', 22.627, 120.301], hualien: ['花蓮', 23.977, 121.604], yilan: ['宜蘭', 24.757, 121.753],
    tokyo: ['東京', 35.676, 139.65], seoul: ['首爾', 37.566, 126.978], london: ['倫敦', 51.507, -0.128],
    paris: ['巴黎', 48.857, 2.352], newyork: ['紐約', 40.713, -74.006]
  };
  const CODE = c => c === 0 ? ['晴朗', '☀️'] : c <= 2 ? ['晴時多雲', '🌤️'] : c === 3 ? ['陰天', '☁️'] : c <= 48 ? ['有霧', '🌫️']
    : c <= 57 ? ['毛毛雨', '🌦️'] : c <= 67 ? ['下雨', '🌧️'] : c <= 77 ? ['下雪', '🌨️'] : c <= 82 ? ['陣雨', '🌧️'] : c <= 86 ? ['陣雪', '🌨️'] : ['雷雨', '⛈️'];

  async function fetchWeather(lat, lon) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,precipitation,weather_code,relative_humidity_2m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=7`;
    const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 7000);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error('weather http ' + r.status);
      const j = await r.json();
      const cur = j.current, d = j.daily;
      const [desc, icon] = CODE(cur.weather_code);
      const rainProb = d.precipitation_probability_max[0] ?? 0;
      return {
        temp: cur.temperature_2m, feels: cur.apparent_temperature, humidity: cur.relative_humidity_2m,
        desc, icon, rain: cur.precipitation > 0 || rainProb >= 50 || cur.weather_code >= 51, rainProb,
        tmax: d.temperature_2m_max[0], tmin: d.temperature_2m_min[0],
        week: d.time.map((t, i) => ({ date: t, tmax: d.temperature_2m_max[i], tmin: d.temperature_2m_min[i], rain: d.precipitation_probability_max[i], icon: CODE(d.weather_code[i])[1] }))
      };
    } finally { clearTimeout(tm); }
  }
  function byCity(key) { const c = CITIES[key] || CITIES.taipei; return fetchWeather(c[1], c[2]); }
  function byGeo() {
    return new Promise((res, rej) => {
      if (!navigator.geolocation) return rej(new Error('不支援定位'));
      navigator.geolocation.getCurrentPosition(p => fetchWeather(p.coords.latitude, p.coords.longitude).then(res, rej), rej, { timeout: 8000 });
    });
  }
  global.AWeather = { CITIES, byCity, byGeo };
})(window);
