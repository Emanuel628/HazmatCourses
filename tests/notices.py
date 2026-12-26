"""Renewal email status view against a mocked employer API (fictional data)."""
import json
import os
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

base = os.environ.get("COURSE_URL", "http://127.0.0.1:3000")
axe = open("node_modules/axe-core/axe.min.js", encoding="utf-8").read()
shots = os.environ.get("SCREENSHOTS")

def row(first, source, status, **extra):
    return {"id": first, "first": first, "last": "Example", "course": "ground", "source": source,
            "planningDate": "2026-12-01", "status": status, "reason": None, "attempts": 0,
            "queuedAt": "2026-12-01T12:00:00Z", "sentAt": None, "stoppedAt": None, **extra}

ROWS = [row("Ada", "platform", "sent", sentAt="2026-12-01T12:01:00Z", attempts=1),
        row("Ben", "external", "stopped", reason="contact_changed", stoppedAt="2026-12-02T12:00:00Z"),
        row("Cy", "external", "waiting", attempts=2),
        row("<img src=x onerror=alert(1)>", "external", "waiting")]

def run(width):
    mode = {"value": "ok", "enabled": True, "includeOverdue": False, "configured": True, "verified": True, "version": "1"}
    changes = []
    def api(route):
        url = urlparse(route.request.url)
        name = url.path.removeprefix("/api/employer/")
        if name == "session":
            return route.fulfill(json={"authenticated": True, "company": "Example Co"})
        if name == "renewal-notice-preferences":
            data = route.request.post_data_json
            changes.append(data)
            if data["version"] != mode["version"]:
                return route.fulfill(status=409, json={"error": "NOTICE_PREFERENCE_CONFLICT"})
            mode.update(enabled=data["enabled"], includeOverdue=data["includeOverdue"], version=str(int(mode["version"])+1))
            return route.fulfill(json={key: mode[key] for key in ("enabled", "includeOverdue", "verified", "version", "configured")})
        if name == "renewal-notices":
            if mode["value"] != "ok":
                return route.fulfill(status=503 if mode["value"] == "error" else 401, json={"error": "X"})
            status = parse_qs(url.query).get("status", [""])[0]
            rows = [] if mode.get("empty") else [r for r in ROWS if not status or r["status"] == status]
            counts = {key: 0 if mode.get("empty") else sum(r["status"] == key for r in ROWS) for key in ("waiting", "sent", "stopped")}
            return route.fulfill(json={"enabled": mode["enabled"] and mode["configured"] and mode["verified"], "configured": mode["configured"],
                                       "preferences": {key: mode[key] for key in ("enabled", "includeOverdue", "verified", "version")},
                                       "total": len(rows), "counts": counts, "notices": rows})
        return route.fulfill(status=503, json={"error": "SERVICE_UNAVAILABLE"})

    page = browser.new_page(viewport={"width": width, "height": 900})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("dialog", lambda dialog: errors.append("dialog " + dialog.message))
    page.route("**/api/employer/**", api)
    page.goto(base + "/app#employer-live-notices")
    panel = page.locator("#live-panel-notices")
    panel.locator("li").nth(3).wait_for()
    text = panel.inner_text()
    for expected in ("emails are on", "Accepted by the email service", "contact was deleted or their name or email changed",
                     "Attempts so far: 2", "Not attempted yet", "date reached: 2026-12-01", "<img src=x"):
        assert expected in text, (expected, text)
    assert page.locator("#liveNoticeSent").inner_text() == "1"
    assert page.locator("#liveNoticeWaiting").inner_text() == "2"
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), "horizontal overflow"
    page.add_script_tag(content=axe)
    violations = page.evaluate("axe.run('#live-panel-notices').then(r=>r.violations.map(v=>v.id))")
    assert not violations, violations
    if shots:
        page.screenshot(path=f"{shots}/notices-{width}.png", full_page=True)

    # Keyboard filtering.
    page.select_option("#liveNoticeFilters select", "stopped")
    page.locator("#liveNoticeFilters button").focus()
    page.keyboard.press("Enter")
    page.wait_for_function("document.querySelectorAll('#liveNoticeRows li').length===1")

    # Opt out and opt back in; previously passed dates require a separate choice.
    form = page.locator("#liveNoticePreferences")
    enabled = form.locator('[name="enabled"]')
    backlog = form.locator('[name="includeOverdue"]')
    enabled.uncheck()
    assert backlog.is_disabled()
    form.get_by_role("button", name="Save preferences").click()
    page.get_by_text("Renewal email preferences saved.").wait_for()
    assert changes[-1] == {"enabled": False, "includeOverdue": False, "version": "1"}
    enabled.check()
    assert not backlog.is_checked()
    backlog.check()
    form.get_by_role("button", name="Save preferences").click()
    page.get_by_text("Renewal email preferences saved.").wait_for()
    assert changes[-1] == {"enabled": True, "includeOverdue": True, "version": "2"}

    mode.update(value="ok", enabled=False, includeOverdue=False, empty=True, verified=False)
    page.locator("#liveNoticeFilters button").click()
    page.get_by_text("No renewal emails with this status.").wait_for()
    assert "emails are off" in panel.inner_text()
    assert "Verified account email ownership is required" in panel.inner_text()
    assert enabled.is_disabled()
    assert form.get_by_role("button", name="Save preferences").is_disabled()
    mode.update(verified=True, configured=False)
    page.locator("#liveNoticeFilters button").click()
    page.get_by_text("Email delivery is not configured", exact=False).wait_for()
    assert enabled.is_disabled()

    mode["value"] = "error"
    page.locator("#liveNoticeFilters button").click()
    page.get_by_text("Could not load renewal emails").wait_for()
    assert page.locator("#liveNoticeSent").inner_text() == "—"
    assert page.locator("#liveNoticeRows li").count() == 0

    mode["value"] = "expired"
    page.locator("#liveNoticeFilters button").click()
    page.locator("#liveEmployerDirectory").wait_for(state="hidden")
    assert page.locator("#liveNoticeRows li").count() == 0
    assert not errors, errors
    page.close()

with sync_playwright() as w:
    browser = w.chromium.launch()
    for width in (390, 1280):
        run(width)
    browser.close()
print("Renewal email status checks passed.")
