/**
 * 排盘 JSON → 单文件 HTML（离线可看，无外部资源、不联网、不起服务）
 *   node .pi/skills/paipan/scripts/render.mjs --input=envelope.json --output=盘面.html
 *   也可被 paipan.mjs import { renderHtml }。
 *
 * 原则：只渲染引擎给出的字段。缺字段显示「未计算」，不补、不猜、不改写。
 */
import fs from 'fs';
import path from 'path';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const na = '<i class="na">未计算</i>';
const dash = (v) => (v === undefined || v === null || v === '' ? na : esc(v));
const cell = (label, v) => `<div class="kv"><span class="k">${esc(label)}</span><span class="v">${v === undefined || v === null || v === '' ? na : esc(v)}</span></div>`;

const CSS = `
:root{--ink:#1c2733;--paper:#f7f4ed;--line:#d9d2c2;--muted:#6b7684;--accent:#8a3324;--good:#2f6b3f;--bad:#8a3324}
@media (prefers-color-scheme:dark){:root{--ink:#e6e2d8;--paper:#141a20;--line:#2f3a45;--muted:#94a1b0;--accent:#d98a72;--good:#7fc08e;--bad:#d98a72}}
*{box-sizing:border-box}body{margin:0 auto;padding:24px;background:var(--paper);color:var(--ink);max-width:1120px;
font:15px/1.65 "Songti SC","SimSun",system-ui,-apple-system,"Microsoft YaHei",serif}
h1{font-size:22px;margin:0 0 4px;letter-spacing:.06em}h2{font-size:17px;margin:26px 0 10px;padding-bottom:6px;border-bottom:1px solid var(--line)}
.sub{color:var(--muted);font-size:13px;margin-bottom:18px}.na{color:var(--muted);font-style:normal}
table{border-collapse:collapse;width:100%}th,td{border:1px solid var(--line);padding:6px 8px;text-align:center;font-size:14px;vertical-align:top}
th{background:rgba(120,110,90,.08);font-weight:600}
.kv{display:flex;gap:8px;border-bottom:1px dotted var(--line);padding:3px 0}.k{color:var(--muted);min-width:92px;font-size:13px}.v{flex:1}
.grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.gong{border:1px solid var(--line);padding:6px;min-height:104px;font-size:12.5px}
.gong .gn{font-weight:700}.gong .mn{color:var(--accent)}.gong .ax{color:var(--muted)}
.center{grid-column:2/4;grid-row:2/4;border:1px solid var(--line);padding:10px;font-size:13px}
.mv{color:var(--accent);font-weight:700}
.bar{height:8px;background:var(--line);border-radius:4px;overflow:hidden}.bar>i{display:block;height:100%;background:var(--ink)}
.badge{display:inline-block;border:1px solid var(--line);border-radius:3px;padding:0 5px;font-size:12px;margin:1px}
.warn{color:var(--bad)}.ok{color:var(--good)}
ol,ul{margin:6px 0 6px 20px;padding:0}li{margin:2px 0}
.src{color:var(--muted);font-size:12px;margin-top:26px;border-top:1px solid var(--line);padding-top:10px}
pre{white-space:pre-wrap;word-break:break-word;background:rgba(120,110,90,.07);padding:10px;border:1px solid var(--line);font-size:12px}
footer{margin-top:24px;color:var(--muted);font-size:12px}
`;

// ── 八字 ─────────────────────────────────────────────────
function renderBazi(d) {
  const b = d.bazi || d;
  const sz = b.siZhu || {}, ss = b.shiShen || {}, zs = b.zhangSheng || {}, ny = b.naYin || {}, cg = b.cangGan || {};
  const cols = ['year', 'month', 'day', 'hour'], cn = { year: '年柱', month: '月柱', day: '日柱', hour: '时柱' };
  let h = '<h2>四柱</h2><table><tr><th></th>' + cols.map((k) => `<th>${cn[k]}</th>`).join('') + '</tr>';
  h += '<tr><th>干支</th>' + cols.map((k) => `<td><b>${esc(sz[k]?.gan || '?')}${esc(sz[k]?.zhi || '?')}</b></td>`).join('') + '</tr>';
  h += '<tr><th>十神</th>' + cols.map((k) => `<td>${dash(ss[k])}</td>`).join('') + '</tr>';
  h += '<tr><th>藏干</th>' + cols.map((k) => `<td>${(cg[k] || []).map((x) => `${esc(x.gan)}(${esc(x.shiShen)})`).join(' ') || '-'}</td>`).join('') + '</tr>';
  h += '<tr><th>十二长生</th>' + cols.map((k) => `<td>${dash(zs[k])}</td>`).join('') + '</tr>';
  h += '<tr><th>纳音</th>' + cols.map((k) => `<td>${dash(ny[k])}</td>`).join('') + '</tr></table>';
  h += `<p class="sub">日主 ${esc(b.dayMaster)}｜起运 ${esc(b.dayunStart)} 岁</p>`;
  const e = b.enrichment || {};
  h += '<h2>格局 · 旺衰 · 调候</h2><div>';
  h += cell('格局', e.格局 ? [e.格局.primary, e.格局.basis].filter(Boolean).join('｜') : null);
  h += cell('旺衰', e.旺衰 ? [e.旺衰.verdict, e.旺衰.score !== undefined ? `分值 ${e.旺衰.score}` : ''].filter(Boolean).join('｜') : null);
  h += cell('调候用神', Array.isArray(e.调候用神) ? e.调候用神.join('、') : e.调候用神);
  h += cell('天干关系', Array.isArray(e.天干关系) ? e.天干关系.map((x) => x.名 || x.name || JSON.stringify(x)).join('；') : null);
  h += cell('地支关系', Array.isArray(e.地支关系) ? e.地支关系.map((x) => x.名 || x.name || JSON.stringify(x)).join('；') : null);
  h += cell('整柱', Array.isArray(e.整柱) ? e.整柱.map((x) => typeof x === 'string' ? x : JSON.stringify(x)).join('；') : null);
  h += '</div>';
  const st = e.五行统计;
  if (st) {
    const mx = Math.max(1, ...Object.values(st.withCangGan || st.surface || {}).map(Number));
    h += '<h2>五行</h2><table><tr><th>五行</th><th>表面</th><th>含藏干</th><th>占比</th><th>十神类</th></tr>';
    for (const [k, v] of Object.entries(st.surface || {})) {
      const w = (st.withCangGan || {})[k] ?? 0;
      h += `<tr><td>${esc(k)}</td><td>${esc(v)}</td><td>${esc(w)}</td><td><div class="bar"><i style="width:${Math.round((Number(w) / mx) * 100)}%"></i></div></td><td>${esc(st.shiShenGroups?.[k]?.['十神类'] ?? '')}</td></tr>`;
    }
    h += '</table>';
    if (st.missing?.length) h += `<p class="warn">五行缺：${esc(st.missing.join('、'))}（本引擎统计口径，不等于喜用神结论）</p>`;
  }
  const dy = b.dayun || [];
  if (dy.length) {
    h += '<h2>大运</h2><table><tr><th></th>' + dy.map((x) => `<th>${esc(x.startAge)}岁</th>`).join('') + '</tr>';
    h += '<tr><th>干支</th>' + dy.map((x) => `<td><b>${esc(x.ganZhi?.gan)}${esc(x.ganZhi?.zhi)}</b><br><span class="ax">${esc(x.ganShiShen)}/${esc(x.zhiShiShen)}</span></td>`).join('') + '</tr>';
    h += '<tr><th>年段</th>' + dy.map((x) => `<td class="ax">${esc(x.startYear)}–${esc(x.endYear)}</td>`).join('') + '</tr></table>';
  }
  return h + renderShensha(d.神煞层);
}

// ── 神煞层（bazi 与 bazi-solar 共用） ─────────────────────────
function renderShensha(sh) {
  if (!sh) return '';
  if (!sh.神煞) return `<h2>神煞</h2><p class="warn">${esc(sh.note || '未计算')}</p>`;
  let h = '<h2>神煞 · 空亡 · 纳音</h2>';
  h += '<div>' + cell('旬空', sh.旬空 ? `${sh.旬空.日旬}旬 → ${sh.旬空.旬空}` : null)
    + cell('纳音', sh.纳音 ? Object.entries(sh.纳音).filter(([k]) => k !== '来源').map(([k, v]) => `${k}${v}`).join('｜') : null)
    + cell('十二长生', (sh.十二长生 || []).map((x) => `${x.柱}${x.长生}`).join('｜')) + '</div>';
  h += '<table><tr><th>神煞</th><th style="text-align:left">查法</th><th>命中</th></tr>' + sh.神煞.map((x) =>
    `<tr><td><b>${esc(x.神煞)}</b></td><td class="ax" style="text-align:left">${esc(x.查法)}</td><td>${(x.命中 || []).map((m) => `<span class="badge">${esc((m.柱 || '') + (m.支 || m.干 || m.日柱 || ''))}</span>`).join(' ')}</td></tr>`).join('') + '</table>';
  h += `<p class="sub">ruleset ${esc(sh.engine?.ruleset || '')}｜${esc((sh.口径与流派 || [])[0] || '')}</p>`;
  if (sh.流年) {
    h += `<h2>流年（${esc(sh.流年.干支)}）</h2><div>` + cell('太岁关系', (sh.流年.太岁关系 || []).join('、') || '不犯太岁')
      + cell('引动本命', (sh.流年.引动本命 || []).map((x) => `${x.柱}${x.本命支}：${x.关系.join('/')}`).join('；') || '无')
      + cell('命中神煞', (sh.流年.命中神煞 || []).join('、') || '无') + '</div>';
  }
  if ((sh.大运 || []).length) {
    h += '<h2>大运神煞与引动</h2><table><tr><th>运</th><th>干支</th><th>太岁</th><th>引动本命</th><th>命中神煞</th></tr>'
      + sh.大运.map((x) => `<tr><td>${esc(x.起运岁)}–${esc(x.止运岁)}</td><td><b>${esc(x.干支)}</b></td>`
        + `<td>${(x.太岁关系 || []).map((t) => `<span class="badge warn">${esc(t)}</span>`).join('') || '—'}</td>`
        + `<td style="text-align:left">${(x.引动本命 || []).map((y) => `${esc(y.柱)}${esc(y.本命支)}:${esc(y.关系.join('/'))}`).join('；') || '—'}</td>`
        + `<td>${(x.命中神煞 || []).join('、') || '—'}</td></tr>`).join('') + '</table>';
  }
  return h;
}

// ── 紫微 ─────────────────────────────────────────────────
function renderZiwei(d) {
  const z = d.ziwei || d;
  const POS = [['巳', '午', '未', '申'], ['辰', null, null, '酉'], ['卯', null, null, '戌'], ['寅', '丑', '子', '亥']];
  const byZhi = {};
  (z.gongs || []).forEach((g) => { byZhi[g.dizhi] = g; });
  let h = '<h2>十二宫（上南下北，按地支定位）</h2><div class="grid4">';
  for (const row of POS) for (const p of row) {
    if (p === null) continue;
    const g = byZhi[p];
    if (!g) { h += `<div class="gong"><span class="gn">${p}</span><div class="ax">引擎未给该宫</div></div>`; continue; }
    h += `<div class="gong"><span class="gn">${esc(g.gong)}</span> <span class="ax">${esc(g.tiangan)}${esc(p)}</span>`;
    h += `<div class="mn">${(g.mainStars || []).map(esc).join(' ') || '（无主星）'}</div>`;
    h += `<div class="ax">${(g.auxStars || []).map(esc).join(' ')}</div>`;
    if ((g.sihua || []).length) h += `<div>${g.sihua.map((x) => `<span class="badge">${esc(typeof x === 'string' ? x : `${x.star}${x.hua}`)}</span>`).join('')}</div>`;
    if (g.daXian) h += `<div class="ax">大限 ${esc(g.daXian.startAge)}–${esc(g.daXian.endAge)}${g.daXian.isCurrent ? ' ← 当前' : ''}</div>`;
    h += '</div>';
  }
  const ju = z.wuXingJu && typeof z.wuXingJu === 'object' ? `${z.wuXingJu.name || ''}（第 ${z.wuXingJu.number} 局）` : z.wuXingJu;
  const sihua = (z.gongs || []).flatMap((g) => (g.sihua || []).map((x) => `${g.gong}：${typeof x === 'string' ? x : `${x.star}${x.hua}`}`));
  h += `<div class="center">${cell('五行局', ju)}${cell('阴阳', z.yinYang)}
    ${cell('命宫／身宫 宫位序', `${z.mingGongIndex ?? '?'} / ${z.shenGongIndex ?? '?'}`)}
    ${cell('生年四化', sihua.join('；') || null)}
    ${cell('农历', z.lunarDate ? `${z.lunarDate.year}年 ${esc(z.lunarDate.monthCn || z.lunarDate.month)}月 ${esc(z.lunarDate.dayCn || z.lunarDate.day)}` : null)}
    ${cell('四柱', z.siZhu ? ['year', 'month', 'day', 'hour'].map((k) => `${z.siZhu[k]?.gan || ''}${z.siZhu[k]?.zhi || ''}`).join(' ') : null)}
    <div class="sub">中宫留白为命盘信息区；大限/流年按引擎标注。</div></div></div>`;
  return h;
}

// ── 六爻 / 梅花 ─────────────────────────────────────────
function renderLiuyao(d) {
  const j = d.经文 || {};
  let h = '<h2>六爻盘面</h2><table><tr><th>六神</th><th>爻位</th><th>爻辰</th><th>六亲</th><th>世应</th><th>动</th><th>月建</th><th>日辰</th><th>旬空</th><th>冲·合</th><th>变爻</th><th style="min-width:210px">经文</th></tr>';
  [...(d.六爻 || [])].reverse().forEach((r) => {
    const yao = j.本卦?.爻?.find((x) => x.位 === r.位);
    const chong = [r.月破, r.冲态, r.日合].filter(Boolean).join(' ');
    h += `<tr><td>${esc(r.六神)}</td><td>${esc(r.位)} ${r.阴阳 === '阳' ? '———' : '─ ─'}</td><td><b>${esc(r.爻辰)}</b></td>`;
    h += `<td>${esc(r.六亲)}</td><td>${esc(r.世应)}</td><td class="mv">${esc(r.动爻)}</td><td>${esc(r.月建)}</td><td>${esc(r.日辰)}</td>`;
    h += `<td>${r.旬空 ? `<span class="warn">${esc(r.旬空)}</span>` : ''}</td><td class="ax">${esc(chong)}</td><td>${esc(r.变爻)}</td>`;
    h += `<td style="text-align:left">${yao ? `<b>${esc(yao.爻题)}</b>：${esc(yao.爻辞)}` : na}</td></tr>`;
  });
  h += '</table>';
  const line = (name, gua, jing) => gua ? `<div class="kv"><span class="k">${name}</span><span class="v"><b>${esc(gua.卦名)}</b>${gua.八宫 ? `（${esc(gua.八宫)}${gua.宫五行 ? '宫·' + esc(gua.宫五行) : ''}）` : ''} ${jing ? esc(jing.卦辞) : ''}</span></div>` : '';
  h += '<h2>卦</h2><div>' + line('本卦', d.本卦, j.本卦) + line('互卦', d.互卦, j.互卦) + line('变卦', d.变卦, j.变卦)
    + cell('错卦', d.错卦?.卦名) + cell('综卦', d.综卦?.卦名) + '</div>';
  if (j.当动之爻?.length) h += '<h2>当动之爻</h2><ol>' + j.当动之爻.map((x) => `<li><b>${esc(x.爻题)}</b>（第 ${esc(x.位)} 爻）：${esc(x.爻辞)}</li>`).join('') + '</ol>';
  if ((d.伏神 || []).length) h += '<h2>伏神</h2><table><tr><th>六亲</th><th>伏神</th><th>伏于</th><th>飞神</th><th>飞伏关系</th></tr>'
    + d.伏神.map((f) => `<tr><td>${esc(f.六亲)}</td><td>${esc(f.伏神)}</td><td>第${esc(f.伏于第几爻)}爻</td><td>${esc(f.飞神)}</td><td>${esc(f.关系)}</td></tr>`).join('') + '</table>';
  h += `<div class="sub">月建 ${esc(d.月建)}｜日辰 ${esc(d.日辰)}｜日旬 ${esc(d.日旬)}／旬空 ${esc(d.旬空)}｜三合局 ${esc((d.三合局 || []).join('、') || '无')}。
    经文来源：${esc(j.来源?.source || '未加载')}（${esc(j.来源?.status || 'missing')}）。</div>`;
  return h;
}

// ── 奇门 ─────────────────────────────────────────────────
function renderQimen(d) {
  let h = '<h2>九宫盘（上南下北：4 9 2 / 3 5 7 / 8 1 6）</h2><div class="grid3">';
  for (const num of [4, 9, 2, 3, 5, 7, 8, 1, 6]) {
    const p = (d.九宫 || []).find((x) => x.宫数 === num);
    h += `<div class="gong"><span class="gn">${esc(num)} ${esc(p?.宫名 || '')}</span><span class="ax"> ${esc(p?.八神)} ${esc(p?.临宫九星)} ${esc(p?.临宫八门)}</span>`;
    h += `<div class="mn">天盘 ${esc(p?.天盘)} ／ 地盘 ${esc(p?.地盘)}</div>`;
    h += `<div class="ax">本宫 ${esc(p?.本宫八门)}·${esc(p?.本宫九星)}｜飞星 ${esc(p?.飞星)}</div></div>`;
  }
  h += '</div>';
  const jd = d.定局 || {};
  h += '<h2>定局</h2><div>' + cell('节气／三元', `${jd.节气 || ''} ${jd.三元 || ''}`) + cell('阴遁阳遁', jd.阴遁阳遁) + cell('局数', jd.局数)
    + cell('旬首／符首', `${jd.旬首 || ''} / ${jd.符首 || ''}`) + cell('值符', `${jd.值符 || ''}（落 ${esc(jd.值符落宫)}${jd.值符入中 ? '·入中' : ''}）`)
    + cell('值使', `${jd.值使 || ''}（落 ${esc(jd.值使落宫)}${jd.值使入中 ? '·入中' : ''}）`) + cell('定局法', d.定局法)
    + cell('超接／闰局', `${jd.超接 || ''}${jd.超接天数 !== undefined ? ' ' + jd.超接天数 + ' 天' : ''}${jd.闰局 ? '（闰局）' : ''}`)
    + cell('四柱', ['年', '月', '日', '时'].map((k) => d.四柱?.[k]).join(' ')) + '</div>';
  const byPalace = {};
  (d.格局 || []).forEach((p) => { (byPalace[p.宫] = byPalace[p.宫] || []).push(p); });
  h += '<h2>格局</h2>';
  if (!(d.格局 || []).length) h += '<p class="ax">引擎未判定出格局。</p>';
  for (const [palace, list] of Object.entries(byPalace)) {
    h += `<div class="kv"><span class="k">${esc(palace)}宫</span><span class="v">`
      + list.map((p) => `<span class="badge ${p.吉凶 === '凶' ? 'warn' : p.吉凶 === '吉' ? 'ok' : ''}">${esc(p.格)}｜${esc(p.吉凶 || '')}：${esc(p.细节)}</span>`).join(' ') + '</span></div>';
  }
  const refs = d.出处 || [];
  if (refs.length) h += '<h2>规则出处</h2><ol>' + refs.map((r) => `<li><b>${esc(r.書)}</b>${r.篇 ? '·' + esc(r.篇) : ''}：${esc(r.文)}</li>`).join('') + '</ol>';
  return h;
}

// ── 八字（bazi-solar Python 引擎，含真太阳时） ─────────────
function renderBaziPy(d) {
  const oc = d.original_chart || {}, ic = d.input_confirmed || {}, lc = d.life_cycle || {};
  const cols = [['year_pillar', '年柱'], ['month_pillar', '月柱'], ['day_pillar', '日柱'], ['hour_pillar', '时柱']];
  let h = '<h2>四柱</h2><table><tr><th></th>' + cols.map(([, n]) => `<th>${n}</th>`).join('') + '</tr>';
  const g = (k, f) => cols.map(([p]) => `<td>${esc(oc[p]?.[k]?.[f] ?? '')}</td>`).join('');
  h += '<tr><th>干支</th>' + cols.map(([p]) => `<td><b>${esc(oc[p]?.tian_gan?.value || '')}${esc(oc[p]?.di_zhi?.value || '')}</b></td>`).join('') + '</tr>';
  h += '<tr><th>十神</th>' + g('tian_gan', 'shi_shen') + '</tr>';
  h += '<tr><th>藏干</th>' + cols.map(([p]) => { const c = oc[p]?.di_zhi?.cang_gan || {}; return `<td>${[c.zhu_qi, c.zhong_qi, c.yu_qi].filter(Boolean).map((x) => `${esc(x.value)}(${esc(x.shi_shen)}·${esc(x.type)})`).join('<br>')}</td>`; }).join('') + '</tr>';
  h += '<tr><th>十二长生</th>' + cols.map(([p]) => `<td>${dash(oc[p]?.shi_er_zhang_sheng)}</td>`).join('') + '</tr>';
  h += '<tr><th>纳音</th>' + cols.map(([p]) => `<td>${dash(oc[p]?.na_yin || oc[p]?.nayin)}</td>`).join('') + '</tr></table>';
  h += '<div>' + cell('日主', oc.ri_zhu_tian_gan ? `${oc.ri_zhu_tian_gan}（${oc.ri_zhu_wuxing || ''}·${oc.ri_zhu_yinyang || ''}）` : null)
    + cell('原始时间', ic.solar_datetime_original) + cell('校正后时间', ic.solar_datetime_corrected)
    + cell('出生地', `${ic.birth_place || ''}${ic.coordinates ? `（${ic.coordinates.lat}, ${ic.coordinates.lon}）` : ''}`)
    + cell('时区/来源', [ic.timezone_meridian_note || ic.timezone, ic.location_source].filter(Boolean).join('｜'))
    + cell('刑冲合会', Array.isArray(oc.xing_chong_he_hui) ? oc.xing_chong_he_hui.map((x) => typeof x === 'string' ? x : `${x.柱 || ''} ${x.关系 || ''}`.trim() || JSON.stringify(x)).join('；') : (oc.xing_chong_he_hui ? JSON.stringify(oc.xing_chong_he_hui) : null)) + '</div>';
  const dy = lc.da_yun_list || [];
  if (dy.length) {
    h += `<h2>大运</h2><p class="sub">起运 ${esc(lc.qi_yun_age)} 岁（${esc(lc.qi_yun_date)}）</p><table><tr><th></th>` + dy.map((x) => `<th>${esc(x.start_age)}–${esc(x.end_age)}</th>`).join('') + '</tr>';
    h += '<tr><th>干支</th>' + dy.map((x) => {
      const ss = (x.tian_gan_shi_shen || (x.di_zhi_shi_shen || []).length)
        ? `<br><span class="ax">${esc(x.tian_gan_shi_shen || '')}/${esc((x.di_zhi_shi_shen || []).join(''))}</span>`
        : '';
      return `<td><b>${esc(x.gan_zhi)}</b>${ss}</td>`;
    }).join('') + '</tr>';
    if (dy.some((x) => x.start_year && x.end_year)) {
      h += '<tr><th>年段</th>' + dy.map((x) => `<td class="ax">${esc(x.start_year)}–${esc(x.end_year)}</td>`).join('') + '</tr>';
    }
    h += '</table>';
  }
  return h + renderShensha(d.神煞层);
}

const RENDERS = {
  bazi: renderBazi, 'bazi-ziwei': (d) => renderBazi(d) + renderZiwei(d), ziwei: renderZiwei,
  liuyao: renderLiuyao, 'meihua-yishu': renderLiuyao, meihua: renderLiuyao,
  'qimen-dunjia': renderQimen, qimen: renderQimen, 'bazi-py': renderBaziPy, 'bazi-solar': renderBaziPy,
};

export function renderHtml(env) {
  const body = (RENDERS[env.system] || ((d) => `<pre>${esc(JSON.stringify(d, null, 1))}</pre>`))(env.data || {});
  const notes = [...(env.notes || []), ...(env.data?.未计算 || [])].map((x) => `<li>${esc(x)}</li>`).join('');
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(env.title || (env.system + ' 排盘'))}</title><style>${CSS}</style></head><body>
<h1>${esc(env.title || (env.system + ' 排盘'))}</h1>
<div class="sub">${esc(env.system)}｜生成 ${esc(env.generated_at)}</div>
<h2>输入与口径</h2><div>${Object.entries(env.inputs || {}).map(([k, v]) => cell(k, typeof v === 'object' ? JSON.stringify(v) : String(v))).join('')}</div>
${body}
${notes ? `<h2>边界与未计算</h2><ul>${notes}</ul>` : ''}
<div class="src">盘面由确定性程序算出，字段未经人工改写。
传统术数属文化解释体系，不作为医疗、法律、投资等专业决策依据。</div>

</body></html>`;
}

// CLI
const isMain = process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('paipan/scripts/render.mjs');
if (isMain) {
  const get = (k) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : null; };
  const inp = get('input');
  const json = inp ? fs.readFileSync(inp, 'utf8') : fs.readFileSync(0, 'utf8');
  const html = renderHtml(JSON.parse(json));
  const out = get('output');
  if (out) { fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.writeFileSync(out, html, 'utf8'); console.error('written: ' + out); }
  else process.stdout.write(html);
}
