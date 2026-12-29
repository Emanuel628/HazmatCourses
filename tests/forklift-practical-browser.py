"""Mock employer practical workflow. SQL authorization tested independently."""
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

base=os.environ.get("COURSE_URL","http://127.0.0.1:3000")
contact="00000000-0000-4000-8000-000000000003"
attempt="00000000-0000-4000-8000-000000000004"
date="2026-01-01"
keys=["inspection","controls","travel","loadHandling","pedestrians","parking","energy","siteHazards"]

with sync_playwright() as w:
    browser=w.chromium.launch()
    for width in (390,1360):
        page=browser.new_page(viewport={"width":width,"height":850})
        rows=[]
        submissions=[]
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        def api(route):
            name=urlparse(route.request.url).path.removeprefix("/api/employer/")
            if name=="session":
                return route.fulfill(json={"authenticated":True,"company":"Fixture employer"})
            if name=="forklift-scopes":
                return route.fulfill(json={"records":rows,"hasMore":False,"practicalEnabled":True})
            if name=="forklift-candidates":
                return route.fulfill(json={"records":[{"contactId":contact,"attemptId":attempt,"operatorName":"Fixture Operator","completedOn":date,"revision":"f"*16}],"hasMore":False})
            if name.startswith("forklift-practical/"):
                data=route.request.post_data_json
                action=name.split("/")[-1]
                submissions.append((action,data))
                if action=="scope":
                    assert data["contactId"]==contact and data["attemptId"]==attempt
                    rows.append({"id":data["requestId"],"operatorName":"Fixture Operator","equipmentScope":data["equipmentScope"],"workplaceScope":data["workplaceScope"],"workflowAvailable":True,"practical":None,"evaluation":None})
                    return route.fulfill(json={"scopeId":rows[0]["id"]})
                if action=="practical":
                    if sum(a=="practical" for a,_ in submissions)==1:
                        return route.fulfill(status=503,json={"error":"SERVICE_UNAVAILABLE"})
                    assert submissions[-1]==submissions[-2]
                    assert data["attested"] and data["demonstrations"] and data["exercises"]
                    rows[0]["practical"]={"id":data["requestId"],"date":date,"outcome":"complete","nextEvaluationOn":None}
                    return route.fulfill(json={"eventId":data["requestId"],"outcome":"complete","nextEvaluationOn":None})
                assert set(data["tasks"])==set(keys) and data["tasks"]["travel"]["status"]=="not_observed"
                assert data["practicalId"]==rows[0]["practical"]["id"]
                rows[0]["evaluation"]={"id":data["requestId"],"date":date,"outcome":"needs_reassessment","nextEvaluationOn":None,"practicalId":data["practicalId"]}
                return route.fulfill(json={"eventId":data["requestId"],"outcome":"needs_reassessment","nextEvaluationOn":None})
            return route.fulfill(status=503,json={"error":"SERVICE_UNAVAILABLE"})
        page.route("**/api/employer/**",api)
        page.goto(base+"/app#employer-live")
        page.get_by_role("button",name="View forklift records").click()
        page.get_by_role("button",name="Start practical evaluation").click()
        page.get_by_role("button",name="Fixture Operator — theory passed "+date).click()
        editor=page.locator("#liveForkliftEditor")
        editor.locator('[name="equipmentScope"]').fill("Sit-down truck")
        editor.locator('[name="workplaceScope"]').fill("Warehouse A")
        editor.get_by_role("button",name="Save record").click()
        page.get_by_text("Evaluation scope created.").wait_for()
        assert not page.get_by_role("button",name="Record workplace evaluation").count()
        page.get_by_role("button",name="Record practical training").click()
        for name,value in {"date":date,"person":"Fixture Trainer","qualifications":"Relevant training and experience","demonstrations":"Demonstrated inspection","exercises":"Supervised exercises"}.items():
            editor.locator('[name="'+name+'"]').fill(value)
        editor.locator('[name="attested"]').check()
        editor.get_by_role("button",name="Save record").click()
        page.get_by_text("Save could not be confirmed.",exact=False).wait_for()
        editor.get_by_role("button",name="Save record").click()
        page.get_by_text("Hands-on training recorded.",exact=True).wait_for()
        page.get_by_role("button",name="Record workplace evaluation").click()
        for name,value in {"date":date,"person":"Fixture Evaluator","qualifications":"Relevant training and experience"}.items():
            editor.locator('[name="'+name+'"]').fill(value)
        for key in keys:
            editor.locator('[name="'+key+'"]').select_option("not_observed" if key=="travel" else "competent")
        editor.locator('[name="travelReason"]').fill("Observe travel at next evaluation")
        editor.locator('[name="attested"]').check()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        editor.get_by_role("button",name="Save record").click()
        page.get_by_text("Evaluation recorded; reassessment needed.").wait_for()
        page.get_by_text("Reassessment needed",exact=True).wait_for()
        assert not errors, errors
        page.close()
    browser.close()
print("Employer practical workflow browser fixtures passed")
