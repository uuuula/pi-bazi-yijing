#!/usr/bin/env python3
"""Minimal, deterministic Meihua number-casting primitive; not a full divination engine."""
import argparse
import json

TRIGRAMS = {
    1: ("乾", [1, 1, 1]), 2: ("兑", [1, 1, 0]),
    3: ("离", [1, 0, 1]), 4: ("震", [1, 0, 0]),
    5: ("巽", [0, 1, 1]), 6: ("坎", [0, 1, 0]),
    7: ("艮", [0, 0, 1]), 8: ("坤", [0, 0, 0]),
}

def norm(value: int, modulus: int) -> int:
    return (value - 1) % modulus + 1

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--upper", type=int, required=True, help="上卦原始数")
    p.add_argument("--lower", type=int, required=True, help="下卦原始数")
    p.add_argument("--moving", type=int, required=True, help="动爻原始数")
    args = p.parse_args()

    u, l, m = norm(args.upper, 8), norm(args.lower, 8), norm(args.moving, 6)
    upper_name, upper_lines = TRIGRAMS[u]
    lower_name, lower_lines = TRIGRAMS[l]
    lines = lower_lines + upper_lines  # bottom line first
    changed = lines.copy()
    changed[m - 1] = 1 - changed[m - 1]

    result = {
        "system": "meihua-yishu",
        "method": "先天八卦数数字起卦基础算法",
        "input": {"upper_raw": args.upper, "lower_raw": args.lower, "moving_raw": args.moving},
        "normalized": {"upper": u, "lower": l, "moving_line": m},
        "trigrams": {"upper": upper_name, "lower": lower_name},
        "original_lines_bottom_to_top": lines,
        "changed_lines_bottom_to_top": changed,
        "moving_line": m,
        "limitations": [
            "仅计算基础卦线，不计算互卦、错卦、综卦、体用、应期。",
            "不同传承的取数和动爻规则可能不同；本结果仅对应本脚本明示规则。"
        ]
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
