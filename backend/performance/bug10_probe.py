"""BUG-10 probe: 8 students check conflicts nonstop; after 10 s, 30 more log in at the same moment.
Prints the conflict-check p50/p95 before, during and after that login burst (the seconds of password hashing).

Run (from backend/, seeded server on :8000, e.g. `uv run python performance/seed_perf_data.py 60` then uvicorn):
    uv run python performance/bug10_probe.py
"""

import json
import threading
import time
import urllib.request

BASE = "http://localhost:8000"
PASSWORD = "LoadTest123!"


def post(path: str, body: dict) -> dict:
    req = urllib.request.Request(  # noqa: S310 – fixed localhost URL
        BASE + path, data=json.dumps(body).encode(), method="POST", headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req) as r:  # noqa: S310 – fixed localhost URL
        return json.loads(r.read())


def get(path: str, token: str) -> None:
    req = urllib.request.Request(BASE + path, headers={"Authorization": f"Bearer {token}"})  # noqa: S310 – fixed localhost URL
    with urllib.request.urlopen(req) as r:  # noqa: S310 – fixed localhost URL
        r.read()


def email(n: int) -> str:
    return f"student{n:03d}@std.yildiz.edu.tr"


def pct(xs: list[float], q: float) -> float:
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(q * len(xs)))]


def main() -> None:
    tokens = [post("/auth/login", {"email": email(n), "password": PASSWORD})["access_token"] for n in range(8)]
    samples: list[tuple[float, float]] = []
    t0 = time.time()
    stop = t0 + 30

    def checker(i: int) -> None:
        while time.time() < stop:
            start = time.perf_counter()
            get(f"/plans/{i + 1}/conflicts", tokens[i])
            samples.append((time.time() - t0, (time.perf_counter() - start) * 1000))
            time.sleep(0.05)

    checkers = [threading.Thread(target=checker, args=(i,)) for i in range(8)]
    for t in checkers:
        t.start()
    time.sleep(10)

    burst_start = time.time() - t0
    logins: list[float] = []

    def login(n: int) -> None:
        start = time.perf_counter()
        post("/auth/login", {"email": email(n), "password": PASSWORD})
        logins.append((time.perf_counter() - start) * 1000)

    burst = [threading.Thread(target=login, args=(n,)) for n in range(10, 40)]
    for t in burst:
        t.start()
    for t in burst:
        t.join()
    burst_end = time.time() - t0
    for t in checkers:
        t.join()

    windows = {
        "before burst": [ms for t, ms in samples if 2 < t < burst_start],
        "during burst": [ms for t, ms in samples if burst_start <= t <= burst_end],
        "after burst": [ms for t, ms in samples if t > burst_end + 1],
    }
    for name, xs in windows.items():
        print(
            f"{name:13} n={len(xs):4}  p50={pct(xs, 0.5):6.1f} ms  p95={pct(xs, 0.95):6.1f} ms  max={max(xs):6.1f} ms"
        )
    print(
        f"30 logins: burst lasted {burst_end - burst_start:.1f} s, "
        f"login p50={pct(logins, 0.5):.0f} ms, p95={pct(logins, 0.95):.0f} ms"
    )


if __name__ == "__main__":
    main()
