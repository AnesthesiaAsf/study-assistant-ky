// 权威时间：优先取互联网时间，失败回落本机。按 Asia/Shanghai 组织日期。
import { execSync } from 'node:child_process';

let cachedOffsetMs = null; // 本机时钟相对互联网时间的偏移

export async function syncTime() {
  const sources = [
    'https://worldtimeapi.org/api/ip',
    'http://worldtimeapi.org/api/timezone/Asia/Shanghai'
  ];
  for (const url of sources) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      const data = await res.json();
      const real = new Date(data.datetime || data.utc_datetime).getTime();
      if (real) { cachedOffsetMs = real - Date.now(); return real; }
    } catch {}
  }
  return Date.now();
}

export function nowWithOffset() {
  return cachedOffsetMs == null ? Date.now() : Date.now() + cachedOffsetMs;
}

// 返回 Asia/Shanghai 的 YYYY-MM-DD（用 Intl，保证正确）
export function todayStr() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(nowWithOffset()));
}

export function timeStr() {
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(nowWithOffset()));
}

export function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00+08:00');
  d.setDate(d.getDate() + n);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
