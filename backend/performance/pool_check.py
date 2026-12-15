"""BUG-27 check: many simultaneous clients against a deliberately small connection pool.

Before the fix, requests that held a database connection while waiting for a free thread could deadlock the
server until the pool's timeout (~30 s at 100 users on the test laptop). After the fix, even a tiny pool only
makes requests queue for a moment.

Usage (backend folder, PostgreSQL with seeded data – see BACKEND.md Step 19):
    # window 1 – a server with a 5-connection pool and a single worker
    $env:DB_POOL_SIZE="5"; $env:DB_MAX_OVERFLOW="0"; uv run uvicorn app.main:app --port 8000 --no-access-log
    # window 2
    uv run python performance/pool_check.py 100 20

Prints: requests, errors, p50, p95 and max latency. Healthy: 0 errors and a max of a few seconds, not ~30 s.
"""

import statistics
import sys
import threading
import time

import httpx2 as httpx

BASE = "http://127.0.0.1:8000"
PASSWORD = "LoadTest123!"  # fake password of the seeded test students (seed_perf_data.py)


def main(clients: int, seconds: float) -> None:
    latencies: list[float] = []
    errors: list[str] = []
    lock = threading.Lock()

    def worker(i: int) -> None:
        with httpx.Client(base_url=BASE, timeout=120) as c:
            r = c.post("/auth/login", json={"email": f"student{i % 60:03d}@std.yildiz.edu.tr", "password": PASSWORD})
            if r.status_code != 200:
                with lock:
                    errors.append(f"login {r.status_code}")
                return
            c.headers["Authorization"] = f"Bearer {r.json()['access_token']}"
            end = time.time() + seconds
            while time.time() < end:
                start = time.perf_counter()
                r = c.get(f"/plans/{i % 60 + 1}/conflicts")
                with lock:
                    latencies.append(time.perf_counter() - start)
                    if r.status_code != 200:
                        errors.append(str(r.status_code))

    threads = [threading.Thread(target=worker, args=(i,)) for i in range(clients)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    latencies.sort()
    if not latencies:
        print(f"no successful requests; errors: {errors[:5]}")
        return
    p95 = latencies[int(len(latencies) * 0.95)]
    print(
        f"clients={clients} requests={len(latencies)} errors={len(errors)} "
        f"p50={statistics.median(latencies) * 1000:.0f} ms p95={p95 * 1000:.0f} ms max={latencies[-1] * 1000:.0f} ms"
    )


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 100, float(sys.argv[2]) if len(sys.argv) > 2 else 20)
