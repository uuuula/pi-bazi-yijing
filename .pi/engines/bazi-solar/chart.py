#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
chart.py —— 八字排盘（真太阳时口径），本套件自有实现，MIT。

为什么自己写：早期版本依赖第三方 Python 八字脚本，但其仓库没有许可证，不能随包分发。
本文件只用 MIT 的 lunar-python（历法）＋ 本目录的离线地名表（GeoNames，CC-BY），
把「出生地 → 经纬度 → 真太阳时 → 四柱」这条链自己走完。

用法：
    python chart.py --json '{"year":1989,"month":4,"day":9,"hour":17,"minute":40,"gender":"F","birth_place":"四平市"}'
    python chart.py --pretty '{"year":2000,"month":8,"day":1,"hour":16,"minute":54,"gender":"M","birth_place":"北京"}'
    python chart.py --json '{...,"latitude":43.16,"longitude":124.38,"standard_longitude":120}'

铁律：本脚本只算事实（四柱/藏干/十神/长生/纳音/大运），不做任何吉凶判断。
"""
import argparse
import json
import os
import re
import sys
from datetime import datetime, timedelta

try:
    from lunar_python import Solar
except ImportError:
    sys.exit("缺少 lunar-python：pip install -r requirements.txt")

HERE = os.path.dirname(os.path.abspath(__file__))
GAZETTEER = os.path.join(HERE, 'places-cn.json')

GAN_WUXING = {'甲': '木', '乙': '木', '丙': '火', '丁': '火', '戊': '土',
              '己': '土', '庚': '金', '辛': '金', '壬': '水', '癸': '水'}
ZHI_WUXING = {'子': '水', '丑': '土', '寅': '木', '卯': '木', '辰': '土', '巳': '火',
              '午': '火', '未': '土', '申': '金', '酉': '金', '戌': '土', '亥': '水'}
YANG_GAN = set('甲丙戊庚壬')
YANG_ZHI = set('子寅辰午申戌')
# 地支关系（简表：六冲 / 六合 / 三合 / 相刑 / 相害）
CHONG = {('子', '午'), ('丑', '未'), ('寅', '申'), ('卯', '酉'), ('辰', '戌'), ('巳', '亥')}
HE6 = {('子', '丑'), ('寅', '亥'), ('卯', '戌'), ('辰', '酉'), ('巳', '申'), ('午', '未')}
SANHE = [({'申', '子', '辰'}, '水'), ({'亥', '卯', '未'}, '木'),
         ({'寅', '午', '戌'}, '火'), ({'巳', '酉', '丑'}, '金')]
XING = [({'寅', '巳', '申'}, '无恩之刑'), ({'丑', '戌', '未'}, '恃势之刑'),
        ({'子', '卯'}, '无礼之刑'), ({'辰'}, '自刑'), ({'午'}, '自刑'),
        ({'酉'}, '自刑'), ({'亥'}, '自刑')]
HAI = {('子', '未'), ('丑', '午'), ('寅', '巳'), ('卯', '辰'), ('申', '亥'), ('酉', '戌')}
SUFFIXES = ('自治州', '地区', '特别行政区', '盟', '市', '县', '区', '镇', '乡')

_places = None


def load_places():
    global _places
    if _places is None:
        try:
            with open(GAZETTEER, encoding='utf-8') as fh:
                _places = json.load(fh).get('places', {})
        except (OSError, ValueError):
            _places = {}
    return _places


def lookup_place(name):
    """离线查表：'四平市' / '吉林省四平市' / 'Siping' 都能命中；返回 [lat, lon, 英文名, 人口]"""
    g = load_places()
    if not g or not name:
        return None
    pieces = [p.strip() for p in re.split(r'[,，]', str(name)) if p.strip()]
    cands = list(pieces)
    for c in pieces:
        m = re.match(r'^.{2,8}?(?:省|自治区|市|维吾尔|回族|壮族)(.+)$', c)
        if m:
            cands.append(m.group(1).strip())
        for suf in SUFFIXES:
            if c.endswith(suf) and len(c) > len(suf) + 1:
                cands.append(c[:-len(suf)])
                break
        cands.append(c + '市')
        cands.append(c + '市' if not c.endswith('市') else c[:-1])
    seen = set()
    for c in cands:
        if not c or c in seen:
            continue
        seen.add(c)
        hit = g.get(c) or g.get(c.lower())
        if hit:
            return hit
    return None


def gauge_wuxing(gz_gan, gz_zhi):
    return GAN_WUXING.get(gz_gan, ''), ZHI_WUXING.get(gz_zhi, '')


def cang_gan_map(ec, key):
    """藏干：lunar-python 返回 [本气, 中气, 余气]（可能不足三项）"""
    hid = getattr(ec, f'get{key}HideGan')()
    kinds = ['主气', '中气', '余气']
    out = []
    for i, g in enumerate(hid):
        out.append({'value': g, 'wuxing': GAN_WUXING.get(g, ''), 'type': kinds[i] if i < 3 else '余气'})
    return out


def shi_shen_gan(ec, key, is_day=False):
    if is_day:
        return None
    try:
        return getattr(ec, f'get{key}ShiShenGan')()
    except Exception:
        return None


def pillar(ec, key, is_day=False):
    gan = getattr(ec, f'get{key}Gan')()
    zhi = getattr(ec, f'get{key}Zhi')()
    gw, zw = gauge_wuxing(gan, zhi)
    hid = cang_gan_map(ec, key)
    # 藏干十神
    zhi_ss = getattr(ec, f'get{key}ShiShenZhi')() or []
    for i, item in enumerate(hid):
        item['shi_shen'] = zhi_ss[i] if i < len(zhi_ss) else None
    cang = {k: None for k in ('zhu_qi', 'zhong_qi', 'yu_qi')}
    for i, k in enumerate(('zhu_qi', 'zhong_qi', 'yu_qi')):
        if i < len(hid):
            cang[k] = hid[i]
    return {
        'tian_gan': {'value': gan, 'wuxing': gw,
                     'yinyang': '阳' if gan in YANG_GAN else '阴',
                     'shi_shen': shi_shen_gan(ec, key, is_day)},
        'di_zhi': {'value': zhi, 'wuxing': zw,
                   'yinyang': '阳' if zhi in YANG_ZHI else '阴',
                   'cang_gan': cang},
        'na_yin': getattr(ec, f'get{key}NaYin')(),
        'shi_er_zhang_sheng': getattr(ec, f'get{key}DiShi')(),
    }


def relations(zhis):
    """四支之间的关系（只列成立的，不推断吉凶）"""
    labels = ['年', '月', '日', '时']
    out = []
    for i in range(len(zhis)):
        for j in range(i + 1, len(zhis)):
            a, b = zhis[i], zhis[j]
            pair = (a, b) if (a, b) in CHONG or (a, b) in HE6 or (a, b) in HAI else (b, a)
            if pair in CHONG:
                out.append({'柱': f'{labels[i]}{a}-{labels[j]}{b}', '关系': '六冲' if a != b else '伏吟'})
            if pair in HE6:
                out.append({'柱': f'{labels[i]}{a}-{labels[j]}{b}', '关系': '六合'})
            if pair in HAI:
                out.append({'柱': f'{labels[i]}{a}-{labels[j]}{b}', '关系': '相害'})
            for grp, kind in ((XING[0][0], '无恩之刑'), (XING[1][0], '恃势之刑')):
                if a in grp and b in grp and a != b:
                    out.append({'柱': f'{labels[i]}{a}-{labels[j]}{b}', '关系': kind})
            if {a, b} == {'子', '卯'}:
                out.append({'柱': f'{labels[i]}{a}-{labels[j]}{b}', '关系': '无礼之刑'})
            if a == b and a in '辰午酉亥':
                out.append({'柱': f'{labels[i]}{a}-{labels[j]}{b}', '关系': '自刑'})
    for grp, kind in SANHE:
        if grp.issubset(set(zhis)):
            out.append({'柱': '、'.join(f'{labels[zhis.index(z)]}{z}' for z in sorted(grp, key=zhis.index)), '关系': f'三合{kind}局'})
    return out


def build(payload):
    year, month, day = int(payload['year']), int(payload['month']), int(payload['day'])
    hour, minute = int(payload.get('hour', 0)), int(payload.get('minute', 0))
    gender_raw = str(payload.get('gender', 'M')).strip()
    gender = 'F' if gender_raw.lower().startswith('f') or gender_raw in ('女', 'female') else 'M'
    place = str(payload.get('birth_place') or payload.get('place') or '').strip()

    lat = payload.get('latitude')
    lon = payload.get('longitude')
    std_lon = payload.get('standard_longitude')
    source, resolved = 'user-supplied', place

    if lat is None or lon is None:
        hit = lookup_place(place)
        if not hit:
            raise SystemExit(json.dumps({
                'error': '无法解析出生地',
                'input': place,
                'hint': '请提供标准地名（如「四平市」「Shanghai」），或直接给 latitude/longitude。'
                        '离线地名表缺失时可用 build_gazetteer.py 重建。',
            }, ensure_ascii=False))
        lon, lat, resolved = float(hit[1]), float(hit[0]), f'{place} (GeoNames: {hit[2]})'
        source = 'gazetteer-geonames'
    else:
        lat, lon = float(lat), float(lon)

    if std_lon is None:
        std_lon = float(payload.get('timezone_meridian', 120.0))   # 中国标准时间以东经 120° 为基准
    std_lon = float(std_lon)

    clock = datetime(year, month, day, hour, minute)
    delta = (lon - std_lon) * 4.0                                   # 每 1° 经度 = 4 分钟
    corrected = clock + timedelta(minutes=delta)

    solar = Solar.fromYmdHms(corrected.year, corrected.month, corrected.day,
                             corrected.hour, corrected.minute, corrected.second)
    lunar = solar.getLunar()
    ec = lunar.getEightChar()

    chart = {
        'year_pillar': pillar(ec, 'Year'),
        'month_pillar': pillar(ec, 'Month'),
        'day_pillar': pillar(ec, 'Day', is_day=True),
        'hour_pillar': pillar(ec, 'Time'),
    }
    zhis = [chart[k]['di_zhi']['value'] for k in ('year_pillar', 'month_pillar', 'day_pillar', 'hour_pillar')]
    chart['ri_zhu_tian_gan'] = chart['day_pillar']['tian_gan']['value']
    chart['ri_zhu_wuxing'] = chart['day_pillar']['tian_gan']['wuxing']
    chart['ri_zhu_yinyang'] = chart['day_pillar']['tian_gan']['yinyang']
    chart['xing_chong_he_hui'] = relations(zhis)
    chart['na_yin'] = {k.split('_')[0]: chart[k]['na_yin'] for k in
                       ('year_pillar', 'month_pillar', 'day_pillar', 'hour_pillar')}
    chart['zhang_sheng'] = {k.split('_')[0]: chart[k]['shi_er_zhang_sheng'] for k in
                            ('year_pillar', 'month_pillar', 'day_pillar', 'hour_pillar')}

    yun = ec.getYun(1 if gender == 'M' else 0)
    dayun = []
    for dy in yun.getDaYun()[1:]:                                    # 第 0 个是起运前
        gz = dy.getGanZhi()
        dayun.append({
            'gan_zhi': gz,
            'start_age': dy.getStartAge(),
            'end_age': dy.getEndAge(),
            'start_year': dy.getStartYear(),
            'end_year': dy.getEndYear(),
        })

    return {
        'system': 'bazi-solar',
        'engine': {'name': 'bazi-solar/chart.py', 'lang': 'python',
                   'calendar_lib': 'lunar-python', 'ruleset': 'true-solar-time-geoloc'},
        'calculation_status': 'complete',
        'input_confirmed': {
            'solar_datetime_original': clock.strftime('%Y-%m-%d %H:%M'),
            'solar_datetime_corrected': corrected.strftime('%Y-%m-%d %H:%M'),
            'solar_time_offset_minutes': round(delta, 1),
            'birth_place': place,
            'birth_place_resolved': resolved,
            'coordinates': {'lat': lat, 'lon': lon},
            'standard_longitude': std_lon,
            'timezone_meridian_note': f'真太阳时按 (经度{lon}° - 基准{std_lon}°) × 4 分钟校正；未计均时差',
            'location_source': source,
            'gender': gender,
            'calendar_type': 'gregorian',
        },
        'lunar_date': {'year': lunar.getYear(), 'month': abs(lunar.getMonth()), 'day': lunar.getDay(),
                       'text': lunar.toString()},
        'original_chart': chart,
        'life_cycle': {
            'qi_yun_age': yun.getStartYear(),
            'qi_yun_date': yun.getStartSolar().toYmd(),
            'da_yun_list': dayun,
        },
        '未计算': ['均时差修正（equation of time）', '出生地海拔对气压/真太阳时的影响',
                   '节气交接时刻的分钟级判定', '流月流日定量'],
    }


def main():
    ap = argparse.ArgumentParser(description='八字排盘（真太阳时口径，本套件自有实现）')
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument('--json', help='JSON 字符串参数')
    g.add_argument('--json-file', help='从文件读取 JSON 参数')
    ap.add_argument('--pretty', help='同 --json，但输出缩进美化')
    ap.add_argument('--out', help='写入文件而不是标准输出')
    args = ap.parse_args()

    raw = args.json or args.pretty
    if args.json_file:
        with open(args.json_file, encoding='utf-8') as fh:
            payload = json.load(fh)
    else:
        payload = json.loads(raw)

    result = build(payload)
    text = json.dumps(result, ensure_ascii=False, indent=1)
    if args.out:
        with open(args.out, 'w', encoding='utf-8') as fh:
            fh.write(text)
        print(f'written: {args.out}', file=sys.stderr)
    else:
        print(text)


if __name__ == '__main__':
    main()