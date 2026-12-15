def test_tokens_in_url_paths_are_masked():
    from app.logging_config import redact

    assert redact("GET /calendar/AbC-dEf_123456789.ics -> 200") == "GET /calendar/***.ics -> 200"
    assert redact("GET /shared/AbC-dEf_123456789 -> 200") == "GET /shared/*** -> 200"
    assert redact("GET /plans/12/calendar-feed -> 200") == "GET /plans/12/calendar-feed -> 200"
