"""Standalone live-student UI smoke with deterministic synthetic API responses.
Database authorization/grading is separately tested on disposable PostgreSQL.
"""
from pathlib import Path
from subprocess import check_output
from playwright.sync_api import sync_playwright

html=check_output(["node","--input-type=module","-e","import {studentAccountPage} from './src/student/account-page.mjs'; process.stdout.write(studentAccountPage)"],text=True)
assignment="00000000-0000-4000-8000-000000000001"
forklift_assignment="00000000-0000-4000-8000-000000000002"
cert={"reference":"fixture-reference","employeeName":"Synthetic Student","title":"Synthetic course","provider":"Synthetic provider","providerAddress":"Fixture address","materials":"Fixture materials","revision":"fixture","assessmentRevision":"fixture","evidence":"fixture","completedAt":"2026-01-01T00:00:00Z","correct":4,"total":5,"issuedAt":"2026-01-01T00:00:00Z","withdrawnAt":None}
questions=[{"id":i,"prompt":f"Fixture question {i+1}","choices":["A","B"]} for i in range(5)]
def assert_footer(page):
    footer=page.locator("footer.site-footer")
    assert footer.count()==1
    assert footer.locator("img,svg").count()==0
    assert footer.locator("a").evaluate_all("links=>links.map(a=>a.getAttribute('href'))")==[
        "/", "/student-account", "/courses", "/employers", "/contact", "/faq", "/accessibility", "/image-credits"]
    assert footer.evaluate("""el=>{
        const r=el.getBoundingClientRect(), main=el.querySelector('.footer-main').getBoundingClientRect();
        return r.left>=0 && r.right<=innerWidth && Math.abs(main.left-innerWidth*.04)<1 &&
            [...el.querySelectorAll('a')].every(a=>{const b=a.getBoundingClientRect();return b.width>0&&b.height>=44&&b.left>=r.left&&b.right<=r.right})
    }""")

with sync_playwright() as p:
    browser=p.chromium.launch()
    for viewport in [{"width":320,"height":700},{"width":390,"height":844},{"width":1440,"height":900}]:
        page=browser.new_page(viewport=viewport)
        errors=[]
        page.on("pageerror",lambda error: errors.append(str(error)))
        attempts=[]
        forklift_attempts=[]
        fk_questions=[{"id":i,"prompt":f"Forklift fixture question {i+1}","choices":["A","B","C","D"]} for i in range(40)]
        def route_handler(route):
            url=route.request.url
            if url.endswith("/media/inter.woff2"):
                route.fulfill(path="media/inter.woff2",content_type="font/woff2")
                return
            if "/api/student/" not in url:
                route.fulfill(status=200,content_type="text/html",body=html)
                return
            action=url.split("/")[-1]
            if action=="learning":
                route.fulfill(status=200,json={"assignments":[{"assignment":assignment,"course":"ground","company":"Fixture employer","active":True,"visited":2,"lastRoute":"ground-2","certificates":[]},{"assignment":forklift_assignment,"course":"forklift","company":"Fixture employer","active":True,"visited":0,"certificates":[]}]})
            elif action=="forklift-final-open":
                assert route.request.post_data_json=={"assignment":forklift_assignment,"retry":False}
                route.fulfill(status=200,json={"state":"ready","examId":"00000000-0000-4000-8000-000000000003","questions":fk_questions})
            elif action=="forklift-final-submit":
                data=route.request.post_data_json
                assert data=={"assignment":forklift_assignment,"examId":"00000000-0000-4000-8000-000000000003","answers":[0]*40}
                forklift_attempts.append(data)
                if len(forklift_attempts)==1:
                    route.fulfill(status=503,json={"error":"UNAVAILABLE"})
                else:
                    assert forklift_attempts[0]==data
                    review=[dict(q,selected=0,correct=0,explanation="Fixture explanation") for q in fk_questions]
                    route.fulfill(status=200,json={"state":"passed","examId":data["examId"],"correct":40,"total":40,"criticalMissed":[],"review":review})
            elif action=="forklift-assessment-history":
                assert route.request.post_data_json=={"assignment":forklift_assignment}
                route.fulfill(status=200,json={"active":True,"attempts":[{"id":"fixture","assessmentVersion":"forklift-module-1-v1","correct":10,"total":10,"passed":True,"criticalMissed":[],"submittedAt":"2026-01-01T00:00:00Z"}]})
            elif action=="final-state":
                assert route.request.post_data_json=={"assignment":assignment}
                route.fulfill(status=200,json={"state":"ready","attempts":0,"correct":0,"total":5,"questions":questions,"review":[],"certificates":[]})
            elif action=="final-submit":
                data=route.request.post_data_json
                assert set(data)=={"assignment","requestId","answers"}
                assert data["assignment"]==assignment
                attempts.append(data)
                if len(attempts)==1:
                    assert data["answers"]=={"0":0,"1":0,"2":0,"3":1,"4":1}
                    review=[dict(q,selected=data["answers"][str(q["id"])],correct=0,explanation="Fixture explanation") for q in questions]
                    route.fulfill(status=200,json={"state":"retry","attempts":1,"correct":3,"total":5,"questions":questions[3:],"review":review,"certificates":[]})
                else:
                    assert data["answers"]=={"3":0,"4":1}
                    assert data["requestId"]!=attempts[0]["requestId"]
                    route.fulfill(status=200,json={"state":"passed","attempts":2,"correct":4,"total":5,"questions":[],"review":[],"certificates":[cert]})
            else:
                route.fulfill(status=404,json={"error":"NOT_FOUND"})
        page.route("https://student.test/**",route_handler)
        page.goto("https://student.test/student-account")
        page.get_by_role("link",name="Resume course").wait_for()
        assert page.title()=="My learning | 9 Diamonds"
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.locator(".course-access[data-active=true]").count()==2
        assert page.locator(".course-actions .action").count()==2
        assert page.locator(".workspace-heading #logout").is_visible()
        assert_footer(page)
        page.add_script_tag(path="node_modules/axe-core/axe.min.js")
        assert not page.evaluate("async()=> (await axe.run()).violations.map(v=>v.id)")
        assert page.get_by_role("heading",name="DOT 49 CFR Hazmat Ground Shipper Training").is_visible()
        assert page.get_by_role("heading",name="Forklift Operator Safety Training — Online Theory").is_visible()
        assert page.get_by_role("link",name="Resume course").get_attribute("href")=="/courses/ground?assignment="+assignment+"#ground-2"
        assert page.get_by_role("link",name="Open forklift theory").get_attribute("href")=="/courses/forklift/learn?assignment="+forklift_assignment
        page.get_by_role("button",name="Assessment results").click()
        page.get_by_text("Module 1 — 10/10 · Passed",exact=False).wait_for()
        page.reload()
        page.get_by_role("button",name="Assessment results").click()
        page.get_by_text("Module 1 — 10/10 · Passed",exact=False).wait_for()
        page.get_by_role("button",name="Start / resume forklift final").click()
        page.get_by_role("button",name="Submit forklift final").wait_for()
        for i in range(40):
            page.locator(f'input[name=fk{i}][value="0"]').check()
        page.get_by_role("button",name="Submit forklift final").click()
        page.get_by_text("Could not confirm the saved result.",exact=False).wait_for()
        page.get_by_role("button",name="Submit forklift final").click()
        page.get_by_text("40 of 40 correct — Passed",exact=True).wait_for()
        assert len(forklift_attempts)==2
        page.get_by_role("button",name="Final assessment",exact=True).click()
        page.get_by_role("button",name="Submit final assessment").wait_for()
        for i in range(5):
            page.locator(f'input[name=q{i}][value="{0 if i<3 else 1}"]').check()
        page.get_by_role("button",name="Submit final assessment").click()
        page.get_by_role("button",name="Submit missed questions").wait_for()
        assert page.locator(".exam-options fieldset").count()==2
        page.locator('input[name=q3][value="0"]').check()
        page.locator('input[name=q4][value="1"]').check()
        page.get_by_role("button",name="Submit missed questions").click()
        page.get_by_role("button",name="View course completion certificate").click()
        page.get_by_role("heading",name="Course completion certificate").wait_for()
        assert page.get_by_text("Synthetic Student",exact=True).is_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.get_by_role("button",name="Back to My learning").click()
        assert page.get_by_role("heading",name="My learning").is_visible()
        assert not errors,errors
        page.close()
    # A separate guest/empty-workspace flow exercises visible recovery controls,
    # role-specific API requests, error feedback, and narrow-screen reflow.
    page=browser.new_page(viewport={"width":320,"height":700})
    signed_in=False
    registrations=[]
    def account_handler(route):
        global signed_in
        url=route.request.url
        if url.endswith("/media/inter.woff2"):
            route.fulfill(path="media/inter.woff2",content_type="font/woff2")
            return
        if "/api/student/" not in url:
            route.fulfill(status=200,content_type="text/html",body=html)
        elif url.endswith("/learning"):
            route.fulfill(status=200 if signed_in else 401,json={"assignments":[]} if signed_in else {"error":"UNAUTHORIZED"})
        elif url.endswith("/login"):
            signed_in=route.request.post_data_json["password"]=="fixture valid password"
            route.fulfill(status=200 if signed_in else 401,json={} if signed_in else {"error":"UNAUTHORIZED"})
        elif url.endswith("/register"):
            registrations.append(route.request.post_data_json)
            signed_in=True
            route.fulfill(status=201,json={"authenticated":True})
        elif url.endswith("/logout"):
            signed_in=False
            route.fulfill(status=200,json={})
        else:
            route.fulfill(status=404,json={"error":"NOT_FOUND"})
    page.route("https://student.test/**",account_handler)
    with page.expect_response(lambda r:r.url.endswith("/learning")):
        page.goto("https://student.test/student-account")
    assert page.locator("#guest").is_visible()
    assert not page.locator('[data-view=login]').is_visible()
    assert page.locator('[data-view=register]').is_visible()
    assert page.locator('[data-view=reset]').is_visible()
    assert page.locator('[data-view=verify]').count()==0
    assert page.locator('#headerCourses').is_hidden()
    assert page.locator("#togglePassword").inner_text()==""
    assert page.locator("#togglePassword svg").count()==1
    assert page.locator("#togglePassword").get_attribute("aria-label")=="Show password"

    for width in (320,390,1440):
        page.set_viewport_size({"width":width,"height":844})
        assert_footer(page)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert page.locator("#submit").evaluate("el=>el.getBoundingClientRect().height>=48")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.add_script_tag(path="node_modules/axe-core/axe.min.js")
    assert not page.evaluate("async()=> (await axe.run()).violations.map(v=>v.id)")
    with page.expect_response(lambda r:r.url.endswith("/learning")):
        page.goto("https://student.test/student-account?view=register")
    page.add_script_tag(path="node_modules/axe-core/axe.min.js")
    assert page.get_by_role("heading",name="Create student account").is_visible()
    assert page.locator("#confirmPassword").is_visible()
    assert page.locator("#toggleConfirmPassword svg").evaluate("el=>el.outerHTML")==page.locator("#togglePassword svg").evaluate("el=>el.outerHTML")

    assert not page.locator("#accountLinks").is_visible()
    assert page.locator("#accountLinks a:visible").count()==0
    assert not page.locator("#headerCourses").is_visible()
    assert page.locator("#confirmPassword").evaluate("el=>el.required")
    assert page.locator("[data-strength-label]").inner_text()=="Not entered"
    assert page.locator(".password-rules li").count()==5
    for viewport in [{"width":320,"height":700},{"width":390,"height":844},{"width":1440,"height":900}]:
        page.set_viewport_size(viewport)
        assert_footer(page)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not page.evaluate("async()=> (await axe.run()).violations.map(v=>v.id)")
    page.locator("#first").fill("Fixture")
    page.locator("#last").fill("Student")
    page.locator("#email").fill("student@example.test")
    page.locator("#password").fill("lowercaseonlypassword")
    page.locator("#confirmPassword").fill("lowercaseonlypassword")
    assert page.locator("[data-strength-label]").inner_text()=="Weak"
    page.locator("#submit").click()
    assert not page.locator("#password").evaluate("el=>el.validity.valid")
    assert not registrations
    page.locator("#password").fill("StrongFixture12!")
    assert page.locator("[data-strength-label]").inner_text()=="Strong"
    assert page.locator(".password-rules li[data-met=true]").count()==5
    assert page.locator("[data-password-match]").inner_text()=="Passwords do not match"
    page.locator("#submit").click()
    assert not page.locator("#confirmPassword").evaluate("el=>el.validity.valid")
    assert not registrations
    page.get_by_role("button",name="Show confirm password",exact=True).click()
    assert page.locator("#confirmPassword").get_attribute("type")=="text"
    assert page.locator("#password").get_attribute("type")=="password"
    page.get_by_role("button",name="Hide confirm password",exact=True).click()
    page.locator("#confirmPassword").fill("StrongFixture12!")
    assert page.locator("[data-password-match]").inner_text()=="Passwords match"
    with page.expect_response(lambda r:r.url.endswith("/register")):
        page.locator("#submit").click()
    page.get_by_role("heading",name="No training assignments yet").wait_for()
    assert page.url.endswith("/student-account")
    assert page.locator("#headerCourses").is_visible()
    assert registrations==[{"email":"student@example.test","password":"StrongFixture12!","first":"Fixture","last":"Student"}]
    assert page.locator("#password").input_value()==page.locator("#confirmPassword").input_value()==""
    assert page.locator("[data-strength-label]").inner_text()=="Not entered"
    page.get_by_role("button",name="Sign out").click()
    page.get_by_role("heading",name="Student sign in").wait_for()
    assert not page.locator("#confirmPassword").is_visible()
    assert page.locator("#confirmPassword").is_disabled()
    assert not page.locator("#password-hint").is_visible()
    page.set_viewport_size({"width":320,"height":700})
    page.locator("#password").fill("fixture incorrect password")
    page.get_by_role("button",name="Show password").click()
    assert page.locator("#password").get_attribute("type")=="text"
    page.get_by_role("button",name="Hide password").click()
    assert page.locator("#password").get_attribute("type")=="password"
    page.locator("#email").fill("student@example.test")
    page.locator("#submit").click()
    page.locator("#status[data-error]").wait_for()
    assert page.locator("#password").input_value()==""
    page.get_by_role("link",name="Forgot password?").click()
    assert not page.locator("#password").is_visible()
    assert not page.locator('[data-view=reset]').is_visible()
    assert page.url.endswith("?view=reset")
    page.get_by_role("link",name="Sign in").click()
    page.locator("#password").fill("fixture valid password")
    page.locator("#submit").click()
    page.get_by_role("heading",name="No training assignments yet").wait_for()
    assert page.get_by_role("link",name="Browse courses").get_attribute("href")=="/courses"
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.get_by_role("button",name="Sign out").click()
    page.get_by_role("heading",name="Student sign in").wait_for()
    assert page.locator("#guest #status").inner_text()=="Signed out."
    assert page.locator("#headerCourses").is_hidden()
    page.close()
    browser.close()
print("Student learning browser smoke passed (mobile and desktop, synthetic API).")
