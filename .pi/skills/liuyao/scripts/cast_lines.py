#!/usr/bin/env python3
"""Validate six yao values and derive yin/yang and changing lines only."""
import argparse
import json

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--lines", required=True, help="六个值，初爻到上爻，例如 7,8,9,7,6,8")
    args = p.parse_args()
    try:
        values = [int(x.strip()) for x in args.lines.split(",")]
    except ValueError as exc:
        raise SystemExit(f"输入必须是逗号分隔的整数：{exc}")
    if len(values) != 6 or any(v not in (6, 7, 8, 9) for v in values):
        raise SystemExit("必须提供六个值，且每个值只能是 6、7、8、9。")
    yin_yang = [0 if v in (6, 8) else 1 for v in values]  # 0 yin, 1 yang
    moving = [i + 1 for i, v in enumerate(values) if v in (6, 9)]
    changed = [1 - bit if i + 1 in moving else bit for i, bit in enumerate(yin_yang)]
    result = {
        "system": "liuyao",
        "input_order": "初爻至上爻",
        "values": values,
        "lines_bottom_to_top": ["阳" if x else "阴" for x in yin_yang],
        "moving_lines": moving,
        "changed_lines_bottom_to_top": ["阳" if x else "阴" for x in changed],
        "limitations": [
            "仅计算阴阳线、动爻和变爻。",
            "未计算纳甲、六亲、六神、世应、旬空、月建日辰及旺衰。"
        ]
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
