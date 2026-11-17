"""Run the proactive engine once, as the scheduled job will, at a chosen local time.

Usage:
    uv run python -m bloom.proactive --now 2026-10-25T19:20
    uv run python -m bloom.proactive --now 2026-12-06T12:00 --low-energy --dislike mushroom
"""

import argparse
from datetime import datetime

from bloom.proactive.engine import run_today
from bloom.proactive.models import NudgeSettings, TodayRequest


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--now", type=datetime.fromisoformat, help="local time, e.g. 2026-10-25T19:20"
    )
    parser.add_argument("--region", choices=["kortrijk", "valencia"], default="kortrijk")
    parser.add_argument("--pace", choices=["gentle", "weekly", "quiet"], default="gentle")
    parser.add_argument("--low-energy", action="store_true", help="a low-energy check-in today")
    parser.add_argument("--dislike", action="append", default=[])
    args = parser.parse_args()

    response = run_today(
        TodayRequest(
            now=args.now,
            region=args.region,
            settings=NudgeSettings(pace=args.pace),
            events=["low_energy_checkin"] if args.low_energy else [],
            dislikes=args.dislike,
        )
    )
    print(f"{response['local_label']} · {response['engine_version']}")
    for result in response["results"]:
        print(f"\n{result['trigger_id']}: {result['outcome']}")
        for step in result["steps"]:
            print(f"  {step['title']}: {step['summary']}")
        if result["card"]:
            print(f"  → {result['card']['title']} {result['card']['body']}")
            print(f"  → Why: {result['card']['why']}")


if __name__ == "__main__":
    main()
