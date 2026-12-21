import json
import os
from playwright.sync_api import sync_playwright

base = os.environ.get("COURSE_URL", "http://127.0.0.1:3000")
with open("courses/ground/curriculum.json", encoding="utf-8") as f:
    routes = [route for group in json.load(f)["groups"] for route in group["pages"]]

with sync_playwright() as w:
    browser = w.chromium.launch(channel=os.environ.get('PLAYWRIGHT_CHANNEL'))
    p = browser.new_page()
    errors = []
    p.on("pageerror", lambda error: errors.append(str(error)))
    requests = []
    p.on('request', lambda req: requests.append(req.url))
    p.goto(base)
    assert not any('/pages/' in url for url in requests)
    assert not p.locator('#ground article').count()
    employer = p.locator('header a[href="#team"]')
    assert employer.inner_text().strip() == 'Employer'
    for width in (320, 390, 620, 768, 1024, 1350, 1360, 1920):
        p.set_viewport_size({"width":width,"height":850})
        for enlarged in (False, True):
            p.evaluate("""large=>{
                const root=document.documentElement
                if(large)root.dataset.size='largest'
                else delete root.dataset.size
                root.toggleAttribute('data-spaced',large)
                document.querySelector('#displayOptions').open=large
            }""", enlarged)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'), (width,enlarged)
            assert p.evaluate("""()=>{
                const rect = s => document.querySelector(s).getBoundingClientRect()
                const hero = rect('.public-hero .wrap')
                const link = document.querySelector('header .student-link')
                const right = link.getBoundingClientRect().right
                return Math.abs(rect('header .brand').left-hero.left)<1 &&
                    right<=hero.right+1 && link.scrollWidth<=link.clientWidth &&
                    (document.documentElement.hasAttribute('data-spaced') ||
                     Math.abs(right-rect('.hero-photo').right)<1)
            }"""), (width,enlarged)
            assert employer.evaluate("""a=>a.getBoundingClientRect().right<=innerWidth &&
                a.scrollWidth<=a.clientWidth && a.scrollHeight<=a.clientHeight"""), (width,enlarged)
    p.set_viewport_size({"width":1920,"height":850})
    assert p.locator("header .wrap").evaluate("el=>el.getBoundingClientRect().width>=innerWidth*.9")
    assert p.locator("footer .wrap").first.evaluate("el=>el.getBoundingClientRect().width>=innerWidth*.9")
    p.goto(base+"#ground")
    p.locator("#ground article").wait_for(state="visible")
    assert p.locator("#ground").evaluate("el=>el.getBoundingClientRect().width>=innerWidth*.9")
    p.goto(base)
    p.reload()
    p.click('.public-hero a[href="#course-guide"]')
    p.wait_for_selector('#course-guide:visible')
    assert p.locator('.course-guide a').count() == 6
    for index, targets in [(1,['ground-overview','air','sea']), (2,['cdl-prep','cdl-practice']), (3,['forklift']), (0,None)]:
        option=p.locator(f'[data-path="{index}"]')
        option.click()
        assert option.get_attribute('aria-pressed')=='true'
        links=p.locator('.course-guide a:visible')
        if targets:
            assert links.evaluate_all('(links)=>links.map(a=>a.hash.slice(1))')==targets
            assert all(p.locator('#'+target).count()==1 for target in targets)
        else:
            assert links.count()==6
    p.click('header a[href="#home"]')
    p.click('.public-hero a[href="#employers"]')
    p.wait_for_selector('#employers:visible')
    p.click('#employers a[href="#team"]')
    p.click('#edNav [data-view=assign]')
    p.wait_for_selector('#assignment:visible')
    p.click('#edNav [data-view=overview]')
    p.click('header a[href="#courses"]')
    p.wait_for_selector('header a[href="#courses"][aria-current=page]')
    assert not p.locator('header a[href="#home"][aria-current]').count()
    employer.click()
    p.wait_for_selector('#team:visible')
    p.click('footer .footer-wordmark')
    p.wait_for_selector('#home:visible')
    p.add_script_tag(path="node_modules/axe-core/axe.min.js")
    for width in (1360, 390, 320):
        p.set_viewport_size({"width":width,"height":850})
        for route in ("home","courses","course-guide","ground-overview","air","sea","student-login","employer-login","employers","contact","student-dashboard","team","module-record"):
            p.evaluate("(route) => location.hash = route", route)
            p.locator("#"+route).wait_for(state="visible")
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width,route)
            assert not p.evaluate("async () => (await axe.run()).violations.map(v => v.id)"), (width,route)
    for width in (1360, 390, 320):
        p.set_viewport_size({"width": width, "height": 850})
        for route in routes:
            p.evaluate("(route) => location.hash = route", route)
            article = p.locator(f'#ground article[data-route="{route}"]')
            article.wait_for(state="visible")
            assert p.locator("#ground article:visible").count() == 1
            assert p.locator("#ground article").count() == 1
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, route)
            assert p.locator("#courseMenu").is_visible()
            if route == "ground":
                p.evaluate('scrollTo(0,600)')
                assert p.locator('#courseMenu').evaluate('el=>el.getBoundingClientRect().bottom<0')
                p.evaluate('scrollTo(0,0)')
            assert p.locator('.scroll-table').evaluate_all(
                '(tables) => tables.every(t => t.scrollWidth <= t.clientWidth || t.tabIndex === 0)')
            violations = p.evaluate("async () => (await axe.run()).violations.map(v => ({id:v.id,nodes:v.nodes.map(n=>n.target)}))")
            assert not violations, (width, route, violations)
    p.set_viewport_size({"width":1360,"height":850})
    p.evaluate("localStorage.clear()")
    p.goto(base+"#ground-6")
    p.locator('article[data-route="ground-6"]').wait_for(state="visible")
    p.reload()
    assert "Lesson recap" in p.locator("article:visible h1").inner_text()
    for route in routes[:7]:
        p.goto(base+"#"+route)
        p.locator(f'article[data-route="{route}"]').wait_for(state="visible")
        p.locator("article:visible nav a").last.click()
    p.wait_for_url("**/#ground-6")
    p.locator('article[data-route="ground-6"]').wait_for(state="visible")
    assert "Lesson Complete!" in p.locator("article:visible h1").inner_text()
    p.reload()
    assert "Lesson Complete!" in p.locator("article:visible h1").inner_text()
    p.goto(base+"#ground")
    p.locator('article[data-route="ground"]').wait_for(state="visible")
    p.click("#courseMenu")
    assert p.locator("#courseSidebar").is_visible()
    assert p.locator("#courseSidebar").evaluate("""el=>{
        const sidebar=el.getBoundingClientRect(), article=document.querySelector('#ground article').getBoundingClientRect()
        return sidebar.right<=article.left && sidebar.top<=article.top
    }""")
    for width in (390,320):
        p.set_viewport_size({"width":width,"height":850})
        assert p.locator("#courseSidebar").evaluate("el=>getComputedStyle(el).position==='absolute' && el.getBoundingClientRect().right<=innerWidth")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    p.set_viewport_size({"width":1360,"height":850})
    assert p.locator("#courseSidebar a").count() == len(routes)
    p.click("#courseMenu")
    assert not p.locator("#courseSidebar").is_visible()
    assert p.locator('#ground article').evaluate("el=>el.getBoundingClientRect().left>document.querySelector('#courseMenu').getBoundingClientRect().right")
    for route in ("ground-1-check","ground-2-check","ground-3-check","ground-module1-exam"):
        p.goto(base+"#"+route)
        p.locator(f'article[data-route="{route}"]').wait_for(state="visible")
        form = p.locator("article:visible form")
        for q in form.locator("fieldset").all():
            correct = q.get_attribute("data-correct")
            assert q.locator("input[type=radio]").count() == 4
            q.locator("input[type=radio]").first.check()
            if q.locator("input:checked").input_value() == correct:
                q.locator("input[type=radio]").nth(1).check()
        form.locator("button[type=submit]").click()
        assert form.locator(".question-result").count() == form.locator("fieldset").count()
        assert form.locator("[data-answer-result=correct]").count() == form.locator("fieldset").count()
        assert form.locator("[data-answer-result=incorrect]").count() == form.locator("fieldset").count()
        p.reload()
        form.wait_for(state="visible")
        if route.endswith('-check'):
            assert 'Failed' in form.locator('.knowledge-score').text_content()
            p.evaluate('renderPreparation()')
            assert p.locator('#preparation li').count() == 3
        assert form.locator(".question-result").count() == form.locator("fieldset").count()
        form.locator("button[type=reset]").click()
        assert form.locator(".question-result").count() == 0
        if route.endswith('-check'):
            assert not p.get_by_text('Return to lesson completion',exact=True).count()
            assert not form.locator('.knowledge-score').text_content()
            for q in form.locator('fieldset').all():
                correct = q.get_attribute('data-correct')
                q.locator(f'input[value="{correct}"]').check()
            form.locator('button[type=submit]').click()
            assert 'Passed' in form.locator('.knowledge-score').text_content()
            p.evaluate('renderPreparation()')
            assert not p.locator('#preparation li').count()
            form.locator('button[type=reset]').click()
    p.goto(base+"#ground-module1-exam")
    p.locator('article[data-route="ground-module1-exam"]').wait_for(state="visible")
    form = p.locator("article:visible form")
    for q in form.locator("fieldset").all():
        correct = q.get_attribute("data-correct")
        q.locator(f'input[value="{correct}"]').check()
    form.locator("button[type=submit]").click()
    assert form.locator("[data-answer-result=incorrect]").count() == 0
    assert p.evaluate("JSON.parse(localStorage.getItem(revisionKey('49-course-reviewed-v2'))).includes('ground-module1-exam')")
    form.locator('button[type=reset]').click()
    assert not p.evaluate("reviewed.has('ground-module1-exam')")
    p.reload()
    form.wait_for(state='visible')
    assert not p.evaluate("reviewed.has('ground-module1-exam')")
    assert not form.locator('input:checked').count()
    p.goto(base+"#ground")
    p.locator('article[data-route="ground"]').wait_for(state="visible")
    p.wait_for_function("Array.from(document.querySelectorAll(\'#ground article img\')).every(img => img.complete && img.naturalWidth > 0)")
    assert p.locator("article:visible img").evaluate_all("(images) => images.every(img => img.complete && img.naturalWidth > 0)")
    # Preserve a reading position when visiting another lesson and reloading.
    p.evaluate("window.scrollTo(0, 300)")
    p.wait_for_function("JSON.parse(localStorage.getItem(bookmark)).positions.ground === 300")
    position = p.evaluate("JSON.parse(localStorage.getItem(bookmark)).positions.ground")
    p.goto(base+"#ground-2")
    p.locator('article[data-route="ground-2"]').wait_for(state="visible")
    p.reload()
    p.locator('article[data-route="ground-2"]').wait_for(state="visible")
    p.goto(base+"#ground")
    p.locator('article[data-route="ground"]').wait_for(state="visible")
    p.wait_for_function("(position) => Math.abs(scrollY-position)<5", arg=position)
    # A failed fragment must allow retry without awarding completion.
    p.reload()
    p.locator('article[data-route="ground"]').wait_for(state="visible")
    pattern = "**/pages/*/ground-2.html"
    p.route(pattern, lambda route: route.abort())
    p.goto(base+"#ground-2")
    p.get_by_role("button", name="Retry lesson").wait_for(state="visible")
    assert p.locator("#courseMenu").is_visible()
    p.unroute(pattern)
    p.get_by_role("button", name="Retry lesson").click()
    p.locator('article[data-route="ground-2"]').wait_for(state="visible")
    assert not p.locator("#loadError").count()
    p.set_viewport_size({"width":390,"height":850})
    p.click('#displayOptions summary')
    p.check('#readingEnabled')
    p.check('#contrast')
    products=p.locator('#ground .product')
    assert products.count()==2
    assert products.evaluate_all("(items)=>items.every(el=>getComputedStyle(el).backgroundImage.includes('forms.png'))")
    p.evaluate("() => { Storage.prototype.setItem=()=>{throw new Error('Storage unavailable')} }")
    p.check('#spaced')
    assert 'could not save' in p.inner_text('#displayStatus')
    assert p.evaluate("document.documentElement.hasAttribute('data-spaced')")
    p.click('#resetDisplay')
    assert 'could not save' in p.inner_text('#displayStatus')
    assert not p.evaluate("document.documentElement.hasAttribute('data-contrast')")
    assert not errors, errors
    browser.close()
    print("Course browser regression checks passed.")
