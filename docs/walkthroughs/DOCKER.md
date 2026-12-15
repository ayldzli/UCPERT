# Docker setup (optional) – Steps 1–10

Docker starts **PostgreSQL 19 and the backend together with one command**, identical on every laptop, with no
database installer and no passwords to type. It is **optional**: the normal setup (`uv` + local PostgreSQL or SQLite,
see `backend/README.md`) keeps working, and nothing in the walkthroughs requires Docker.

What you get (`docker-compose.yml` in the repo root):

| Container | What | On your laptop |
|---|---|---|
| `db` | PostgreSQL 19 with databases `ucpert_db` and `ucpert_test` | `localhost:5433` (5433, so it does not clash with an installed PostgreSQL on 5432) |
| `backend` | The FastAPI backend, built from `backend/Dockerfile` | http://localhost:8000/docs |

The frontend is not in Docker – run it with `npm run dev` as usual; it talks to the backend on port 8000 either way.

---

## Part A – install Docker Desktop on Windows (once)

### Step 1 · Check that virtualisation is on
- **Do:** open Task Manager → **Performance** → **CPU**. Look for **Virtualization: Enabled**.
- **If it says Disabled:** restart, open the BIOS/UEFI setup (usually F2, F10, Del or Esc while booting) and enable
  *Intel VT-x* / *Intel Virtualization Technology* or *AMD-V* / *SVM Mode*. Save and restart.
- **Done when:** Task Manager shows "Virtualization: Enabled".

### Step 2 · Install WSL 2 (Docker Desktop runs on it)
- **Do:** open **PowerShell as administrator** (right-click → Run as administrator) and run:
  ```powershell
  wsl --install
  ```
  Restart the computer when it asks. If WSL was already installed, run `wsl --update` instead.
- **Done when:** `wsl --status` shows "Default Version: 2".

### Step 3 · Install Docker Desktop
- **Do:** download **Docker Desktop for Windows** from https://www.docker.com/products/docker-desktop/ and run the
  installer. Keep **"Use WSL 2 instead of Hyper-V"** ticked. Log out / restart when it asks.
- Docker Desktop is free for personal use, education and small businesses (see Docker's subscription terms).
- **Done when:** Docker Desktop opens and shows **"Engine running"** in the bottom-left corner. You can skip
  signing in.

### Step 4 · Check it works
- **Do:** in a normal PowerShell window:
  ```powershell
  docker --version
  docker compose version
  docker run --rm hello-world
  ```
- **Done when:** the last command prints "Hello from Docker!".

### Step 5 · (Optional) Limit memory and start-up
- **Do:** Docker Desktop → Settings → General: untick "Start Docker Desktop when you sign in" if you only want it
  while working on UCPERT. WSL 2 uses memory dynamically; if the laptop feels slow, close Docker Desktop when done.

---

## Part B – run UCPERT in Docker

### Step 6 · Start the database and the backend
- **Do:** in the repo root (the folder with `docker-compose.yml`):
  ```powershell
  git pull
  docker compose up -d --build
  ```
  The first run downloads PostgreSQL 19 and the Python image and builds the backend (a few minutes).
  Later starts take seconds.
- **Done when:** `docker compose ps` shows `db` and `backend` as **running (healthy)**, and
  http://localhost:8000/docs opens.

### Step 7 · Add demo data
- **Do:**
  ```powershell
  docker compose exec backend uv run --no-sync python performance/seed_perf_data.py 3
  ```
  This **wipes the Docker database** and creates `student000@std.yildiz.edu.tr` … `student002@…` (password
  `LoadTest123!`); student000 owns plan 1 with a MATH221/PSY101 conflict.
  Demo advisor (asks for a password at a hidden prompt):
  ```powershell
  docker compose exec -it backend uv run --no-sync python scripts/create_advisor.py hoca@yildiz.edu.tr "Dr. Aydin"
  ```
  Admin account (same hidden prompt):
  ```powershell
  docker compose exec -it backend uv run --no-sync python scripts/create_admin.py admin@yildiz.edu.tr "UCPERT Admin"
  ```
  Emails (forgot password, email verification) are written as `.eml` files inside the container. To read them,
  copy the folder out and open the newest file:
  ```powershell
  docker compose cp backend:/app/outbox ./backend/outbox
  ```
  (`backend/outbox/` is git-ignored – it holds live one-time links, never share it.)
- **Done when:** logging in as student000 in `/docs` (Authorize) and calling `GET /plans/1` shows the timetable.

### Step 8 · Run the tests against the Docker database
- **Do:** the tests still run on your laptop with uv – only the database is in Docker:
  ```powershell
  cd backend
  $env:TEST_DATABASE_URL="postgresql+psycopg://postgres:postgres@localhost:5433/ucpert_test"
  uv run pytest
  ```
  (or put that line in `backend/.env`).
- **Done when:** all tests pass.

### Step 9 · Everyday commands
| Command (repo root) | What it does |
|---|---|
| `docker compose up -d` | start (add `--build` after pulling backend changes) |
| `docker compose logs -f backend` | follow the API log (Ctrl+C stops watching, not the server) |
| `docker compose logs backend \| Select-String "Login failed"` | search the server log (PowerShell; `grep` on macOS/Linux) |
| `docker compose ps` | status of both containers |
| `docker compose stop` | stop, keep everything |
| `docker compose down` | stop and remove the containers, **keep** the database data |
| `docker compose down -v` | stop and **delete** the database (fresh start) |
| `docker compose exec db psql -U postgres ucpert_db` | SQL prompt inside the database |

### Step 10 · Troubleshooting
- **"port is already allocated" for 8000:** something else uses port 8000 – usually `uv run uvicorn` in another
  window. Stop it (Ctrl+C) or stop the Docker backend with `docker compose stop backend`.
- **"Cannot connect to the Docker daemon":** Docker Desktop is not running – start it and wait for "Engine running".
- **Backend keeps restarting / unhealthy:** `docker compose logs backend` shows why.
- **Changed backend code but nothing changes:** rebuild with `docker compose up -d --build`.
- **Want a different database password:** create a file `.env` in the repo root (git-ignored) with
  `UCPERT_DB_PASSWORD=...`, then `docker compose down -v` and `docker compose up -d` (the password is set when the
  database is first created). Never commit it.

CI checks this setup on every PR: the `docker` job builds the image, starts both containers and smoke-tests the API.
