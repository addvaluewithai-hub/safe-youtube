const nf = new Intl.NumberFormat('ar-EG');

export function formatViews(n: number | null | undefined): string {
  if (n == null) return '';
  if (n >= 1_000_000_000) return `${trim(n / 1_000_000_000)} مليار مشاهدة`;
  if (n >= 1_000_000) return `${trim(n / 1_000_000)} مليون مشاهدة`;
  if (n >= 1_000) return `${trim(n / 1_000)} ألف مشاهدة`;
  return `${nf.format(n)} مشاهدة`;
}

function trim(x: number) {
  return nf.format(x >= 10 ? Math.floor(x) : Math.floor(x * 10) / 10);
}

export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  const units: [number, string, string, string][] = [
    [31536000, 'سنة', 'سنتين', 'سنوات'],
    [2592000, 'شهر', 'شهرين', 'شهور'],
    [604800, 'أسبوع', 'أسبوعين', 'أسابيع'],
    [86400, 'يوم', 'يومين', 'أيام'],
    [3600, 'ساعة', 'ساعتين', 'ساعات'],
    [60, 'دقيقة', 'دقيقتين', 'دقائق'],
  ];
  for (const [sec, one, two, many] of units) {
    const v = Math.floor(s / sec);
    if (v >= 1) {
      if (v === 1) return `منذ ${one}`;
      if (v === 2) return `منذ ${two}`;
      return `منذ ${nf.format(v)} ${v <= 10 ? many : one}`;
    }
  }
  return 'الآن';
}

/** 75 -> "1:15" */
export function clock(sec: number | null | undefined): string {
  if (sec == null || !isFinite(sec)) return '0:00';
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
