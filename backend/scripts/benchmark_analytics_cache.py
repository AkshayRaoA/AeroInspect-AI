
# ============================================================
# AEROINSPECT AI
# REDIS CACHE PERFORMANCE BENCHMARK
# ============================================================

import csv
import math
import statistics
import sys

from pathlib import Path
from time import perf_counter
from urllib.request import urlopen


# ============================================================
# PROJECT CONFIGURATION
# ============================================================

BACKEND_DIR = Path(__file__).resolve().parents[1]

sys.path.insert(0, str(BACKEND_DIR))

from app.services.analytics_cache import (
    get_redis_client,
    invalidate_analytics_cache,
)


API_URL = (
    "http://127.0.0.1:8000"
    "/api/v1/analytics/overview?days=30"
)

SAMPLES = 30

OUTPUT_FILE = BACKEND_DIR / "cache_benchmark.csv"


# ============================================================
# SEND API REQUEST AND MEASURE RESPONSE TIME
# ============================================================

def request_analytics():

    start = perf_counter()

    with urlopen(API_URL, timeout=20) as response:

        response.read()

        cache_status = response.headers.get(
            "X-Analytics-Cache",
            "UNKNOWN",
        )

    elapsed_ms = (
        perf_counter() - start
    ) * 1000

    return cache_status, elapsed_ms


# ============================================================
# CALCULATE PERCENTILE
# ============================================================

def percentile(values, percentage):

    ordered = sorted(values)

    index = max(
        0,
        math.ceil(
            len(ordered) * percentage / 100
        ) - 1,
    )

    return ordered[index]


# ============================================================
# DISPLAY STATISTICS
# ============================================================

def print_statistics(label, values):

    print(f"\n{label}")

    print(
        f"  Average : "
        f"{statistics.mean(values):.2f} ms"
    )

    print(
        f"  Median  : "
        f"{statistics.median(values):.2f} ms"
    )

    print(
        f"  P95     : "
        f"{percentile(values, 95):.2f} ms"
    )

    print(
        f"  Minimum : "
        f"{min(values):.2f} ms"
    )

    print(
        f"  Maximum : "
        f"{max(values):.2f} ms"
    )


# ============================================================
# MAIN BENCHMARK
# ============================================================

def main():

    print("=" * 60)
    print("AEROINSPECT AI - REDIS PERFORMANCE BENCHMARK")
    print("=" * 60)

    # --------------------------------------------------------
    # 1. VERIFY REDIS
    # --------------------------------------------------------

    redis_client = get_redis_client()

    if not redis_client.ping():
        raise RuntimeError(
            "Redis is not responding."
        )

    print("\nRedis connection: OK")

    # --------------------------------------------------------
    # 2. VERIFY FASTAPI
    # --------------------------------------------------------

    request_analytics()

    print("FastAPI connection: OK")

    # --------------------------------------------------------
    # 3. INITIALIZE RESULTS
    # --------------------------------------------------------

    uncached_times = []
    cached_times = []
    results = []

    print(
        f"\nRunning {SAMPLES} "
        "uncached/cached request pairs...\n"
    )

    # --------------------------------------------------------
    # 4. BENCHMARK
    # --------------------------------------------------------

    for number in range(1, SAMPLES + 1):

        # Invalidate cache before each pair.
        # This operation is not included in timing.

        if not invalidate_analytics_cache():
            raise RuntimeError(
                "Cache invalidation failed."
            )

        # UNCACHED REQUEST

        miss_status, miss_time = request_analytics()

        if miss_status != "MISS":
            raise RuntimeError(
                f"Expected MISS, got {miss_status}"
            )

        # CACHED REQUEST

        hit_status, hit_time = request_analytics()

        if hit_status != "HIT":
            raise RuntimeError(
                f"Expected HIT, got {hit_status}"
            )

        uncached_times.append(miss_time)
        cached_times.append(hit_time)

        results.append({
            "sample": number,
            "uncached_ms": round(miss_time, 3),
            "cached_ms": round(hit_time, 3),
        })

        print(
            f"{number:02d} | "
            f"MISS: {miss_time:8.2f} ms | "
            f"HIT: {hit_time:8.2f} ms"
        )

    # --------------------------------------------------------
    # 5. CALCULATE PERFORMANCE
    # --------------------------------------------------------

    uncached_average = statistics.mean(
        uncached_times
    )

    cached_average = statistics.mean(
        cached_times
    )

    latency_reduction = (
        (uncached_average - cached_average)
        / uncached_average
    ) * 100

    speedup = uncached_average / cached_average

    # --------------------------------------------------------
    # 6. DISPLAY RESULTS
    # --------------------------------------------------------

    print("\n" + "=" * 60)
    print("FINAL BENCHMARK RESULTS")
    print("=" * 60)

    print_statistics(
        "WITHOUT REDIS CACHE",
        uncached_times,
    )

    print_statistics(
        "WITH REDIS CACHE",
        cached_times,
    )

    print("\nPERFORMANCE IMPROVEMENT")

    print(
        "Average latency reduction: "
        f"{latency_reduction:.2f}%"
    )

    print(
        "Average speedup: "
        f"{speedup:.2f}x"
    )

    # --------------------------------------------------------
    # 7. SAVE RESULTS TO CSV
    # --------------------------------------------------------

    with OUTPUT_FILE.open(
        "w",
        newline="",
        encoding="utf-8",
    ) as file:

        writer = csv.DictWriter(
            file,
            fieldnames=[
                "sample",
                "uncached_ms",
                "cached_ms",
            ],
        )

        writer.writeheader()
        writer.writerows(results)

    print(
        f"\nBenchmark saved to: {OUTPUT_FILE}"
    )

    print("\nBenchmark completed successfully.")


# ============================================================
# START
# ============================================================

if __name__ == "__main__":
    main()
