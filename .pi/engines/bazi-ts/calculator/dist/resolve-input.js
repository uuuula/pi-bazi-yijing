'use strict';
// 输入解析层 — 农历/闰月 → 公历，真太阳时经度校正，出生地解析
// （dist 侧实现，与 resolve-input.ts 对应）

const { Lunar } = require('lunar-typescript');
const https = require('https');

const BUILTIN_PLACES = {
  '北京': [39.90, 116.40], '上海': [31.23, 121.47], '广州': [23.13, 113.26],
  '深圳': [22.54, 114.06], '成都': [30.66, 104.07], '杭州': [30.27, 120.16],
  '武汉': [30.59, 114.31], '西安': [34.34, 108.94], '南京': [32.06, 118.80],
  '重庆': [29.56, 106.55], '天津': [39.13, 117.20], '沈阳': [41.81, 123.43],
  '长沙': [28.23, 112.94], '哈尔滨': [45.80, 126.53], '济南': [36.65, 117.12],
  '郑州': [34.75, 113.63], '昆明': [25.04, 102.72], '福州': [26.07, 119.30],
  '合肥': [31.82, 117.23], '南昌': [28.68, 115.89], '乌鲁木齐': [43.83, 87.62],
  '拉萨': [29.65, 91.14], '海口': [20.04, 110.32], '台北': [25.03, 121.57],
  '香港': [22.32, 114.17], '澳门': [22.20, 113.54],
};

function parseGender(raw) {
  if (raw === 'male' || raw === 'female') return raw;
  if (raw === '男' || raw === 'M' || raw === 'm') return 'male';
  return 'female';
}

function lunarToSolar(input, leapMonth) {
  const lunarMonth = leapMonth ? -input.month : input.month;
  const solar = Lunar.fromYmdHms(input.year, lunarMonth, input.day, input.hour, input.minute, 0).getSolar();
  const back = solar.getLunar();
  const backMonth = back.getMonth();
  const leapMatches = (backMonth < 0) === leapMonth;
  if (back.getYear() !== input.year || Math.abs(backMonth) !== input.month || back.getDay() !== input.day || !leapMatches) {
    throw new Error(`农历日期不存在：${input.year}年${leapMonth ? '闰' : ''}${input.month}月${input.day}日`);
  }
  return {
    year: solar.getYear(),
    month: solar.getMonth(),
    day: solar.getDay(),
    hour: input.hour,
    minute: input.minute,
  };
}

function applyTrueSolarTime(input, longitude, timeZone) {
  const standardLongitude = timeZone * 15;
  const offsetMinutes = Math.round((longitude - standardLongitude) * 4);
  const dt = new Date(Date.UTC(input.year, input.month - 1, input.day, input.hour, input.minute, 0));
  dt.setUTCMinutes(dt.getUTCMinutes() + offsetMinutes);
  return {
    point: {
      year: dt.getUTCFullYear(),
      month: dt.getUTCMonth() + 1,
      day: dt.getUTCDate(),
      hour: dt.getUTCHours(),
      minute: dt.getUTCMinutes(),
    },
    offsetMinutes,
    standardLongitude,
  };
}

function matchBuiltinPlace(place) {
  for (const [name, coords] of Object.entries(BUILTIN_PLACES)) {
    if (place.includes(name)) return [name, coords[1], coords[0]];
  }
  return undefined;
}

function nominatimSearch(query) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=zh&q=${encodeURIComponent(query)}`;
  return new Promise((resolve) => {
    const req = https.get(url, { headers: { 'User-Agent': 'bazi-ziwei-skill/1.0' }, timeout: 8000 }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        try {
          const list = JSON.parse(body);
          if (Array.isArray(list) && list.length > 0) {
            const hit = list[0];
            resolve({ lon: Number(hit.lon), lat: Number(hit.lat), display: String(hit.display_name || query) });
          } else {
            resolve(undefined);
          }
        } catch {
          resolve(undefined);
        }
      });
    });
    req.on('timeout', () => { req.destroy(); resolve(undefined); });
    req.on('error', () => resolve(undefined));
  });
}

async function resolvePlace(place) {
  const trimmed = String(place || '').trim();
  if (!trimmed) return undefined;
  const builtin = matchBuiltinPlace(trimmed);
  if (builtin) {
    return { place: builtin[0], longitude: builtin[1], latitude: builtin[2], source: 'builtin' };
  }
  const queries = [trimmed];
  if (/[\u4e00-\u9fff]/.test(trimmed) && !trimmed.includes('中国') && !trimmed.includes('China')) {
    queries.push(`${trimmed}, China`);
  }
  for (const query of queries) {
    const hit = await nominatimSearch(query);
    if (hit !== undefined) {
      return { place: trimmed, longitude: hit.lon, latitude: hit.lat, source: 'nominatim' };
    }
  }
  return undefined;
}

function ymd(point) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${point.year}-${pad(point.month)}-${pad(point.day)} ${pad(point.hour)}:${pad(point.minute)}`;
}

async function buildResolvedInput(options) {
  const timeZone = options.timeZone === undefined ? 8 : options.timeZone;
  const isLunar = options.isLunar === true;
  const leapMonth = options.leapMonth === true;
  if (leapMonth && !isLunar) {
    throw new Error('--leapMonth 只能和 --isLunar=true 一起使用');
  }
  const clockText = ymd(options);

  let place;
  if (options.longitude !== undefined) {
    place = {
      place: options.birthPlace || '自定义经度',
      longitude: options.longitude,
      latitude: options.latitude === undefined ? 0 : options.latitude,
      source: 'arg',
    };
  } else if (options.birthPlace) {
    place = await resolvePlace(options.birthPlace);
  }

  const notes = [];
  let solar = {
    year: options.year, month: options.month, day: options.day,
    hour: options.hour, minute: options.minute,
  };
  if (isLunar) {
    solar = lunarToSolar(solar, leapMonth);
    notes.push(`农历${leapMonth ? '闰' : ''}${options.month}月${options.day}日 → 公历 ${ymd(solar)}`);
  }

  const wantSolarTime = options.solarTime !== false;
  let solarTime = {
    applied: false,
    offsetMinutes: 0,
    standardLongitude: timeZone * 15,
    clockText,
    correctedText: clockText,
  };
  if (place !== undefined && wantSolarTime) {
    const corrected = applyTrueSolarTime(solar, place.longitude, timeZone);
    solar = corrected.point;
    solarTime = {
      applied: true,
      offsetMinutes: corrected.offsetMinutes,
      standardLongitude: corrected.standardLongitude,
      clockText,
      correctedText: ymd(corrected.point),
    };
    notes.push(
      `真太阳时：经度 ${place.longitude.toFixed(2)}°E，标准经线 ${corrected.standardLongitude}°E，`
      + `偏移 ${corrected.offsetMinutes >= 0 ? '+' : ''}${corrected.offsetMinutes} 分钟`,
    );
  } else if (options.birthPlace && place === undefined) {
    notes.push(`出生地「${options.birthPlace}」解析失败，未做真太阳时校正`);
  }

  return {
    solar,
    original: {
      year: options.year, month: options.month, day: options.day,
      hour: options.hour, minute: options.minute,
      calendar: isLunar ? 'lunar' : 'solar',
      leapMonth,
    },
    timeZone,
    gender: options.gender,
    ...(place !== undefined ? { place } : {}),
    solarTime,
    notes,
  };
}

module.exports = {
  BUILTIN_PLACES,
  parseGender,
  lunarToSolar,
  applyTrueSolarTime,
  resolvePlace,
  buildResolvedInput,
};
