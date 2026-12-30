"""Capture reproducible visual references without changing application source."""
import os
import csv
import io
import zipfile
from urllib.parse import urlsplit, parse_qs
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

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
        p.route("**/api/employer/contacts/departments", lambda request: request.fulfill(json={"departments": ["Safety", "Warehouse"], "locations": ["Training site"]}))
        p.route("**/api/employer/contacts?*", lambda request: request.fulfill(json={"contacts": [{"id": "00000000-0000-4000-8000-000000000001", "version": "1", "first_name": "Alex", "last_name": "Sample", "email": "alex@example.invalid", "department": "Warehouse", "location": "Training site"}], "total": 1}))
        overview_fixture = {
            "contacts": 1, "totals": {"requests": 7, "granted": 3, "unissued": 3, "revoked": 1},
            "external": {"total": 3, "past": 1, "today": 0, "future": 1, "review": 1},
            "training": {"started": 1, "completed": 4, "unknown": 2},
            "renewals": {"asOf":"2026-12-26","past":1,"today":1,"future":1,"review":1,"next":[
                {"employee":"Jordan Fixture","course":"ground","state":"past","dueOn":"2026-12-24","daysRemaining":-2},
                {"employee":"Casey Sample-With-A-Long-Hyphenated-Name","course":"ground","state":"today","dueOn":"2026-12-26","daysRemaining":0},
                {"employee":"Alex Sample","course":"ground","state":"future","dueOn":"2029-12-25","daysRemaining":1095},
            ]},
            "courses": [
                {"course": "ground", "requests": 4, "granted": 2, "unissued": 2, "revoked": 0},
                {"course": "air", "requests": 2, "granted": 1, "unissued": 0, "revoked": 1},
                {"course": "sea", "requests": 1, "granted": 0, "unissued": 1, "revoked": 0},
            ],
            "recent": [
                {"employee": "Alex Sample", "course": "ground", "requestedAt": "2026-12-25T15:00:00Z", "access": "granted"},
                {"employee": "Morgan Example", "course": "air", "requestedAt": "2026-12-24T15:00:00Z", "access": "revoked"},
                {"employee": "Jordan Fixture", "course": "sea", "requestedAt": "2026-12-23T15:00:00Z", "access": "unissued"},
                {"employee": "Casey Sample-With-A-Long-Hyphenated-Name", "course": "ground", "requestedAt": "2026-12-22T15:00:00Z", "access": "unissued"},
                {"employee": "Taylor Sample", "course": "air", "requestedAt": "2026-12-21T15:00:00Z", "access": "granted"},
            ],
        }
        p.route("**/api/employer/overview", lambda request: request.fulfill(json=overview_fixture))
        route("employer-live", "#liveEmployerDirectory:visible")
        p.wait_for_selector("#liveEmployerRows table", state="attached")
        p.wait_for_function("document.querySelector('#liveOverviewRequests').textContent === '7'")
        assert p.locator("#liveOverviewTotal").inner_text() == "1"
        assert p.locator("#liveOverviewGranted").inner_text() == "3"
        assert p.locator("#liveOverviewUnissued").inner_text() == "3"
        assert p.locator("#liveOverviewRevoked").inner_text() == "1"
        assert p.locator("#liveExternalTotal").inner_text() == "3"
        assert p.locator("#liveExternalPast").inner_text() == "1"
        assert p.locator("#liveOverviewCompleted").inner_text() == "4"
        assert p.locator("#liveOverviewStarted").inner_text() == "1"
        assert p.locator("#liveOverviewUnknown").inner_text() == "2"
        for state in ("Past","Today","Future","Review"):
            assert p.locator("#liveOverviewRenewal"+state).inner_text() == "1"
        assert p.locator("#liveOverviewRenewalRows .live-renewal-status").all_text_contents() == ["Planning date passed","Planning date today","Future planning date"]
        assert p.locator("#liveOverviewRenewalRows time").first.get_attribute("datetime") == "2026-12-24"
        assert p.get_by_text("2 days past date",exact=True).is_visible()
        assert p.get_by_text("1,095 days remaining",exact=True).is_visible()
        assert p.locator("#liveOverviewCourses .live-course-row").count() == 3
        assert p.locator("#liveOverviewCourses progress").first.evaluate("(el)=>({value:el.value,max:el.max})") == {"value": 2, "max": 4}
        assert p.locator("#liveOverviewRecent .live-access-status").all_text_contents() == ["Access granted", "Access revoked", "Access not issued", "Access not issued", "Access granted"]
        assert not p.locator("#liveOverviewSetup").is_visible()
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        p.add_script_tag(path="node_modules/axe-core/axe.min.js")
        issues=p.evaluate("async()=> (await axe.run('#live-panel-overview')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues, (width, issues)
        capture("employer-overview")
        # Phase 8B: forklift evidence controls use employee/scope names and keep focus on status.
        forklift_scope={"id":"00000000-0000-4000-8000-000000009001","operatorName":"Fixture Operator","equipmentScope":"Counterbalanced","workplaceScope":"Warehouse"}
        p.route("**/api/employer/forklift-scopes?*",lambda request: request.fulfill(json={"records":[forklift_scope],"hasMore":False}))
        def forklift_history(route):
            params=parse_qs(urlsplit(route.request.url).query)
            assert params["id"]==[forklift_scope["id"]]
            start=int(params["offset"][0])
            route.fulfill(json={"records":[{"occurredOn":"2026-12-25","kind":"practical_evaluation"}],"hasMore":start==0})
        p.route("**/api/employer/forklift-history?*",forklift_history)
        p.locator("#liveForkliftLoad").press("Enter")
        history_button=p.get_by_role("button",name="View evidence history for Fixture Operator — Counterbalanced — Warehouse")
        history_button.press("Enter")
        expect(p.locator("#liveForkliftHistoryStatus")).to_have_text("Evidence history retrieved: 1 event on this page.")
        expect(p.locator("#liveForkliftHistoryStatus")).to_be_focused()
        p.locator("#liveForkliftHistory").get_by_role("button",name="Next").press("Enter")
        expect(p.locator("#liveForkliftHistory").get_by_role("button",name="Next")).to_be_disabled()
        expect(p.locator("#liveForkliftHistoryStatus")).to_be_focused()
        p.unroute("**/api/employer/forklift-scopes?*")
        p.route("**/api/employer/forklift-scopes?*",lambda request: request.fulfill(json={"records":[],"hasMore":False}))
        p.locator("#liveForkliftLoad").press("Enter")
        expect(p.locator("#liveForkliftStatus")).to_have_text("No forklift scopes recorded.")
        p.unroute("**/api/employer/forklift-history?*")
        p.unroute("**/api/employer/forklift-scopes?*")
        # Phase 8C: a late response after leaving Overview must not recreate private rows.
        delayed_forklift=[]
        p.route("**/api/employer/forklift-scopes?*",lambda route:delayed_forklift.append(route))
        p.locator("#liveForkliftLoad").press("Enter")
        for _ in range(200):
            if delayed_forklift: break
            p.wait_for_timeout(25)
        assert len(delayed_forklift)==1
        p.locator("#liveAccountMenu summary").click()
        p.locator(".live-nav [data-live-view=people]").click()
        expect(p.locator("#live-panel-people")).to_be_visible()
        delayed_forklift[0].fulfill(json={"records":[forklift_scope],"hasMore":False})
        p.locator("#liveAccountMenu summary").click()
        p.locator(".live-nav [data-live-view=overview]").click()
        expect(p.locator("#liveOverviewRequests")).to_have_text("7")
        expect(p.locator("#liveForkliftRows article")).to_have_count(0)
        expect(p.locator("#liveForkliftStatus")).to_have_text("")
        p.unroute("**/api/employer/forklift-scopes?*")
        # The overview never presents unavailable data as zero or retains old numbers after a failed refresh.
        p.unroute("**/api/employer/overview")
        p.route("**/api/employer/overview", lambda request: request.fulfill(status=503, json={"error":"SERVICE_UNAVAILABLE"}))
        p.locator("#liveOverviewRefresh").press("Enter")
        p.get_by_text("Could not load the overview. Refresh to retry.", exact=True).wait_for(state="visible")
        assert p.locator("#liveOverviewRequests").inner_text() == "—"
        assert p.locator("#liveExternalTotal").inner_text() == "—"
        assert p.locator("#liveOverviewCompleted").inner_text() == "—"
        assert p.locator("#liveOverviewStarted").inner_text() == "—"
        assert p.locator("#liveOverviewUnknown").inner_text() == "—"
        for state in ("Past","Today","Future","Review"):
            assert p.locator("#liveOverviewRenewal"+state).inner_text() == "—"
        assert p.locator("#liveOverviewRenewalRows .live-renewal-row").count() == 0
        assert p.locator("#liveOverviewRecent .live-recent-row").count() == 0
        p.unroute("**/api/employer/overview")
        p.route("**/api/employer/overview", lambda request: request.fulfill(json=overview_fixture))
        p.locator("#liveOverviewRefresh").click()
        p.wait_for_function("document.querySelector('#liveOverviewRequests').textContent === '7'")
        # Training matrix fixtures distinguish identical names with different
        # email addresses, and retain a request-only identity and a blank email.
        matrix_fixture = [
            {"first":"Alex","last":"Sample","email":"alex@example.invalid","department":"Warehouse","location":"Training site","inDirectory":True,"contactId":"00000000-0000-4000-8000-000000000001","courses":{"ground":{"access":"granted","requestedAt":"2026-12-25T15:00:00Z","progress":{"startedAt":"2026-12-25T16:00:00Z","completedAt":"2026-12-25T18:00:00Z","revision":"fixture-2026","correct":9,"total":10},"renewal":{"asOf":"2026-12-26","state":"future","dueOn":"2029-12-25","daysRemaining":1095}},"air":{"access":"unissued","requestedAt":"2026-12-24T15:00:00Z","progress":None,"renewal":None}},"otherRequests":0},
            {"first":"Alex","last":"Sample","email":"different@example.invalid","department":None,"location":None,"inDirectory":False,"contactId":None,"courses":{"air":{"access":"revoked","requestedAt":"2026-12-23T15:00:00Z","progress":{"startedAt":"2026-12-23T16:00:00Z","completedAt":"2026-12-23T18:00:00Z","revision":"fixture-2026","correct":9,"total":10},"renewal":{"asOf":"2026-12-26","state":"review","dueOn":None,"daysRemaining":None}},"sea":{"access":"revoked","requestedAt":"2026-12-23T15:00:00Z","progress":{"startedAt":"2026-12-23T16:00:00Z","completedAt":None,"revision":"fixture-2026","correct":None,"total":None},"renewal":None}},"otherRequests":0},
            {"first":"Morgan","last":"Example-With-A-Long-Hyphenated-Name","email":None,"department":"Safety","location":None,"inDirectory":True,"contactId":"00000000-0000-4000-8000-000000000002","courses":{},"otherRequests":0},
        ]
        matrix_calls = []
        def matrix_response(route):
            params = {key: values[0] for key, values in parse_qs(urlsplit(route.request.url).query).items()}
            matrix_calls.append(params)
            search = params.get("search","").lower()
            rows = matrix_fixture
            if search == "page":
                rows = [{**matrix_fixture[2], "first": "Page " + str(i+1), "last": "Fixture"} for i in range(27)]
            course, access, learning = params.get("course",""), params.get("access",""), params.get("learning","")
            renewal, through = params.get("renewal",""), params.get("through","")
            def matches(row):
                if search not in (row["first"]+" "+row["last"]+" "+(row["email"] or "")).lower(): return False
                if any(params.get(key) and row[key] != params[key] for key in ("department","location")): return False
                courses = [entry for key, entry in row["courses"].items() if not course or key == course]
                if access == "no_request": return not learning and not renewal and not through and not courses
                def progress_state(entry):
                    progress = entry.get("progress")
                    return "completed" if progress and progress["completedAt"] else "started" if progress else "unknown"
                if course or access or learning or renewal or through:
                    return any((not access or entry["access"] == access) and (not learning or progress_state(entry) == learning)
                               and (not renewal or (entry.get("renewal") and entry["renewal"]["state"] == renewal))
                               and (not through or (entry.get("renewal") and entry["renewal"]["dueOn"] and entry["renewal"]["dueOn"] <= through))
                               for entry in courses)
                return True
            rows = [row for row in rows if matches(row)]
            offset, limit = int(params.get("offset",0)), int(params.get("limit",25))
            route.fulfill(json={"total":len(rows),"employees":rows[offset:offset+limit]})
        p.route("**/api/employer/training-matrix?*", matrix_response)
        assert p.get_by_role("link",name="View training matrix").get_attribute("href") == "#employer-live-training"
        p.get_by_role("link",name="Review renewal dates").press("Enter")
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–2 of 2 entries'")
        assert matrix_calls[-1]["learning"] == "completed"
        assert p.locator("#liveTrainingFilters [name=learning]").input_value() == "completed"
        assert p.locator("#live-heading-training").evaluate("(el)=>document.activeElement===el")
        p.locator("#liveTrainingClear").click()
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–3 of 3 entries'")
        assert p.locator("#liveTrainingRows .live-matrix-row").count() == 3
        assert p.locator("#liveTrainingRows .live-matrix-source").all_text_contents() == ["Request-only identity"]
        assert p.locator("#liveTrainingRows .live-matrix-row").first.locator(".live-access-status").all_text_contents() == ["Access granted","Access not issued","No request"]
        assert p.locator("#liveTrainingRows .live-matrix-row").first.locator(".live-progress-status").all_text_contents() == ["Course completed","No verified progress"]
        assert p.locator("#liveTrainingRows .live-matrix-row").nth(1).locator(".live-progress-status").all_text_contents() == ["Course completed","Started · no completion recorded"]
        assert p.locator("#liveTrainingRows .live-matrix-row").first.locator(".live-renewal-status").all_text_contents() == ["Future planning date"]
        assert p.locator("#liveTrainingRows .live-matrix-row").nth(1).locator(".live-renewal-status").all_text_contents() == ["Employer review needed"]
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        issues=p.evaluate("async()=> (await axe.run('#live-panel-training')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues, (width, issues)
        capture("employer-training-matrix")
        activity=p.get_by_role("button",name="View activity for Alex Sample (alex@example.invalid)",exact=True)
        activity.press("Enter")
        expanded=p.locator(".live-matrix-detail:visible")
        assert expanded.count() == 1
        assert expanded.locator("time").count() == 5
        assert expanded.locator(".live-renewal-date time").get_attribute("datetime") == "2029-12-25"
        assert expanded.get_by_role("link",name="View DOT / 49 CFR course").get_attribute("href") == "/courses/ground"
        assert expanded.get_by_text("Final assessment: 9 / 10 (90%)",exact=True).is_visible()
        assert expanded.get_by_text("Curriculum revision: fixture-2026",exact=True).is_visible()
        assert expanded.locator(".live-access-status").all_text_contents() == ["Access granted","Access not issued"]
        assert p.get_by_role("button",name="Hide activity for Alex Sample (alex@example.invalid)",exact=True).get_attribute("aria-expanded") == "true"
        issues=p.evaluate("async()=> (await axe.run('#live-panel-training')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues, (width, issues)
        capture("employer-training-activity")
        p.get_by_role("button",name="Hide activity for Alex Sample (alex@example.invalid)",exact=True).press("Enter")
        assert expanded.count() == 0
        filters=p.locator("#liveTrainingFilters")
        filters.locator("[name=search]").fill("Alex")
        filters.locator("[name=department]").select_option("Warehouse")
        filters.locator("[name=location]").select_option("Training site")
        filters.locator("[name=course]").select_option("ground")
        filters.locator("[name=access]").select_option("granted")
        filters.locator("[name=learning]").select_option("completed")
        filters.get_by_role("button",name="Apply filters").click()
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–1 of 1 entries'")
        assert matrix_calls[-1]["department"] == "Warehouse" and matrix_calls[-1]["access"] == "granted"
        assert matrix_calls[-1]["learning"] == "completed"
        assert p.locator("#liveTrainingRows .live-matrix-row").count() == 1
        p.locator("#liveTrainingClear").click()
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–3 of 3 entries'")
        filters.locator("[name=learning]").select_option("started")
        filters.get_by_role("button",name="Apply filters").click()
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–1 of 1 entries'")
        assert p.locator("#liveTrainingRows .live-matrix-source").all_text_contents() == ["Request-only identity"]
        p.locator("#liveTrainingClear").click()
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–3 of 3 entries'")
        filters.locator("[name=renewal]").select_option("future")
        filters.locator("[name=through]").fill("2029-12-25")
        filters.get_by_role("button",name="Apply filters").click()
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–1 of 1 entries'")
        assert matrix_calls[-1]["renewal"] == "future" and matrix_calls[-1]["through"] == "2029-12-25"
        filters.locator("[name=through]").fill("2029-12-24")
        filters.get_by_role("button",name="Apply filters").click()
        p.get_by_text("No matching employee contacts or enrollment requests. Try changing the filters.",exact=True).wait_for(state="visible")
        p.locator("#liveTrainingClear").click()
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–3 of 3 entries'")
        filters.locator("[name=renewal]").select_option("review")
        filters.get_by_role("button",name="Apply filters").click()
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–1 of 1 entries'")
        assert p.locator("#liveTrainingRows .live-matrix-row").count() == 1
        assert p.locator("#liveTrainingRows .live-matrix-row .live-renewal-status").all_text_contents() == ["Employer review needed"]
        p.locator("#liveTrainingClear").click()
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–3 of 3 entries'")
        filters.locator("[name=search]").fill("Page")
        filters.get_by_role("button",name="Apply filters").click()
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–25 of 27 entries'")
        p.locator("#liveTrainingNext").click()
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '26–27 of 27 entries'")
        assert matrix_calls[-1]["offset"] == "25"
        assert p.locator("#liveTrainingNext").is_disabled()
        expect(p.locator("#liveTrainingStatus")).to_be_focused()
        p.locator("#liveTrainingClear").click()
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–3 of 3 entries'")
        filters.locator("[name=search]").fill("No matching employee")
        filters.get_by_role("button",name="Apply filters").click()
        p.get_by_text("No matching employee contacts or enrollment requests. Try changing the filters.",exact=True).wait_for(state="visible")
        assert p.locator("#liveTrainingClear").is_visible()
        p.locator("#liveTrainingClear").click()
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–3 of 3 entries'")
        p.unroute("**/api/employer/training-matrix?*")
        p.route("**/api/employer/training-matrix?*",lambda request: request.fulfill(status=503,json={"error":"SERVICE_UNAVAILABLE"}))
        filters.get_by_role("button",name="Apply filters").click()
        p.get_by_text("Could not load the training matrix. Apply filters to retry.",exact=True).wait_for(state="visible")
        assert p.locator("#liveTrainingRows .live-matrix-row").count() == 0
        p.unroute("**/api/employer/training-matrix?*")
        p.route("**/api/employer/training-matrix?*",matrix_response)
        filters.get_by_role("button",name="Apply filters").click()
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–3 of 3 entries'")
        # External records: selected-contact history, distinct source, month-only
        # air evidence, error/empty states, idempotent retry and withdrawal.
        external_id="00000000-0000-4000-8000-000000000101"
        employee_id="00000000-0000-4000-8000-000000000001"
        external_records=[{"id":external_id,"contactId":employee_id,"contactVersion":"1","first":"Alex","last":"Sample","email":"alex@example.invalid",
            "course":"ground","title":"External DOT training","scope":"Documented training and assessment","provider":"Fixture trainer","providerAddress":"Fixture business address",
            "materials":"Edition reference","evidence":"Training file reference","completedOn":"2024-02-29","reviewOn":"2026-12-24","reviewBasis":"Employer planning policy",
            "state":"past","inDirectory":True,"asOf":"2026-12-26","recordedAt":"2026-12-26T12:00:00Z","withdrawnAt":None}]
        external_posts=[]
        def external_response(route):
            params={key:values[0] for key,values in parse_qs(urlsplit(route.request.url).query).items()}
            rows=[r for r in external_records if (not params.get("contact") or r["contactId"]==params["contact"])
                  and (not params.get("course") or r["course"]==params["course"])
                  and (r["state"]==params["state"] if params.get("state") else r["state"]!="withdrawn")
                  and (not params.get("search") or params["search"].lower() in (r["first"]+" "+r["last"]+" "+r["title"]).lower())]
            route.fulfill(json={"total":len(rows),"records":rows})
        def external_save(route):
            data=route.request.post_data_json
            external_posts.append(data)
            if len(external_posts)==1:
                # Simulate a lost response after the server committed.
                external_records.append({**external_records[0],**{k:v for k,v in data.items() if k!="reviewed"},
                    "reviewOn":None,"reviewBasis":None,"state":"review"})
                route.fulfill(status=503,json={"error":"SERVICE_UNAVAILABLE"})
            else:
                route.fulfill(json={"id":data["id"]})
        def external_withdraw(route):
            data=route.request.post_data_json
            assert data == {"id":external_id,"confirm":True}
            external_records[0].update({"state":"withdrawn","withdrawnAt":"2026-12-26T12:30:00Z"})
            route.fulfill(json={"id":external_id,"withdrawn":True})
        p.route("**/api/employer/external-records?*",external_response)
        p.route("**/api/employer/external-records",external_save)
        p.route("**/api/employer/external-records/withdraw",external_withdraw)
        # The training matrix has a direct external-records action, unlike the employee directory.
        p.locator("#liveTrainingRows").get_by_role("button",name="External records for Alex Sample (alex@example.invalid)",exact=True).press("Enter")
        p.wait_for_selector("#live-panel-external:visible")
        p.wait_for_function("document.querySelector('#liveExternalStatus').textContent === '1–1 of 1 records'")
        assert p.locator("#liveExternalEmployeeFilter").inner_text().startswith("Employee history: Alex Sample")
        assert p.locator("#liveExternalRows").get_by_text("External · employer reviewed",exact=True).is_visible()
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        issues=p.evaluate("async()=> (await axe.run('#live-panel-external')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        capture("employer-external-records")
        p.locator("#liveExternalRows summary").click()
        assert p.locator("#liveExternalRows").get_by_text("Training file reference",exact=True).is_visible()
        p.locator("#liveExternalAdd").click()
        p.wait_for_function("document.querySelector('#liveExternalForm [name=contact]').options.length === 2")
        ef=p.locator("#liveExternalForm")
        ef.locator("[name=contact]").select_option(employee_id)
        ef.locator("[name=course]").select_option("air")
        ef.locator("[name=monthOnly]").check()
        ef.locator("[name=completedMonth]").fill("2024-02")
        for key,value in {"title":"External air training","scope":"Documented function assessment","provider":"Fixture provider","providerAddress":"Fixture provider address",
                          "materials":"Material reference","evidence":"External evidence reference"}.items():
            ef.locator("[name="+key+"]").fill(value)
        ef.locator("[name=reviewed]").check()
        issues=p.evaluate("async()=> (await axe.run('#live-panel-external')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        capture("employer-external-entry")
        p.locator("#liveExternalSave").click()
        p.get_by_text("Save not confirmed. Retry the same submission or cancel and review the records.",exact=True).wait_for(state="visible")
        p.locator("#liveExternalSave").click()
        p.wait_for_function("document.querySelector('#liveExternalStatus').textContent.startsWith('External record saved.')")
        assert len(external_posts)==2 and external_posts[0]==external_posts[1]
        assert external_posts[0]["completedOn"]=="2024-02" and external_posts[0]["reviewed"] is True
        assert p.locator("#liveExternalRows time[datetime='2024-02']").is_visible()
        dot_record=p.locator("#liveExternalRows .live-external-record").filter(has_text="External DOT training")
        dot_record.locator("summary").click()
        p.once("dialog",lambda dialog: dialog.accept())
        dot_record.get_by_role("button",name="Mark entered in error: External DOT training for Alex Sample").click()
        p.wait_for_function("document.querySelector('#liveExternalStatus').textContent.startsWith('Record withdrawn.')")
        assert p.locator("#liveExternalRows .live-external-record").count()==1
        p.locator("#liveExternalFilters [name=state]").select_option("withdrawn")
        p.locator("#liveExternalFilters button[type=submit]").click()
        p.get_by_text("Withdrawn · entered in error",exact=True).wait_for(state="visible")
        p.locator("#liveExternalClear").click()
        p.wait_for_function("document.querySelector('#liveExternalStatus').textContent === '1–1 of 1 records'")
        p.unroute("**/api/employer/external-records?*")
        p.route("**/api/employer/external-records?*",lambda route: route.fulfill(status=503,json={"error":"SERVICE_UNAVAILABLE"}))
        p.locator("#liveExternalFilters button[type=submit]").click()
        p.get_by_text("Could not load external records. Apply filters to retry.",exact=True).wait_for(state="visible")
        assert p.locator("#liveExternalRows .live-external-record").count()==0
        p.unroute("**/api/employer/external-records?*")
        p.route("**/api/employer/external-records?*",external_response)
        p.locator("#liveExternalFilters [name=search]").fill("no matches")
        p.locator("#liveExternalFilters button[type=submit]").click()
        p.get_by_text("No matching external training records. Change the filters or record training from another provider.",exact=True).wait_for(state="visible")
        p.get_by_role("link",name="Back to training matrix",exact=True).press("Enter")
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–3 of 3 entries'")
        assert p.locator("#liveExternalRows .live-external-record").count()==0
        p.reload()
        p.wait_for_function("document.querySelector('#liveTrainingStatus').textContent === '1–3 of 3 entries'")
        # Confirm the return navigation and its actual overview request independently.
        # Keyboard activation avoids pointer hit-testing against the responsive header.
        with p.expect_response(lambda response: urlsplit(response.url).path == "/api/employer/overview") as returned_overview:
            p.get_by_role("link",name="Back to Overview").press("Enter")
        assert returned_overview.value.ok, returned_overview.value.status
        p.wait_for_url("**/#employer-live")
        p.wait_for_selector("#live-panel-overview:visible")
        p.wait_for_function("document.querySelector('#liveOverviewRequests').textContent === '7'")
        # Phase 6A: certificate/record retrieval reads only authoritative evidence.
        platform_summary={"id":"00000000-0000-4000-8000-000000000501","source":"platform","first":"Alex","last":"Sample","email":"alex@example.invalid","course":"ground","completedOn":"2026-12-25","withdrawn":False}
        air_summary={"id":"00000000-0000-4000-8000-000000000502","source":"external","first":"Alex","last":"Sample","email":None,"course":"air","completedOn":"2024-02","withdrawn":False}
        withdrawn_summary={"id":"00000000-0000-4000-8000-000000000503","source":"external","first":"Jordan","last":"Fixture","email":None,"course":"ground","completedOn":"2024-02-29","withdrawn":True}
        summaries=[platform_summary,withdrawn_summary,air_summary]
        details={
            platform_summary["id"]:{**platform_summary,"details":{"revision":"fixture-revision","evidence":"Verified evidence fixture","startedAt":"2026-12-25T11:00:00Z","completedAt":"2026-12-25T12:00:00Z","recordedAt":"2026-12-25T12:01:00Z","correct":8,"total":10,"access":"revoked"}},
            air_summary["id"]:{**air_summary,"details":{"title":"Air training fixture","scope":"Employer-reviewed function evidence","provider":"Fixture provider","providerAddress":"Fixture provider address","materials":"Revision fixture","evidence":"<img src=/unexpected onerror=alert(1)>","reviewOn":None,"reviewBasis":None,"recordedAt":"2026-12-26T12:00:00Z","withdrawnAt":None}},
            withdrawn_summary["id"]:{**withdrawn_summary,"details":{"title":"Withdrawn fixture","scope":"Employer-reviewed evidence","provider":"Fixture provider","providerAddress":"Fixture address","materials":"Materials reference","evidence":"Withdrawn evidence","reviewOn":None,"reviewBasis":None,"recordedAt":"2026-12-26T12:00:00Z","withdrawnAt":"2026-12-26T12:30:00Z"}}
        }
        record_requests=[]
        export_requests=[]
        def matching_records(params):
            return [r for r in summaries if (not params.get("course") or r["course"]==params["course"])
                and (not params.get("source") or r["source"]==params["source"])
                and (params.get("status")=="all" or (params.get("status")=="withdrawn" and r["withdrawn"]) or (params.get("status","active")=="active" and not r["withdrawn"]))
                and (not params.get("search") or params["search"].lower() in (r["first"]+" "+r["last"]+" "+(r["email"] or "")).lower())]
        def record_listing(route):
            params={key:values[0] for key,values in parse_qs(urlsplit(route.request.url).query).items()}
            record_requests.append(params)
            filtered=matching_records(params)
            start=int(params.get("offset",0))
            route.fulfill(json={"total":len(filtered),"records":filtered[start:start+int(params.get("limit",25))]})
        def record_export(route):
            params={key:values[0] for key,values in parse_qs(urlsplit(route.request.url).query,keep_blank_values=True).items()}
            export_requests.append(params)
            assert set(params)=={"search","course","source","status"}
            filtered=matching_records(params)
            output=io.StringIO(newline="")
            writer=csv.writer(output,quoting=csv.QUOTE_ALL)
            writer.writerow(["Employee first name","Employee last name","Completion date","Record status"])
            for r in filtered:
                writer.writerow([r["first"],r["last"],r["completedOn"],"Withdrawn — entered in error" if r["withdrawn"] else "Evidence only"])
            route.fulfill(json={"count":len(filtered),"retrievedAt":"2026-12-27T12:00:00Z","csv":"\ufeff"+output.getvalue()})
        def record_detail(route):
            params={key:values[0] for key,values in parse_qs(urlsplit(route.request.url).query).items()}
            selected=details.get(params.get("id"))
            assert selected and params["source"]==selected["source"]
            route.fulfill(json={"record":selected,"retrievedAt":"2026-12-27T12:00:00Z","evidenceVersion":"a"*64})
        # Phase 6D fixtures are synthetic issued snapshots, not real credentials.
        certificate_requests=[]
        certificate_entries=[]
        old_certificate={"reference":"00000000-0000-4000-8000-000000000671","course":"ground","employeeName":"Alex Sample",
            "title":"Fixture ground course","provider":"Fixture provider","providerAddress":"Fixture business address",
            "materials":"Materials <img src=/unexpected onerror=alert(1)>","revision":"fixture-revision","assessmentRevision":"fixture-final-v1",
            "evidence":"Verified evidence fixture","completedAt":"2026-12-25T12:00:00Z","correct":8,"total":10,"issuedAt":"2026-12-26T12:01:00Z",
            "supersedes":None,"correctionReason":None,"withdrawnAt":"2026-12-26T12:10:00Z","withdrawalReason":"Fixture correction","matchesEvidence":True}
        issued_certificate={**old_certificate,"reference":"00000000-0000-4000-8000-000000000672","issuedAt":"2026-12-26T12:15:00Z",
            "supersedes":old_certificate["reference"],"correctionReason":"Fixture replacement","withdrawnAt":None,"withdrawalReason":None}
        def certificate_listing(route):
            params={key:values[0] for key,values in parse_qs(urlsplit(route.request.url).query).items()}
            assert params["recordId"]==platform_summary["id"] and set(params)=={"recordId","offset"}
            certificate_requests.append(params)
            start=int(params["offset"])
            route.fulfill(json={"recordId":platform_summary["id"],"course":"ground","evidenceVersion":"a"*64,"total":len(certificate_entries),
                "current":next((c for c in certificate_entries if c["withdrawnAt"] is None),None),"history":certificate_entries[start:start+10],
                "retrievedAt":"2026-12-27T12:30:00Z"})
        p.route("**/api/employer/training-certificates?*",certificate_listing)
        # Phase 6C: employer-authored review history, with a lost first receipt.
        reviews_by_record={}
        review_requests=[]
        def review_listing(route):
            params={key:values[0] for key,values in parse_qs(urlsplit(route.request.url).query).items()}
            selected=details[params["recordId"]]
            assert params["source"]==selected["source"]
            entries=reviews_by_record.get(params["recordId"],[])
            current=next((r for r in entries if r["withdrawnAt"] is None),None)
            offset=int(params.get("offset",0))
            route.fulfill(json={"source":selected["source"],"recordId":selected["id"],"course":selected["course"],"sourceWithdrawn":selected["withdrawn"],"evidenceVersion":"a"*64,
                "total":len(entries),"current":current,"history":entries[offset:offset+10],"retrievedAt":"2026-12-27T12:30:00Z"})
        def record_review(route):
            body=route.request.post_data_json
            assert set(body)=={"source","recordId","reviewId","evidenceVersion","confirmed","reviewerName","scope","provider","providerAddress","materials","assessment","modeBasis"}
            assert body["confirmed"] and body["evidenceVersion"]=="a"*64
            selected=details[body["recordId"]]
            assert body["source"]==selected["source"] and not selected["withdrawn"]
            review_requests.append(body)
            entries=reviews_by_record.setdefault(body["recordId"],[])
            existing=next((r for r in entries if r["id"]==body["reviewId"]),None)
            if existing:
                assert body==review_requests[-2]
            else:
                entry={k:body[k] for k in ("reviewerName","scope","provider","providerAddress","materials","assessment","modeBasis")}
                entry.update(id=body["reviewId"],course=selected["course"],employeeName=selected["first"]+" "+selected["last"],completedOn=selected["completedOn"],
                    sourceEvidence=selected["details"]["evidence"],statementVersion="employer-evidence-review-v1",matchesEvidence=True,
                    recordedAt="2026-12-27T12:10:00Z",withdrawnAt=None,withdrawalReason=None)
                entries.insert(0,entry)
                if len(review_requests)==1:
                    route.abort()
                    return
            route.fulfill(json={"id":body["reviewId"],"withdrawn":False})
        def withdraw_review(route):
            body=route.request.post_data_json
            assert set(body)=={"source","recordId","reviewId","reason","confirmed"} and body["confirmed"]
            review=next(r for r in reviews_by_record[body["recordId"]] if r["id"]==body["reviewId"])
            review.update(withdrawnAt="2026-12-27T12:15:00Z",withdrawalReason=body["reason"])
            route.fulfill(json={"id":body["reviewId"],"withdrawn":True})
        p.route("**/api/employer/training-reviews?*",review_listing)
        p.route("**/api/employer/training-reviews",record_review)
        p.route("**/api/employer/training-reviews/withdraw",withdraw_review)
        p.route("**/api/employer/training-records?*",record_listing)
        p.route("**/api/employer/training-record?*",record_detail)
        p.route("**/api/employer/training-records/export?*",record_export)
        p.locator("#liveAccountMenu summary").click()
        p.locator(".live-nav [data-live-view=certs]").press("Enter")
        expect(p.locator("#liveRecordsStatus")).to_have_text("1–2 of 2 records")
        assert p.locator(".live-nav [data-live-view=certs]").get_attribute("aria-current")=="page"
        assert p.locator("#live-heading-certs").evaluate("el=>el===document.activeElement")
        assert p.locator("#liveRecordsRows .live-evidence-row").count()==2
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        p.add_script_tag(path="node_modules/axe-core/axe.min.js")
        issues=p.evaluate("async()=> (await axe.run('#live-panel-certs')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        capture("employer-training-records")
        # Phase 6B: explicit export of the applied filters, not the displayed page.
        export_button=p.locator("#liveRecordsExport")
        download_link=p.locator("#liveRecordsExportDownload")
        export_status=p.locator("#liveRecordsExportStatus")
        rf=p.locator("#liveRecordsFilters")
        assert not export_requests and not download_link.is_visible()
        export_button.press("Enter")
        expect(export_status).to_contain_text("2 matching records ready to download")
        expect(download_link).to_be_visible()
        assert export_requests[-1]=={"search":"","course":"","source":"","status":"active"}
        with p.expect_download() as csv_download:
            download_link.click()
        assert csv_download.value.suggested_filename=="training-evidence.csv"
        with open(csv_download.value.path(),encoding="utf-8-sig",newline="") as downloaded:
            exported=list(csv.DictReader(downloaded))
        assert len(exported)==2 and {row["Completion date"] for row in exported}=={"2026-12-25","2024-02"}
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        issues=p.evaluate("async()=> (await axe.run('#live-panel-certs')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        capture("employer-training-export")
        rf.locator('select[name="status"]').select_option("withdrawn")
        expect(export_button).to_be_disabled()
        assert download_link.get_attribute("href") is None
        expect(export_status).to_contain_text("Apply the changed filters")
        rf.get_by_role("button",name="Apply filters").click()
        expect(p.locator("#liveRecordsStatus")).to_have_text("1–1 of 1 records")
        export_button.click()
        expect(export_status).to_contain_text("1 matching record ready to download")
        assert export_requests[-1]["status"]=="withdrawn"
        assert "Withdrawn — entered in error" in download_link.evaluate("async a=>await (await fetch(a.href)).text()")
        p.unroute("**/api/employer/training-records/export?*")
        p.route("**/api/employer/training-records/export?*",lambda route:route.fulfill(status=422,json={"error":"TRAINING_EXPORT_LIMIT"}))
        export_button.click()
        expect(export_status).to_contain_text("Narrow the filters")
        assert download_link.get_attribute("href") is None
        p.unroute("**/api/employer/training-records/export?*")
        p.route("**/api/employer/training-records/export?*",lambda route:route.fulfill(json={"count":1,"retrievedAt":"2026-12-27T12:00:00Z","csv":"malformed"}))
        export_button.click()
        expect(export_status).to_contain_text("No CSV was prepared")
        assert not download_link.is_visible()
        p.unroute("**/api/employer/training-records/export?*")
        # A late response after a filter edit must not reveal a download link.
        held_export=[]
        p.route("**/api/employer/training-records/export?*",lambda route:held_export.append(route))
        with p.expect_request(lambda req:urlsplit(req.url).path.endswith("/training-records/export")):
            export_button.click()
        expect(export_status).to_contain_text("Preparing training evidence CSV")
        rf.locator('input[name="search"]').fill("Changed")
        expect(export_button).to_be_disabled()
        assert len(held_export)==1
        with p.expect_response(lambda response:urlsplit(response.url).path.endswith("/training-records/export")):
            record_export(held_export[0])
        expect(export_status).to_contain_text("Apply the changed filters")
        assert download_link.get_attribute("href") is None
        p.unroute("**/api/employer/training-records/export?*")
        p.route("**/api/employer/training-records/export?*",record_export)
        # Verify export availability for a paginated result without passing offset/limit.
        p.unroute("**/api/employer/training-records?*")
        def paginated_export_listing(route):
            fixture=[{**platform_summary,"id":f"00000000-0000-4000-8000-{900+i:012d}"} for i in range(25)]
            route.fulfill(json={"total":26,"records":fixture})
        p.route("**/api/employer/training-records?*",paginated_export_listing)
        p.locator("#liveRecordsClear").click()
        expect(p.locator("#liveRecordsStatus")).to_have_text("1–25 of 26 records")
        expect(export_button).to_be_enabled()
        p.unroute("**/api/employer/training-records/export?*")
        def all_pages_export(route):
            params={key:values[0] for key,values in parse_qs(urlsplit(route.request.url).query,keep_blank_values=True).items()}
            assert set(params)=={"search","course","source","status"}
            route.fulfill(json={"count":26,"retrievedAt":"2026-12-27T12:00:00Z","csv":"\ufeff\"Employee first name\",\"Employee last name\"\r\n"+"\"Alex\",\"Sample\"\r\n"*26})
        p.route("**/api/employer/training-records/export?*",all_pages_export)
        export_button.click()
        expect(export_status).to_contain_text("26 matching records ready to download")
        assert download_link.is_visible()
        p.unroute("**/api/employer/training-records/export?*")
        p.route("**/api/employer/training-records/export?*",record_export)
        p.unroute("**/api/employer/training-records?*")
        p.route("**/api/employer/training-records?*",lambda route:route.fulfill(json={"total":1001,"records":[{**platform_summary,"id":f"00000000-0000-4000-8000-{900+i:012d}"} for i in range(25)]}))
        p.locator("#liveRecordsClear").click()
        expect(export_status).to_contain_text("More than 1,000 records match")
        expect(export_button).to_be_disabled()
        p.unroute("**/api/employer/training-records?*")
        p.route("**/api/employer/training-records?*",record_listing)
        p.locator("#liveRecordsClear").click()
        expect(p.locator("#liveRecordsStatus")).to_have_text("1–2 of 2 records")
        platform_button=p.locator("#liveRecordsRows .live-evidence-row").filter(has_text="Verified platform completion").get_by_role("button",name="View record for Alex Sample, DOT / 49 CFR, 2026-12-25, Verified platform completion",exact=True)
        platform_button.press("Enter")
        expect(p.locator("#liveRecordDetailStatus")).to_have_text("Record retrieved.")
        assert p.locator("#liveRecordDetailHeading").evaluate("el=>el===document.activeElement")
        expect(p.locator("#liveRecordDetailFields")).to_contain_text("8 of 10 correct")
        expect(p.locator("#liveRecordDetailFields")).to_contain_text("Revoked — completion evidence retained")
        expect(p.locator("#liveRecordNotice")).to_contain_text("not an issued certificate")
        assert p.locator("#liveRecordPrint").get_attribute("target")=="_blank"
        assert p.locator("#liveRecordPrint").get_attribute("href")==p.locator("#liveRecordDownload").get_attribute("href")
        issues=p.evaluate("async()=> (await axe.run('#live-panel-certs')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        capture("employer-training-record-detail")
        blob_url=p.locator("#liveRecordDownload").get_attribute("href")
        with p.expect_download() as downloaded_record:
            p.locator("#liveRecordDownload").click()
        assert downloaded_record.value.suggested_filename=="training-record.html"
        html=Path(downloaded_record.value.path()).read_text(encoding="utf-8")
        assert "8 of 10 correct" in html and "fixture-revision" in html
        assert "alex@example.invalid" not in html and "<script" not in html
        assert not certificate_requests
        certificate_panel=p.locator("#liveRecordCertificates")
        p.locator("#liveCertificatesLoad").press("Enter")
        expect(p.locator("#liveCertificatesCurrent")).to_contain_text("No issued certificate for this completion")
        expect(p.locator("#liveCertificatesStatus")).to_be_focused()
        assert certificate_panel.locator("a[download]").count()==0
        certificate_entries.extend([issued_certificate,old_certificate])
        p.locator("#liveCertificatesLoad").click()
        expect(p.locator("#liveCertificatesStatus")).to_have_text("2 certificate records retrieved.")
        expect(p.locator("#liveCertificatesCurrent")).to_contain_text("Issued course completion certificate")
        expect(p.locator("#liveCertificatesHistory")).to_contain_text("Withdrawn — not valid")
        cert_link=p.locator("#liveCertificatesCurrent a[download]")
        cert_url=cert_link.get_attribute("href")
        cert_html=cert_link.evaluate("async a=>await (await fetch(a.href)).text()")
        assert "Certificate of course completion" in cert_html and "Alex Sample" in cert_html and issued_certificate["reference"] in cert_html
        assert "fixture-final-v1" in cert_html and "Fixture provider" in cert_html
        assert "&lt;img src=/unexpected" in cert_html and "<img src=/unexpected" not in cert_html
        assert "<script" not in cert_html and "alex@example.invalid" not in cert_html
        assert "not employer certification" in cert_html
        prior_html=p.locator("#liveCertificatesHistory a[download]").evaluate("async a=>await (await fetch(a.href)).text()")
        assert "Withdrawn — not valid" in prior_html
        issues=p.evaluate("async()=> (await axe.run('#liveRecordCertificates')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        capture("employer-issued-certificates")
        certificate_entries[0]={**issued_certificate,"matchesEvidence":False}
        p.locator("#liveCertificatesLoad").click()
        expect(p.locator("#liveCertificatesCurrent")).to_contain_text("Prior evidence version — do not rely")
        assert not p.evaluate("async url=>{try{await fetch(url);return true}catch{return false}}",cert_url)
        cert_url=p.locator("#liveCertificatesCurrent a[download]").get_attribute("href")
        certificate_entries[0]=issued_certificate
        review_panel=p.locator("#liveRecordReview")
        review_form=p.locator("#liveReviewForm")
        review_status=p.locator("#liveReviewStatus")
        p.locator("#liveReviewLoad").press("Enter")
        expect(review_status).to_have_text("Verification history retrieved.")
        expect(review_form).to_be_visible()
        expect(p.locator("#liveReviewMissing")).to_contain_text("Missing or invalid documentation")
        expect(p.locator("#liveReviewSave")).to_be_disabled()
        expect(p.locator("#liveReviewModeLabel")).to_contain_text("job-specific training and testing")
        review_fixture={"reviewerName":"EHS Fixture","scope":"Applicable job function training","provider":"Fixture trainer","providerAddress":"Fixture address",
                        "materials":"Materials <img src=/unexpected onerror=alert(1)>","assessment":"Testing evidence","modeBasis":"Additional training evidence"}
        for name,value in review_fixture.items():
            review_form.locator(f'[name="{name}"]').fill(value)
        expect(p.locator("#liveReviewSave")).to_be_disabled()
        review_form.locator('[name="confirmed"]').check()
        expect(p.locator("#liveReviewSave")).to_be_enabled()
        p.locator("#liveReviewSave").click()
        expect(review_status).to_contain_text("outcome is unconfirmed")
        expect(review_form.locator('[name="scope"]')).to_be_disabled()
        p.locator("#liveReviewSave").click()
        expect(p.locator("#liveReviewCurrent")).to_contain_text("Employer verification recorded")
        expect(review_form).to_be_hidden()
        assert len(review_requests)==2 and review_requests[0]==review_requests[1]
        assert p.locator("#liveReviewHistory details").count()==1
        assert p.locator("#liveReviewCurrent img").count()==0
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        issues=p.evaluate("async()=> (await axe.run('#liveRecordReview')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        capture("employer-training-verification")
        review_download=p.locator("#liveReviewCurrent").get_by_role("link",name="Download review (HTML)")
        review_url=review_download.get_attribute("href")
        with p.expect_download() as review_file:
            review_download.click()
        assert review_file.value.suggested_filename=="employer-training-verification.html"
        review_html=Path(review_file.value.path()).read_text(encoding="utf-8")
        assert "EHS Fixture" in review_html and "&lt;img src=/unexpected" in review_html and "<img src=/unexpected" not in review_html
        assert "alex@example.invalid" not in review_html and "<script" not in review_html
        withdraw_form=p.locator("#liveReviewWithdraw")
        withdraw_form.locator('[name="reason"]').fill("Correction fixture")
        withdraw_form.locator('[name="confirmed"]').check()
        p.locator("#liveReviewWithdrawSave").click()
        expect(p.locator("#liveReviewCurrent")).to_contain_text("No active employer verification")
        expect(p.locator("#liveReviewHistory")).to_contain_text("Withdrawn verification")
        expect(review_form).to_be_visible()
        assert not p.evaluate("async url=>{try{await fetch(url);return true}catch{return false}}",review_url)
        p.locator("#liveRecordClose").press("Enter")
        expect(review_panel).to_be_hidden()
        expect(certificate_panel).to_be_hidden()
        assert certificate_panel.locator("a").count()==0
        assert not p.evaluate("async url=>{try{await fetch(url);return true}catch{return false}}",cert_url)
        assert p.locator("#liveReviewHistory a").count()==0
        assert platform_button.evaluate("el=>el===document.activeElement")
        assert p.locator("#liveRecordDownload").get_attribute("href") is None
        assert not p.evaluate("async url=>{try{await fetch(url);return true}catch{return false}}",blob_url)
        rf=p.locator("#liveRecordsFilters")
        rf.locator("[name=source]").select_option("external")
        rf.locator("[name=course]").select_option("air")
        rf.get_by_role("button",name="Apply filters").click()
        expect(p.locator("#liveRecordsStatus")).to_have_text("1–1 of 1 records")
        p.locator("#liveRecordsRows button").press("Enter")
        expect(p.locator("#liveRecordDetailStatus")).to_have_text("Record retrieved.")
        expect(p.locator("#liveRecordCertificates")).to_be_hidden()
        expect(p.locator("#liveRecordDetailFields")).to_contain_text("2024-02 (month precision)")
        expect(p.locator("#liveRecordDetailFields")).to_contain_text("<img src=/unexpected onerror=alert(1)>")
        assert p.locator("#liveRecordDetailFields img").count()==0
        external_html=p.locator("#liveRecordDownload").evaluate("async a=>await (await fetch(a.href)).text()")
        assert "&lt;img src=/unexpected" in external_html and "<img src=/unexpected" not in external_html
        assert "2024-02-01" not in external_html
        p.locator("#liveReviewLoad").click()
        expect(p.locator("#liveReviewForm")).to_be_visible()
        expect(p.locator("#liveReviewModeLabel")).to_contain_text("Competency assessment evidence")
        expect(review_form.locator('[name="provider"]')).to_have_value("Fixture provider")
        expect(p.locator("#liveReviewSave")).to_be_disabled()
        # Withdrawal history is explicit, and filter changes clear details.
        rf.locator("[name=course]").select_option("")
        rf.locator("[name=status]").select_option("withdrawn")
        rf.get_by_role("button",name="Apply filters").click()
        expect(p.locator("#liveRecordsStatus")).to_have_text("1–1 of 1 records")
        assert not p.locator("#liveRecordDetail").is_visible()
        expect(p.locator("#liveRecordsRows")).to_contain_text("Withdrawn — entered in error")
        p.locator("#liveRecordsRows button").click()
        expect(p.locator("#liveRecordNotice")).to_contain_text("do not rely on this record")
        p.locator("#liveReviewLoad").click()
        expect(p.locator("#liveReviewCurrent")).to_contain_text("Underlying training record withdrawn")
        expect(review_form).to_be_hidden()
        p.locator("#liveRecordClose").click()
        rf.locator("[name=search]").fill("No matches")
        rf.get_by_role("button",name="Apply filters").click()
        expect(p.locator("#liveRecordsStatus")).to_have_text("No matching records.")
        p.locator("#liveRecordsClear").click()
        expect(p.locator("#liveRecordsStatus")).to_have_text("1–2 of 2 records")
        p.unroute("**/api/employer/training-record?*")
        p.route("**/api/employer/training-record?*",lambda route:route.fulfill(status=503,json={"error":"SERVICE_UNAVAILABLE"}))
        p.locator("#liveRecordsRows button").first.click()
        expect(p.locator("#liveRecordDetailStatus")).to_contain_text("Record unavailable.")
        assert not p.locator("#liveRecordDownload").is_visible()
        p.unroute("**/api/employer/training-records?*")
        p.route("**/api/employer/training-records?*",lambda route:route.fulfill(status=503,json={"error":"SERVICE_UNAVAILABLE"}))
        rf.get_by_role("button",name="Apply filters").click()
        expect(p.locator("#liveRecordsStatus")).to_contain_text("Training records unavailable.")
        assert not p.locator("#liveRecordDetail").is_visible()
        assert p.locator("#liveRecordsRows li").count()==0
        p.unroute("**/api/employer/training-records?*")
        p.route("**/api/employer/training-records?*",record_listing)
        p.unroute("**/api/employer/training-record?*")
        p.route("**/api/employer/training-record?*",record_detail)
        # Direct refresh and route exit preserve navigation and discard private detail.
        p.reload()
        expect(p.locator("#liveRecordsStatus")).to_have_text("1–2 of 2 records")
        p.locator("#liveRecordsRows button").first.click()
        expect(p.locator("#liveRecordDetailStatus")).to_have_text("Record retrieved.")
        p.locator("#liveAccountMenu summary").click()
        p.locator(".live-nav [data-live-view=overview]").press("Enter")
        p.wait_for_selector("#live-panel-overview:visible")
        assert p.locator("#liveRecordDetailFields dd").count()==0
        assert p.locator("#liveRecordDownload").get_attribute("href") is None
        assert p.locator("#liveRecordsRows li").count()==0
        assert download_link.get_attribute("href") is None
        expect(export_button).to_be_disabled()
        p.wait_for_function("document.querySelector('#liveOverviewRequests').textContent === '7'")
        p.locator("#liveOverviewReady").press("Enter")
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
        # Exercise live contact controls against isolated browser fixtures.
        edits = []
        def update_contact(route):
            edits.append(route.request.post_data_json)
            route.fulfill(json={"ok": True})
        p.route("**/api/employer/contacts/update", update_contact)
        action_button=p.get_by_role("button", name="Actions for Alex Sample",exact=True)
        edit_button=p.get_by_role("button", name="Edit Alex Sample",exact=True)
        action_button.press("Enter")
        expect(edit_button).to_be_visible()
        edit_button.press("Enter")
        expect(p.locator("#liveEmployerContact input[name=first]")).to_be_focused()
        p.locator("#liveEmployerCancel").press("Enter")
        expect(action_button).to_be_focused()
        action_button.press("Enter")
        expect(edit_button).to_be_visible()
        edit_button.press("Enter")
        assert p.locator("#liveAddContact").get_attribute("aria-expanded") == "true"
        assert p.locator("#liveContactHeading").inner_text() == "Edit employee"
        assert p.locator("#liveContactSave").inner_text() == "Save changes"
        p.locator("#liveEmployerContact input[name=first]").fill("   ")
        p.locator("#liveContactSave").click()
        assert not p.locator("#liveEmployerContact input[name=first]").evaluate("(el)=>el.validity.valid")
        assert not edits
        p.locator("#liveEmployerContact input[name=first]").fill("Alex")
        assert p.locator("#liveEmployerContact input[name=first]").input_value() == "Alex"
        p.locator("#liveEmployerContact input[name=department]").fill("Safety")
        p.locator("#liveEmployerContact button[type=submit], #liveEmployerContact button.ed-primary").click()
        p.wait_for_selector("#liveEmployerContact", state="hidden")
        assert edits and edits[-1]["id"] == "00000000-0000-4000-8000-000000000001"
        assert edits[-1]["version"] == "1"
        assert edits[-1]["contact"]["department"] == "Safety"
        p.wait_for_selector("#liveEmployerRows table", state="visible")
        expect(action_button).to_be_focused()
        p.locator("#liveEmployerSelectAll").check()
        assert p.locator("#liveEmployerDeleteSelected").is_enabled()
        assert p.locator("#liveEmployerClearSelection").is_visible()
        p.locator("#liveEmployerClearSelection").click()
        assert not p.locator("#liveEmployerSelectAll").is_checked()
        assert p.locator("#liveEmployerDeleteSelected").is_disabled()
        expect(p.locator("#liveEmployerDeleteSelected")).to_be_disabled()
        expect(p.locator("#liveEmployeeBulkActions")).to_be_hidden()
        assert p.locator("#liveEmployerSearch select[name=department] option").all_text_contents() == ["All departments", "Safety", "Warehouse"]
        p.locator("#liveEmployerSearch select[name=department]").select_option("Warehouse")
        p.locator("#liveEmployerSearch select[name=location]").select_option("Training site")
        p.locator("#liveEmployerSearch input[name=search]").fill("Alex")
        p.wait_for_selector("#liveEmployerRows table", state="visible")
        p.locator("#liveEmployerClearFilters").click()
        assert p.locator("#liveEmployerSearch select[name=department]").input_value() == ""
        assert p.locator("#liveEmployerSearch select[name=location]").input_value() == ""
        p.wait_for_selector("#liveEmployerRows table", state="visible")
        # A filtered-empty result must not hide the directory or its recovery controls.
        def filtered_contacts(route):
            params = parse_qs(urlsplit(route.request.url).query)
            if params.get("search") == ["No matching employee"]:
                route.fulfill(json={"contacts": [], "total": 0})
            else:
                route.fulfill(json={"contacts": [{"id": "00000000-0000-4000-8000-000000000001", "version": "1", "first_name": "Alex", "last_name": "Sample", "email": "alex@example.invalid", "department": "Warehouse", "location": "Training site"}], "total": 1})
        p.unroute("**/api/employer/contacts?*")
        p.route("**/api/employer/contacts?*", filtered_contacts)
        p.locator("#liveEmployerSelectAll").check()
        p.locator("#liveEmployerSearch input[name=search]").fill("No matching employee")
        p.get_by_text("No employees match these filters.", exact=True).wait_for(state="visible")
        assert p.locator("#liveEmployerSearch").is_visible()
        assert p.locator("#liveDirectoryResults").is_visible()
        expect(p.locator("#liveEmployerDeleteSelected")).to_be_disabled()
        assert p.locator("#liveEmployerSelectAll").is_disabled()
        assert not p.locator("#liveDirectoryEmpty").is_visible()
        capture("employer-filtered-empty")
        p.locator("#liveEmployerClearFilters").click()
        p.get_by_role("button", name="Actions for Alex Sample").wait_for(state="visible")
        assert not p.locator("#liveEmployerSelectAll").is_checked()
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        # Phase 8B: same-name contacts must have distinguishable actions and paging must retain focus.
        fixture_contact={"id":"00000000-0000-4000-8000-000000000001","version":"1","first_name":"Alex","last_name":"Sample","email":"alex@example.invalid","department":"Warehouse","location":"Training site"}
        directory_fixture=[fixture_contact,{**fixture_contact,"id":"00000000-0000-4000-8000-000000008001","email":"other-alex@example.invalid"}]
        directory_fixture.extend([{**fixture_contact,"id":f"00000000-0000-4000-8000-{8100+i:012d}","first_name":"Page","last_name":f"Fixture {i}"} for i in range(49)])
        def a11y_directory(route):
            params=parse_qs(urlsplit(route.request.url).query)
            start=int(params.get("offset",["0"])[0])
            limit=int(params.get("limit",["50"])[0])
            route.fulfill(json={"contacts":directory_fixture[start:start+limit],"total":len(directory_fixture)})
        p.unroute("**/api/employer/contacts?*")
        p.route("**/api/employer/contacts?*",a11y_directory)
        p.locator("#liveEmployerClearFilters").press("Enter")
        expect(p.locator("#liveEmployerRows tbody tr")).to_have_count(50)
        expect(p.locator("#liveEmployerNext")).to_be_enabled()
        for mail in ("alex@example.invalid","other-alex@example.invalid"):
            identity=f"Alex Sample ({mail} — Warehouse — Training site; contact "
            expect(p.get_by_role("checkbox",name="Select "+identity)).to_have_count(1)
            trigger=p.get_by_role("button",name="Actions for "+identity)
            expect(trigger).to_have_count(1)
            trigger.press("Enter")
            for action in ("Edit","Delete","External records for"):
                expect(p.get_by_role("button",name=action+" "+identity)).to_be_visible()
            p.keyboard.press("Escape")
            expect(trigger).to_be_focused()
        p.locator("#liveEmployerNext").press("Enter")
        expect(p.locator("#liveEmployerRows tbody tr")).to_have_count(1)
        expect(p.locator("#liveEmployerRows")).to_be_focused()
        expect(p.locator("#liveEmployerNext")).to_be_disabled()
        p.locator("#liveEmployerPrevious").press("Enter")
        expect(p.locator("#liveEmployerRows tbody tr")).to_have_count(50)
        expect(p.locator("#liveEmployerRows")).to_be_focused()
        p.unroute("**/api/employer/contacts?*")
        p.route("**/api/employer/contacts?*",filtered_contacts)
        p.locator("#liveEmployerClearFilters").press("Enter")
        expect(p.get_by_role("button", name="Actions for Alex Sample")).to_be_visible()
        expect(p.locator("#liveEmployerPagination")).to_be_hidden()
        p.add_script_tag(path="node_modules/axe-core/axe.min.js")
        issues=p.evaluate("async()=> (await axe.run('#live-panel-people')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        # Phase 8C: the filtered page and independent total must be requested
        # together and committed to the UI only after both reads succeed.
        pending_directory_reads={}
        def parallel_directory(route):
            params=parse_qs(urlsplit(route.request.url).query)
            pending_directory_reads[params["limit"][0]]=route
        p.unroute("**/api/employer/contacts?*")
        p.route("**/api/employer/contacts?*",parallel_directory)
        p.locator("#liveEmployerSelectAll").check()
        p.locator("#liveEmployerSearch input[name=search]").fill("Alex")
        expect(p.locator("#liveDirectoryStatus")).to_have_text("Loading employees…")
        # The first request is deliberately held: sequential reads cannot pass.
        for _ in range(200):
            if set(pending_directory_reads)=={"1","50"}: break
            p.wait_for_timeout(25)
        assert set(pending_directory_reads)=={"1","50"},pending_directory_reads.keys()
        expect(p.locator("#liveEmployerCount")).to_have_count(0)
        expect(p.locator("#liveEmployerExport")).to_have_count(0)
        expect(p.locator("#liveEmployerPrevious")).to_be_disabled()
        expect(p.locator("#liveEmployerNext")).to_be_disabled()
        expect(p.locator("#liveEmployerRows table")).to_have_count(0)
        pending_directory_reads["50"].fulfill(json={"contacts":[fixture_contact],"total":1})
        pending_directory_reads["1"].fulfill(status=503,json={"error":"SERVICE_UNAVAILABLE"})
        expect(p.locator("#liveDirectoryRetry")).to_be_visible()
        expect(p.locator("#liveDirectoryStatus")).to_have_text("Employees unavailable. Retry to refresh the directory.")
        expect(p.locator("#liveEmployerRows table")).to_have_count(0)
        expect(p.locator("#liveEmployerExport")).to_have_count(0)
        expect(p.locator("#liveEmployerNext")).to_be_disabled()
        p.unroute("**/api/employer/contacts?*")
        p.route("**/api/employer/contacts?*",filtered_contacts)
        p.locator("#liveDirectoryRetry").press("Enter")
        expect(p.get_by_role("button", name="Actions for Alex Sample")).to_be_visible()
        expect(p.locator("#liveEmployerPagination")).to_be_hidden()
        expect(p.locator("#liveEmployerExport")).to_have_count(0)
        expect(p.locator("#liveDirectoryRetry")).to_be_hidden()
        expect(p.locator("#live-heading-people")).to_be_focused()
        p.locator("#liveEmployerClearFilters").click()
        expect(p.get_by_role("button", name="Actions for Alex Sample")).to_be_visible()
        expect(p.locator("#liveEmployerPagination")).to_be_hidden()
        # Phase 4A: local parsing, file integrity and draft lifecycle (fictional data only).
        import_posts = []
        def unexpected_import(route):
            import_posts.append(route.request.post_data_json)
            route.fulfill(status=400, json={"error":"UNEXPECTED_IMPORT"})
        p.route("**/api/employer/contacts/import", unexpected_import)
        p.locator("#liveOpenImport").click()
        import_form = p.locator("#liveImportForm")
        file_input = import_form.locator("[name=file]")
        paste_input = import_form.locator("[name=paste]")
        read_button = p.locator("#liveImportRead")
        import_status = p.locator("#liveImportStatus")
        mapping = p.locator("#liveImportMap")
        paste_input.fill('First name,Last name,Email,Department,Unrelated field\n"Jo, Jr.",Sample,,Shipping,PRIVATE-FIXTURE')
        read_button.click()
        expect(import_status).to_contain_text("1 employee rows read locally.")
        assert mapping.is_visible()
        expect(p.locator("#liveImportMapHeading")).to_be_focused()
        assert mapping.locator("[name=first]").input_value() == "0"
        assert mapping.locator("[name=last]").input_value() == "1"
        assert not paste_input.input_value()
        assert not import_posts
        capture("employer-import-mapping")
        p.add_script_tag(path="node_modules/axe-core/axe.min.js")
        issues=p.evaluate("async()=> (await axe.run('#liveImportDetails')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        # Phase 4 closeout: native maxlength must not silently truncate a pasted file.
        assert paste_input.get_attribute("maxlength") is None
        paste_input.evaluate("(el)=>{el.value='First name,Last name\\n'+'A'.repeat(1000001);el.dispatchEvent(new Event('input',{bubbles:true}));}")
        read_button.click()
        expect(import_status).to_contain_text("Maximum input size is 1 MB.")
        assert not mapping.is_visible()
        assert not import_posts
        p.locator("#liveImportClear").click()
        assert not paste_input.input_value()
        # Phase 4B: template, exact aliases, explicit ambiguous mapping and full-name review.
        with p.expect_download() as template_event:
            p.locator("#liveImportTemplate").click()
        template=template_event.value
        assert template.suggested_filename == "employee-import-template.csv"
        assert Path(template.path()).read_bytes() == b"First name,Last name,Email,Department\r\n"
        paste_input.fill("Employee First Name,Given Name,Employee Surname,Work E-mail,Dept. Name,Employee ID\nAlex,Alexander,Example,alex@example.invalid,Warehouse,PRIVATE-ID")
        read_button.click()
        expect(mapping).to_be_visible()
        assert mapping.locator("[name=first]").input_value() == ""
        assert mapping.locator("[name=last]").input_value() == "2"
        assert mapping.locator("[name=email]").input_value() == "3"
        assert mapping.locator("[name=department]").input_value() == "4"
        expect(p.locator("#liveImportMappingHint")).to_contain_text("Multiple possible matches for First name")
        mapping.locator("[name=first]").select_option("1")
        mapping.locator("[name=email]").select_option("1")
        mapping.get_by_role("button",name="Preview mapped employees").click()
        expect(import_status).to_contain_text("different source column")
        assert not p.locator("#liveImportConfirm").is_visible()
        mapping.locator("[name=email]").select_option("")
        mapping.get_by_role("button",name="Preview mapped employees").click()
        preview=p.locator("#liveImportPreview")
        assert preview.locator("[data-import-field=first]").input_value() == "Alexander"
        assert preview.locator("[data-import-field=email]").input_value() == ""
        assert "PRIVATE-ID" not in preview.inner_text()
        mapping.locator("[name=first]").select_option("0")
        assert not p.locator("#liveImportConfirm").is_visible()
        assert not import_posts
        # Controls in source fields must survive mapping until the employer corrects them.
        paste_input.fill('First name,Last name,Email,Department,Private\n"Anne\nMarie","Sample\tName","anne@example.invalid\t","\tSafety",PRIVATE-FIXTURE')
        read_button.click()
        mapping.get_by_role("button",name="Preview mapped employees").click()
        control_row=preview.locator("fieldset")
        expect(control_row).to_be_visible()
        expect(p.locator("#liveImportConfirmHeading")).to_be_focused()
        assert control_row.locator("[aria-invalid=true]").count()==4
        assert control_row.locator("[name=include]").is_disabled()
        expect(control_row.locator(".live-import-errors")).to_contain_text("unsupported characters")
        control_posts=[]
        def control_review(route):
            control_posts.append(route.request.post_data_json)
            route.fulfill(json={"rows":[{"kind":"new","newDepartment":False}],"reviewId":"00000000-0000-4000-8000-000000000091"})
        p.route("**/api/employer/contacts/import-preview",control_review)
        p.locator("#liveImportCheck").click()
        expect(import_status).to_contain_text("Select at least one valid")
        assert not control_posts
        first_input=control_row.locator("[data-import-field=first]")
        assert first_input.get_attribute("maxlength") is None
        first_input.fill("X"*81)
        expect(control_row.locator(".live-import-errors")).to_contain_text("First name exceeds 80 characters.")
        assert control_row.locator("[name=include]").is_disabled()
        first_input.fill("Anne-Marie")
        control_row.locator("[data-import-field=last]").fill("Sample-Name")
        control_row.locator("[data-import-field=email]").fill("anne@example.invalid")
        control_row.locator("[data-import-field=department]").fill("Safety")
        assert control_row.locator("[name=include]").is_enabled()
        assert not control_row.locator("[name=include]").is_checked()
        assert "PRIVATE-FIXTURE" not in preview.inner_text()
        control_row.locator("[name=include]").check()
        p.locator("#liveImportCheck").click()
        expect(p.locator("#liveImportDirectoryReview")).to_be_visible()
        expect(p.locator("#liveImportDirectoryHeading")).to_be_focused()
        assert control_posts==[{"items":[{"first":"Anne-Marie","last":"Sample-Name","email":"anne@example.invalid","department":"Safety"}]}]
        p.unroute("**/api/employer/contacts/import-preview")
        assert not import_posts
        # A line break or tab in a full name must not be interpreted as a name separator.
        paste_input.fill('Full name,Email\n"Zoë\tGarcía",zoe@example.invalid')
        read_button.click()
        mapping.locator("[name=nameStyle]").select_option("first-last")
        mapping.get_by_role("button",name="Preview mapped employees").click()
        assert preview.locator("[name=include]").is_disabled()
        assert not preview.locator("[data-import-field=first]").input_value()
        assert not preview.locator("[data-import-field=last]").input_value()
        assert not p.locator("#liveImportDirectoryReview").is_visible()
        paste_input.fill("Employee Full Name\tE-mail address\tDept\tEmployee ID\tLocation\nZoë García\tzoe@example.invalid\tWarehouse\tPRIVATE-ID-1\tPRIVATE-LOCATION\nAna María de la Cruz\t\tSafety\tPRIVATE-ID-2\tPRIVATE-LOCATION\nGarcía, Luis\t\tSafety\tPRIVATE-ID-3\tPRIVATE-LOCATION")
        read_button.click()
        expect(mapping).to_be_visible()
        assert mapping.locator("[name=nameMode]").input_value() == "full"
        assert mapping.locator("[name=full]").input_value() == "0"
        assert not mapping.locator("[name=first]").is_visible()
        assert mapping.locator("[name=nameStyle]").input_value() == ""
        mapping.get_by_role("button",name="Preview mapped employees").click()
        expect(import_status).to_contain_text("Choose the full-name format")
        mapping.locator("[name=nameStyle]").select_option("first-last")
        mapping.get_by_role("button",name="Preview mapped employees").click()
        expect(preview).to_be_visible()
        groups=preview.locator("fieldset")
        assert groups.count() == 3
        first, ambiguous, comma = groups.nth(0),groups.nth(1),groups.nth(2)
        assert first.locator("[data-import-field=first]").input_value() == "Zoë"
        assert first.locator("[data-import-field=last]").input_value() == "García"
        assert not first.locator("[name=include]").is_checked()
        expect(ambiguous).to_contain_text("Ana María de la Cruz")
        assert not ambiguous.locator("[data-import-field=first]").input_value()
        assert ambiguous.locator("[name=include]").is_disabled()
        assert comma.locator("[name=include]").is_disabled()
        assert "PRIVATE-ID" not in preview.inner_text()
        assert "PRIVATE-LOCATION" not in preview.inner_text()
        capture("employer-import-full-name-review")
        p.add_script_tag(path="node_modules/axe-core/axe.min.js")
        issues=p.evaluate("async()=> (await axe.run('#liveImportDetails')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        first.locator("[name=include]").check()
        first.locator("[data-import-field=first]").fill("Zoë Marie")
        assert not first.locator("[name=include]").is_checked()
        ambiguous.locator("[data-import-field=first]").fill("Ana María")
        ambiguous.locator("[data-import-field=last]").fill("de la Cruz")
        assert ambiguous.locator("[name=include]").is_enabled()
        ambiguous.locator("[name=include]").check()
        mapping.locator("[name=nameStyle]").select_option("last-comma-first")
        assert not p.locator("#liveImportConfirm").is_visible()
        mapping.get_by_role("button",name="Preview mapped employees").click()
        assert comma.locator("[data-import-field=first]").input_value() == "Luis"
        assert comma.locator("[data-import-field=last]").input_value() == "García"
        assert not comma.locator("[name=include]").is_checked()
        assert not import_posts
        mapping.locator("[name=nameStyle]").select_option("manual")
        mapping.get_by_role("button",name="Preview mapped employees").click()
        assert comma.locator("[name=include]").is_disabled()
        assert not comma.locator("[data-import-field=first]").input_value()
        comma.locator("[data-import-field=first]").fill("Luis")
        comma.locator("[data-import-field=last]").fill("García")
        comma.locator("[name=include]").check()
        # Phase 4C: validate locally, explicitly check the directory, then confirm.
        assert not p.locator("#liveImportDirectoryReview").is_visible()
        comma.locator("[data-import-field=email]").fill("invalid")
        assert comma.locator("[name=include]").is_disabled()
        expect(comma.locator(".live-import-errors")).to_contain_text("valid email address")
        comma.locator("[data-import-field=email]").fill("")
        assert comma.locator("[name=include]").is_enabled()
        assert not comma.locator("[name=include]").is_checked()
        comma.locator("[name=include]").check()
        first.locator("[data-import-field=first]").fill("Zoë")
        first.locator("[data-import-field=last]").fill("García")
        first.locator("[name=include]").check()
        preview_posts=[]
        def directory_check(route):
            preview_posts.append(route.request.post_data_json)
            route.fulfill(json={"rows":[{"kind":"duplicate","newDepartment":False},{"kind":"same_name","newDepartment":True}],"reviewId":f"00000000-0000-4000-8000-{len(preview_posts):012d}"})
        p.route("**/api/employer/contacts/import-preview",directory_check)
        assert not preview_posts
        p.locator("#liveImportCheck").click()
        expect(p.locator("#liveImportDirectoryReview")).to_be_visible()
        assert preview_posts == [{"items":[{"first":"Zoë","last":"García","email":"zoe@example.invalid","department":"Warehouse"},{"first":"Luis","last":"García","email":"","department":"Safety"}]}]
        expect(first.locator(".live-import-classification")).to_contain_text("Already in directory")
        assert p.locator("#liveImportCommit").is_disabled()
        expect(comma.locator(".live-import-classification")).to_contain_text("Same name")
        expect(comma.locator(".live-import-classification")).to_contain_text("New department: Safety")
        p.locator("#liveImportSameNames input").check()
        assert p.locator("#liveImportCommit").is_disabled()
        p.locator("#liveImportNewDepartments input").check()
        assert p.locator("#liveImportCommit").is_enabled()
        capture("employer-import-directory-review")
        p.add_script_tag(path="node_modules/axe-core/axe.min.js")
        issues=p.evaluate("async()=> (await axe.run('#liveImportDetails')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        # Editing invalidates the checked result and requires fresh selection/check.
        comma.locator("[data-import-field=department]").fill("Warehouse")
        assert not p.locator("#liveImportDirectoryReview").is_visible()
        assert not comma.locator("[name=include]").is_checked()
        comma.locator("[data-import-field=department]").fill("Safety")
        comma.locator("[name=include]").check()
        p.locator("#liveImportCheck").click()
        expect(p.locator("#liveImportDirectoryReview")).to_be_visible()
        p.locator("#liveImportSameNames input").check()
        p.locator("#liveImportNewDepartments input").check()
        # Phase 4D: a stale server review is rejected; an uncertain response
        # freezes the exact batch, including the server-issued identifier.
        assert not import_posts
        p.unroute("**/api/employer/contacts/import")
        def confirmed_import(route):
            import_posts.append(route.request.post_data_json)
            if len(import_posts)==1:
                route.fulfill(status=409,json={"error":"IMPORT_REVIEW_CONFLICT"})
            elif len(import_posts)==2:
                route.fulfill(status=503,json={"error":"SERVICE_UNAVAILABLE"})
            elif len(import_posts)==3:
                route.fulfill(json={"reviewId":import_posts[-1]["reviewId"],"added":0,"duplicates":1})
            else:
                route.fulfill(json={"reviewId":import_posts[-1]["reviewId"],"added":1,"duplicates":1})
        p.route("**/api/employer/contacts/import",confirmed_import)
        p.get_by_role("button",name="Import selected employees").click()
        expect(import_status).to_contain_text("import review expired, changed or was rejected")
        assert not p.locator("#liveImportDirectoryReview").is_visible()
        assert comma.locator("[data-import-field=department]").is_enabled()
        p.locator("#liveImportCheck").click()
        expect(p.locator("#liveImportDirectoryReview")).to_be_visible()
        assert p.locator("#liveImportCommit").is_disabled()
        p.locator("#liveImportSameNames input").check()
        p.locator("#liveImportNewDepartments input").check()
        p.get_by_role("button",name="Import selected employees").click()
        expect(p.locator("#liveImportCommitStatus")).to_contain_text("Import not confirmed.")
        assert comma.locator("[data-import-field=department]").is_disabled()
        assert mapping.locator("[name=nameStyle]").is_disabled()
        assert paste_input.is_disabled()
        assert p.locator("#liveImportClear").is_disabled()
        assert p.locator("#liveImportCheck").is_disabled()
        assert p.locator("#liveImportSameNames input").is_disabled()
        assert p.locator("#liveImportCloseReview").is_visible()
        capture("employer-import-unconfirmed")
        p.add_script_tag(path="node_modules/axe-core/axe.min.js")
        issues=p.evaluate("async()=> (await axe.run('#liveImportDetails')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        # A malformed receipt cannot falsely claim success.
        p.get_by_role("button",name="Retry import").click()
        expect(p.locator("#liveImportCommitStatus")).to_contain_text("Import not confirmed.")
        assert len(import_posts)==3
        assert import_posts[1]==import_posts[2]
        # Represent the committed contact in the refreshed directory fixture.
        p.unroute("**/api/employer/contacts?*")
        p.route("**/api/employer/contacts?*",lambda route:route.fulfill(json={"contacts":[
            {"id":"00000000-0000-4000-8000-000000000001","version":"1","first_name":"Alex","last_name":"Sample","email":"alex@example.invalid","department":"Warehouse","location":"Training site"},
            {"id":"00000000-0000-4000-8000-000000000098","version":"1","first_name":"Luis","last_name":"García","email":None,"department":"Safety","location":None}
        ],"total":2}))
        p.get_by_role("button",name="Retry import").click()
        expect(p.locator("#liveEmployerStatus")).to_contain_text("1 added; 1 duplicate or existing contact skipped.")
        expect(p.get_by_role("button",name="Actions for Luis García")).to_be_visible()
        assert len(import_posts)==4
        expected_fields={"items":[{"first":"Luis","last":"García","email":"","department":"Safety"}],"options":{"allowSameNames":True,"allowNewDepartments":True}}
        assert import_posts[0] == {"reviewId":"00000000-0000-4000-8000-000000000002",**expected_fields}
        assert import_posts[1] == import_posts[2] == import_posts[3] == {"reviewId":"00000000-0000-4000-8000-000000000003",**expected_fields}
        assert not mapping.is_visible()
        assert paste_input.is_enabled()
        p.unroute("**/api/employer/contacts?*")
        p.route("**/api/employer/contacts?*",filtered_contacts)
        import_posts.clear()
        p.unroute("**/api/employer/contacts/import")
        p.route("**/api/employer/contacts/import",unexpected_import)
        p.unroute("**/api/employer/contacts/import-preview")
        # A duplicate-only review produces no commit capability.
        p.route("**/api/employer/contacts/import-preview",lambda route:route.fulfill(json={"rows":[{"kind":"duplicate","newDepartment":False}],"reviewId":None}))
        paste_input.fill("First name,Last name\nAlex,Sample")
        read_button.click()
        mapping.get_by_role("button",name="Preview mapped employees").click()
        preview.locator("[name=include]").check()
        p.locator("#liveImportCheck").click()
        expect(import_status).to_contain_text("No new contacts to import.")
        assert p.locator("#liveImportCommit").is_disabled()
        assert not import_posts
        p.unroute("**/api/employer/contacts/import-preview")
        # An expired review after an unconfirmed attempt must not imply that the earlier save failed.
        p.route("**/api/employer/contacts/import-preview",lambda route:route.fulfill(json={"rows":[{"kind":"new","newDepartment":False}],"reviewId":"00000000-0000-4000-8000-000000000092"}))
        p.unroute("**/api/employer/contacts/import")
        def expired_retry(route):
            import_posts.append(route.request.post_data_json)
            route.fulfill(status=503 if len(import_posts)==1 else 409,json={"error":"SERVICE_UNAVAILABLE" if len(import_posts)==1 else "IMPORT_REVIEW_EXPIRED"})
        p.route("**/api/employer/contacts/import",expired_retry)
        paste_input.fill("First name,Last name\nRetry,Fixture")
        read_button.click()
        mapping.get_by_role("button",name="Preview mapped employees").click()
        preview.locator("[name=include]").check()
        p.locator("#liveImportCheck").click()
        expect(p.locator("#liveImportCommit")).to_be_enabled()
        p.locator("#liveImportCommit").click()
        expect(p.locator("#liveImportCommitStatus")).to_contain_text("Import not confirmed.")
        p.locator("#liveImportCommit").click()
        expect(import_status).to_contain_text("An earlier unconfirmed attempt may have saved contacts.")
        assert len(import_posts)==2 and import_posts[0]==import_posts[1]
        assert not p.locator("#liveImportDirectoryReview").is_visible()
        assert preview.locator("[data-import-field=first]").is_enabled()
        p.unroute("**/api/employer/contacts/import-preview")
        p.unroute("**/api/employer/contacts/import")
        p.route("**/api/employer/contacts/import",unexpected_import)
        import_posts.clear()
        paste_input.fill('First name,Last name\n"Unclosed,Sample')
        assert not mapping.is_visible()
        read_button.click()
        assert import_status.inner_text() == "Unclosed quoted field."
        file_input.set_input_files({"name":"not-supported.xlsm","mimeType":"application/octet-stream","buffer":b"fixture"})
        read_button.click()
        assert "not both" in import_status.inner_text()
        paste_input.fill("")
        read_button.click()
        expect(import_status).to_contain_text("Choose an XLSX, CSV or TSV file.")
        assert not mapping.is_visible()

        def workbook(formula=False, corrupt=False, wide=False, macro=False, multiple=False, external=False):
            # Real OOXML ZIP with shared and inline strings, no external assets.
            stream=io.BytesIO()
            ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
            rns="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
            cell='<c r="B2" t="inlineStr"><is><t>Sample</t></is></c>'
            if formula:
                cell='<c r="B2"><f>1+1</f><v>2</v></c>'
            if wide:
                cell='<c r="CW2" t="inlineStr"><is><t>Sample</t></is></c>'
            with zipfile.ZipFile(stream,"w",compression=zipfile.ZIP_DEFLATED) as z:
                content_type="application/vnd.ms-excel.sheet.macroEnabled.main+xml" if macro else "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"
                z.writestr("[Content_Types].xml",f'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/xl/workbook.xml" ContentType="{content_type}"/></Types>')
                second='<sheet name="Extra" sheetId="2" r:id="rId2"/>' if multiple else ''
                z.writestr("xl/workbook.xml",f'<workbook xmlns="{ns}" xmlns:r="{rns}"><sheets><sheet name="Employees" sheetId="1" r:id="rId1"/>{second}</sheets></workbook>')
                if external:
                    z.writestr("xl/externalLinks/externalLink1.xml",'<externalLink/>')
                z.writestr("xl/_rels/workbook.xml.rels",f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{rns}/worksheet" Target="worksheets/employees.xml"/></Relationships>')
                z.writestr("xl/sharedStrings.xml",f'<sst xmlns="{ns}"><si><t>First name</t></si><si><t>Last name</t></si><si><t>Élise</t></si></sst>')
                z.writestr("xl/worksheets/employees.xml",f'<worksheet xmlns="{ns}"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c>{cell}</row></sheetData></worksheet>')
            data=bytearray(stream.getvalue())
            if corrupt:
                # Damage the first central directory CRC, leaving its local header intact.
                index=data.index(b"PK\x01\x02")
                data[index+16]^=1
            return bytes(data)
        for options, expected in [({}, "1 employee rows read locally."),({"formula":True},"Formula cells are not supported."),({"corrupt":True},"Unsupported or malformed Excel workbook."),({"wide":True},"Maximum 100 columns."),({"macro":True},"Unsupported or malformed Excel workbook."),({"multiple":True},"exactly one worksheet"),({"external":True},"Unsupported or malformed Excel workbook.")]:
            file_input.set_input_files({"name":"employees.xlsx","mimeType":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","buffer":workbook(**options)})
            read_button.click()
            expect(import_status).to_contain_text(expected)
            assert mapping.is_visible() == (not options)
            assert not import_posts
        # A delayed browser file read cannot restore a cleared draft.
        file_input.set_input_files({"name":"employees.csv","mimeType":"text/csv","buffer":b"First name,Last name\nA,B"})
        p.evaluate("""()=>{const original=File.prototype.arrayBuffer; File.prototype.arrayBuffer=function(){const file=this;return new Promise(resolve=>{window.finishImportRead=()=>{File.prototype.arrayBuffer=original;resolve(original.call(file));};});};}""")
        read_button.click()
        expect(import_status).to_contain_text("Reading data on this device")
        p.locator("#liveImportClear").click()
        p.evaluate("async()=>{window.finishImportRead();await new Promise(r=>setTimeout(r,50));}")
        assert not mapping.is_visible()
        assert not import_status.inner_text()
        paste_input.fill("First name,Last name\nA,B")
        read_button.click()
        mapping.wait_for(state="visible")
        p.locator("#liveAccountMenu summary").click()
        p.locator(".live-nav [data-live-view=overview]").click()
        p.locator("#live-panel-overview").wait_for(state="visible")
        p.locator("#liveAccountMenu summary").click()
        p.locator(".live-nav [data-live-view=people]").click()
        p.locator("#live-panel-people").wait_for(state="visible")
        p.locator("#liveOpenImport").click()
        assert not mapping.is_visible()
        assert not paste_input.input_value()
        assert not import_posts
        p.locator("#liveImportDetails summary").click()
        p.unroute("**/api/employer/contacts/import")
        # Phase 3C: displayed-only selection, accessible bulk review, optional
        # missing-email save, unchanged idempotent retry, and conflict recovery.
        bulk_contacts = [
            {"id":"00000000-0000-4000-8000-000000000001","version":"1","first_name":"Alex","last_name":"Sample","email":"alex@example.invalid","department":"Warehouse","location":"Training site"},
            {"id":"00000000-0000-4000-8000-000000000002","version":"3","first_name":"Morgan","last_name":"Sample-With-A-Long-Hyphenated-Name","email":None,"department":"Safety","location":None},
        ]
        p.unroute("**/api/employer/contacts?*")
        p.route("**/api/employer/contacts?*",lambda request:request.fulfill(json={"contacts":bulk_contacts,"total":2}))
        p.locator("#liveEmployerClearFilters").click()
        p.wait_for_function("document.querySelectorAll('#liveEmployerRows tbody input[type=checkbox]').length===2")
        p.locator("#liveEmployerSelectAll").check()
        assert p.locator("#liveEmployerAssignSelected").is_visible()
        p.locator("#liveEmployerSearch input[name=search]").fill("Alex")
        expect(p.locator("#liveEmployerAssignSelected")).to_be_disabled()
        p.locator("#liveEmployerSearch input[name=search]").fill("")
        p.locator("#liveEmployerSelectAll").check()
        p.locator("#liveEmployerAssignSelected").press("Enter")
        p.wait_for_selector("#liveBulkEnrollment:visible")
        assert not p.locator("#liveEnrollment").is_visible()
        assert p.locator("#liveBulkRows .live-bulk-row").count()==2
        assert p.locator("#liveBulkRows input[type=email]").count()==1
        p.locator("#liveBulkReviewButton").click()
        assert not p.locator("#liveBulkReview").is_visible()
        p.locator("#liveBulkRows input[type=email]").fill("morgan@example.invalid")
        assert not p.locator("#liveBulkRows input[type=checkbox]").is_checked()
        p.locator("#liveBulkRows input[type=checkbox]").check()
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        p.add_script_tag(path="node_modules/axe-core/axe.min.js")
        issues=p.evaluate("async()=> (await axe.run('#liveBulkEnrollment')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        p.locator("#liveBulkReviewButton").press("Enter")
        p.wait_for_selector("#liveBulkReview:visible")
        assert "2 enrollment requests" in p.locator("#liveBulkSummary").inner_text()
        assert p.locator("#liveBulkReviewHeading").evaluate("(el)=>document.activeElement===el")
        capture("employer-bulk-assignment")
        submissions=[]
        def bulk_prepare(request):
            data=request.request.post_data_json
            submissions.append(data)
            if len(submissions)==1:
                return request.fulfill(status=503,json={"error":"SERVICE_UNAVAILABLE"})
            if len(submissions)==3:
                return request.fulfill(status=409,json={"error":"ENROLLMENT_CONFLICT"})
            return request.fulfill(json={"paymentRequired":True,"requests":[{"requestKey":t["requestKey"],"id":"fixture-"+str(i)} for i,t in enumerate(data["targets"])]})
        p.route("**/api/employer/enrollment/bulk",bulk_prepare)
        p.locator("#liveBulkConfirm").click()
        p.get_by_text("Preparation not confirmed.",exact=False).wait_for()
        assert p.locator("#liveBulkEdit").is_disabled()
        assert p.locator("#liveBulkRows input[type=email]").is_disabled()
        p.locator("#liveBulkConfirm").click()
        p.wait_for_selector("#liveBulkResult:visible")
        assert submissions[0]==submissions[1]
        assert submissions[0]["course"]=="ground"
        assert [t["id"] for t in submissions[0]["targets"]]==[c["id"] for c in bulk_contacts]
        assert [t["version"] for t in submissions[0]["targets"]]==["1","3"]
        assert [t["email"] for t in submissions[0]["targets"]]==["alex@example.invalid","morgan@example.invalid"]
        assert [t["saveEmail"] for t in submissions[0]["targets"]]==[False,True]
        assert len({t["requestKey"] for t in submissions[0]["targets"]})==2
        assert "2 enrollment requests were prepared" in p.locator("#liveBulkResultText").inner_text()
        p.wait_for_selector("#liveEmployerRows table",state="attached")
        p.locator("#liveBulkResult a[href='#employer-live-people']").press("Enter")
        p.wait_for_selector("#liveEmployerRows table",state="visible")
        expect(p.locator("#liveEmployerAssignSelected")).to_be_disabled()
        p.locator("#liveEmployerRows tbody input[type=checkbox]").first.check()
        p.locator("#liveEmployerAssignSelected").click()
        p.wait_for_selector("#liveBulkEnrollment:visible")
        assert p.locator("#liveBulkRows .live-bulk-row").count()==1
        p.locator("#liveBulkReviewButton").click()
        p.locator("#liveBulkEdit").click()
        assert not p.locator("#liveBulkReview").is_visible()
        p.locator("#liveBulkReviewButton").click()
        p.locator("#liveBulkConfirm").click()
        p.get_by_text("No new requests were created by this batch.",exact=False).wait_for()
        assert p.locator("#liveBulkConfirm").is_disabled()
        assert not p.locator("#liveBulkResult").is_visible()
        # Leaving or refreshing never persists the selected employee data.
        p.locator("#liveBulkEnrollment a[href='#employer-live-people']").first.press("Enter")
        p.wait_for_selector("#liveEmployerRows table",state="visible")
        expect(p.locator("#liveEmployerAssignSelected")).to_be_disabled()
        # Cancelling bulk mode must preserve the normal single-assignment
        # department suggestions even without refreshing the directory.
        p.locator("#live-panel-people .live-head-actions [data-live-view=assign]").click()
        p.wait_for_selector("#liveEnrollment:visible")
        assert p.locator("#liveEnrollmentDepartments option").all_text_contents()==["Safety","Warehouse"]
        p.locator("#liveAccountMenu summary").click()
        p.locator(".live-nav [data-live-view=people]").click()
        p.wait_for_selector("#liveEmployerRows table",state="visible")
        p.locator("#liveEmployerSelectAll").check()
        p.locator("#liveEmployerAssignSelected").click()
        p.wait_for_selector("#liveBulkEnrollment:visible")
        p.reload()
        p.wait_for_selector("#liveEnrollment:visible")
        assert not p.locator("#liveBulkEnrollment").is_visible()
        assert p.locator("#liveBulkRows .live-bulk-row").count()==0
        p.locator("#liveAccountMenu summary").click()
        p.locator(".live-nav [data-live-view=people]").click()
        p.wait_for_selector("#liveEmployerRows table",state="visible")
        p.unroute("**/api/employer/contacts?*")
        p.route("**/api/employer/contacts?*",filtered_contacts)
        p.locator("#liveEmployerClearFilters").click()
        p.wait_for_function("document.querySelectorAll('#liveEmployerRows tbody input[type=checkbox]').length===1")
        # Verify the remaining live views, direct routes and responsive containment.
        p.locator("#live-panel-people .live-head-actions [data-live-view=assign]").click()
        p.wait_for_selector("#liveEnrollment:visible")
        assert p.locator("#liveEnrollment").is_visible()
        # Both prefixes drive an accessible editable combobox, with DOM focus
        # retained on the active input and distinct matching identities.
        name_first=p.locator("#liveEnrollment input[name=first]")
        name_last=p.locator("#liveEnrollment input[name=last]")
        email_field=p.locator("#liveEnrollment input[name=email]")
        department_field=p.locator("#liveEnrollment input[name=department]")
        options=p.locator("#liveSuggestions [role=option]")
        # Empty live regions remain in the accessibility tree, even before
        # announcing new suggestion results. They do not occupy layout space.
        assert p.locator(".live-suggestion-area").evaluate("(el)=>getComputedStyle(el).display!=='none' && getComputedStyle(el).position==='absolute'")
        suggest_calls=[]
        delayed_suggestions=[]
        fixture_contacts=[
            {"first_name":"Alex","last_name":"Sample","email":"alex@example.invalid","department":"Warehouse"},
            {"first_name":"Alex","last_name":"Sample","email":"another@example.invalid","department":"Safety"}
        ]
        def suggest(request):
            params=parse_qs(urlsplit(request.request.url).query,keep_blank_values=True)
            suggest_calls.append(params)
            if params.get("first")==["Stale"]:
                delayed_suggestions.append(request)
                return
            prefix_first=params.get("first",[""])[0].lower()
            prefix_last=params.get("last",[""])[0].lower()
            matches=[c for c in fixture_contacts if c["first_name"].lower().startswith(prefix_first) and c["last_name"].lower().startswith(prefix_last)]
            request.fulfill(json={"contacts":matches})
        p.route("**/api/employer/contacts/suggest?*",suggest)
        email_field.fill("manual@example.invalid")
        department_field.fill("Safety")
        name_last.fill("Sa")
        options.nth(1).wait_for(state="visible")
        assert suggest_calls[-1]=={"first":[""],"last":["Sa"]}
        assert name_last.get_attribute("aria-expanded")=="true"
        assert name_first.get_attribute("aria-expanded")=="false"
        assert email_field.input_value()=="manual@example.invalid"
        assert department_field.input_value()=="Safety"
        name_last.press("ArrowDown")
        assert name_last.evaluate("(el)=>document.activeElement===el")
        assert name_last.get_attribute("aria-activedescendant")==options.first.get_attribute("id")
        assert options.first.get_attribute("aria-selected")=="true"
        name_last.press("ArrowUp")
        assert options.nth(1).get_attribute("aria-selected")=="true"
        name_last.press("Escape")
        assert not p.locator("#liveSuggestions").is_visible()
        assert name_last.get_attribute("aria-expanded")=="false"
        assert name_last.get_attribute("aria-activedescendant") is None
        assert name_last.input_value()=="Sa"
        with p.expect_request(lambda req: "contacts/suggest?" in req.url and parse_qs(urlsplit(req.url).query).get("first")==["Stale"]):
            name_first.fill("Stale")
        name_first.fill("Al")
        options.nth(1).wait_for(state="visible")
        assert suggest_calls[-1]=={"first":["Al"],"last":["Sa"]}
        assert delayed_suggestions
        with p.expect_response(lambda res: "contacts/suggest?" in res.url and parse_qs(urlsplit(res.url).query).get("first")==["Stale"]):
            delayed_suggestions[0].fulfill(json={"contacts":[{"first_name":"Stale","last_name":"Record","email":"stale@example.invalid","department":"Wrong"}]})
        assert options.all_text_contents()==["Alex Sample — alex@example.invalid — Warehouse","Alex Sample — another@example.invalid — Safety"]
        assert name_first.get_attribute("role")=="combobox"
        assert name_first.get_attribute("aria-controls")=="liveSuggestions"
        p.add_script_tag(path="node_modules/axe-core/axe.min.js")
        issues=p.evaluate("async()=> (await axe.run('#liveEnrollment')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        capture("employer-autocomplete")
        # Pointer selection disambiguates same-name rows; editing an autofilled
        # identity removes only data copied from that former contact.
        options.nth(1).click()
        assert email_field.input_value()=="another@example.invalid"
        assert department_field.input_value()=="Safety"
        name_first.fill("Other")
        assert email_field.input_value()==""
        assert department_field.input_value()==""
        email_field.fill("manual@example.invalid")
        department_field.fill("Safety")
        name_first.fill("Al")
        options.nth(1).wait_for(state="visible")
        assert email_field.input_value()=="manual@example.invalid"
        name_first.press("ArrowDown")
        assert name_first.evaluate("(el)=>document.activeElement===el")
        name_first.press("Enter")
        assert name_last.input_value()=="Sample"
        assert email_field.input_value()=="alex@example.invalid"
        assert department_field.input_value()=="Warehouse"
        assert email_field.evaluate("(el)=>document.activeElement===el")
        assert not p.locator("#liveSuggestions").is_visible()
        assert p.locator("#liveEnrollmentDepartments option").all_text_contents()==["Safety","Warehouse"]
        enrollment_contact = {"id": "00000000-0000-4000-8000-000000000001", "version": "1", "first_name": "Alex", "last_name": "Sample", "email": "alex@example.invalid", "department": "Warehouse"}
        def enrollment_match(route):
            data = route.request.post_data_json
            if data["first"] == "Alex" and data["last"] == "Sample":
                exact = data["email"] == enrollment_contact["email"]
                route.fulfill(json={"exact": enrollment_contact if exact else None, "matches": [] if exact else [enrollment_contact]})
            else:
                route.fulfill(json={"exact": None, "matches": []})
        requests = []
        def prepare_enrollment(route):
            data = route.request.post_data_json
            duplicate = any(all(previous[key] == data[key] for key in ("first", "last", "email", "course")) and previous["requestKey"] != data["requestKey"] for previous in requests)
            requests.append(data)
            if len(requests)==1:
                route.fulfill(status=503,json={"error":"SERVICE_UNAVAILABLE"})
                return
            if duplicate:
                route.fulfill(status=409, json={"error": "ENROLLMENT_CONFLICT"})
                return
            route.fulfill(json={"id": "fixture-enrollment", "paymentRequired": True})
        p.route("**/api/employer/contacts/enrollment-match", enrollment_match)
        p.route("**/api/employer/enrollment", prepare_enrollment)
        p.locator("#liveEnrollment button[type=submit]").click()
        p.wait_for_selector("#liveEnrollmentReview:visible")
        assert not p.locator("#liveContactResolution").is_visible()
        assert p.locator("#liveEnrollmentStatus").evaluate("(el)=>getComputedStyle(el).display!=='none'")
        assert "will be reused" in p.locator("#liveEnrollmentMatch").inner_text()
        p.locator("#liveEnrollment input[name=email]").fill("new@example.invalid")
        assert not p.locator("#liveEnrollmentReview").is_visible()
        p.locator("#liveEnrollment button[type=submit]").click()
        p.wait_for_selector("#liveContactResolution:visible")
        assert not p.locator("#liveEnrollmentConfirm").is_enabled()
        assert "same name" in p.locator("#liveEnrollmentMatch").inner_text()
        assert p.locator("#liveEnrollmentResolution option").all_text_contents() == ["Choose an option", "Save as new contact", "Continue without saving", "Update existing: Alex Sample — alex@example.invalid — Warehouse"]
        capture("employer-contact-resolution")
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        p.locator("#liveEnrollmentResolution").select_option("update:0")
        p.locator("#liveEnrollment input[name=department]").fill("Safety")
        assert not p.locator("#liveEnrollmentReview").is_visible()
        p.locator("#liveEnrollment button[type=submit]").click()
        p.wait_for_selector("#liveContactResolution:visible")
        assert not p.locator("#liveEnrollmentConfirm").is_enabled()
        p.locator("#liveEnrollmentResolution").select_option("update:0")
        p.locator("#liveEnrollmentConfirm").click()
        p.get_by_text("Preparation not confirmed. Retry the same request",exact=False).wait_for()
        assert name_first.is_disabled() and name_last.is_disabled() and email_field.is_disabled() and department_field.is_disabled()
        assert p.locator("#liveEnrollmentResolution").is_disabled()
        assert p.locator("#liveEnrollment button[type=submit]").is_disabled()
        # Returning via Employees/Assign training preserves the same frozen
        # request; bulk assignment may not silently replace an uncertain one.
        p.locator("#liveAccountMenu summary").click()
        p.locator(".live-nav [data-live-view=people]").click()
        p.wait_for_selector("#liveEmployerRows table",state="visible")
        p.locator("#liveEmployerSelectAll").check()
        p.locator("#liveEmployerAssignSelected").click()
        p.wait_for_selector("#liveEnrollmentReview:visible")
        assert not p.locator("#liveBulkEnrollment").is_visible()
        assert email_field.is_disabled()
        p.locator("#liveEnrollmentConfirm").click()
        p.wait_for_selector("#liveEnrollmentReview", state="hidden")
        assert requests[0]==requests[1]
        assert not email_field.is_disabled()
        p.wait_for_selector("#liveEmployerRows table", state="attached")
        assert requests[-1]["resolution"] == {"action":"update","id":enrollment_contact["id"],"version":"1"}
        assert requests[-1]["department"] == "Safety"
        p.unroute("**/api/employer/contacts/suggest?*")
        p.route("**/api/employer/contacts/suggest?*", lambda request: request.fulfill(json={"contacts": []}))
        p.locator("#liveEnrollment input[name=first]").fill("Jamie")
        p.locator("#liveEnrollment input[name=last]").fill("Example")
        p.locator("#liveEnrollment input[name=email]").fill("jamie@example.invalid")
        p.locator("#liveEnrollment button[type=submit]").click()
        p.wait_for_selector("#liveEnrollmentReview:visible")
        assert "jamie@example.invalid" in p.locator("#liveEnrollmentSummary").inner_text()
        assert p.locator("#liveReviewHeading").evaluate("(el)=>document.activeElement===el")
        assert p.locator("#liveEnrollmentResolution option").all_text_contents() == ["Choose an option", "Save as new contact", "Continue without saving"]
        assert not p.locator("#liveEnrollmentConfirm").is_enabled()
        capture("employer-assignment")
        p.locator("#liveEnrollmentResolution").select_option("skip")
        p.locator("#liveEnrollmentConfirm").click()
        p.wait_for_selector("#liveEnrollmentReview", state="hidden")
        p.wait_for_selector("#liveEmployerRows table", state="attached")
        assert requests[-1]["resolution"] == {"action":"skip"}
        p.locator("#liveEnrollment input[name=first]").fill("Jamie")
        p.locator("#liveEnrollment input[name=last]").fill("Example")
        p.locator("#liveEnrollment input[name=email]").fill("jamie@example.invalid")
        p.locator("#liveEnrollment button[type=submit]").click()
        p.wait_for_selector("#liveContactResolution:visible")
        p.locator("#liveEnrollmentResolution").select_option("save")
        p.locator("#liveEnrollmentConfirm").click()
        p.get_by_text("An enrollment request already exists for this employee and course. No new request was created.", exact=True).wait_for(state="visible")
        assert not p.locator("#liveEnrollmentReview").is_visible()
        # Phase 6F: fixture-only company profile; no real account details or passwords.
        company_profile={"company":"Example Training Company","version":"1","email":"fixture-owner@example.invalid"}
        company_posts=[]
        settings_auth=[]
        def profile_response(route):
            if route.request.method=="GET":
                route.fulfill(json=company_profile)
                return
            payload=route.request.post_data_json
            assert set(payload)=={"company","version"}
            company_posts.append(payload)
            if payload["version"]!=company_profile["version"]:
                route.fulfill(status=409,json={"error":"PROFILE_CONFLICT"})
                return
            company_profile.update(company=payload["company"],version=str(int(company_profile["version"])+1))
            route.fulfill(json={"company":company_profile["company"],"version":company_profile["version"]})
        def settings_reauth(route):
            payload=route.request.post_data_json
            assert set(payload)=={"password"}
            settings_auth.append(payload["password"]=="fixture-current-password")
            route.fulfill(json={"authenticated":settings_auth[-1]})
        p.route("**/api/employer/profile",profile_response)
        p.route("**/api/employer/reauthenticate",settings_reauth)
        p.locator("#liveAccountMenu summary").click()
        p.click(".live-nav [data-live-view=settings]")
        p.wait_for_selector("#liveDepartment:visible")
        assert p.locator(".live-nav [data-live-view=settings]").get_attribute("aria-current") == "page"
        assert p.locator("#liveDepartment select[name=previous] option").all_text_contents() == ["Select a department", "Safety", "Warehouse"]
        capture("employer-settings")
        p.go_back()
        p.wait_for_selector("#liveEnrollment:visible")
        p.go_forward()
        p.wait_for_selector("#liveDepartment:visible")
        p.reload()
        p.wait_for_selector("#liveDepartment:visible")
        assert p.locator(".live-nav [data-live-view=settings]").get_attribute("aria-current") == "page"
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        # Phase 6E: synthetic purchase history fixtures; no live checkout or processor calls.
        purchases=[]
        purchase_requests=[]
        order_requests=[]
        purchase_base={"course":"ground","currency":"usd","amountMinor":25000,"createdAt":"2026-12-25T10:00:00Z","paidAt":None,"refundRecordedAt":None}
        pending={**purchase_base,"id":"00000000-0000-4000-8000-000000001101","employeeName":"Pending Fixture","status":"pending"}
        paid={**purchase_base,"id":"00000000-0000-4000-8000-000000001102","employeeName":"Paid Fixture","status":"paid","paidAt":"2026-12-25T11:00:00Z"}
        refunded={**purchase_base,"id":"00000000-0000-4000-8000-000000001103","employeeName":"Refund Fixture","course":"air","status":"refunded","paidAt":"2026-12-25T11:00:00Z","refundRecordedAt":"2026-12-26T11:00:00Z"}
        review={**purchase_base,"id":"00000000-0000-4000-8000-000000001104","employeeName":"Review Fixture","course":"sea","status":"review","paidAt":"2026-12-25T11:00:00Z"}
        order_overrides={}
        def purchase_listing(route):
            params={k:v[0] for k,v in parse_qs(urlsplit(route.request.url).query,keep_blank_values=True).items()}
            assert set(params)=={"search","course","status","limit","offset"}
            purchase_requests.append(params)
            matches=[row for row in purchases if (not params["course"] or params["course"]==row["course"]) and (not params["status"] or params["status"]==row["status"])
                and (not params["search"] or params["search"].lower() in (row["employeeName"]+" "+row["id"]).lower())]
            start=int(params["offset"])
            route.fulfill(json={"total":len(matches),"orders":matches[start:start+int(params["limit"])],"retrievedAt":"2026-12-27T12:00:00Z"})
        def purchase_detail(route):
            params={k:v[0] for k,v in parse_qs(urlsplit(route.request.url).query).items()}
            assert set(params)=={"id"}
            order_requests.append(params["id"])
            row=next(r for r in purchases if r["id"]==params["id"])
            route.fulfill(json={"order":{**order_overrides.get(row["id"],row),"company":"Fixture <img src=/unexpected onerror=alert(1)>"},"retrievedAt":"2026-12-27T12:00:00Z"})
        p.route("**/api/employer/purchases?*",purchase_listing)
        p.route("**/api/employer/purchase-order?*",purchase_detail)
        assert not purchase_requests
        p.get_by_role("link",name="View purchase history").press("Enter")
        expect(p.locator("#livePurchaseStatus")).to_have_text("No stored orders yet. Enrollment requests alone are not purchases.")
        assert p.url.endswith("#employer-live-purchases")
        assert p.locator("#live-heading-purchases").evaluate("el=>el===document.activeElement")
        purchases.extend([paid,pending,refunded,review])
        purchase_filters=p.locator("#livePurchaseFilters")
        purchase_filters.get_by_role("button",name="Apply filters").click()
        expect(p.locator("#livePurchaseStatus")).to_contain_text("1–4 of 4 orders")
        expect(p.locator("#livePurchaseRows")).to_contain_text("Payment confirmed")
        expect(p.locator("#livePurchaseRows")).to_contain_text("Payment pending")
        expect(p.locator("#livePurchaseRows")).to_contain_text("Full refund recorded")
        expect(p.locator("#livePurchaseRows")).to_contain_text("Payment review needed")
        assert not order_requests
        paid_button=p.locator("#livePurchaseRows .live-purchase-row").filter(has_text="Paid Fixture").get_by_role("button")
        paid_button.press("Enter")
        expect(p.locator("#livePurchaseDetailStatus")).to_have_text("Current order retrieved.")
        expect(p.locator("#livePurchaseFields")).to_contain_text("$250.00 USD")
        expect(p.locator("#livePurchaseFields")).to_contain_text("Fixture <img src=/unexpected onerror=alert(1)>")
        assert p.locator("#livePurchaseFields img").count()==0
        payment_download=p.locator("#livePurchaseDownload")
        expect(payment_download).to_be_visible()
        payment_url=payment_download.get_attribute("href")
        with p.expect_download() as payment_file:
            payment_download.click()
        assert payment_file.value.suggested_filename=="payment-record-"+paid["id"]+".html"
        payment_html=Path(payment_file.value.path()).read_text(encoding="utf-8")
        assert "Payment record" in payment_html and "$250.00 USD" in payment_html and paid["id"] in payment_html
        assert "not an invoice, tax document or payment processor-issued receipt" in payment_html
        assert "&lt;img src=/unexpected" in payment_html and "<img src=/unexpected" not in payment_html and "<script" not in payment_html
        p.add_script_tag(path="node_modules/axe-core/axe.min.js")
        issues=p.evaluate("async()=> (await axe.run('#live-panel-purchases')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        capture("employer-purchase-history")
        p.locator("#livePurchaseClose").press("Enter")
        assert paid_button.evaluate("el=>el===document.activeElement")
        assert not p.evaluate("async url=>{try{await fetch(url);return true}catch{return false}}",payment_url)
        for name in ("Pending Fixture","Review Fixture"):
            p.locator("#livePurchaseRows .live-purchase-row").filter(has_text=name).get_by_role("button").click()
            expect(p.locator("#livePurchaseDetailStatus")).to_have_text("Current order retrieved.")
            expect(payment_download).to_be_hidden()
            p.locator("#livePurchaseClose").click()
        p.locator("#livePurchaseRows .live-purchase-row").filter(has_text="Refund Fixture").get_by_role("button").click()
        expect(payment_download).to_be_visible()
        refund_html=payment_download.evaluate("async a=>await (await fetch(a.href)).text()")
        assert "Full refund recorded" in refund_html and "not proof of an active paid enrollment" in refund_html
        refund_url=payment_download.get_attribute("href")
        purchase_filters.locator("[name=status]").select_option("paid")
        expect(p.locator("#livePurchaseDetail")).to_be_hidden()
        assert not p.evaluate("async url=>{try{await fetch(url);return true}catch{return false}}",refund_url)
        purchase_filters.get_by_role("button",name="Apply filters").click()
        expect(p.locator("#livePurchaseStatus")).to_contain_text("1–1 of 1 order")
        assert purchase_requests[-1]["status"]=="paid"
        order_overrides[paid["id"]]={**paid,"status":"review"}
        p.locator("#livePurchaseRows button").click()
        expect(p.locator("#livePurchaseDetailStatus")).to_contain_text("Order status changed")
        expect(payment_download).to_be_hidden()
        p.locator("#livePurchaseClose").click()
        order_overrides.clear()
        p.locator("#livePurchaseClear").click()
        expect(p.locator("#livePurchaseStatus")).to_contain_text("1–4 of 4 orders")
        purchases.extend([{**pending,"id":f"00000000-0000-4000-8000-{1200+i:012d}","employeeName":f"Page Fixture {i}"} for i in range(22)])
        purchase_filters.get_by_role("button",name="Apply filters").click()
        expect(p.locator("#livePurchaseStatus")).to_contain_text("1–25 of 26 orders")
        p.locator("#livePurchaseNext").click()
        expect(p.locator("#livePurchaseStatus")).to_contain_text("26–26 of 26 orders")
        expect(p.locator("#livePurchaseNext")).to_be_disabled()
        expect(p.locator("#livePurchaseStatus")).to_be_focused()
        assert purchase_requests[-1]["offset"]=="25"
        p.locator("#livePurchasePrevious").click()
        expect(p.locator("#livePurchaseStatus")).to_contain_text("1–25 of 26 orders")
        p.get_by_role("link",name="Back to settings").click()
        expect(p.locator("#livePurchaseDetail")).to_be_hidden()
        expect(p.locator("#live-panel-purchases")).to_be_hidden()
        assert p.locator("#livePurchaseRows").count()==1
        assert p.locator("#livePurchaseRows button:visible").count()==0
        expect(p.locator("#liveDepartment")).to_be_visible()
        # Phase 8A: enable only the browser fixture, never the live payment service.
        expect(p.locator("#liveCheckout")).to_be_hidden()
        purchases[:]=[paid,pending,refunded,review]
        checkout_ready={"id":"00000000-0000-4000-8000-000000002101","employee":"Alexandria Long Fixture Employee Name "+"W"*90,"course_key":"ground","amount":25000,"state":"ready"}
        checkout_pending={**checkout_ready,"id":"00000000-0000-4000-8000-000000002102","employee":"Pending Checkout Fixture","state":"pending"}
        checkout_data=[checkout_ready,checkout_pending]
        checkout_available=[False]
        checkout_posts=[]
        checkout_response=[None]
        def checkout_listing(route):
            params=parse_qs(urlsplit(route.request.url).query)
            assert set(params)=={"offset"}
            start=int(params["offset"][0])
            route.fulfill(json={"configured":True,"available":checkout_available[0],"live":False,"total":len(checkout_data),"requests":checkout_data[start:start+25]})
        def checkout_post(route):
            assert route.request.method=="POST"
            payload=route.request.post_data_json
            checkout_posts.append(payload)
            assert payload=={"requestId":checkout_ready["id"],"expectedAmount":25000}
            if checkout_response[0] is None:
                route.fulfill(status=409,json={"error":"CHECKOUT_CONFLICT"})
            else:
                route.fulfill(json=checkout_response[0])
        p.route("**/api/employer/checkout-requests?*",checkout_listing)
        p.route("**/api/employer/checkout",checkout_post)
        p.evaluate("window.__HAZMAT_PAYMENTS_LIVE__=true")
        p.get_by_role("link",name="View purchase history").click()
        checkout_status=p.locator("#liveCheckoutStatus")
        expect(checkout_status).to_contain_text("Checkout is unavailable")
        expect(p.locator("#liveCheckoutMode")).to_be_hidden()
        checkout_available[0]=True
        p.locator("#liveCheckoutRefresh").click()
        expect(checkout_status).to_have_text("1–2 of 2 requests awaiting payment.")
        expect(p.locator("#liveCheckoutMode")).to_contain_text("Stripe test mode")
        expect(p.locator("#liveCheckoutRows")).to_contain_text("Ready for checkout")
        expect(p.locator("#liveCheckoutRows")).to_contain_text("Payment pending")
        expect(p.locator("#liveCheckoutRows")).to_contain_text("$250.00 USD")
        expect(p.locator("#liveCheckoutRows button")).to_have_count(2)
        p.add_script_tag(path="node_modules/axe-core/axe.min.js")
        issues=p.evaluate("async()=> (await axe.run('#liveCheckout')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        capture("employer-checkout")
        original_viewport=p.viewport_size
        for checkout_width in (320,768):
            p.set_viewport_size({"width":checkout_width,"height":original_viewport["height"]})
            assert p.locator("#liveCheckoutRows").evaluate("""el=>[...el.querySelectorAll('.live-checkout-row')].every(row=>{
              const rect=row.getBoundingClientRect(),button=row.querySelector('button').getBoundingClientRect();
              return row.scrollWidth<=row.clientWidth+1 && button.left>=rect.left-1 && button.right<=rect.right+1 && button.height>=43;
            })"""),checkout_width
            if checkout_width==320:
                assert p.locator("#liveCheckoutRows").evaluate("el=>[...el.querySelectorAll('.live-checkout-row')].every(row=>Math.abs(row.querySelector('button').getBoundingClientRect().width-row.clientWidth)<=2)")
        p.set_viewport_size(original_viewport)
        pay_button=p.locator("#liveCheckoutRows button").first
        pay_button.click()
        expect(checkout_status).to_contain_text("The order changed or requires payment reconciliation")
        expect(pay_button).to_be_enabled()
        checkout_response[0]={"url":"https://checkout.stripe.com/c/pay/fixture","amountMinor":25000,"currency":"usd","live":True}
        pay_button.click()
        expect(checkout_status).to_have_text("Checkout is unavailable. No payment has been confirmed.")
        assert p.url.endswith("#employer-live-purchases") and len(checkout_posts)==2
        checkout_data.extend([{**checkout_pending,"id":f"00000000-0000-4000-8000-{2200+i:012d}"} for i in range(24)])
        p.locator("#liveCheckoutRefresh").click()
        expect(checkout_status).to_have_text("1–25 of 26 requests awaiting payment.")
        p.locator("#liveCheckoutNext").click()
        expect(checkout_status).to_have_text("26–26 of 26 requests awaiting payment.")
        expect(p.locator("#liveCheckoutNext")).to_be_disabled()
        expect(checkout_status).to_be_focused()
        p.locator("#liveCheckoutPrevious").click()
        expect(checkout_status).to_have_text("1–25 of 26 requests awaiting payment.")
        checkout_data[:]=[checkout_ready,checkout_ready]
        p.locator("#liveCheckoutRefresh").click()
        expect(checkout_status).to_have_text("Checkout requests unavailable. Refresh to retry.")
        expect(p.locator("#liveCheckoutRows button")).to_have_count(0)
        checkout_data.clear()
        p.locator("#liveCheckoutRefresh").click()
        expect(checkout_status).to_have_text("No training requests awaiting payment.")
        p.get_by_role("link",name="Back to settings").click()
        expect(p.locator("#liveCheckout")).to_be_hidden()
        p.evaluate("window.__HAZMAT_PAYMENTS_LIVE__=false")
        p.unroute("**/api/employer/checkout-requests?*")
        p.unroute("**/api/employer/checkout")
        p.unroute("**/api/employer/purchases?*")
        p.unroute("**/api/employer/purchase-order?*")
        # Profile update, stale revision and password clearing.
        profile_form=p.locator("#liveCompanyProfile")
        profile_status=p.locator("#liveCompanyProfileStatus")
        profile_name=profile_form.locator("[name=company]")
        profile_password=profile_form.locator("[name=password]")
        profile_save=p.locator("#liveCompanySave")
        expect(profile_form).to_be_visible()
        expect(profile_name).to_have_value("Example Training Company")
        expect(p.locator("#liveCompanyEmail")).to_have_text("fixture-owner@example.invalid")
        expect(profile_save).to_be_disabled()
        profile_name.fill("Updated <Fixture Company>")
        expect(profile_save).to_be_disabled()
        profile_password.fill("wrong-fixture-password")
        profile_save.click()
        expect(profile_status).to_contain_text("Password verification failed")
        assert not company_posts
        expect(profile_password).to_have_value("")
        profile_password.fill("fixture-current-password")
        profile_save.click()
        expect(profile_status).to_have_text("Company profile saved.")
        expect(p.locator("#liveEmployerCompany")).to_have_text("Updated <Fixture Company>")
        assert company_posts==[{"company":"Updated <Fixture Company>","version":"1"}]
        expect(profile_password).to_have_value("")
        expect(profile_save).to_be_disabled()
        company_profile.update(company="Changed in another session",version="3")
        profile_name.fill("Stale edit")
        profile_password.fill("fixture-current-password")
        profile_save.click()
        expect(profile_status).to_contain_text("Company profile changed")
        expect(profile_name).to_have_value("Changed in another session")
        expect(profile_password).to_have_value("")
        expect(p.locator("#liveEmployerCompany")).to_have_text("Changed in another session")
        p.add_script_tag(path="node_modules/axe-core/axe.min.js")
        issues=p.evaluate("async()=> (await axe.run('#live-panel-settings')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        capture("employer-company-profile")
        # Phase 6G: count-first emergency deletion; cancel, wrong password, stale count, success.
        deletion_count=[2]
        deletion_posts=[]
        def deletion_preview(route):
            route.fulfill(json={"count":deletion_count[0]})
        def deletion_commit(route):
            payload=route.request.post_data_json
            assert set(payload)=={"confirmation","expectedCount"} and payload["confirmation"]=="DELETE"
            deletion_posts.append(payload)
            if payload["expectedCount"]!=deletion_count[0]:
                route.fulfill(status=409,json={"error":"CONTACT_CONFLICT"})
                return
            deleted=deletion_count[0]
            deletion_count[0]=0
            route.fulfill(json={"deleted":deleted})
        p.route("**/api/employer/contact-deletion-preview",deletion_preview)
        p.route("**/api/employer/contacts/delete-all",deletion_commit)
        deletion_form=p.locator("#liveEmployerDeleteAll")
        deletion_status=p.locator("#liveDeleteStatus")
        deletion_confirm=p.locator("#liveDeleteConfirm")
        p.locator("#liveDataManagement summary").click()
        expect(p.locator("#liveDeleteCount")).to_have_text("2 employee entries will be removed from the directory.")
        expect(deletion_form).to_be_visible()
        expect(deletion_confirm).to_be_disabled()
        deletion_form.locator("[name=confirmation]").fill("delete")
        deletion_form.locator("[name=password]").fill("fixture-current-password")
        expect(deletion_confirm).to_be_disabled()
        deletion_form.locator("[name=confirmation]").fill("DELETE")
        p.once("dialog",lambda dialog:dialog.dismiss())
        deletion_confirm.click()
        assert not deletion_posts
        expect(deletion_form.locator("[name=password]")).to_have_value("")
        deletion_form.locator("[name=confirmation]").fill("DELETE")
        deletion_form.locator("[name=password]").fill("wrong-fixture-password")
        p.once("dialog",lambda dialog:dialog.accept())
        deletion_confirm.click()
        expect(deletion_status).to_contain_text("Password verification failed")
        assert not deletion_posts
        expect(p.locator("#liveDeleteCount")).to_have_text("2 employee entries will be removed from the directory.")
        capture("employer-data-management")
        issues=p.evaluate("async()=> (await axe.run('#liveDataManagement')).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
        assert not issues,(width,issues)
        deletion_count[0]=3
        deletion_form.locator("[name=confirmation]").fill("DELETE")
        deletion_form.locator("[name=password]").fill("fixture-current-password")
        p.once("dialog",lambda dialog:dialog.accept())
        deletion_confirm.click()
        expect(deletion_status).to_contain_text("contact count changed")
        expect(p.locator("#liveDeleteCount")).to_have_text("3 employee entries will be removed from the directory.")
        assert deletion_posts==[{"confirmation":"DELETE","expectedCount":2}]
        expect(deletion_form.locator("[name=password]")).to_have_value("")
        expect(deletion_confirm).to_be_disabled()
        # The fixture directory reflects deletion only after an accepted receipt.
        p.route("**/api/employer/contacts?*",lambda route:route.fulfill(json={"contacts":[],"total":0}))
        deletion_form.locator("[name=confirmation]").fill("DELETE")
        deletion_form.locator("[name=password]").fill("fixture-current-password")
        p.once("dialog",lambda dialog:dialog.accept())
        deletion_confirm.click()
        expect(deletion_status).to_contain_text("3 employee entries removed.")
        expect(p.locator("#liveDeleteCount")).to_have_text("No employees to remove from the directory.")
        expect(deletion_form).to_be_hidden()
        assert deletion_posts[-1]=={"confirmation":"DELETE","expectedCount":3}
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        p.locator("#liveDataManagement summary").click()
        expect(p.locator("#liveDeleteCount")).to_have_text("")
        profile_name.fill("Unsaved name")
        profile_password.fill("fixture-current-password")
        p.locator("#liveAccountMenu summary").click()
        p.locator(".live-nav [data-live-view=people]").click()
        expect(profile_password).to_have_value("")
        p.locator("#liveAccountMenu summary").click()
        p.locator(".live-nav [data-live-view=settings]").click()
        expect(profile_name).to_have_value("Changed in another session")
        assert p.locator("#liveDataManagement").get_attribute("open") is None
        p.unroute("**/api/employer/contact-deletion-preview")
        p.unroute("**/api/employer/contacts/delete-all")
        p.unroute("**/api/employer/reauthenticate")
        # Empty directory must offer setup actions, not irrelevant table controls.
        p.unroute("**/api/employer/contacts?*")
        p.route("**/api/employer/contacts?*", lambda request: request.fulfill(json={"contacts": [], "total": 0}))
        p.unroute("**/api/employer/overview")
        empty_overview = {"contacts": 0, "totals": {"requests": 0, "granted": 0, "unissued": 0, "revoked": 0},
                          "courses": [{"course": key, "requests": 0, "granted": 0, "unissued": 0, "revoked": 0} for key in ("ground","air","sea")], "training": {"started": 0, "completed": 0, "unknown": 0}, "external": {"total":0,"past":0,"today":0,"future":0,"review":0}, "renewals":{"asOf":"2026-12-26","past":0,"today":0,"future":0,"review":0,"next":[]}, "recent": []}
        p.route("**/api/employer/overview", lambda request: request.fulfill(json=empty_overview))
        # A hash-only navigation retains the authenticated workspace and cached totals.
        # Reload to initialize the workspace against the new empty fixture.
        p.goto(base+"#employer-live")
        p.reload()
        p.wait_for_selector("#liveOverviewSetup:visible")
        p.wait_for_function("document.querySelector('#liveOverviewRequests').textContent === '0'")
        assert p.locator("#liveOverviewCourses progress").count() == 0
        assert p.locator("#liveOverviewCompleted").inner_text() == "0"
        for state in ("Past","Today","Future","Review"):
            assert p.locator("#liveOverviewRenewal"+state).inner_text() == "0"
        assert p.get_by_text("No verified completions with planning dates yet.",exact=True).is_visible()
        assert p.locator("#liveOverviewStarted").inner_text() == "0"
        assert p.locator("#liveOverviewUnknown").inner_text() == "0"
        assert p.get_by_text("No enrollment requests yet. Use Assign training to prepare a request.", exact=True).is_visible()
        assert p.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        capture("employer-empty-overview")
        p.click("[data-live-setup=add]")
        p.wait_for_selector("#liveEmployerContact:visible")
        assert not p.locator("#liveDirectoryResults").is_visible()
        assert p.locator("#liveDirectoryEmpty").is_visible()
        capture("employer-empty-directory")
        # An initial directory outage must not disable the authenticated
        # workspace or its independent session-expiry polling.
        p.unroute("**/api/employer/contacts?*")
        p.route("**/api/employer/contacts?*",lambda route:route.fulfill(status=503,json={"error":"SERVICE_UNAVAILABLE"}))
        # Shorten only the existing polling interval in this isolated page.
        p.add_init_script("""const nativeSetInterval = window.setInterval; window.setInterval=(callback,ms,...args)=>nativeSetInterval(callback,ms===30000?150:ms,...args);""")
        session_calls=[]
        expire_session=[False]
        def polling_session(route):
            session_calls.append(route.request.url)
            if expire_session[0]:
                route.fulfill(status=401,json={"error":"UNAUTHENTICATED"})
            else:
                route.fulfill(json={"company":"Example Training Company"})
        p.unroute("**/api/employer/session")
        p.route("**/api/employer/session",polling_session)
        p.goto(base+"#employer-live-people")
        p.reload()
        # The retry action exists even when the initial directory load failed.
        expect(p.locator("#liveDirectoryRetry")).to_be_visible()
        expect(p.locator("#liveEmployerRows table")).to_have_count(0)
        expect(p.locator("#liveDirectoryEmpty")).to_be_hidden()
        expire_session[0]=True
        expect(p.locator("#liveEmployerDirectory")).to_be_hidden()
        expect(p.locator("#liveEmployerCompany")).to_have_text("Employer Dashboard")
        assert len(session_calls)>=2
        p.unroute("**/api/employer/session")
        p.unroute("**/api/employer/contacts?*")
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



