/* 关闭时间的解析与文案（纯函数） */

export function pad(n) { return String(n).padStart(2, '0'); }

// PTA 列表卡片的关闭时间有两种写法：
//   旧："关闭时间: 2026-10-17 23:59" / "关闭时间: 12:22"
//   新（2026-12 改版）："关闭 23:59" / "关闭 12-20 23:59" / "关闭 2027-03-01 23:59"
//     （同一行前面还带「开放 MM-DD HH:MM」，后面带「（1天23时后）」相对倒计时）
// MM-DD 省略年份按当前年算（PTA 跨年时才显示完整年份）。
export function parseCloseTime(text) {
  const m = /关闭(?:时间)?\s*[:：]?\s*(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})-(\d{1,2}))?\s*(?:(\d{1,2}):(\d{2}))?/.exec(text || '');
  if (!m || (!m[1] && !m[4] && !m[6])) return null;
  const hh = +(m[6] || 0), mm = +(m[7] || 0);
  if (m[1]) return new Date(+m[1], +m[2] - 1, +m[3], hh, mm);
  if (m[4]) return new Date(new Date().getFullYear(), +m[4] - 1, +m[5], hh, mm);
  const d = new Date();
  d.setHours(hh, mm, 0, 0);
  return d;
}

// Date -> "YYYY-MM-DD HH:mm"（整点零分与 PTA 一致省略时刻）
export function fmtCloseLocal(d) {
  if (!d) return '';
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return hm === '00:00' ? date : `${date} ${hm}`;
}

// 「N 天前」式相对时间（检查更新等场景的简短回指）；未来或非法输入返回空串
export function fmtAgoShort(ts, now = Date.now()) {
  const s = Math.round((now - ts) / 1000);
  if (!Number.isFinite(s) || s < 0) return '';
  if (s < 60) return '刚刚';
  const min = Math.floor(s / 60);
  if (min < 60) return `${min} 分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小时前`;
  return `${Math.floor(hr / 24)} 天前`;
}

// 剩余时间文案；已截止或 >7 天返回 null（不显示）
export function fmtCountdown(closeAt, now = Date.now()) {
  const ms = closeAt - now;
  if (ms <= 0) return null;
  const min = Math.floor(ms / 60000);
  const hr = Math.floor(min / 60);
  const day = Math.floor(hr / 24);
  if (hr < 1) return { text: `剩 ${min} 分钟`, level: 3 };
  if (hr < 24) return { text: `剩 ${hr} 小时`, level: 3 };
  if (hr < 48) return { text: `剩 ${day} 天 ${hr - day * 24} 小时`, level: 2 };
  if (day <= 7) return { text: `剩 ${day} 天`, level: 1 };
  return null;
}
