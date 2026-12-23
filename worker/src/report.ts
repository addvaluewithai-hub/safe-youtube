/** The daily report: what happened, as a clean right-to-left HTML email plus a plain-text copy. */

export type Event = { kind: string; at: number; seconds: number; data: Record<string, unknown> };

export type ReportInput = {
  childName: string;
  tz: string;
  now: number;
  events: Event[];
  /** seconds watched in the day before, to compare with */
  before: number | null;
  base: string;
  stopUrl: string;
};

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const nf = new Intl.NumberFormat('ar-EG');
export const num = (n: number) => nf.format(n);

const count = (n: number, one: string, two: string, few: string, many: string) =>
  n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${num(n)} ${few}` : `${num(n)} ${many}`;

/** 5400 -> "ساعة و٣٠ دقيقة" */
export function duration(seconds: number): string {
  const min = Math.round(seconds / 60);
  if (seconds > 0 && min < 1) return 'أقل من دقيقة';
  const h = Math.floor(min / 60);
  const m = min % 60;
  const hours = h ? count(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة') : '';
  const mins = m || !h ? (m === 0 ? '٠ دقيقة' : count(m, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')) : '';
  return [hours, mins].filter(Boolean).join(' و');
}

const formats = new Map<string, { time: Intl.DateTimeFormat; day: Intl.DateTimeFormat; key: Intl.DateTimeFormat }>();
function fmt(tz: string) {
  let f = formats.get(tz);
  if (!f) {
    f = {
      time: new Intl.DateTimeFormat('ar-EG', { timeZone: tz, hour: 'numeric', minute: '2-digit' }),
      day: new Intl.DateTimeFormat('ar-EG', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long' }),
      key: new Intl.DateTimeFormat('en-CA', { timeZone: tz }),
    };
    formats.set(tz, f);
  }
  return f;
}

// ---------- colours and pieces ----------

const C = { ink: '#3B3470', soft: '#7E78AD', sky: '#E4F5FF', line: '#D9EDFA', pink: '#D6327C', pinkSoft: '#FFE3F0', blue: '#1F8FCC', blueSoft: '#DDF1FD', sun: '#A86A00', sunSoft: '#FFF2CC', white: '#FFFFFF' };
const FONT = "'Baloo Bhaijaan 2','Segoe UI',Tahoma,Arial,sans-serif";

const card = (inner: string) =>
  `<tr><td style="padding:0 16px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.white};border-radius:20px"><tr><td style="padding:18px 18px 16px">${inner}</td></tr></table></td></tr>`;
const heading = (t: string) => `<div style="font:800 18px/26px ${FONT};color:${C.ink};margin:0 0 10px">${t}</div>`;
const small = (t: string) => `<span style="font:400 13px/20px ${FONT};color:${C.soft}">${t}</span>`;

function tile(value: string, label: string, bg: string) {
  return `<td width="50%" style="padding:0 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg};border-radius:16px"><tr><td align="center" style="padding:12px 6px"><div style="font:800 22px/30px ${FONT};color:${C.ink}">${value}</div><div style="font:600 12.5px/18px ${FONT};color:${C.soft}">${label}</div></td></tr></table></td>`;
}

/** One bar per channel: length is time, the numbers are written next to it. */
function channelBars(rows: { name: string; seconds: number }[]) {
  const max = Math.max(...rows.map((r) => r.seconds), 1);
  return rows
    .map((r) => {
      const w = Math.max(2, Math.round((r.seconds / max) * 100));
      const rest = w < 100 ? `<td width="${100 - w}%" style="font-size:0;line-height:0">&nbsp;</td>` : '';
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px"><tr><td style="font:600 14px/20px ${FONT};color:${C.ink}">${esc(r.name)}</td><td align="left" style="font:600 13px/20px ${FONT};color:${C.ink};white-space:nowrap;padding-right:10px">${duration(r.seconds)}</td></tr><tr><td colspan="2" style="padding-top:4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.sky};border-radius:4px"><tr><td width="${w}%" height="10" style="background:${C.pink};border-radius:4px;font-size:0;line-height:0">&nbsp;</td>${rest}</tr></table></td></tr></table>`;
    })
    .join('');
}

// ---------- the other things that can happen ----------

/** Repeats are folded into one line ("٣ مرات"), so a parent adding forty channels is not forty lines. */
function otherLines(events: Event[], time: (at: number) => string): { icon: string; text: string; alert: boolean }[] {
  const out: { icon: string; text: string; alert: boolean }[] = [];
  const wrong = events.filter((e) => e.kind === 'pin' && !e.data.ok);
  if (wrong.length)
    out.push({ icon: '🔐', alert: true, text: `حد كتب الرقم السري غلط ${count(wrong.length, 'مرة واحدة', 'مرتين', 'مرات', 'مرة')} (آخرها ${time(wrong.at(-1)!.at)})` });
  const opened = events.filter((e) => e.kind === 'pin' && e.data.ok);
  if (opened.length) out.push({ icon: '🔓', alert: false, text: `منطقة ولي الأمر اتفتحت ${count(opened.length, 'مرة واحدة', 'مرتين', 'مرات', 'مرة')} (آخرها ${time(opened.at(-1)!.at)})` });
  for (const e of events.filter((x) => x.kind === 'pin_changed')) out.push({ icon: '🔑', alert: true, text: `الرقم السري اتغيّر الساعة ${time(e.at)}` });
  const what: Record<string, string> = { channel: 'قناة', playlist: 'قائمة تشغيل', video: 'فيديو' };
  for (const on of [true, false]) {
    const list = events.filter((e) => e.kind === 'approve' && !!e.data.on === on);
    if (!list.length) continue;
    const names = list.slice(0, 5).map((e) => `${what[String(e.data.what)] ?? ''} «${esc(e.data.title)}»`);
    out.push({ icon: on ? '➕' : '➖', alert: false, text: `${on ? 'اتضاف' : 'اتشال'}: ${names.join('، ')}${list.length > 5 ? ` و${num(list.length - 5)} كمان` : ''}` });
  }
  for (const e of events.filter((x) => x.kind === 'email')) out.push({ icon: '✉️', alert: !e.data.on, text: `${e.data.on ? 'اتضاف إيميل' : 'اتشال إيميل'} للتقارير: ${esc(e.data.email)}` });
  const saved = events.filter((e) => e.kind === 'save' && e.data.on);
  if (saved.length) out.push({ icon: '💖', alert: false, text: `اتحفظ: ${saved.slice(0, 5).map((e) => `«${esc(e.data.title)}»`).join('، ')}${saved.length > 5 ? ` و${num(saved.length - 5)} كمان` : ''}` });
  return out;
}

// ---------- the report ----------

const MAX_VIDEOS = 40;
const MAX_SEARCHES = 40;

export function buildReport(r: ReportInput): { subject: string; html: string; text: string } {
  const f = fmt(r.tz);
  const name = r.childName.trim() || 'طفلك';
  const today = f.key.format(r.now);
  // something from an earlier day (a device that was offline) says which day it was
  const time = (at: number) => (f.key.format(at) === today ? f.time.format(at) : `${f.time.format(at)}، ${f.day.format(at)}`);

  const events = [...r.events].sort((a, b) => a.at - b.at);
  const watched = events.filter((e) => e.kind === 'watch');
  const searches = events.filter((e) => e.kind === 'search');
  const total = watched.reduce((s, e) => s + e.seconds, 0);
  const open = events.filter((e) => e.kind === 'session').reduce((s, e) => s + e.seconds, 0);
  const other = otherLines(events, time);

  const channels = new Map<string, number>();
  for (const e of watched) channels.set(String(e.data.ch || 'قناة'), (channels.get(String(e.data.ch || 'قناة')) ?? 0) + e.seconds);
  const byTime = [...channels].map(([n, seconds]) => ({ name: n, seconds })).filter((x) => x.seconds > 0).sort((a, b) => b.seconds - a.seconds);
  const top = byTime.slice(0, 6);
  if (byTime.length > 6) top.push({ name: 'قنوات تانية', seconds: byTime.slice(6).reduce((s, x) => s + x.seconds, 0) });

  const day = f.day.format(r.now);
  const subject = events.length ? `يوم ${name} على TV Kids: ${duration(total)} مشاهدة` : `مفيش نشاط لـ ${name} على TV Kids النهارده`;
  const compare = r.before == null || !r.before ? '' : Math.abs(total - r.before) < 60 ? 'زي اليوم اللي قبله تقريباً' : `${total > r.before ? 'أكتر' : 'أقل'} من اليوم اللي قبله بـ ${duration(Math.abs(total - r.before))}`;

  const videoRows = watched
    .slice(-MAX_VIDEOS)
    .map((e) => {
      const id = /^[\w-]{11}$/.test(String(e.data.v)) ? String(e.data.v) : '';
      const link = id ? `https://www.youtube.com/watch?v=${id}` : '';
      const img = id ? `<a href="${link}"><img src="https://i.ytimg.com/vi/${id}/mqdefault.jpg" width="112" height="63" alt="" style="display:block;border:0;border-radius:10px"></a>` : '';
      return `<tr><td width="112" valign="top" style="padding:7px 0">${img}</td><td valign="top" style="padding:7px 12px 7px 0"><a href="${link}" style="font:600 14.5px/21px ${FONT};color:${C.ink};text-decoration:none"><span dir="auto">${esc(e.data.title)}</span></a><br>${small(`${esc(e.data.ch)}${e.data.short ? ' • شورتس' : ''}<br>${time(e.at)} • مدة المشاهدة: ${e.seconds ? duration(e.seconds) : 'ثواني'}`)}</td></tr>`;
    })
    .join('');

  const searchRows = searches
    .slice(-MAX_SEARCHES)
    .map(
      (e) =>
        `<tr><td style="padding:6px 0;border-bottom:1px solid ${C.line};font:600 15px/22px ${FONT};color:${C.ink}">🔎 <span dir="auto">${esc(e.data.q)}</span></td><td align="left" style="padding:6px 0;border-bottom:1px solid ${C.line};white-space:nowrap">${small(`${Number(e.data.results) ? count(Number(e.data.results), 'نتيجة واحدة', 'نتيجتين', 'نتايج', 'نتيجة') : 'مفيش نتايج'} • ${time(e.at)}`)}</td></tr>`,
    )
    .join('');

  const parts: string[] = [];
  if (!events.length) {
    parts.push(
      card(
        `<div align="center" style="font:800 20px/30px ${FONT};color:${C.ink}">مفيش أي نشاط النهارده 😴</div><div align="center" style="padding-top:6px;font:400 14.5px/24px ${FONT};color:${C.soft}">لو التطبيق اتفتح النهارده فعلاً، يبقى الجهاز مكانش عليه إنترنت، أو بيانات التطبيق اتمسحت من عليه. ساعتها افتح منطقة ولي الأمر واختار «استرجاع بالإيميل».<br>مش هنبعت تاني غير لما يحصل نشاط.</div>`,
      ),
    );
  } else {
    parts.push(
      card(
        `<div align="center" style="font:600 14px/20px ${FONT};color:${C.soft}">وقت المشاهدة</div><div align="center" style="font:800 34px/46px ${FONT};color:${C.ink}">${duration(total)}</div>${compare ? `<div align="center">${small(compare)}</div>` : ''}${open ? `<div align="center">${small(`التطبيق كان مفتوح ${duration(open)}`)}</div>` : ''}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px"><tr>${tile(num(watched.length), 'فيديو', C.pinkSoft)}${tile(num(searches.length), 'عملية بحث', C.blueSoft)}</tr></table>`,
      ),
    );
    if (other.some((o) => o.alert) || other.length)
      parts.push(
        card(
          heading('حصل كمان') +
            other
              .map((o) => `<div style="font:${o.alert ? 700 : 400} 14.5px/24px ${FONT};color:${C.ink};${o.alert ? `background:${C.sunSoft};border-radius:10px;padding:6px 10px;margin:0 0 6px` : 'padding:2px 10px'}">${o.icon} ${o.text}</div>`)
              .join(''),
        ),
      );
    if (top.length) parts.push(card(heading('الوقت راح فين') + channelBars(top)));
    if (watched.length)
      parts.push(
        card(
          heading('الفيديوهات اللي اتشافت') +
            (watched.length > MAX_VIDEOS ? `<div style="padding-bottom:6px">${small(`آخر ${num(MAX_VIDEOS)} من ${num(watched.length)}. الباقي في «السجل» جوه منطقة ولي الأمر.`)}</div>` : '') +
            `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${videoRows}</table>`,
        ),
      );
    if (searches.length) parts.push(card(heading('عمليات البحث') + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${searchRows}</table>`));
  }

  const html = page({
    base: r.base,
    title: subject,
    preheader: events.length ? `${num(watched.length)} فيديو و${num(searches.length)} عملية بحث، ${day}` : day,
    intro: `<div style="font:800 24px/34px ${FONT};color:${C.ink}">يوم ${esc(name)} على TV Kids</div><div style="font:600 15px/24px ${FONT};color:${C.soft}">${day}</div>`,
    body: parts.join(''),
    footer: `التقرير ده بيوصلك لأن إيميلك متسجّل كولي أمر في TV Kids.<br><a href="${r.stopUrl}" style="color:${C.blue}">وقف التقارير على الإيميل ده</a>`,
  });

  const lines = [`يوم ${name} على TV Kids — ${day}`, ''];
  if (!events.length) lines.push('مفيش أي نشاط النهارده.');
  else {
    lines.push(`وقت المشاهدة: ${duration(total)}${compare ? ` (${compare})` : ''}`, `فيديوهات: ${num(watched.length)}`, `بحث: ${num(searches.length)}`);
    if (open) lines.push(`التطبيق كان مفتوح: ${duration(open)}`);
    if (other.length) lines.push('', 'حصل كمان:', ...other.map((o) => `- ${unesc(o.text)}`));
    if (watched.length) lines.push('', 'الفيديوهات:', ...watched.slice(-MAX_VIDEOS).map((e) => `- ${e.data.title} (${e.data.ch}) ${time(e.at)}، ${duration(e.seconds)} https://youtu.be/${e.data.v}`));
    if (searches.length) lines.push('', 'عمليات البحث:', ...searches.slice(-MAX_SEARCHES).map((e) => `- ${e.data.q} (${time(e.at)})`));
  }
  lines.push('', `وقف التقارير: ${r.stopUrl}`);
  return { subject, html, text: lines.join('\n') };
}

const unesc = (s: string) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[k as string]!);

function page(p: { base: string; title: string; preheader: string; intro: string; body: string; footer: string }) {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(p.title)}</title><style>@import url('https://fonts.googleapis.com/css2?family=Baloo+Bhaijaan+2:wght@400;600;800&display=swap');@media(max-width:480px){.wrap{border-radius:0!important}}</style></head><body dir="rtl" style="margin:0;padding:0;background:${C.sky}"><div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(p.preheader)}</div><table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" style="background:${C.sky}"><tr><td align="center" style="padding:16px 0"><table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px"><tr><td style="padding:0 16px 14px"><img src="${p.base}/email-header.png" width="568" alt="TV Kids" style="display:block;width:100%;height:auto;border:0;border-radius:20px"></td></tr><tr><td align="center" style="padding:0 16px 16px">${p.intro}</td></tr>${p.body}<tr><td align="center" style="padding:6px 24px 18px;font:400 12.5px/21px ${FONT};color:${C.soft}">${p.footer}</td></tr></table></td></tr></table></body></html>`;
}

// ---------- small emails ----------

const button = (href: string, label: string) =>
  `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:16px auto 6px"><tr><td style="background:${C.pink};border-radius:24px"><a href="${href}" style="display:inline-block;padding:11px 30px;font:800 16px/24px ${FONT};color:#fff;text-decoration:none">${label}</a></td></tr></table>`;

function note(base: string, subject: string, title: string, body: string, footer: string, text: string) {
  return {
    subject,
    text,
    html: page({ base, title: subject, preheader: title, intro: `<div style="font:800 23px/34px ${FONT};color:${C.ink}">${title}</div>`, body: card(`<div align="center" style="font:400 15.5px/27px ${FONT};color:${C.ink}">${body}</div>`), footer }),
  };
}

export function confirmMail(base: string, childName: string, url: string) {
  const who = childName.trim() ? `نشاط ${esc(childName.trim())}` : 'نشاط طفلك';
  return note(
    base,
    'أكّد إيميلك عشان توصلك تقارير TV Kids',
    'فاضل خطوة واحدة 👋',
    `حد كتب الإيميل ده في TV Kids عشان يوصله تقرير يومي بـ${who}: وقت المشاهدة، والفيديوهات، والبحث.${button(url, 'أكّد الإيميل')}`,
    'لو مش انت اللي طلبت ده، سيب الرسالة ومش هيوصلك حاجة تانية.',
    `أكّد إيميلك عشان توصلك تقارير TV Kids: ${url}\n\nلو مش انت اللي طلبت ده، سيب الرسالة.`,
  );
}

export function codeMail(base: string, code: string) {
  return note(
    base,
    `${code} كود استرجاع TV Kids`,
    'كود الاسترجاع',
    `اكتب الكود ده في التطبيق عشان ترجّع القنوات والسجل على الجهاز:<div dir="ltr" style="font:800 36px/54px ${FONT};letter-spacing:8px;color:${C.ink}">${code}</div>الكود شغال ١٠ دقايق.`,
    'لو مش انت اللي طلبت الكود، متديهوش لحد.',
    `كود استرجاع TV Kids: ${code}\nشغال ١٠ دقايق. لو مش انت اللي طلبته، متديهوش لحد.`,
  );
}

export function removedMail(base: string, childName: string) {
  const who = childName.trim() ? ` بتاعة ${esc(childName.trim())}` : '';
  return note(
    base,
    'إيميلك اتشال من تقارير TV Kids',
    'إيميلك اتشال من التقارير',
    `من دلوقتي مش هيوصلك التقرير اليومي${who}. اللي عمل كده دخل منطقة ولي الأمر بالرقم السري. لو مش انت، غيّر الرقم السري وضيف إيميلك تاني.`,
    'دي آخر رسالة على الإيميل ده.',
    'إيميلك اتشال من تقارير TV Kids اليومية. لو مش انت اللي عملت كده، غيّر الرقم السري وضيف إيميلك تاني.',
  );
}

/** The web page behind the buttons in the emails. */
export function webPage(title: string, body: string, form?: { action: string; label: string }) {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>@import url('https://fonts.googleapis.com/css2?family=Baloo+Bhaijaan+2:wght@400;600;800&display=swap');body{margin:0;min-height:100vh;display:grid;place-items:center;background:linear-gradient(#BFE7FF,#E4F5FF);font-family:${FONT};color:${C.ink}}main{background:#fff;border-radius:28px;padding:32px 24px;margin:16px;max-width:420px;text-align:center}img{width:96px;border-radius:24px}h1{font-size:24px;margin:14px 0 6px}p{font-size:16px;line-height:1.7;margin:0;color:#5f589a}button{margin-top:20px;border:0;border-radius:24px;padding:12px 34px;background:${C.pink};color:#fff;font:800 17px ${FONT};cursor:pointer}</style></head><body><main><img src="/email-icon.png" alt=""><h1>${esc(title)}</h1><p>${body}</p>${form ? `<form method="post" action="${esc(form.action)}"><button>${esc(form.label)}</button></form>` : ''}</main></body></html>`;
}
