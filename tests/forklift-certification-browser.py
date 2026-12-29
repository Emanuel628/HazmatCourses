"""Employer certification UI fixtures; durable SQL behavior tested separately."""
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

base=os.environ.get("COURSE_URL","http://127.0.0.1:3000")
scope="00000000-0000-4000-8000-000000000001"
practical="00000000-0000-4000-8000-000000000002"
evaluation="00000000-0000-4000-8000-000000000003"
date="2026-01-01"

with sync_playwright() as w:
    browser=w.chromium.launch()
    for width in (390,1360):
        page=browser.new_page(viewport={"width":width,"height":850})
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        state={"status":"certification_pending","canCertify":True,"certified":False,"authorized":False,"asOf":date,"nextEvaluationOn":"2029-01-01","practicalId":practical,"evaluationId":evaluation}
        history=[]
        def api(route):
            name=urlparse(route.request.url).path.removeprefix("/api/employer/")
            if name=="session":
                return route.fulfill(json={"authenticated":True,"company":"Fixture employer"})
            if name=="forklift-scopes":
                return route.fulfill(json={"records":[{"id":scope,"operatorName":"Fixture Operator","equipmentScope":"Sit-down truck","workplaceScope":"Warehouse A","workflowAvailable":True,"practical":{"id":practical,"date":date},"evaluation":{"id":evaluation,"practicalId":practical,"outcome":"competent","nextEvaluationOn":"2029-01-01"},"certificationState":state}],"hasMore":False,"practicalEnabled":True,"certificationEnabled":True})
            if name=="forklift-history":
                return route.fulfill(json={"records":history,"hasMore":False,"certificationEnabled":True})
            if name.startswith("forklift-certification/"):
                data=route.request.post_data_json
                assert data["scopeId"]==scope
                action=name.split("/")[-1]
                if action=="certify":
                    assert data["practicalId"]==practical and data["evaluationId"]==evaluation and data["attested"] and data["person"]=="Fixture Representative"
                    state.update(status="authorization_pending",canCertify=False,certified=True,certificationId=data["requestId"])
                    history.append({"id":data["requestId"],"kind":"certification_recorded","occurredOn":date,"evidence":{"input":data,"record":{"operatorName":"Fixture Operator","employerName":"Fixture employer","equipmentScope":"Sit-down truck","workplaceScope":"Warehouse A","theoryDate":date,"theoryProvider":"Fixture provider","trainingDate":date,"trainerName":"Fixture Trainer","evaluationDate":date,"evaluatorName":"Fixture Evaluator","nextEvaluationOn":"2029-01-01","certifiedBy":data["person"],"certifiedOn":date}}})
                elif action=="authorize":
                    assert data["certificationId"]==state["certificationId"] and data["attested"]
                    state.update(status="authorized",authorized=True,authorizationId=data["requestId"])
                else:
                    assert action=="refresher" and data["trigger"]=="accident_near_miss" and data["reason"]
                    state.update(status="refresher_required",authorized=False,certified=False,refresherId=data["requestId"],refresherDate=date,refresherReason=data["reason"])
                return route.fulfill(json={"eventId":data["requestId"]})
            return route.fulfill(status=503,json={"error":"SERVICE_UNAVAILABLE"})
        page.route("**/api/employer/**",api)
        page.goto(base+"/app#employer-live")
        page.get_by_role("button",name="View forklift records").click()
        assert not page.get_by_role("button",name="Grant employer authorization").count()
        page.get_by_role("button",name="Record employer certification").click()
        editor=page.locator("#liveForkliftEditor")
        editor.locator('[name="person"]').fill("Fixture Representative")
        editor.locator('[name="attested"]').check()
        editor.get_by_role("button",name="Save record").click()
        page.get_by_text("Employer authorization pending",exact=True).wait_for()
        page.get_by_role("button",name="Grant employer authorization").click()
        editor.locator('[name="attested"]').check()
        editor.get_by_role("button",name="Save record").click()
        page.get_by_text("Authorized for this scope",exact=True).wait_for()
        page.get_by_role("button",name="View evidence history for Fixture Operator",exact=False).click()
        page.get_by_text("Employer certification details",exact=True).click()
        link=page.get_by_role("link",name="Open printable employer certification")
        assert link.get_attribute("href").startswith("blob:")
        with page.expect_popup() as popup:
            link.click()
        record=popup.value
        record.get_by_role("heading",name="Employer forklift certification record").wait_for()
        record.get_by_text("Fixture Trainer",exact=True).wait_for()
        record.get_by_text("Fixture Evaluator",exact=True).wait_for()
        record.close()
        page.get_by_role("button",name="Record refresher trigger").click()
        editor.locator('[name="trigger"]').select_option("accident_near_miss")
        editor.locator('[name="reason"]').fill("Near miss fixture")
        editor.get_by_role("button",name="Save record").click()
        page.get_by_text("Refresher training required — not authorized",exact=True).wait_for()
        assert not page.get_by_role("button",name="Grant employer authorization").count()
        assert not page.get_by_role("button",name="Resolve refresher requirement").count()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        page.close()
    browser.close()
print("Employer certification browser fixtures passed")
