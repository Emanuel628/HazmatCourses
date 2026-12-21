"""Exercise real local learners without enrollment or sign-in."""
import os
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

base = os.environ.get('COURSE_URL', 'http://127.0.0.1:3000')
groups = json.loads(Path('courses/ground/curriculum.json').read_text('utf8'))['groups']
with sync_playwright() as w:
    browser = w.chromium.launch(channel=os.environ.get('PLAYWRIGHT_CHANNEL'))
    p = browser.new_page()
    p.set_default_timeout(6000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto(base, wait_until='domcontentloaded')
    p.click('header .student-link')
    p.wait_for_selector('.learning-ring')
    assert p.inner_text('.learning-ring strong') == '0%'
    p.click('.learning-primary')
    p.click('#ground article nav a')
    p.wait_for_selector('#title2')
    p.click('#lessonTools button')
    p.click('#lessonTools summary')
    p.fill('#lessonTools textarea','Example <note>')
    p.click('#lessonTools summary')
    p.evaluate('scrollTo(0,410)')
    p.wait_for_function("JSON.parse(localStorage.getItem(bookmark)).scroll===410")
    p.evaluate("location.hash='student-dashboard'")
    p.wait_for_selector('.learning-ring')
    assert p.inner_text('.learning-ring strong')=='6%'
    assert p.evaluate("Array.from(document.querySelectorAll('#student-dashboard progress'),p=>p.value)") == [6,6]
    p.click('.learning-primary')
    p.wait_for_selector('#title2')
    p.wait_for_function("Math.abs(scrollY-410)<3")
    assert p.input_value('#lessonTools textarea')=='Example <note>'
    def visit(route):
        p.evaluate('(r)=>location.hash=r',route)
        p.wait_for_selector(f'article[data-route="{route}"]')
    for group in groups:
        for route in group.get('required',[]):
            visit(route)
            p.locator('article:visible nav a').last.click()
        if group.get('completion'):
            visit(group['completion'])
    p.evaluate("location.hash='student-dashboard'")
    p.wait_for_selector('.learning-ring')
    assert p.inner_text('.learning-ring strong')=='100%'
    assert p.inner_text('[data-lessons]')=='3 / 3'
    assert p.locator('#recordLink').get_attribute('hidden') is not None
    visit('ground-module1-exam')
    for q in p.locator('#module1assessment fieldset').all():
        q.locator('input[value="'+q.get_attribute('data-correct')+'"]').check()
    p.click('#module1assessment button[type=submit]')
    p.evaluate("location.hash='student-dashboard'")
    p.click('.learning-sidebar [data-dash-tab=records]')
    p.click('#recordLink')
    p.wait_for_selector('#localRecord button')
    ref=p.evaluate('stats(learner).record.id')
    p.evaluate("location.hash='team'")
    p.fill('#lookup input',ref)
    p.click('#lookup button')
    assert 'Local practice match' in p.inner_text('#match')
    p.fill('#assignment input','Dock 1')
    p.click('#assignment button')
    assert p.locator('#roster section').count()==2
    with p.expect_download() as download:
        p.click('#exportTeam')
    assert 'Dock 1,0,0' in download.value.path().read_text('utf8')
    p.locator('#roster button').last.click()
    p.wait_for_selector('#student-dashboard:visible')
    assert p.inner_text('[data-learner]')=='Dock 1'
    assert p.inner_text('.learning-ring strong')=='0%'
    p.click('.learning-primary')
    p.wait_for_selector('#lesson-title')
    visit('ground-2')
    assert not p.input_value('#lessonTools textarea')
    p.evaluate("location.hash='team'")
    p.locator('#roster button').first.click()
    p.wait_for_selector('#student-dashboard:visible')
    assert p.inner_text('.learning-ring strong')=='100%'
    visit('ground-module1-exam')
    p.click('#module1assessment button[type=reset]')
    assert not p.evaluate('stats(learner).record')
    assert not errors, errors
    browser.close()
    print('Local learner, resume, practice record, export and profile separation checks passed.')
