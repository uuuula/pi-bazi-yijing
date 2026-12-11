#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从 GeoNames cities500 构建中国城市离线经纬度表 places-cn.json。

用途：calculate_bazi.py 的真太阳时校正需要出生地经纬度。上游用 OSM Nominatim
在线地理编码，但本机到 nominatim.openstreetmap.org 不通，导致任何带出生地的
排盘都报错。本脚本把 GeoNames（CC-BY 4.0）的城市表压成本地查表文件，离线可用。

数据源与许可：
  https://download.geonames.org/export/dump/cities500.zip  (GeoNames, CC-BY 4.0)
  署名：© GeoNames (geonames.org)

用法：python build_gazetteer.py <cities500.zip 路径>
"""
import json
import os
import re
import sys
import zipfile
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'places-cn.json')
CJK = re.compile(r'[\u4e00-\u9fff]{2,12}')
# 只保留行政驻地与有一定规模的地名：用户报出生地一般说市/县，不会说村庄
# 注意 GeoNames dump 列位：6=feature class（P/A/H…），7=feature code（PPLA…）
KEEP_FCODE = {'PPLC', 'PPLA', 'PPLA2', 'PPLA3', 'PPLA4', 'PPL', 'PPLX'}
MIN_POP = 20000
CC_SET = {'CN', 'HK', 'MO', 'TW'}   # 港澳台也收，出生地常见
# cities500.txt 列位（GeoNames dump 固定顺序）
COL = {'name': 1, 'ascii': 2, 'alt': 3, 'lat': 4, 'lon': 5, 'cc': 8,
       'admin1': 10, 'pop': 14, 'tz': 17}


def build(zip_path: str) -> dict:
    with zipfile.ZipFile(zip_path) as z:
        name = next(n for n in z.namelist() if n.endswith('cities500.txt'))
        raw = z.read(name).decode('utf-8', 'replace')

    rows = []
    dropped = {}
    for line in raw.split('\n'):
        if not line.strip():
            continue
        f = line.split('\t')
        if len(f) < 18 or f[COL['cc']] not in CC_SET:
            continue
        try:
            lat, lon = float(f[COL['lat']]), float(f[COL['lon']])
        except ValueError:
            continue
        pop = int(f[COL['pop']]) if f[COL['pop']].isdigit() else 0
        if pop < MIN_POP and f[7] not in ('PPLC', 'PPLA', 'PPLA2', 'PPLA3', 'PPLA4'):
            continue
        # 所有 CJK 别名都收（简繁、带不带「市」都指向同一坐标），规范名取带行政后缀者优先
        cjk = CJK.findall(f[COL['alt']] or '')
        zh = ''
        for suf in ('市', '自治州', '地区', '盟', '县', '区'):
            cand = [c for c in cjk if c.endswith(suf)]
            if cand:
                zh = cand[0]
                break
        if not zh and cjk:
            zh = cjk[0]
        rows.append({
            'zh': zh or f[COL['name']],
            'cjk': cjk,
            'ascii': (f[COL['ascii']] or f[COL['name']]).strip(),
            'lat': round(lat, 4),
            'lon': round(lon, 4),
            'pop': pop,
            'tz': f[COL['tz']],
        })

    places = {}
    for r in sorted(rows, key=lambda x: -x['pop']):
        keys = set()
        for c in r['cjk'] + [r['zh']]:
            if not c:
                continue
            keys.add(c)
            for suf in ('自治州', '地区', '市', '县', '区', '盟', '镇', '乡'):
                if c.endswith(suf):
                    keys.add(c[: -len(suf)])
                    break
        if r['ascii']:
            keys.add(r['ascii'].lower())
        for k in keys:
            if len(k) < 2:
                continue
            # 已被更大人口的同名条目占用则跳过（同名城市取主城区）
            if k in places and places[k][3] >= r['pop']:
                continue
            places[k] = [r['lat'], r['lon'], r['ascii'], r['pop']]

    return {
        'meta': {
            'source': 'GeoNames cities500 (download.geonames.org/export/dump/cities500.zip)',
            'license': 'CC-BY 4.0',
            'attribution': '© GeoNames (geonames.org)',
            'built': date.today().isoformat(),
            'rows': len(rows),
            'countries': sorted(CC_SET),
            'keys': len(places),
            'note': '经纬度为市政府/城区中心点，精度约 0.01°（真太阳时误差 <5 分钟）；'
                    '同名城市取人口最大者，跨省市名请用「省+市」写法。',
        },
        'places': dict(sorted(places.items())),
    }


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    data = build(sys.argv[1])
    with open(OUT, 'w', encoding='utf-8') as fh:
        json.dump(data, fh, ensure_ascii=False, indent=0)
    print(f'写出 {OUT}  {os.path.getsize(OUT)/1024:.0f} KB')
    print(f"条目 {data['meta']['rows']} 行 / {data['meta']['keys']} 个别名")
    for k in ('北京', '四平', '四平市', 'Siping', '上海', '深圳'):
        print(f'  校验 {k}: {data["places"].get(k)}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
