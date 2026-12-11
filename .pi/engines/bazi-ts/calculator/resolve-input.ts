// 输入解析层 — 农历/闰月 → 公历，真太阳时经度校正，出生地解析
//
// 与 Yiqi 算法层解耦：只负责把「用户口述的生辰」变成一组确定的公历年月日时分秒。

import { Lunar } from 'lunar-typescript';
import * as https from 'https';

export interface SolarPoint {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

export interface PlaceInfo {
  place: string;
  longitude: number;
  latitude: number;
  source: 'arg' | 'builtin' | 'nominatim';
}

export interface ResolvedInput {
  /** 校正后、真正送进排盘的公历时间 */
  solar: SolarPoint;
  /** 用户原始口述的时间（公历或农历） */
  original: SolarPoint & { calendar: 'solar' | 'lunar'; leapMonth: boolean };
  timeZone: number;
  gender: 'male' | 'female';
  place?: PlaceInfo;
  solarTime: {
    applied: boolean;
    offsetMinutes: number;
    standardLongitude: number;
    clockText: string;
    correctedText: string;
  };
  notes: string[];
}

/** 内置常见城市坐标（Nominatim 不可达时的兜底） */
const BUILTIN_PLACES: Record<string, [number, number]> = {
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

/** 从地支/汉字输入里识别性别 */
export function parseGender(raw: string | undefined): 'male' | 'female' {
  if (raw === 'male' || raw === 'female') return raw;
  if (raw === '男' || raw === 'M' || raw === 'm') return 'male';
  return 'female';
}

/** 农历（含闰月）转公历；日期非法时抛错而不是静默排错盘 */
export function lunarToSolar(input: SolarPoint, leapMonth: boolean): SolarPoint {
  const lunarMonth = leapMonth ? -input.month : input.month;
  const solar = Lunar.fromYmdHms(input.year, lunarMonth, input.day, input.hour, input.minute, 0).getSolar();
  const back = solar.getLunar();
  const backMonth = back.getMonth();
  const leapMatches = (backMonth < 0) === leapMonth;
  if (back.getYear() !== input.year || Math.abs(backMonth) !== input.month || back.getDay() !== input.day || !leapMatches) {
    throw new Error(
      `农历日期不存在：${input.year}年${leapMonth ? '闰' : ''}${input.month}月${input.day}日`,
    );
  }
  return {
    year: solar.getYear(),
    month: solar.getMonth(),
    day: solar.getDay(),
    hour: input.hour,
    minute: input.minute,
  };
}

/** 按经度做真太阳时校正：每偏离标准经线 1° = 4 分钟 */
export function applyTrueSolarTime(
  input: SolarPoint,
  longitude: number,
  timeZone: number,
): { point: SolarPoint; offsetMinutes: number; standardLongitude: number } {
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

function matchBuiltinPlace(place: string): [string, number, number] | undefined {
  for (const [name, coords] of Object.entries(BUILTIN_PLACES)) {
    if (place.includes(name)) return [name, coords[1], coords[0]];
  }
  return undefined;
}

function nominatimSearch(query: string): Promise<{ lon: number; lat: number; display: string } | undefined> {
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

/** 出生地 → 经纬度：内置表优先，查不到再走 Nominatim */
export async function resolvePlace(place: string): Promise<PlaceInfo | undefined> {
  const trimmed = place.trim();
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

function ymd(point: SolarPoint): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${point.year}-${pad(point.month)}-${pad(point.day)} ${pad(point.hour)}:${pad(point.minute)}`;
}

export interface BuildInputOptions {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  gender: 'male' | 'female';
  timeZone?: number;
  isLunar?: boolean;
  leapMonth?: boolean;
  birthPlace?: string;
  longitude?: number;
  latitude?: number;
  solarTime?: boolean;
}

/** 把命令行参数收敛成排盘输入 + 可审计的校正记录 */
export async function buildResolvedInput(options: BuildInputOptions): Promise<ResolvedInput> {
  const timeZone = options.timeZone ?? 8;
  const isLunar = options.isLunar === true;
  const leapMonth = options.leapMonth === true;
  if (leapMonth && !isLunar) {
    throw new Error('--leapMonth 只能和 --isLunar=true 一起使用');
  }
  const clockText = ymd(options);

  let place: PlaceInfo | undefined;
  if (options.longitude !== undefined) {
    place = {
      place: options.birthPlace ?? '自定义经度',
      longitude: options.longitude,
      latitude: options.latitude ?? 0,
      source: 'arg',
    };
  } else if (options.birthPlace) {
    place = await resolvePlace(options.birthPlace);
  }

  const notes: string[] = [];
  let solar: SolarPoint = {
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
