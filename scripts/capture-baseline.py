"""Capture reproducible visual references without changing application source."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

base = os.environ.get("COURSE_URL", "http://127.0.0.1:3000")
out = Path(os.environ.get("BASELINE_SCREENSHOTS", "baseline/screenshots"))
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as w:
    browser = w.chromium.launch()
    for width in (390, 1280):
        context = browser.new_context(viewport={"width": width, "height": 850},
                                      reduced_motion="reduce", locale="en-US", timezone_id="UTC")
        p = context.new_page()
        p.add_init_script("""let seed=12345; Math.random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647}""")
        def route(name, selector=None):
            p.goto(base+"#"+name)
            p.wait_for_selector(selector or "#"+name+":visible")
        def capture(name):
            print(f"Capturing {width}-{name}", flush=True)
            p.evaluate("""async()=>{await Promise.race([Promise.all([document.fonts.ready,...[...document.images].filter(i=>i.getClientRects().length).map(i=>i.decode().catch(()=>{}))]),new Promise(resolve=>setTimeout(resolve,8000))]);window.scrollTo(0,0)}""")
            p.screenshot(path=str(out / f"{width}-{name}.png"), full_page=True, animations="disabled")
        for name in ("home","course-guide","employers","air","sea","cdl-practice","student-login","employer-login","accessibility"):
            route(name)
            capture(name)
        # Browser-only fixtures: never create accounts or contact a production API.
        p.route("**/api/employer/session", lambda request: request.fulfill(json={"company": "Example Training Company"}))
        p.route("**/api/employer/contacts?*", lambda request: request.fulfill(json={"contacts": [{"id": "fixture-1", "version": 1, "first_name": "Alex", "last_name": "Sample", "email": "alex@example.invalid", "department": "Warehouse", "location": "Training site"}], "total": 1}))
        route("employer-live", "#liveEmployerDirectory:visible")
        p.wait_for_selector("#liveEmployerRows table", state="attached")
        capture("employer-overview")
        p.click(".live-nav [data-live-view=people]")
        p.wait_for_selector("#liveEmployerRows table", state="visible")
        capture("employer-employees")
        assert p.locator("#live-heading-people").evaluate("(el)=>document.activeElement===el")
        p.locator("#liveAddContact").press("Enter")
        p.wait_for_selector("#liveEmployerContact:visible")
        assert p.locator("#liveAddContact").get_attribute("aria-expanded") == "true"
        assert p.locator("#liveEmployerContact input[name=first]").evaluate("(el)=>document.activeElement===el")
        p.locator("#liveEmployerCancel").press("Enter")
        assert not p.locator("#liveEmployerContact").is_visible()
        assert p.locator("#liveAddContact").evaluate("(el)=>document.activeElement===el")
        route("student-login")
        p.click("#student-login button[type=submit]")
        p.wait_for_selector("#readingProgress:visible")
        capture("student-overview")
        for name,selector in (("student-courses","#myAssignments:visible"),("student-progress","#student-dashboard:visible"),("student-records","#student-dashboard:visible")):
            route(name,selector)
            capture(name)
        route("ground",'#ground article[data-route="ground"]:visible')
        capture("lesson")
        route("ground-module1-exam","#module1assessment:visible")
        capture("module-exam")
        route("cdl-exams","#cdlCounter:visible")
        capture("guest-exam")
        context.close()
    browser.close()
