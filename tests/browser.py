import json
import os
from playwright.sync_api import sync_playwright

base = os.environ.get("COURSE_URL", "http://127.0.0.1:3000")
with open("courses/ground/curriculum.json", encoding="utf-8") as f:
    routes = [route for group in json.load(f)["groups"] for route in group["pages"]]

import traceback

def check_course_routes(p):
    p.goto(base.rstrip('/')+'/courses/ground')
    p.wait_for_selector('#ground article[data-route="ground"]:visible')
    assert p.locator('#ground article').count()==1
    assert p.locator('#home, #student-dashboard, #cdl-exams').count()==0
    p.set_viewport_size({"width":390,"height":700})
    p.evaluate('window.scrollTo(0,400)')
    p.wait_for_timeout(400)
    p.reload()
    p.wait_for_selector('#ground article[data-route="ground"]:visible')
    p.wait_for_function('scrollY>300')
    p.evaluate("location.hash='ground-2'")
    p.wait_for_selector('#ground article[data-route="ground-2"]:visible')
    assert p.url.endswith('/#ground-2') and p.locator('#ground article').count()==1
    p.goto(base.rstrip('/')+'/cdl-exams')
    p.wait_for_selector('#cdl-exams input[type=radio]:visible')

def check_header(p):
    requests = []
    p.on('request', lambda req: requests.append(req.url))
    p.goto(base)
    assert not any('/pages/' in url for url in requests)
    assert p.locator('body[data-isolated-public]').count()==1
    assert p.locator('#student-dashboard, #ground, #cdl-exams').count()==0
    assert not p.locator('#ground article').count()
    assert p.locator('header .brand-full').is_visible()
    assert not p.locator('header .brand-compact').is_visible()
    assert p.locator('header .brand').get_attribute('aria-label')=='9 Diamonds home'
    assert p.locator('header .brand-full').evaluate('el=>el.complete && el.naturalWidth===340')
    employer = p.locator('header a[data-portal="employer"]')
    assert employer.inner_text().strip() == 'Employer Sign In'
    for width in (320, 390, 620, 768, 1024, 1350, 1360, 1920):
        p.set_viewport_size({"width":width,"height":850})
        for enlarged in (False, True):
            p.evaluate("""large=>{
                const root=document.documentElement
                if(large)root.dataset.size='largest'
                else delete root.dataset.size
                root.toggleAttribute('data-spaced',large)
                
            }""", enlarged)
            p.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
            if p.is_visible('#siteMenu') and not employer.is_visible():
                p.click('#siteMenu')
            employer.wait_for(state='visible')
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'), (width,enlarged)
            assert p.locator('header .brand-full').evaluate('el=>{const r=el.getBoundingClientRect();return r.width>0 && Math.abs(r.width/r.height-340/110)<.02 && r.right<=innerWidth}'), (width,enlarged)
            assert p.evaluate("""()=>{
                const rect = s => document.querySelector(s).getBoundingClientRect()
                const hero = rect('.public-hero .wrap')
                const link = document.querySelector('header .student-link')
                const right = link.getBoundingClientRect().right
                return Math.abs(rect('header .brand').left-hero.left)<1 &&
                    right<=hero.right+1 && link.scrollWidth<=link.clientWidth &&
                    (document.documentElement.hasAttribute('data-spaced') || matchMedia('(max-width:62rem)').matches ||
                     Math.abs(right-hero.right)<1 && Math.abs(rect('.hero-photo').right-innerWidth)<1)
            }"""), (width,enlarged)
            assert employer.evaluate("""a=>a.getBoundingClientRect().right<=innerWidth &&
                a.scrollWidth<=a.clientWidth && a.scrollHeight<=a.clientHeight"""), (width,enlarged)
    p.set_viewport_size({"width":1920,"height":850})
    assert p.locator("header .wrap").evaluate("el=>el.getBoundingClientRect().width>=innerWidth*.9")
    assert p.locator("footer .wrap").first.evaluate("el=>el.getBoundingClientRect().width>=innerWidth*.9")
    p.goto(base+"#ground")
    p.locator("#ground article").wait_for(state="visible")
    assert p.locator("header .brand-compact").is_visible()
    assert not p.locator("header .brand-full").is_visible()
    assert p.locator("#ground").evaluate("el=>el.getBoundingClientRect().width>=innerWidth*.9")
    p.goto(base)

def check_shared_footer(p):
    for width in (320,390,1440):
        p.set_viewport_size({"width":width,"height":850})
        reference=None
        for path in ('/', '/courses', '/employers', '/app#team', '/app#student-dashboard', '/courses/ground', '/courses/forklift'):
            p.goto(base.rstrip('/')+path)
            p.wait_for_selector('footer.site-footer')
            footer=p.locator('footer.site-footer')
            assert footer.count()==1 and footer.locator('img,svg').count()==0
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(path,width)
            signature=footer.evaluate("""el=>({
                links:[...el.querySelectorAll('a')].map(a=>a.textContent.trim()),
                background:getComputedStyle(el).backgroundColor,
                columns:getComputedStyle(el.querySelector('.footer-main')).gridTemplateColumns,
                left:el.querySelector('.footer-main').getBoundingClientRect().left,
                allVisible:[...el.querySelectorAll('a')].every(a=>{const r=a.getBoundingClientRect();return r.height>=44&&r.width>0&&r.left>=0&&r.right<=innerWidth})
            })""")
            assert signature['allVisible'],(path,width)
            if reference is None: reference=signature
            else: assert signature==reference,(path,width,signature,reference)

def check_home_layout(p):
    for path in ('/', '/app#home'):
        p.goto(base.rstrip('/') + path)
        p.locator('#home').wait_for(state='visible')
        assert p.locator('#home .cdl-home').count() == 1
        assert p.locator('#home .public-faq details[open]').count() == 0
        assert p.locator('#home .public-faq details').count() == 11
        assert 'saved in each learner' in p.inner_text('#home .team-band p')
        assert 'not automatically reported to employers' in p.locator('.public-faq details').filter(has_text='track their progress?').text_content()
        for width in (320, 390, 768, 1440):
            p.set_viewport_size({"width":width,"height":850})
            phone = width <= 704
            p.wait_for_function("""phone=>{
                const home=document.querySelector('#home');
                const courses=home.querySelector('#courses'),practice=home.querySelector('.cdl-home');
                return phone ? practice.nextElementSibling===courses : courses.nextElementSibling===practice;
            }""", arg=phone)
            assert p.evaluate("""phone=>{
                const rect=s=>document.querySelector(s).getBoundingClientRect();
                const hero=rect('.public-hero'), courses=rect('#courses'), practice=rect('.cdl-home');
                const first=phone?practice:courses, second=phone?courses:practice;
                return first.top-hero.bottom>=30 && second.top-first.bottom>=30 &&
                  rect('.cdl-home .action').top-rect('.cdl-home > div:first-child > p:last-of-type').bottom>=15 &&
                  rect('.team-band').top-second.bottom>=30 &&
                  document.documentElement.scrollWidth<=innerWidth;
            }""", phone), (path,width)
            if phone:
                p.focus('.cdl-home .action')
                p.keyboard.press('Tab')
                assert p.locator('.catalog-title a').evaluate('el=>el===document.activeElement')
            else:
                p.focus('.offer:last-child a')
                p.keyboard.press('Tab')
                assert p.locator('.cdl-home .action').evaluate('el=>el===document.activeElement')
        # A resize must not strand keyboard focus when the section moves.
        p.focus('.cdl-home .action')
        p.set_viewport_size({"width":390,"height":850})
        p.wait_for_function("document.querySelector('.cdl-home').nextElementSibling.id==='courses'")
        assert p.locator('.cdl-home .action').evaluate('el=>el===document.activeElement')
        p.set_viewport_size({"width":1440,"height":850})
        p.wait_for_function("document.querySelector('#courses').nextElementSibling.matches('.cdl-home')")
        first = p.locator('.public-faq details').first
        first.locator('summary').press('Enter')
        assert first.get_attribute('open') is not None
        assert first.locator('p').is_visible()
        assert first.locator('p').bounding_box()['width'] <= 750
        assert p.locator('.public-faq').bounding_box()['width'] <= 960
        first.locator('summary').press('Enter')
        assert first.get_attribute('open') is None

def check_navigation(p):
    employer=p.locator('header a[data-portal="employer"]')
    assert p.locator('#home img').evaluate_all("images=>images.length===6 && images.every(img=>img.src.startsWith(location.origin+'/media/') && img.complete && img.naturalWidth>0)")
    check_cards(p,'.offer a',['ground','air','sea','forklift'])
    for link,target in [('.catalog-title a','course-guide'),('#home a[href="/cdl-exams"]','cdl-exams')]:
        p.click(link)
        p.wait_for_selector('#'+target+':visible')
        p.go_back()
        p.wait_for_selector('#home:visible')
    p.click('.public-hero a[href="/app#account"]')
    p.wait_for_selector('#account:visible')
    p.go_back()
    p.wait_for_selector('#home:visible')
    p.reload()
    p.click('.public-hero a[href="/courses"]')
    p.wait_for_selector('#course-guide:visible')
    assert p.locator('.course-guide a').count() == 6
    for index, targets in [(1,['ground','air','sea']), (2,['cdl-prep','cdl-practice']), (3,['forklift']), (0,None)]:
        option=p.locator(f'[data-path="{index}"]')
        option.click()
        assert option.get_attribute('aria-pressed')=='true'
        links=p.locator('.course-guide a:visible')
        if targets:
            assert links.evaluate_all("(links)=>links.map(a=>a.hash.slice(1)||({'/courses':'course-guide','/courses/ground':'ground','/cdl-exams':'cdl-exams','/courses/air':'air','/courses/sea':'sea','/courses/cdl-prep':'cdl-prep','/courses/cdl-practice':'cdl-practice','/courses/forklift':'forklift'}[a.pathname]))")==targets
            assert p.locator('body[data-isolated-public]').count()==1
            assert all(p.locator('#'+target).count()==0 for target in targets)
        else:
            assert links.count()==6
        check_cards(p,'.course-guide a:visible',targets or list(expected))
    p.click('header a:is([href="#home"],[href="/"])')
    p.click('#home a[href="/employers"]')
    p.wait_for_selector('#employers:visible')
    assert p.locator('body[data-isolated-public]').count()==1
    assert p.locator('#home, #student-dashboard, #ground').count()==0
    p.locator('#employers a[href="/app#employer-register"]').first.click()
    p.wait_for_selector('#employer-register:visible')
    employer.click()
    assert p.locator('#employer-login [data-employer-resend]').count()==0
    p.click('#employer-login button[type=submit]')
    p.click('#edNav [data-view=assign]')
    p.wait_for_selector('#assignment:visible')
    p.click('#edNav [data-view=overview]')
    p.click('header a[href="/courses"]')
    p.wait_for_selector('header a[href="/courses"][aria-current=page]')
    assert not p.locator('header a:is([href="#home"],[href="/"])[aria-current]').count()
    employer.click()
    p.wait_for_selector('#team:visible')
    p.click('footer .footer-wordmark')
    p.wait_for_selector('#home:visible')

def check_employer_landing(p):
    for path in ('/employers', '/app#employers'):
        p.goto(base+path, wait_until='domcontentloaded')
        landing=p.locator('#employers')
        landing.wait_for(state='visible')
        assert landing.locator('h1').count()==1
        assert landing.locator('h1').inner_text()=='Manage employee training without monthly fees'
        assert 'No monthly subscription fees' in landing.locator('.business-hero').inner_text()
        assert landing.locator('.business-hero img').get_attribute('src').startswith('https://images.pexels.com/photos/36122947/')
        assert landing.locator('.business-features article').count()==6
        assert landing.locator('.business-cta').count()==2
        assert landing.locator('.business-cta').evaluate_all("els=>els.every(a=>a.hash==='#employer-register' && a.textContent==='Create a free employer account')")
        p.add_script_tag(path="node_modules/axe-core/axe.min.js")
        for width in (320,390,768,1280):
            p.set_viewport_size({"width":width,"height":850})
            menu=p.locator('#siteMenu')
            links=p.locator('#siteLinks')
            if width<=992:
                menu.wait_for(state='visible')
                links.wait_for(state='hidden')
                menu.click()
                links.wait_for(state='visible')
            else:
                menu.wait_for(state='hidden')
                links.wait_for(state='visible')
            student=p.locator('header .student-link')
            student.wait_for(state='visible')
            assert student.evaluate("el=>getComputedStyle(el).backgroundColor!==getComputedStyle(document.querySelector('#employers .business-cta')).backgroundColor && getComputedStyle(el).color!=='rgb(255, 255, 255)'")
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(path,width)
            assert landing.locator('.business-cta').evaluate_all("els=>els.every(el=>{let r=el.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth+1})"),(path,width)
            if p.locator('#siteMenu').is_visible() and p.locator('#siteLinks').is_visible():
                p.locator('#siteMenu').click()
            issues=p.evaluate("async()=> (await axe.run()).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
            assert not issues,(path,width,issues)
        landing.locator('.business-cta').last.click()
        p.wait_for_selector('#employer-register:visible')

def check_guest_exam(p):
    p.set_viewport_size(dict(width=320,height=800))
    p.goto(base+'#cdl-practice')
    p.click('#cdl-practice a[href="/cdl-exams"]')
    p.wait_for_selector('#cdlCounter:visible')
    assert p.locator('body[data-isolated-public]').count()==1
    assert p.locator('#ground, #student-dashboard, #home').count()==0
    questions=[]
    for number in range(1,6):
        assert p.inner_text('#cdlCounter') == f'Question {number} of 5'
        questions.append(p.inner_text('#cdlQuestion legend'))
        p.locator('#cdlQuestion input').first.check()
        if number==1:
            with p.expect_popup() as popup:
                p.click('#cdlFlag')
            report=popup.value
            report.wait_for_selector('textarea')
            assert report.inner_text('#reportedQuestion')==questions[-1]
            assert report.locator('textarea').get_attribute('required') is not None
            report.close()
            assert p.locator('#cdlQuestion input').first.is_checked()
        if number==2:
            p.click('#cdlPrev')
            assert p.inner_text('#cdlCounter')=='Question 1 of 5'
            assert p.locator('#cdlQuestion input').first.is_checked()
            p.click('#cdlNext')
            assert p.inner_text('#cdlCounter')=='Question 2 of 5'
            assert p.locator('#cdlQuestion input').first.is_checked()
        p.click('#cdlNext')
    assert len(set(questions))==5
    assert p.locator('#cdlReview section').count()==5
    assert p.locator('#cdlReview a[href^="https://www.ecfr.gov/"]').count()==5
    score=p.locator('#cdlReview section[data-correct=true]').count()
    assert p.inner_text('#cdlPercent')==f'{score*20}%'
    assert p.inner_text('#cdlResultTitle')==('Passed' if score>=4 else 'Not passed')
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    p.add_script_tag(path="node_modules/axe-core/axe.min.js")
    assert not p.evaluate("async()=> (await axe.run()).violations.map(v=>v.id)")
    p.click('#cdlRetry')
    assert p.inner_text('#cdlCounter')=='Question 1 of 5'
    assert not p.locator('#cdlQuestion input:checked').count()
    assert p.inner_text('#cdlQuestion legend') not in questions
    assert p.is_hidden('#cdlSetup')

def check_accessibility(p):
    p.goto(base+'/app#home')
    p.add_script_tag(path="node_modules/axe-core/axe.min.js")
    for width in (1360, 390, 320):
        p.set_viewport_size({"width":width,"height":850})
        for route in ("home","courses","course-guide","ground","air","sea","student-login","employer-login","student-register","employer-register","student-onboarding","student-checkout","cdl-practice","cdl-exams","employers","contact","student-dashboard","team","module-record","accessibility","image-credits"):
            p.evaluate("(route) => location.hash = route", route)
            p.locator("#"+route).wait_for(state="visible")
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width,route)
            issues=p.evaluate("async () => (await axe.run()).violations.map(v => [v.id,v.nodes.map(n=>n.target)])")
            assert not issues, (width,route,issues)
    p.evaluate("location.hash='student-onboarding'")
    p.locator('#student-onboarding').wait_for(state='visible')
    for course in ('ground','air','sea'):
        p.locator('[data-onboarding-course][value='+course+']').check()
    p.locator('#onboarding-next').click()
    p.locator('#student-checkout').wait_for(state='visible')
    assert p.locator('#onboarding-total').inner_text() == '$599.00'
    assert p.locator('#onboarding-discount').is_visible()
    p.locator('#onboarding-order button').first.focus()
    p.keyboard.press('Enter')
    assert p.locator('#onboarding-total').inner_text() == '$478.00'
    assert not p.locator('#onboarding-discount').is_visible()
    assert p.locator('#onboarding-order button').first.evaluate('(el)=>el===document.activeElement')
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

def check_rail(p):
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
    p.evaluate("Promise.all(document.querySelector('#ground article').getAnimations().map(a=>a.finished))")
    assert p.locator("#courseSidebar").evaluate("""el=>{
        const sidebar=el.getBoundingClientRect(), article=document.querySelector('#ground article').getBoundingClientRect()
        const rail=document.querySelector('.course-rail').getBoundingClientRect()
        const toolbar=document.querySelector('.course-toolbar').getBoundingClientRect()
        return Math.abs(rail.top-article.top)<=2 && sidebar.top>=toolbar.bottom &&
          rail.right<article.left && sidebar.right<article.left
    }""")
    for width in (390,320):
        p.set_viewport_size({"width":width,"height":850})
        assert p.locator("#courseSidebar").evaluate("el=>getComputedStyle(el).position==='static' && el.getBoundingClientRect().right<=innerWidth")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.keyboard.press('Escape')
        p.wait_for_function("document.querySelector('#courseSidebar').hidden && document.activeElement.id==='courseMenu'")
        p.click('#courseMenu')
        p.locator('#courseSidebar a').nth(1).click()
        p.wait_for_selector('#ground article[data-route="ground-2"]')
        assert p.is_hidden('#courseSidebar')
        p.click('#courseMenu')
    p.set_viewport_size({"width":1360,"height":850})
    assert p.locator("#courseSidebar a").count() == len(routes)
    p.click("#courseMenu")
    assert not p.locator("#courseSidebar").is_visible()
    assert p.locator('#ground article').evaluate("el=>el.getBoundingClientRect().left>document.querySelector('#courseMenu').getBoundingClientRect().right")

def check_assessments(p):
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
            assert form.locator('.knowledge-score').text_content().startswith('Score: 0 of ')
            assert not form.locator('.knowledge-score').get_attribute('data-outcome')
            p.evaluate('renderPreparation()')
            assert p.locator('#preparation li').count() == form.locator('fieldset').count()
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
            assert '(100%)' in form.locator('.knowledge-score').text_content()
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

def check_resume(p):
    p.goto(base+"#ground-54-6")
    panel = p.locator('article[data-route="ground-54-6"] details').first
    for expanded in (True, False):
        panel.locator("summary").click()
        p.wait_for_function("expected => JSON.parse(localStorage.getItem(bookmark))?.open.includes('details:ground-54-6:0') === expected", arg=expanded)
        p.reload()
        panel.wait_for(state="visible")
        assert panel.evaluate("node => node.open") == expanded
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
    p.click('footer a[href="/accessibility"]')
    p.wait_for_selector('#accessibility:visible')
    p.check('#readingEnabled')
    p.check('#contrast')
    p.goto(base+'#ground-2')
    p.wait_for_selector('article[data-route="ground-2"]')
    assert p.evaluate("document.documentElement.hasAttribute('data-contrast')")
    products=p.locator('#ground .photos.pair button')
    assert products.count()==2
    for button in products.all():
        button.click()
        assert button.get_attribute('aria-expanded')=='true'
        assert p.locator('#'+button.get_attribute('aria-controls')).is_visible()
    p.click('footer a[href="/accessibility"]')
    p.wait_for_selector('#accessibility:visible')
    p.evaluate("() => { Storage.prototype.setItem=()=>{throw new Error('Storage unavailable')} }")
    p.check('#spaced')
    assert 'could not save' in p.inner_text('#displayStatus')
    assert p.evaluate("document.documentElement.hasAttribute('data-spaced')")
    p.click('#resetDisplay')
    assert 'could not save' in p.inner_text('#displayStatus')
    assert not p.evaluate("document.documentElement.hasAttribute('data-contrast')")

expected={'ground':'DOT / 49 CFR training','air':'IATA/ICAO Dangerous Goods Air Shipper Training','sea':'IMDG Dangerous Goods Vessel Shipper Training',
          'cdl-prep':'CDL Hazmat Endorsement Exam Preparation','cdl-practice':'CDL Hazmat Endorsement Practice Exams','forklift':'Forklift Operator Safety Training — Online Theory'}

def check_cards(p,selector,targets):
    links=p.locator(selector)
    assert links.evaluate_all("(links)=>links.map(a=>a.hash.slice(1)||({'/courses':'course-guide','/courses/ground':'ground','/cdl-exams':'cdl-exams','/courses/air':'air','/courses/sea':'sea','/courses/cdl-prep':'cdl-prep','/courses/cdl-practice':'cdl-practice','/courses/forklift':'forklift'}[a.pathname]))")==targets
    for index,target in enumerate(targets):
        links.nth(index).click()
        if target=='ground':
            p.wait_for_selector('#ground article[data-route="ground"]:visible')
            assert p.locator('#ground article:visible h1').inner_text()=='What Are Hazardous Materials?'
            p.go_back()
            links.first.wait_for(state='visible')
            continue
        heading=p.locator('#'+target+' h1')
        heading.wait_for(state='visible')
        assert heading.inner_text()==expected[target]
        photo=p.locator('#'+target+' .course-detail img')
        photo.scroll_into_view_if_needed()
        assert photo.evaluate("async img=>{await img.decode();return img.src.startsWith(location.origin+'/media/') && img.naturalWidth>0}")
        p.go_back()
        links.first.wait_for(state='visible')

def check_forklift_layout(p):
    course = base.rstrip('/')+'/courses/forklift/learn'
    sidebar = p.locator('#courseSidebar')
    toggle = p.get_by_role('button', name='Toggle course navigation')
    p.set_viewport_size({'width':1360,'height':850})
    p.goto(course+'/1.1-01')
    assert sidebar.locator('.course-module').count() == 7
    assert sidebar.locator('.course-lesson').count() == 40
    assert sidebar.locator('a[aria-current="page"]').get_attribute('href').endswith('/1.1-01')
    assert sidebar.bounding_box()['x'] < p.locator('#forkliftCourse article').bounding_box()['x']
    assert p.locator('.lesson-objectives').get_by_role('heading', name='What you will learn').is_visible()
    p.get_by_role('link', name='Next Page').click()
    p.wait_for_url('**/1.1-02')
    p.go_back()
    assert sidebar.locator('a[aria-current="page"]').get_attribute('href').endswith('/1.1-01')

    p.set_viewport_size({'width':320,'height':850})
    sidebar.wait_for(state='hidden')
    toggle.press('Enter')
    sidebar.wait_for(state='visible')
    sidebar.locator('a[aria-current="page"]').press('Escape')
    sidebar.wait_for(state='hidden')
    assert toggle.evaluate('el=>el===document.activeElement')
    toggle.click()
    sidebar.get_by_text('Module 7', exact=True).click()
    sidebar.get_by_text('7.2 — Final Knowledge Assessment', exact=True).click()
    sidebar.locator('a[href$="/7.2-01"]').click()
    p.wait_for_url('**/7.2-01')
    assert p.locator('form[data-final-assessment] fieldset').count() == 40
    for width in (320,1360):
        p.set_viewport_size({'width':width,'height':850})
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    p.goto(course+'/2.1-02')
    p.set_viewport_size({'width':320,'height':850})
    assert p.locator('.scroll-table[tabindex="0"] table').count() > 0
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')


def check_forklift_assessment_persistence(p):
    course=base.rstrip('/')+'/courses/forklift/learn'
    assignment='00000000-0000-4000-8000-000000000002'
    requests=[]
    def submit(route):
        data=route.request.post_data_json
        requests.append(data)
        assert set(data)=={'assignment','requestId','version','answers'}
        assert data['assignment']==assignment
        assert data['version']=='forklift-module-1-v1'
        assert len(data['answers'])==10
        if len(requests)==1:
            route.fulfill(status=503,json={'error':'UNAVAILABLE'})
        else:
            assert data==requests[0], 'Retry must reuse the same request ID and answers'
            route.fulfill(status=200,json={'id':'fixture','assessmentVersion':'forklift-module-1-v1','correct':9,'total':10,'passed':False,'criticalMissed':['SC01'],'submittedAt':'2026-01-01T00:00:00Z'})
    p.route('**/api/student/forklift-assessment-submit',submit)
    p.set_viewport_size({'width':390,'height':844})
    assigned_url=course+'/1.4-02?assignment='+assignment
    assert p.request.get(assigned_url).status==401
    assert p.request.get(course+'/1.4-02?assignment=invalid').status==400
    preview=p.request.get(course+'/1.4-02')
    assert preview.ok
    p.route(assigned_url,lambda route: route.fulfill(status=200,content_type='text/html',body=preview.text()))
    p.goto(assigned_url)
    form=p.locator('form[data-module-assessment]')
    score=form.locator(':scope > [role=status]')
    assert form.locator('fieldset').count()==10
    assert p.locator('#courseSidebar a[aria-current="page"]').get_attribute('href').endswith('?assignment='+assignment)
    # Deliberately choose first radio for every question; the result must come
    # from the server response, not the browser's public practice answer key.
    for field in form.locator('fieldset').all():
        field.locator('input[type=radio]').first.check()
    button=form.locator('button[type=submit],button:not([type]),input[type=submit]').first
    button.click()
    p.wait_for_function("document.querySelector('form[data-module-assessment] > [role=status]').textContent.includes('Result could not be confirmed')")
    button.click()
    p.wait_for_function("document.querySelector('form[data-module-assessment] > [role=status]').textContent.includes('9 of 10 correct')")
    assert 'Not passed' in score.inner_text() and 'SC01' in score.inner_text()
    assert len(requests)==2
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    p.goto(course+'/7.2-01')
    form=p.locator('form[data-final-assessment]')
    for field in form.locator('fieldset').all():
        field.locator('input[type=radio]').first.check()
    form.locator('button[type=submit],button:not([type]),input[type=submit]').first.click()
    assert 'Practice only; not saved to a training record' in form.locator('[data-score]').inner_text()
    assert len(requests)==2

def check_employer_email_activation(p):
    token='a'*64
    password='fixture activation password'
    requests=[]
    def respond(route):
        requests.append(route.request.post_data_json)
        route.fulfill(status=200,content_type='application/json',body='{"verified":true,"authenticated":true}')
    p.route('**/api/employer/verify-email',respond)
    p.goto(base+'/verify-email#token='+token)
    p.wait_for_function("location.hash===''")
    assert not requests
    p.add_script_tag(path="node_modules/axe-core/axe.min.js")
    for width in (390,1280):
        p.set_viewport_size({"width":width,"height":844})
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not p.evaluate("async()=> (await axe.run()).violations.map(v=>v.id)")
    assert p.locator('input[type=password]').count()==0
    # The real dashboard has separate authenticated browser coverage. Inspect
    # this redirect without relying on the backend flags of the public test.
    def dashboard(route):
        route.fulfill(status=200,content_type='text/html',body='<h1>Employer dashboard</h1>')
    p.route(base+'/',dashboard)
    p.click('#verify')
    p.wait_for_url('**/#employer-live')
    assert requests==[{'token':token}]
    p.unroute(base+'/',dashboard)
    p.goto(base+'/verify-email')
    assert not p.locator('#verify').is_enabled()
    reset_requests=[]
    def reset_response(route):
        reset_requests.append(route.request.post_data_json)
        route.fulfill(status=200,content_type='application/json',body='{"reset":true}')
    p.route('**/api/employer/reset-password',reset_response)
    p.goto(base+'/reset-password#token='+token)
    p.wait_for_function("location.hash===''")
    assert not reset_requests
    p.add_script_tag(path="node_modules/axe-core/axe.min.js")
    for width in (390,1280):
        p.set_viewport_size({"width":width,"height":844})
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not p.evaluate("async()=> (await axe.run()).violations.map(v=>v.id)")
    p.fill('#activation-password',password)
    p.fill('#activation-confirm',password)
    p.click('#verify')
    p.wait_for_function("document.querySelector('#status').textContent.includes('Your password has been reset')")
    assert reset_requests==[{'token':token,'password':password}]
    assert p.locator('#activation-password').input_value()==''
    assert not p.locator('#verify').is_enabled()


def check_polish_regressions(p):
    p.set_viewport_size({"width":1360,"height":850})
    p.goto(base)
    assert p.locator('header .brand').get_attribute('href')=='/'
    assert p.locator('footer .footer-wordmark').get_attribute('href')=='/'
    p.locator('header .brand').click()
    assert p.locator('body[data-isolated-public]').count()==1
    for width in (320,390,1024,1360,1440,1920):
        p.set_viewport_size({"width":width,"height":850})
        p.goto(base+'/contact')
        assert p.evaluate("""()=>{
            const left=s=>document.querySelector(s).getBoundingClientRect().left;
            return Math.abs(left('header .brand')-left('#contact'))<1 &&
                   Math.abs(left('.footer-main')-left('#contact'))<1 &&
                   document.documentElement.scrollWidth<=innerWidth;
        }"""),width
    # All six course names used by the old local employer preview survive a reload.
    names=['49 CFR','IATA / ICAO','IMDG','CDL Hazmat crash course','CDL Hazmat practice exams','Forklift operator theory']
    p.evaluate("(names)=>localStorage.setItem('employer-demo-v1',JSON.stringify({orders:names.map((course,i)=>({name:'Legacy learner '+i,personId:'legacy-'+i,course}))}))",names)
    p.goto(base+'/app#team')
    p.locator('#team').wait_for(state='visible')
    p.select_option('#edMode','demo')
    p.locator('#edNav [data-view=orders]').click()
    assert p.locator('#edOrders tbody tr').count()==len(names)
    for i in range(len(names)):
        assert p.locator('#edOrders tbody tr').filter(has_text='Legacy learner '+str(i)).count()==1
    assert 'Forklift Operator Safety Training' in p.locator('#edOrders').inner_text()
    assert 'CDL Hazmat Endorsement Exam Preparation' in p.locator('#edOrders').inner_text()
    p.goto(base+'/app#student-dashboard')
    p.locator('#student-dashboard').wait_for(state='visible')
    p.emulate_media(reduced_motion='no-preference')
    p.evaluate("document.documentElement.setAttribute('data-reduced-motion','')")
    link=p.locator('#student-dashboard .discover-options a').first
    link.hover()
    assert link.evaluate("a=>getComputedStyle(a).transform")=='none'


def check_commercial_help(p):
    for path in ('/faq','/contact','/image-credits','/not-a-real-page'):
        response=p.goto(base+path)
        assert response.status==(404 if path=='/not-a-real-page' else 200)
        p.add_script_tag(path="node_modules/axe-core/axe.min.js")
        for width in (320,390,1440):
            p.set_viewport_size({"width":width,"height":800})
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (path,width)
            assert not p.evaluate("async()=> (await axe.run()).violations.map(v=>v.id)"), (path,width)
        if path=='/faq':
            assert p.locator('#faq details').count()==11
            first=p.locator('#faq summary').first
            first.focus()
            p.keyboard.press('Enter')
            assert p.locator('#faq details').first.get_attribute('open') is not None
        if path=='/not-a-real-page':
            assert p.get_by_role('heading',name='Page not found').is_visible()
            p.get_by_role('link',name='Browse courses').click()
            p.wait_for_url('**/courses')

def run():
    failed=[]
    with sync_playwright() as w:
        browser=w.chromium.launch(channel=os.environ.get('PLAYWRIGHT_CHANNEL'))
        for check in [check_header,check_shared_footer,check_home_layout,check_course_routes,check_forklift_layout,check_forklift_assessment_persistence,check_navigation,check_employer_landing,check_guest_exam,check_accessibility,check_rail,check_assessments,check_resume,check_keyboard,check_first_screen,check_partial_preview,check_icons,check_employer_email_activation,check_polish_regressions,check_commercial_help]:
            p=browser.new_page()
            p.add_init_script('window.__HAZMAT_EMPLOYER_PRACTICE__=true')
            errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.set_default_timeout(5500)
            try:
                if check!=check_header:p.goto(base,wait_until='domcontentloaded')
                check(p)
                assert not errors,errors
                print(check.__name__,'passed',flush=True)
            except Exception:
                failed.append(check.__name__)
                traceback.print_exc()
                print(errors)
            finally:p.close()
        browser.close()
    assert not failed,failed

def visible_focus(p):
    assert p.evaluate("""()=>{
        const el=document.activeElement,r=el.getBoundingClientRect()
        return r.width>3 && r.height>3 && r.top>=-1 && r.bottom<=innerHeight+1 &&
          el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    }"""),p.evaluate('document.activeElement.outerHTML.slice(0,120)')

def check_keyboard(p):
    p.set_viewport_size(dict(width=390,height=844))
    p.keyboard.press('Tab')
    p.keyboard.press('Enter')
    assert p.evaluate("document.activeElement.id==='app'")
    p.focus('#siteMenu')
    p.keyboard.press('Enter')
    p.keyboard.press('Escape')
    visible_focus(p)
    p.click('#siteMenu')
    p.click('header a[data-portal="employer"]')
    p.click('#employer-login button[type=submit]')
    p.wait_for_selector('#team:visible')
    assert p.is_hidden('#siteLinks')
    for view in ['people','overview','people']:
        tab=p.locator('#edNav [data-view="'+view+'"]')
        tab.press('Enter')
        assert tab.evaluate('el=>el===document.activeElement')
        visible_focus(p)
    p.click('#contactEditor summary')
    p.wait_for_function("document.activeElement.name==='student'")
    p.click('#edContact button')
    assert p.evaluate("document.activeElement.matches(':invalid')")
    p.locator('footer a[href="/accessibility"]').press('Enter')
    p.wait_for_selector('#accessibility:visible')
    p.locator('#readingEnabled').focus()
    visible_focus(p)
    p.goto(base+'#student-dashboard')
    p.click('#siteMenu')
    p.locator('header a[href="#student-courses"]').press('Enter')
    p.wait_for_url('**/#student-courses')
    assert p.locator('#student-dashboard').is_visible()
    p.wait_for_selector('#myAssignments:visible')
    p.wait_for_function("document.activeElement===document.querySelector('#student-dashboard h1')")
    visible_focus(p)
    p.reload(wait_until='domcontentloaded')
    assert p.evaluate("document.activeElement===document.body")
    p.goto(base+'#contact')
    p.wait_for_selector('#contact:visible')
    assert p.locator('#contact a[href^="mailto:"]').count() or 'support address' in p.inner_text('#contact')

def check_icons(p):
    for width in (320,390,1440):
        p.set_viewport_size(dict(width=width,height=844))
        p.goto(base+'#student-dashboard')
        p.wait_for_selector('.learning-primary')
        if p.is_visible('#siteMenu') and not p.is_visible('#siteLinks'):
            p.click('#siteMenu')
        icons=p.locator('header nav a:visible > svg, #student-dashboard :is(button,a):visible > svg')
        assert icons.count()>=3
        assert icons.evaluate_all("""icons=>icons.every(icon=>{
            const text=icon.nextSibling
            const range=document.createRange()
            range.selectNodeContents(text)
            const label=range.getBoundingClientRect(), image=icon.getBoundingClientRect()
            return label.left-image.right>=7 && Math.abs(label.top+label.height/2-image.top-image.height/2)<=2
        })"""),width

def check_partial_preview(p):
    p.goto(base+'/app#home')
    p.set_viewport_size(dict(width=390,height=844))
    next_route=p.evaluate("""()=>{
        const done=[...moduleExams[0].reading,moduleExams[0].route]
        done.forEach(route=>reviewed.add(route))
        writeRecord(progressKey,done)
        writeRecord(revisionKey(historyKey),[{id:'P-QA',score:8,total:8,date:new Date().toISOString()}])
        writeRecord(rosterKey,[{id:'',courses:['ground','air']}])
        writeRecord(bookmark,{hash:'#ground-2',scroll:0})
        return requiredPages.find(route=>!reviewed.has(route))
    }""")
    p.goto(base+'#student-dashboard')
    p.wait_for_selector('#readingProgress')
    primary=p.locator('.learning-primary')
    assert primary.get_attribute('href')=='#ground-2'
    assert primary.evaluate('el=>el.getBoundingClientRect().bottom<=innerHeight')
    assert p.locator('[data-next]').get_attribute('href')=='#'+next_route
    p.goto(base+'#team')
    p.wait_for_selector('#localSummary td')
    rows=p.inner_text('#localSummary')
    assert all(label in rows for label in ['In progress','Passed','Awaiting release']),rows
    assert p.locator('#edStats dd:first-of-type').all_text_contents()==['1','1','1','0','1']

def check_first_screen(p):
    p.set_viewport_size(dict(width=390,height=844))
    for route,selector in [('home','.public-hero .action'),('team','#team .ed>.ed-line button'),('team','#localSummary td strong'),('student-dashboard','.learning-primary')]:
        p.goto(base+'#'+route)
        p.wait_for_selector(selector)
        p.evaluate('document.fonts.ready')
        assert p.locator(selector).first.evaluate('el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom+scrollY<=innerHeight}'),route
    p.click('.learning-primary')
    p.wait_for_selector('#ground article')
    p.goto(base+'#student-dashboard')
    p.wait_for_selector('.learning-primary')
    assert p.locator('.learning-primary').evaluate('el=>el.getBoundingClientRect().bottom+scrollY<=innerHeight')

run()
