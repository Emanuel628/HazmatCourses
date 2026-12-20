from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
    browser=w.chromium.launch(channel='chrome')
    p=browser.new_page()
    p.set_default_timeout(4500)
    errors=[]
    p.on("pageerror",lambda err:errors.append(str(err)))
    p.goto(Path("Course.html").resolve().as_uri())
    p.add_script_tag(path="node_modules/axe-core/axe.min.js")
    p.keyboard.press("Tab")
    p.keyboard.press("Enter")
    assert p.evaluate("document.activeElement.id==='app'")
    for width in (1360,390,320):
        p.set_viewport_size({"width":width,"height":850})
        p.click('nav a[href="#home"]')
        p.wait_for_selector('#home:visible')
        p.screenshot(path=f"work/site{width}.png",full_page=True)
        for mode in ('standard','large'):
            if mode=='large':
                p.click("footer summary")
                p.select_option("#textSize","largest")
                p.check("#spaced")
                p.check("#contrast")
            for route in ['contact','account','home','courses','ground','ground-2','ground-3','ground-4','ground-4b','ground-5','ground-5b','air','sea']:
                if route in ['air','sea']:
                    p.locator('nav a[href="#home"]').click()
                    p.wait_for_selector('#home:visible')
                if route=='courses':
                    p.evaluate("location.hash='courses'")
                else: p.locator(f'a[href="#{route}"]:visible').first.click()
                if route.startswith('ground-'):
                    p.wait_for_selector('#title'+{'4':'4A','5':'5A'}.get(route[7:],route[7:].upper()),state='visible')
                    for button in p.locator('article:visible button[aria-controls]').all():
                        if button.get_attribute('aria-expanded')=='true':button.click()
                        button.click()
                        assert p.is_visible('#'+button.get_attribute('aria-controls'))
                else: p.wait_for_selector('#'+route,state='visible')
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),(width,mode,route)
                issues=p.evaluate("async()=> (await axe.run()).violations.map(v=>[v.id,v.nodes[0].target])")
                if issues:errors.append((width,mode,route,issues))
        p.click("#resetDisplay")
        p.click("footer summary")
    p.goto(Path('Course.html').resolve().as_uri()+'#ground-5b')
    for i,correct in enumerate(['No','Yes','No']):
        form=p.locator('.pick:visible')
        assert not form.locator('.answer').is_visible()
        for value in ['Yes' if correct=='No' else 'No',correct]:
            form.get_by_label(value,exact=True).check()
            assert not form.locator('.answer').is_visible()
            form.get_by_text('Check Answer').click()
            assert form.locator('.answer strong').inner_text().startswith('Correct' if value==correct else 'Incorrect')
        if i<2:p.click('#nextOrder')
    p.click('#backOrder')
    p.reload()
    assert p.locator('.pick:visible input:checked').input_value()=='Yes'
    p.click('#skipOrders')
    assert p.evaluate("document.activeElement.id==='uncertain'")
    browser.close()
    assert not errors, errors[:4]
    print("78 accessibility and layout checks passed.")
