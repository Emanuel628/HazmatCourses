"""Exploratory, stateful Playwright user journeys against the real isolated API."""
import json, os, time
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("EMPLOYER_AUDIT_ONLY")=="yes"
base="https://127.0.0.1:3443/app"
out=Path("audit-results");out.mkdir(exist_ok=True)
screen=out/"screenshots";screen.mkdir(exist_ok=True)
report=[]
password="Audit-only-owner-password-2026!"

with sync_playwright() as w:
    browser=w.chromium.launch()
    for idx,width in enumerate((390,768,1440),1001):
        context=browser.new_context(viewport={"width":width,"height":850},ignore_https_errors=True,accept_downloads=True,reduced_motion="reduce")
        p=context.new_page();p.set_default_timeout(6500)
        row={"width":width,"steps":[],"pages":[],"pageErrors":[],"apiErrors":[]}
        report.append(row)
        p.on("pageerror",lambda err:row["pageErrors"].append(str(err)[:250]))
        def on_response(response):
            path=urlsplit(response.url).path
            if path.startswith("/api/employer/") and response.status>=400:
                row["apiErrors"].append({"path":path,"status":response.status})
        p.on("response",on_response)
        # Do not fetch third-party assets or contact a remote service.
        p.route("**/*",lambda route:route.continue_() if urlsplit(route.request.url).hostname=="127.0.0.1" or route.request.url.startswith(("blob:","data:")) else route.abort())
        def loc(id):return p.locator("#"+id)
        def go(view):
            p.goto(base+"#employer-live"+("-"+view if view!="overview" else ""))
            expect(loc("live-panel-"+view)).to_be_visible()
        def step(name,fn):
            start=time.monotonic()
            try:
                fn()
                result={"name":name,"pass":True,"ms":round((time.monotonic()-start)*1000)}
            except Exception as e:
                result={"name":name,"pass":False,"ms":round((time.monotonic()-start)*1000),"error":str(e)[:650]}
                try:p.screenshot(path=str(screen/f"{width}-FAILED-{name}.png"),full_page=True)
                except Exception:pass
            row["steps"].append(result);print("AUDIT_UI_STEP "+json.dumps({"width":width,**result}),flush=True)
        def measure(name,panel):
            p.evaluate("window.scrollTo(0,0)")
            data=p.evaluate("""root=>{
              const el=document.getElementById(root),vis=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
              const b=[...el.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea')].filter(vis);
              const r=el.getBoundingClientRect(),nav=document.querySelector('.live-nav');
              return {documentWidth:document.documentElement.scrollWidth,viewport:innerWidth,height:Math.round(r.height),
                controlCount:b.length,topNav:[...nav.querySelectorAll('a')].map(x=>x.innerText),
                smallControls:b.filter(x=>['BUTTON','A'].includes(x.tagName)&&x.getBoundingClientRect().height<40).map(x=>x.innerText.trim()).filter(Boolean).slice(0,15),
                horizontalRegions:[...el.querySelectorAll('*')].filter(x=>vis(x)&&x.clientWidth>0&&x.scrollWidth>x.clientWidth+4&&['auto','scroll'].includes(getComputedStyle(x).overflowX)).map(x=>({id:x.id||x.className,client:x.clientWidth,content:x.scrollWidth})).slice(0,10),
                visibleHeading:el.querySelector('h2')?.innerText||''};
            }""",panel)
            try:
                if not p.evaluate("typeof axe !== 'undefined'"):p.add_script_tag(path="node_modules/axe-core/axe.min.js")
                data["axe"]=p.evaluate("async root=>(await axe.run('#'+root)).violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)}))",panel)
            except Exception as e:data["axeError"]=str(e)[:200]
            data["page"]=name;row["pages"].append(data)
            print("AUDIT_UI_LAYOUT "+json.dumps({"width":width,**data}),flush=True)
            p.screenshot(path=str(screen/f"{width}-{name}.png"),full_page=True,animations="disabled")
        def login():
            p.goto(base+"#employer-login")
            loc("employer-login-id").fill(f"owner{idx}@example.invalid")
            loc("employer-login-pw").fill("incorrect-audit-password")
            p.locator("#employer-login button[type=submit]").click()
            expect(p.locator("#employer-login .form-status")).to_contain_text("incorrect")
            loc("employer-login-pw").fill(password)
            p.locator("#employer-login button[type=submit]").click()
            expect(loc("liveEmployerCompany")).to_have_text(f"Audit Company {idx}")
            expect(loc("liveOverviewTotal")).to_have_text("55")
            expect(loc("liveOverviewRequests")).to_have_text("3")
            measure("overview","live-panel-overview")
        step("login-overview",login)
        def directory():
            p.locator('.live-nav [data-live-view=people]').click()
            expect(loc("liveEmployerCount")).to_have_text("55 contacts")
            expect(p.locator("#liveEmployerRows tbody tr")).to_have_count(50)
            measure("directory","live-panel-people")
            loc("liveEmployerNext").click()
            expect(p.locator("#liveEmployerRows tbody tr")).to_have_count(5)
            loc("liveEmployerPrevious").click()
            expect(p.locator("#liveEmployerRows tbody tr")).to_have_count(50)
            p.locator("#liveEmployerSearch [name=department]").select_option("Safety")
            p.locator("#liveEmployerSearch button[type=submit],#liveEmployerSearch button:not([type])").first.click()
            expect(loc("liveEmployerCount")).to_have_text("27 contacts")
            loc("liveEmployerClearFilters").click()
            expect(loc("liveEmployerCount")).to_have_text("55 contacts")
        step("directory-search-paging",directory)
        def add_edit():
            go("people")
            loc("liveAddContact").click()
            form=loc("liveEmployerContact")
            form.locator("[name=first]").fill("New")
            form.locator("[name=last]").fill(f"Audit {idx}")
            form.locator("[name=email]").fill(f"new{idx}@example.invalid")
            form.locator("[name=department]").fill("Safety")
            form.locator("[name=location]").fill("North")
            measure("contact-form","live-panel-people")
            loc("liveContactSave").click()
            expect(loc("liveEmployerCount")).to_have_text("56 contacts")
            edit=p.get_by_role("button",name=f"Edit New Audit {idx}",exact=True)
            edit.click();form.locator("[name=location]").fill("South")
            loc("liveContactSave").click()
            expect(p.locator("#liveEmployerRows tbody tr").filter(has_text=f"Audit {idx}")).to_contain_text("South")
        step("add-edit-contact",add_edit)
        def import_one():
            go("people")
            loc("liveOpenImport").click()
            p.locator("#liveImportForm [name=paste]").fill(f"First name,Last name,Email,Department\nImport,Audit {idx},import{idx}@example.invalid,Safety")
            loc("liveImportRead").click()
            loc("liveImportMap").get_by_role("button",name="Preview mapped contacts").click()
            loc("liveImportPreview").get_by_role("checkbox",name="Include contact").check()
            loc("liveImportCheck").click()
            expect(loc("liveImportCommit")).to_be_enabled()
            measure("import-review","live-panel-people")
            loc("liveImportCommit").click()
            expect(loc("liveEmployerCount")).to_have_text("57 contacts")
        step("csv-import",import_one)
        def assign():
            go("assign")
            form=loc("liveEnrollment")
            form.locator("[name=first]").fill("New")
            form.locator("[name=last]").fill(f"Audit {idx}")
            form.locator("[name=email]").fill(f"new{idx}@example.invalid")
            form.locator("[name=department]").fill("Safety")
            form.locator("button[type=submit]").click()
            expect(loc("liveEnrollmentReview")).to_be_visible()
            expect(loc("liveEnrollmentMatch")).to_contain_text("reused")
            measure("assignment-review","live-panel-assign")
            loc("liveEnrollmentConfirm").click()
            expect(loc("liveEmployerStatus")).to_contain_text("Enrollment request prepared")
        step("assign-training",assign)
        def bulk():
            go("people")
            # A distinct contact, not already assigned in the single flow.
            p.get_by_role("checkbox",name=f"Select Worker 4 Tenant {idx}",exact=True).check()
            loc("liveEmployerAssignSelected").click()
            expect(loc("liveBulkEnrollment")).to_be_visible()
            loc("liveBulkReviewButton").click()
            expect(loc("liveBulkReview")).to_be_visible()
            loc("liveBulkConfirm").click()
            expect(loc("liveBulkResult")).to_be_visible()
            expect(loc("liveBulkResultText")).to_contain_text("1 enrollment")
        step("bulk-assignment",bulk)
        def matrix():
            go("training")
            expect(loc("liveTrainingStatus")).to_contain_text("entries")
            measure("training-matrix","live-panel-training")
            expect(loc("liveTrainingRows")).to_contain_text("Tenant")
            p.locator("#liveTrainingFilters [name=search]").fill(f"Audit {idx}")
            p.locator("#liveTrainingFilters button[type=submit]").click()
            expect(loc("liveTrainingRows")).to_contain_text(f"Audit {idx}")
            expect(loc("liveTrainingRows")).not_to_contain_text("Course completed")
        step("matrix-filters",matrix)
        def external():
            go("external");loc("liveExternalAdd").click()
            form=loc("liveExternalForm")
            expect(form.locator("[name=contact] option").nth(1)).to_be_attached()
            form.locator("[name=contact]").select_option(index=1)
            form.locator("[name=course]").select_option("ground")
            form.locator("[name=completedOn]").fill("2024-02-15")
            for key,value in {"title":"Audit external course","scope":"Fictional function scope","provider":"Audit provider","providerAddress":"Audit provider address","materials":"Audit materials","evidence":"Audit evidence reference"}.items():form.locator("[name="+key+"]").fill(value)
            form.locator("[name=reviewed]").check()
            measure("external-entry","live-panel-external")
            loc("liveExternalSave").click()
            expect(loc("liveExternalRows")).to_contain_text("Audit external course")
        step("record-external-training",external)
        def records():
            go("certs")
            expect(loc("liveRecordsRows")).to_contain_text("external evidence")
            measure("training-records","live-panel-certs")
            loc("liveRecordsRows").get_by_role("button",name="View record",exact=False).first.click()
            expect(loc("liveRecordDetailStatus")).to_have_text("Record retrieved.")
            expect(loc("liveRecordDetailFields")).to_contain_text("Audit evidence reference")
            measure("record-detail","live-panel-certs")
            with p.expect_download() as download:loc("liveRecordDownload").click()
            assert download.value.suggested_filename.endswith(".html")
            loc("liveRecordClose").click();loc("liveRecordsExport").click()
            expect(loc("liveRecordsExportDownload")).to_be_visible()
            with p.expect_download() as download:loc("liveRecordsExportDownload").click()
            assert download.value.suggested_filename.endswith(".csv")
        step("records-exports",records)
        def payments_notices():
            go("purchases")
            expect(loc("livePurchaseStatus")).to_contain_text("No stored orders")
            measure("purchases","live-panel-purchases")
            go("notices")
            expect(loc("liveNoticeWaiting")).to_have_text("0")
            measure("notices","live-panel-notices")
        step("purchases-renewal-history",payments_notices)
        def settings():
            go("settings");expect(loc("liveCompanyProfile")).to_be_visible()
            measure("settings","live-panel-settings")
            loc("liveCompanyProfile").locator("[name=company]").fill(f"Audit Company {idx} Updated")
            loc("liveCompanyProfile").locator("[name=password]").fill(password)
            loc("liveCompanySave").click()
            expect(loc("liveEmployerCompany")).to_have_text(f"Audit Company {idx} Updated")
            expect(loc("liveCompanyProfileStatus")).to_have_text("Company profile saved.")
            # Cancel a destructive confirmation, then verify the preview remains accurate.
            p.locator("#liveDataManagement summary").click()
            expect(loc("liveDeleteCount")).to_contain_text("57 reusable employee contacts")
            measure("data-management","live-panel-settings")
            loc("liveEmployerDeleteAll").locator("[name=confirmation]").fill("DELETE")
            loc("liveEmployerDeleteAll").locator("[name=password]").fill(password)
            p.once("dialog",lambda d:d.dismiss());loc("liveDeleteConfirm").click()
            expect(loc("liveDeleteCount")).to_contain_text("57 reusable employee contacts")
        step("settings-confirmations",settings)
        if width==1440:
            def directory_export():
                import csv, io
                go("people")
                with p.expect_download() as dl:loc("liveEmployerExport").click()
                data=list(csv.reader(io.StringIO(Path(dl.value.path()).read_text(encoding="utf-8-sig"))))
                assert len(data)==51, f"Expected 50 displayed contacts + header, got {len(data)-1}"
                assert "Location" in data[0], f"Directory CSV omits displayed Location field; exported headers={data[0]}"
            step("probe-directory-export-location",directory_export)
            def filter_dirty():
                go("people")
                expect(loc("liveEmployerCount")).to_have_text("57 contacts")
                p.locator("#liveEmployerSearch [name=department]").select_option("Safety")
                assert loc("liveEmployerExport").is_disabled() or "57 contacts" not in loc("liveEmployerCount").inner_text(), "Filter control says Safety but 57 unfiltered contacts and CSV export still available until Search"
            step("probe-unapplied-filter-export",filter_dirty)
            # Reset the unapplied filter for the next steps.
            loc("liveEmployerClearFilters").click()
            expect(loc("liveEmployerCount")).to_have_text("57 contacts")
            def save_then_failed_refresh():
                go("people")
                loc("liveAddContact").click()
                form=loc("liveEmployerContact")
                form.locator("[name=first]").fill("Refresh")
                form.locator("[name=last]").fill("Audit")
                form.locator("[name=email]").fill("refresh-probe@example.invalid")
                def fail_list(route):
                    if route.request.method=="GET":route.fulfill(status=503,content_type="application/json",body='{"error":"audit-injected temporary outage"}')
                    else:route.continue_()
                p.route("**/api/employer/contacts?**",fail_list)
                try:
                    with p.expect_response(lambda r:r.url.endswith("/api/employer/contacts") and r.request.method=="POST" and r.status==200):loc("liveContactSave").click()
                    expect(loc("liveEmployerStatus")).to_contain_text("No success has been confirmed")
                    captured=loc("liveEmployerStatus").inner_text()
                finally:p.unroute("**/api/employer/contacts?**",fail_list)
                loc("liveDirectoryRetry").click()
                expect(loc("liveEmployerRows")).to_contain_text("refresh-probe@example.invalid")
                p.once("dialog",lambda d:d.accept())
                p.get_by_role("button",name="Delete Refresh Audit",exact=True).click()
                expect(loc("liveEmployerCount")).to_have_text("57 contacts")
                raise AssertionError("POST returned HTTP 200 and contact existed after refresh, but UI said: "+captured)
            step("probe-save-receipt-on-refresh-failure",save_then_failed_refresh)
            def logout_while_busy():
                go("people")
                loc("liveAddContact").click()
                form=loc("liveEmployerContact")
                form.locator("[name=first]").fill("Busy")
                form.locator("[name=last]").fill("Audit")
                held=[]
                def hold(route):
                    if route.request.method=="POST":held.append(route)
                    else:route.continue_()
                p.route("**/api/employer/contacts",hold)
                try:
                    loc("liveContactSave").click()
                    for _ in range(20):
                        if held:break
                        p.wait_for_timeout(50)
                    assert held,"Harness did not intercept save"
                    loc("liveEmployerLogout").click()
                    p.wait_for_timeout(500)
                    stayed=loc("liveEmployerDirectory").is_visible()
                finally:
                    for route in held:route.continue_()
                    p.unroute("**/api/employer/contacts",hold)
                if stayed:
                    expect(loc("liveEmployerCount")).to_have_text("58 contacts")
                    p.once("dialog",lambda d:d.accept())
                    p.get_by_role("button",name="Delete Busy Audit",exact=True).click()
                    expect(loc("liveEmployerCount")).to_have_text("57 contacts")
                    raise AssertionError("Sign out silently ignored while a contact save was pending; dashboard remained visible and session active")
            step("probe-logout-while-saving",logout_while_busy)
        def delete_and_logout():
            go("people")
            p.once("dialog",lambda d:d.accept())
            p.get_by_role("button",name=f"Delete New Audit {idx}",exact=True).click()
            expect(loc("liveEmployerCount")).to_have_text("56 contacts")
            loc("liveEmployerLogout").click()
            expect(loc("liveEmployerDirectory")).to_be_hidden()
            go_url=base+"#employer-live"
            p.goto(go_url)
            expect(loc("employer-login-id")).to_be_visible()
        step("delete-logout-private-data",delete_and_logout)
        context.close()
    browser.close()
(out/"browser.json").write_text(json.dumps(report,indent=2))
failures=sum(not step["pass"] for row in report for step in row["steps"])
print("AUDIT_UI_SUMMARY "+json.dumps({"journeys":len(report),"steps":sum(len(r["steps"]) for r in report),"failedSteps":failures,"pageErrors":sum(len(r["pageErrors"]) for r in report),"apiErrors":sum(len(r["apiErrors"]) for r in report)}),flush=True)
if failures or any(r["pageErrors"] for r in report):raise SystemExit(1)
