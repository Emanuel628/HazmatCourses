from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 320, "height": 800})
    page.goto(Path("Course.html").resolve().as_uri())
    page.add_script_tag(path="node_modules/axe-core/axe.min.js")
    page.keyboard.press("Tab")
    page.keyboard.press("Enter")
    assert page.evaluate("document.activeElement.id === 'app'")
    assert page.locator('main').inner_text().endswith("Training is currently unavailable.")
    for mode in ('default', 'large'):
        if mode == 'large':
            page.click('#displayOptions summary')
            page.select_option('#textSize', 'largest')
            page.check('#spaced')
            page.check('#contrast')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        issues = page.evaluate("async () => (await axe.run()).violations.map(v => v.id)")
        assert not issues, issues
    browser.close()
    print("Reading settings, keyboard navigation and accessibility checks passed.")
