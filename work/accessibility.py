"""Offline accessibility regression checks for the student and instructor experiences."""
from pathlib import Path
from playwright.sync_api import sync_playwright

failures=set()
count=0
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(channel="chrome")
    page=browser.new_page(viewport={"width":320,"height":800}, reduced_motion="reduce")
    page.context.set_offline(True)
    page.set_default_timeout(6000)
    page.set_default_navigation_timeout(30000)
    page.on("pageerror",lambda e: failures.add(str(e)))
    js=page.evaluate
    def open_file(name):
        page.goto(Path(name).resolve().as_uri())
        page.add_script_tag(path="node_modules/axe-core/axe.min.js")
    def scan(label):
        global count
        count+=1
        js("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
        if js("document.documentElement.scrollWidth>innerWidth"):
            failures.add(label+" horizontal overflow")
        issues=js("""async()=> (await axe.run()).violations.map(v=>
           [v.id,v.nodes[0].target.join(' '),v.nodes[0].failureSummary])""")
        for rule,element,detail in issues:
            failures.add(rule+' '+element+' '+detail)
    def enlarged():
        js("""()=>{document.documentElement.style.fontSize='200%';
            document.documentElement.dataset.spaced='';
            document.documentElement.dataset.contrast=''}""")
    def standard():
        js("""()=>{document.documentElement.style.fontSize='';
          delete document.documentElement.dataset.spaced;
          delete document.documentElement.dataset.contrast}""")
    def keyboard(key):
        page.keyboard.press(key)
    open_file("Instructor.html")
    scan("Instructor")
    assert js("Array.from(document.querySelectorAll('.scroll-table')).every(t=>t.tabIndex===0)")
    page.locator(".scroll-table").first.focus()
    keyboard("ArrowRight")
    page.wait_for_function("document.querySelector('.scroll-table').scrollLeft>0")
    enlarged()
    scan("Instructor 200%")
    open_file("Course.html")
    scan("Enrollment")
    page.get_by_role('button',name='Review entire course').click()
    scan('Unlocked course plan')
    page.get_by_role('button',name='Review final exam').click()
    scan('Exam preview')
    open_file("Course.html")
    keyboard("Tab")
    assert js("document.activeElement.matches('.skip')")
    keyboard("Enter")
    assert js("document.activeElement.id==='app'")
    page.locator('#displayOptions summary').focus()
    keyboard('Enter')
    page.select_option('#textSize','largest')
    page.check('#spaced')
    page.check('#contrast')
    scan('Reading options')
    open_file('Course.html')
    assert js("document.documentElement.matches('[data-spaced][data-contrast][data-size=largest]')")
    page.locator('#displayOptions summary').click()
    page.click('#resetDisplay')
    assert not js("document.documentElement.matches('[data-spaced],[data-contrast],[data-size]')")
    page.locator('#displayOptions summary').click()
    page.fill('input[name=person]','Keyboard learner')
    page.fill('input[name=org]','Training')
    keyboard('Enter')
    assert js("document.activeElement.tagName==='H1'")
    page.focus('#walkNext')
    keyboard('Enter')
    keyboard('Enter')
    page.locator('#guided button').nth(2).focus()
    keyboard('Enter')
    page.focus('#entry')
    page.keyboard.type('172')
    keyboard('Enter')
    scan('Guided practice')
    page.locator('.atlas summary').click()
    js('Promise.all([...document.images].map(i=>i.decode()))')
    scan('Expanded color charts')
    page.locator('.atlas summary').click()
    page.locator('#options .choice').first.focus()
    keyboard("Space")
    assert js("document.querySelector('#feedback').innerText.length>0")
    if not js('state.passed.length'):
        page.get_by_role('button',name=js('units[0].pages[0].check[1]'),exact=True).focus()
        keyboard('Enter')
    assert js("document.activeElement.matches('#move .primary')")
    keyboard('Enter')
    assert js("document.activeElement.tagName==='H1'")
    js("""()=>{state.passed=units.flatMap((u,i)=>u.pages.map((_,j)=>id(i,j)));
       state.cases=units.map((_,i)=>i);state.labs=state.cases.slice();menu()}""")
    scan('Course plan')
    for i,n in enumerate(js('units.map(u=>u.pages.length)')):
        for j in range(n):
            js(f'page({i},{j})')
            scan(f'Lesson {i+1}.{j+1}')
            enlarged()
            if js("document.documentElement.scrollWidth>innerWidth"):
                failures.add(f'Lesson {i+1}.{j+1} at 200% overflows')
            standard()
        js(f'station({i})')
        scan(f'Station {i+1}')
        enlarged()
        scan(f'Station {i+1} 200%')
        standard()
        js(f'caseFile({i})')
        scan(f'Workbook {i+1}')
    js('test()')
    scan('Exam')
    page.locator('.choice').first.focus()
    keyboard('Enter')
    assert js("step===1 && document.activeElement.tagName==='H1'")
    for missed in [9,8]:
        js("""n=>{state.attempts=[exam.map((q,i)=>[i,q[i<n?3:2]])];
            state.finished=true;state.date='December 20, 2026';results()}""",missed)
        scan('Results')
        page.get_by_role('button',name='Review answers').focus()
        keyboard('Enter')
        assert js("document.activeElement.matches('#review h2')")
        enlarged()
        scan('Results 200%')
        standard()
    page.set_viewport_size({"width":1280,"height":900})
    js('start()')
    scan("Desktop")
    browser.close()
print(count,"axe scans completed")
for issue in sorted(failures):
    print(ascii(issue))
assert not failures
