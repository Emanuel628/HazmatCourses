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
        route("employer-login")
        p.click("#employer-login button[type=submit]")
        p.wait_for_selector("#team:visible")
        capture("employer-overview")
        p.click("#edNav [data-view=people]")
        capture("employer-employees")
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
