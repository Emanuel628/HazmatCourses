"""Employer dashboard interaction regression using only synthetic API data."""
import os
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

base = os.environ.get("COURSE_URL", "http://127.0.0.1:3000")
axe = open("node_modules/axe-core/axe.min.js", encoding="utf-8").read()
people = [
    {"id":"00000000-0000-4000-8000-000000000001","version":"1","first_name":"Ada","last_name":"Example","email":"a.very.long.employee.address@example.test","department":"Warehouse","location":"East Hanover, NJ"},
    {"id":"00000000-0000-4000-8000-000000000002","version":"1","first_name":"Ben","last_name":"Example","email":"ben@example.test","department":"Office","location":"Toronto, CA"},
]
def run(browser, width):
    page = browser.new_page(viewport={"width":width,"height":900})
    errors, requests, mutations = [], [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    def api(route):
        url = urlparse(route.request.url)
        name = url.path.removeprefix("/api/employer/")
        query = parse_qs(url.query)
        requests.append((name,query))
        if route.request.method == "POST":
            mutations.append((name, route.request.post_data_json))
            if name == "contacts/update": return route.fulfill(json={"updated":1})
            if name == "contacts/department": return route.fulfill(json={"updated":1})
        if name == "logout": return route.fulfill(json={"ok":True})
        if name == "session": return route.fulfill(json={"authenticated":True,"company":"Nine Diamonds Training"})
        if name == "contacts/departments": return route.fulfill(json={"departments":["Warehouse","Office"],"locations":["East Hanover, NJ","Toronto, CA"]})
        if name == "contacts":
            term=query.get("search",[""])[0].lower()
            rows=[r for r in people if term in (r["first_name"]+" "+r["last_name"]+" "+r["email"]).lower() and (not query.get("department") or r["department"]==query["department"][0])]
            return route.fulfill(json={"total":len(rows),"contacts":rows[:int(query.get("limit",["50"])[0])]})
        if name == "overview":
            zero={"requests":0,"granted":0,"unissued":0,"revoked":0}
            one={**zero,"requests":1,"unissued":1}
            return route.fulfill(json={"contacts":2,"totals":one,"courses":[{"course":"ground",**one},{"course":"air",**zero},{"course":"sea",**zero}],"recent":[{"employee":"Ada Example","course":"ground","access":"unissued","requestedAt":"2026-12-30T12:00:00Z"}],"training":{"started":0,"completed":0,"unknown":1},"renewals":{"asOf":"2026-12-30","past":0,"today":0,"future":0,"review":0,"next":[]},"external":{"total":0,"past":0,"today":0,"future":0,"review":0}})
        if name == "training-records": return route.fulfill(json={"total":0,"records":[]})
        if name == "profile": return route.fulfill(json={"company":"Nine Diamonds Training","email":"admin@example.test","version":"1"})
        if name == "contact-deletion-preview": return route.fulfill(json={"count":2})
        if name == "forklift-scopes": return route.fulfill(json={"records":[],"hasMore":False})
        return route.fulfill(status=503,json={"error":"FIXTURE_NOT_CONFIGURED"})
    page.route("**/api/employer/**",api)
    page.goto(base+"/app#employer-live-people")
    table=page.locator("#liveEmployerRows table")
    table.wait_for()
    assert page.locator("header #liveAccountMenu summary svg rect").count()==9
    assert page.locator("#siteLinks").is_hidden()
    assert page.locator("#liveEmployerLogout").is_hidden()
    summary=page.locator("#liveAccountMenu summary")
    summary.press("Enter")
    assert page.locator("#liveEmployerLogout").is_visible()
    assert page.locator(".live-nav a[data-live-view=people]").get_attribute("aria-current")=="page"
    assert page.locator(".live-menu-panel").evaluate("el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth}")
    page.keyboard.press("Escape")
    assert page.locator("#liveEmployerLogout").is_hidden()
    assert summary.evaluate("el=>el===document.activeElement")
    summary.click()
    page.locator(".live-nav a[data-live-view=people]").press("Enter")
    assert summary.evaluate("el=>el===document.activeElement")
    assert table.locator("tbody tr").count()==2
    assert page.locator("#liveEmployerPrevious").is_hidden() and page.locator("#liveEmployerNext").is_hidden()
    assert page.locator("#liveImportDetails").is_hidden()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    bulk=page.locator("#liveEmployeeBulkActions")
    assert bulk.is_hidden()
    top=table.evaluate("el=>el.getBoundingClientRect().top+scrollY")
    table.locator("tbody input").first.check()
    assert bulk.is_visible()
    assert table.evaluate("el=>el.getBoundingClientRect().top+scrollY")>=top
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
    assert page.locator("#liveEmployerSelection").inner_text()=="1 selected"
    page.locator("#liveEmployerClearSelection").click()
    assert bulk.is_hidden()
    assert not table.locator("tbody input").first.is_checked()
    assert abs(table.evaluate("el=>el.getBoundingClientRect().top+scrollY")-top)<=1
    trigger=table.get_by_role("button",name="Actions for Ada Example")
    trigger.click()
    menu=page.locator(".live-row-menu:popover-open")
    assert menu.count()==1
    assert menu.get_by_role("button").count()==3
    assert menu.evaluate("el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}")
    page.keyboard.press("ArrowDown")
    assert page.evaluate("document.activeElement.textContent")=="External records"
    page.keyboard.press("Escape")
    assert menu.count()==0 and trigger.evaluate("el=>el===document.activeElement")
    trigger.click()
    menu.get_by_role("button",name="Edit Ada Example").click()
    page.locator("#liveEmployerContact").wait_for()
    assert page.locator("#liveEmployerContact [name=first]").input_value()=="Ada"
    page.locator("#liveContactSave").click()
    page.get_by_text("Employee saved.",exact=True).wait_for()
    assert mutations[-1][0]=="contacts/update"
    page.locator("#liveEmployerStatus").wait_for(state="hidden",timeout=7000)
    page.locator("#liveEmployerSearch [name=search]").fill("Ben")
    page.wait_for_function("document.querySelectorAll('#liveEmployerRows tbody tr').length===1 && document.querySelector('#liveEmployerRows tbody').textContent.includes('Ben')")
    assert any(q.get("search")==["Ben"] for n,q in requests if n=="contacts")
    page.locator("#liveEmployerClearFilters").click()
    page.wait_for_function("document.querySelectorAll('#liveEmployerRows tbody tr').length===2")
    page.locator("#liveOpenImport").click()
    assert page.locator("#liveImportDetails").is_visible()
    page.locator("#liveOpenImport").click()
    assert page.locator("#liveImportDetails").is_hidden()
    page.add_script_tag(content=axe)
    assert not page.evaluate("async()=> (await axe.run('#live-panel-people')).violations.map(v=>v.id)")
    page.locator("#liveAccountMenu summary").click()
    page.locator(".live-nav a[data-live-view=overview]").click()
    page.wait_for_function("document.querySelector('#liveOverviewUnissued').textContent==='1'")
    assert page.locator("#liveOverviewAttention").evaluate("el=>el.classList.contains('live-needs-action')")
    assert page.locator("#live-panel-overview .live-overview-records p").first.evaluate("el=>parseFloat(getComputedStyle(el).fontSize)>=16")
    page.locator(".live-compliance-notes summary").click()
    assert page.get_by_text("Course completion does not establish employer certification",exact=False).is_visible()
    page.locator("#liveForkliftLoad").click()
    page.get_by_text("No forklift scopes recorded.",exact=True).wait_for()
    page.locator("#liveAccountMenu summary").click()
    page.locator(".live-nav a[data-live-view=certs]").click()
    page.get_by_role("heading",name="No matching training records").wait_for()
    page.locator("#liveRecordsRows").get_by_role("button",name="Clear filters").click()
    page.get_by_role("heading",name="No matching training records").wait_for()
    page.locator("#liveAccountMenu summary").click()
    page.locator(".live-nav a[data-live-view=settings]").click()
    page.locator("#liveCompanyProfile").wait_for()
    heading=page.locator("#liveEmployerCompany")
    assert heading.inner_text()=="Nine Diamonds Training"
    assert heading.evaluate("el=>getComputedStyle(el).whiteSpace==='nowrap' && el.scrollWidth<=el.clientWidth+1")
    password=page.locator("#liveCompanyProfile [name=password]")
    save=page.locator("#liveCompanySave")
    if width>576:
        assert abs(password.bounding_box()["y"]+password.bounding_box()["height"]-save.bounding_box()["y"]-save.bounding_box()["height"])<=1
    else:
        assert save.bounding_box()["y"]>=page.locator("#liveCompanyPasswordHint").bounding_box()["y"]+page.locator("#liveCompanyPasswordHint").bounding_box()["height"]

    page.locator("#liveDepartment").wait_for()
    page.locator("#liveDepartment select").select_option("Warehouse")
    assert page.locator("#liveDepartment [name=next]").evaluate("el=>el.required")
    page.once("dialog",lambda dialog: dialog.dismiss())
    page.locator("#liveRemoveDepartment").click()
    assert not any(n=="contacts/department" for n,_ in mutations)
    page.locator("#liveDataManagement summary").click()
    page.locator("#liveEmployerDeleteAll").wait_for()
    assert page.locator("#liveDeleteConfirm").is_disabled()
    page.locator("#liveEmployerDeleteAll [name=confirmation]").fill("DELETE")
    assert page.locator("#liveDeleteConfirm").is_disabled()
    page.locator("#liveEmployerDeleteAll [name=password]").fill("fixture-password")
    assert page.locator("#liveDeleteConfirm").is_enabled()
    assert not any(n=="contacts/delete-all" for n,_ in mutations)
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    summary.click()
    page.locator("#liveEmployerLogout").click()
    page.wait_for_function("!document.body.hasAttribute('data-employer-session') && location.hash==='#home'")
    assert page.locator("header #liveAccountMenu").count()==0
    if width<=992: page.locator("#siteMenu").click()
    page.locator("#siteLinks").wait_for(state="visible")
    # Credential pages: course link stays out of the header, and every toggle
    # uses the same SVG, supports keyboard activation and re-masks on reset.
    icons=[]
    for view,ids in [("employer-login",["employer-login-pw"]),("employer-register",["employer-new-pw","employer-confirm-pw"])]:
        page.goto(base+"/app#"+view)
        page.locator("#"+view).wait_for()
        if width<=992 and not page.locator("#siteLinks").is_visible(): page.locator("#siteMenu").click()
        assert page.locator("#siteLinks a").filter(has_text="Courses").first.is_hidden()
        for id in ids:
            field=page.locator("#"+id)
            toggle=page.locator('[data-password="'+id+'"]')
            assert toggle.inner_text()=="" and toggle.locator("svg").count()==1
            icons.append(toggle.locator("svg").evaluate("el=>el.outerHTML"))
            field.fill("fixture password")
            toggle.press("Enter")
            assert field.get_attribute("type")=="text" and toggle.get_attribute("aria-pressed")=="true"
            toggle.press("Space")
            assert field.get_attribute("type")=="password" and toggle.get_attribute("aria-pressed")=="false"
            toggle.click()
            field.evaluate("el=>el.form.reset()")
            assert field.get_attribute("type")=="password"
            assert toggle.get_attribute("aria-pressed")=="false"
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert len(set(icons))==1
    page.goto(base+"/app#home")
    if width<=992 and not page.locator("#siteLinks").is_visible(): page.locator("#siteMenu").click()
    assert page.locator("#siteLinks a").filter(has_text="Courses").first.is_visible()
    assert not errors,errors
    page.close()

with sync_playwright() as w:
    browser=w.chromium.launch()
    for width in (390,768,1440): run(browser,width)
    browser.close()
print("Employer dashboard refinement checks passed.")
