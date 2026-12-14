/**
 * check-input.mjs —— 所有入口共用的输入校验
 *
 * 为什么要有它：过去各脚本把用户输入直接喂给引擎，日期越界（月份 13、日 45、小时 99）
 * 时是底层引擎抛栈崩掉（Node.js v26 的整段调用栈），用户看不出到底哪个参数错了。
 * 现在统一在这里报「哪个参数、合法范围是什么」，退出码 2，不打印调用栈。
 *
 * 用法（在脚本里）：
 *   import { checkAt, checkYmdHms, fail } from '../../../lib/check-input.mjs';
 *   const { year, month, day, hour, minute } = checkAt(at);   // --at=YYYY-MM-DDTHH:MM
 */

/** 打印一行错误并退出（退出码 2 = 输入错误，区别于 1 = 运行失败） */
export function fail(msg) {
  console.error('[输入错误] ' + msg);
  process.exit(2);
}

/** 整数解析：给 "12"、12 都返回 12；"abc" 返回 null */
export function toInt(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : null;
}

/** 闰年与每月天数（不引入依赖，纯算术） */
export function daysInMonth(year, month) {
  return [31, isLeap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}
export function isLeap(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * 校验「公历年月日 + 时 > 分」。
 * @param {{year:number,month:number,day:number,hour:number,minute:number}} p
 * @param {number} minYear 允许的最早年份（默认 1900，农历库与真太阳时表都覆盖不到更早）
 */
export function checkYmdHms(p, minYear = 1900) {
  const { year, month, day, hour, minute } = p;
  if (![year, month, day, hour, minute].every((x) => Number.isInteger(x))) {
    fail('年月日时分必须都是整数');
  }
  if (year < minYear || year > 2200) fail(`年份 ${year} 超出支持范围（${minYear}–2200）`);
  if (month < 1 || month > 12) fail(`月份 ${month} 不合法（1–12）`);
  const dim = daysInMonth(year, month);
  if (day < 1 || day > dim) fail(`${year} 年 ${month} 月只有 ${dim} 天，收到 ${day} 日`);
  if (hour < 0 || hour > 23) fail(`小时 ${hour} 不合法（0–23）`);
  if (minute < 0 || minute > 59) fail(`分钟 ${minute} 不合法（0–59）`);
  return { year, month, day, hour, minute };
}

/**
 * 校验并解析 --at=YYYY-MM-DDTHH:MM（也接受空格分隔、可省略 :MM）。
 * @param {string} at
 * @param {number} minYear
 */
export function checkAt(at, minYear = 1900) {
  if (!at) fail('必须给 --at=YYYY-MM-DDTHH:MM');
  const m = String(at).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2})(?::(\d{1,2}))?$/);
  if (!m) fail(`--at 格式应为 2026-12-08T11:21，收到 ${at}`);
  return checkYmdHms(
    { year: +m[1], month: +m[2], day: +m[3], hour: +m[4], minute: m[5] === undefined ? 0 : +m[5] },
    minYear,
  );
}

/** 把公共参数（--year= 等）读成对象并校验；get 为各脚本自己的参数读取器 */
export function checkCliYmdHms(get) {
  const keys = ['year', 'month', 'day', 'hour', 'minute'];
  const missing = keys.filter((k) => !get(k));
  if (missing.length) fail('缺少参数：' + missing.map((k) => '--' + k).join(' '));
  const p = {};
  for (const k of keys) {
    const n = toInt(get(k));
    if (n === null) fail(`--${k} 必须是整数，收到 ${get(k)}`);
    p[k] = n;
  }
  return checkYmdHms(p);
}