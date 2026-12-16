# Third-party licences – backend (Backend Step 23)

Generated with `uv run --with pip-licenses pip-licenses --from=mixed` from the locked dependencies (`uv.lock`).
**Runtime** = shipped with the backend; **dev** = test/lint/load-test tools only.

**Result:** no GPL/AGPL in the project. Runtime licences are permissive (MIT, BSD, Apache-2.0, PSF) plus LGPL-3.0 for the
PostgreSQL driver `psycopg`, which may be used unmodified as a library in any project. MPL-2.0 appears only in dev tools
(file-level copyleft: applies only if those files themselves are modified).
Not listed (9): packages not installed in the scan environment (Windows-only such as
`pywin32`/`colorama`, or backports for older Python versions).

| Package | Version | Licence | Scope |
|---|---|---|---|
| annotated-doc | 0.0.7 | MIT | runtime |
| annotated-types | 0.8.0 | MIT | runtime |
| anyio | 4.16.0 | MIT | runtime |
| click | 8.5.1 | BSD-3-Clause | runtime |
| et_xmlfile | 2.0.0 | MIT; MIT License | runtime |
| fastapi | 0.168.0 | MIT | runtime |
| greenlet | 3.5.6 | MIT AND PSF-2.0 | runtime |
| h11 | 0.16.0 | MIT; MIT License | runtime |
| httptools | 0.9.0 | MIT | runtime |
| idna | 3.22 | BSD-3-Clause | runtime |
| openpyxl | 3.1.5 | MIT; MIT License | runtime |
| opentelemetry-api | 1.46.1 | Apache-2.0 | runtime |
| psycopg | 3.3.10 | LGPL-3.0-only | runtime |
| psycopg-binary | 3.3.10 | LGPL-3.0-only | runtime |
| pydantic | 2.14.4 | MIT | runtime |
| pydantic_core | 2.50.5 | MIT | runtime |
| pypdf | 7.3.1 | BSD-3-Clause | runtime |
| python-dotenv | 1.2.4 | BSD-3-Clause | runtime |
| python-multipart | 0.0.34 | Apache-2.0 | runtime |
| PyYAML | 6.0.4 | MIT; MIT License | runtime |
| SQLAlchemy | 2.1.10 | MIT | runtime |
| starlette | 1.10.0 | BSD-3-Clause | runtime |
| typing-inspection | 0.4.5 | MIT | runtime |
| typing_extensions | 4.16.0 | PSF-2.0 | runtime |
| tzdata | 2026.6 | Apache-2.0 | runtime |
| uvicorn | 0.56.0 | BSD-3-Clause | runtime |
| uvloop | 0.24.0 | Apache Software License; MIT License | runtime |
| watchfiles | 1.3.0 | MIT; MIT License | runtime |
| websockets | 17.4 | BSD-3-Clause | runtime |
| bidict | 0.24.1 | MPL-2.0 | dev |
| blinker | 1.9.0 | MIT License | dev |
| brotli | 1.2.1 | MIT | dev |
| certifi | 2026.11.20 | MPL-2.0; Mozilla Public License 2.0 (MPL 2.0) | dev |
| charset-normalizer | 3.5.3 | MIT | dev |
| ConfigArgParse | 1.10.2 | MIT; MIT License | dev |
| contourpy | 1.4.0 | BSD-3-Clause | dev |
| coverage | 7.18.0 | Apache-2.0 | dev |
| cycler | 0.12.1 | BSD License; Copyright (c) 2015, matplotlib project All r… | dev |
| Flask | 3.1.3 | BSD-3-Clause | dev |
| flask-cors | 6.0.5 | MIT | dev |
| Flask-Login | 0.6.3 | MIT; MIT License | dev |
| fonttools | 4.69.1 | MIT | dev |
| gevent | 26.9.0 | MIT | dev |
| geventhttpclient | 2.6.2 | MIT | dev |
| graphql-core | 3.3.2 | MIT | dev |
| harfile | 0.7.1 | MIT | dev |
| httpcore2 | 2.18.1 | BSD-3-Clause | dev |
| httpx2 | 2.18.1 | BSD-3-Clause | dev |
| hypothesis | 6.174.0 | MPL-2.0 | dev |
| hypothesis-graphql | 0.13.7 | MIT | dev |
| iniconfig | 2.3.1 | MIT | dev |
| itsdangerous | 2.2.0 | BSD License | dev |
| Jinja2 | 3.1.6 | BSD License | dev |
| jsonschema_rs | 0.66.1 | MIT; MIT License | dev |
| kiwisolver | 1.5.1 | ========================= The Kiwi licensing terms ======… | dev |
| locust | 2.48.0 | MIT; MIT License | dev |
| markdown-it-py | 4.3.0 | MIT License | dev |
| MarkupSafe | 3.0.4 | BSD-3-Clause | dev |
| matplotlib | 3.11.2 | Matplotlib License (PSF-based) | dev |
| mdurl | 0.1.2 | MIT License | dev |
| msgpack | 1.2.4 | Apache-2.0 | dev |
| numpy | 2.5.5 | BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0 | dev |
| packaging | 26.4 | Apache-2.0 OR BSD-2-Clause | dev |
| pillow | 13.0.0 | MIT-CMU | dev |
| pluggy | 1.7.0 | MIT; MIT License | dev |
| psutil | 7.2.2 | BSD-3-Clause | dev |
| Pygments | 2.21.0 | BSD-2-Clause | dev |
| pyparsing | 3.3.3 | MIT | dev |
| pyrate-limiter | 4.6.0 | MIT | dev |
| pytest | 9.2.0 | MIT | dev |
| pytest-cov | 7.1.0 | MIT | dev |
| python-dateutil | 4.0.0 | BSD-3-Clause | dev |
| python-engineio | 4.15.3 | MIT | dev |
| python-socketio | 5.19.1 | MIT | dev |
| pyzmq | 27.3.0 | BSD-3-Clause | dev |
| reportlab | 5.1.3 | BSD License; BSD license (see license.txt for details), C… | dev |
| requests | 2.34.2 | Apache Software License; Apache-2.0 | dev |
| rich | 15.0.0 | MIT; MIT License | dev |
| ruff | 0.17.7 | MIT | dev |
| schemathesis | 4.36.1 | MIT | dev |
| simple-websocket | 1.1.0 | MIT License | dev |
| sortedcontainers | 2.4.0 | Apache 2.0; Apache Software License | dev |
| tomli | 2.5.0 | MIT | dev |
| truststore | 0.10.5 | MIT | dev |
| urllib3 | 2.8.0 | MIT | dev |
| websocket-client | 1.9.2 | Apache-2.0 | dev |
| Werkzeug | 3.1.9 | BSD-3-Clause | dev |
| wsproto | 1.3.2 | MIT | dev |
