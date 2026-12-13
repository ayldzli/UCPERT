# UCPERT backend (FastAPI)

## Setup
```bash
cd backend
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
```

## Run the API
```bash
# SQLite (no setup needed):
uvicorn app.main:app --reload
# PostgreSQL:
export DATABASE_URL=postgresql+psycopg://USER:PASSWORD@localhost:5432/ucpert_db
uvicorn app.main:app --reload
```
Interactive API docs: http://localhost:8000/docs

## Tests (Assignment 4)
```bash
python -m pytest                                   # all 135 tests (unit + API), in-memory SQLite
python -m pytest -m unit                           # unit tests only
python -m pytest -m integration                    # API tests only
python -m pytest --cov=app --cov-report=term-missing
TEST_DATABASE_URL=postgresql+psycopg://postgres@localhost/ucpert_test python -m pytest   # on PostgreSQL
```

## Load test (Locust)
```bash
export DATABASE_URL=postgresql+psycopg://postgres@localhost/ucpert_perf
python performance/seed_perf_data.py 60           # 60 students, each with a 6-course plan
uvicorn app.main:app --port 8000 --workers 2
# in a second terminal:
locust -f performance/locustfile.py --host http://127.0.0.1:8000 --headless \
       --csv performance/results/ucpert --csv-full-history --html performance/results/locust_report.html
python performance/plot_results.py performance/results/ucpert_stats_history.csv
```

## Layout
```
app/
  main.py            FastAPI app, error handlers
  models.py          SQLAlchemy models (SDD CD-1..CD-3)
  routers/           auth, curriculum, courses, plans, recommendations, sharing
  services/          business logic: conflict_engine, prerequisite_validator,
                     elective_recommender, curriculum_parser, auth_service, ...
tests/
  unit/              component tests, dependencies mocked
  integration/       API tests through TestClient + test database
  fixtures/          sample_curriculum.json
performance/         locustfile.py, seed script, plotting script, results/
```

The curriculum JSON format is documented in `app/services/curriculum_parser.py`; a complete example is
`docs/curriculum_template.json`.
