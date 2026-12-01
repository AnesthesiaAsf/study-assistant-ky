// Bilibili 搜索：公开接口 + wbi 签名 + 可选 SESSDATA cookie 提升质量。
import crypto from 'node:crypto';

const MIXIN_KEY_TAB = [46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52];

function getMixinKey(orig) {
  return MIXIN_KEY_TAB.map(i => orig[i]).join('').slice(0, 32);
}

function encWbi(params, imgKey, subKey) {
  const mixin = getMixinKey(imgKey + subKey);
  const cur = Math.round(Date.now() / 1000);
  const query = { ...params, wts: cur };
  const keys = Object.keys(query).sort();
  const sp = keys.map(k => encodeURIComponent(k) + '=' + encodeURIComponent(String(query[k]).replace(/[!'()*]/g, ''))).join('&');
  const md5 = crypto.createHash('md5').update(sp + mixin).digest('hex');
  query.w_rid = md5;
  return query;
}

function defaultCookies() {
  // 常见必要 cookie 占位；用户配置 SESSDATA 后可覆盖。
  return {
    buvid3: undefined,
    b_nut: String(Math.round(Date.now() / 1000)),
    CURRENT_FNVAL: '4048'
  };
}

function cookieStr(cookieObj, extra) {
  const entries = Object.entries({ ...defaultCookies(), ...(extra || {}) })
    .filter(([k, v]) => k && v !== undefined && v !== null && v !== '');
  return entries.map(([k, v]) => k + '=' + v).join('; ');
}

async function getWbiKeys() {
  const res = await fetch('https://api.bilibili.com/x/web-interface/nav', {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36' }
  });
  const data = await res.json();
  const img = data?.data?.wbi_img?.img_url || '';
  const sub = data?.data?.wbi_img?.sub_url || '';
  const imgKey = img.slice(img.lastIndexOf('/') + 1).split('.')[0];
  const subKey = sub.slice(sub.lastIndexOf('/') + 1).split('.')[0];
  return { imgKey, subKey };
}

// 归一化质量分：0-100
function scoreOf(v) {
  const play = Number(v.play) || 0;
  const like = Number(v.like) || 0;
  const coins = Number(v.coins) || 0;
  const favorite = Number(v.favorite) || 0;
  const danmaku = Number(v.danmaku) || 0;
  const raw = Math.log10(play + 1) * 6 + Math.log10(like + 1) * 8 + Math.log10(coins + 1) * 5 + Math.log10(favorite + 1) * 3 + Math.log10(danmaku + 1) * 2;
  return Math.round(Math.min(100, raw * 4));
}

export async function search(query, { sessdata } = {}) {
  const { imgKey, subKey } = await getWbiKeys();
  const params = encWbi({ search_type: 'video', keyword: query, page: 1, page_size: 10 }, imgKey, subKey);
  const qs = Object.entries(params).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
  const cookies = sessdata ? { SESSDATA: sessdata } : {};
  const res = await fetch('https://api.bilibili.com/x/web-interface/wbi/search/type?' + qs, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
      'Referer': 'https://www.bilibili.com',
      'Cookie': cookieStr(cookies)
    }
  });
  if (!res.ok) throw new Error('bilibili ' + res.status);
  const data = await res.json();
  if (data.code !== 0) throw new Error('bilibili code ' + data.code + ' ' + (data.message || ''));
  const list = (data?.data?.result || []).map(v => ({
    title: String(v.title || '').replace(/<[^>]+>/g, ''),
    url: 'https://www.bilibili.com/video/' + (v.bvid || ''),
    summary: String(v.description || '').slice(0, 120),
    source: 'bilibili',
    score: scoreOf(v),
    signals: {
      play: v.play, like: v.like, coins: v.coins, favorite: v.favorite, danmaku: v.danmaku,
      author: v.author, duration: v.duration
    },
    need_login: false
  }));
  return list;
}
