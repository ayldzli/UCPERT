"""Locust load test – critical flow: schedule-conflict checking (NFR-PER-01, SDD SD-2).

Each virtual user logs in as a seeded student and repeatedly does what a student does in the
weekly planner: check conflicts (most frequent), reload the timetable, search the catalogue,
and try to add a clashing section (server runs the conflict engine and answers 409 + alternatives).

Run headless (from backend/, server already running on :8000):
    locust -f performance/locustfile.py --host http://localhost:8000 --headless \
           --csv performance/results/ucpert --csv-full-history --html performance/results/locust_report.html

Success criteria: p95 < 200 ms for GET /plans/{id}/conflicts at 50 concurrent users, error rate < 1 %.
"""

import itertools
import random
import threading

from locust import HttpUser, LoadTestShape, between, task

_ids = itertools.count()
_lock = threading.Lock()
SEEDED_STUDENTS = 60
PASSWORD = "LoadTest123!"


class Student(HttpUser):
    wait_time = between(0.5, 1.5)

    def on_start(self):
        with _lock:
            n = next(_ids) % SEEDED_STUDENTS
        r = self.client.post(
            "/auth/login",
            json={"email": f"student{n:03d}@std.yildiz.edu.tr", "password": PASSWORD},
            name="POST /auth/login",
        )
        self.client.headers["Authorization"] = f"Bearer {r.json()['access_token']}"
        # Student n owns plan n+1 (seed order)
        self.plan_id = n + 1
        courses = self.client.get("/courses", params={"q": "CS315"}, name="GET /courses?q=").json()["items"]
        self.clashing_section = courses[0]["sections"][0]["id"]

    @task(6)
    def check_conflicts(self):
        self.client.get(f"/plans/{self.plan_id}/conflicts", name="GET /plans/{id}/conflicts")

    @task(2)
    def view_timetable(self):
        self.client.get(f"/plans/{self.plan_id}", name="GET /plans/{id}")

    @task(1)
    def search(self):
        self.client.get(
            "/courses", params={"q": random.choice(["cs", "math", "psy", "econ", "data"])}, name="GET /courses?q="
        )

    @task(1)
    def try_add_conflicting_section(self):
        # CS315-01 (THU 15:00-17:50) overlaps ECON101 (THU 14:00-15:15) in the seeded plan:
        # the server runs the conflict engine + alternative lookup and must answer 409 (not added).
        with self.client.post(
            f"/plans/{self.plan_id}/sections",
            json={"section_id": self.clashing_section},
            name="POST /plans/{id}/sections",
            catch_response=True,
        ) as r:
            if r.status_code == 409:
                r.success()
            else:
                r.failure(f"expected 409, got {r.status_code}")


class StepLoad(LoadTestShape):
    """10 -> 25 -> 50 users (target), then a 100-user stress step. 30 s per step."""

    steps = [(10, 30), (25, 30), (50, 60), (75, 30), (100, 30)]

    def tick(self):
        t = self.get_run_time()
        elapsed = 0
        for users, duration in self.steps:
            elapsed += duration
            if t < elapsed:
                return users, 10
        return None
