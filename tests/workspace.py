"""Exercise real local learners without enrollment or sign-in."""
import os
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

base = os.environ.get('COURSE_URL', 'http://127.0.0.1:3000')
groups = json.loads(Path('courses/ground/curriculum.json').read_text('utf8'))['groups']
with sync_playwright() as w:
    browser = w.chromium.launch(channel=os.environ.get('PLAYWRIGHT_CHANNEL'))
    context = browser.new_context(reduced_motion='reduce')
    context.add_init_script('window.__HAZMAT_EMPLOYER_PRACTICE__=true')
    p = context.new_page()
    p.set_default_timeout(6000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto(base, wait_until='domcontentloaded')
    p.click('header .student-link')
    p.click('#student-login button[type=submit]')
    p.wait_for_selector('#readingProgress')
    assert p.inner_text('.learning-hero [data-percent]') == '0%'
    p.click('.learning-primary')
    p.click('#ground article nav a')
    p.wait_for_selector('#title2')
    p.evaluate('scrollTo(0,410)')
    p.wait_for_function("JSON.parse(localStorage.getItem(bookmark)).scroll===410")
    p.evaluate("location.hash='student-dashboard'")
    p.wait_for_selector('#readingProgress')
    assert p.inner_text('.learning-hero [data-percent]')==str(round(100/sum(len(g.get('required',[]))+bool(g.get('completion')) for g in groups)))+'%'
    assert p.evaluate("Array.from(document.querySelectorAll('#student-dashboard progress'),p=>p.value)") == [round(100/sum(len(g.get('required',[]))+bool(g.get('completion')) for g in groups))]*2
    p.click('.learning-primary')
    p.wait_for_selector('#title2')
    p.wait_for_function("Math.abs(scrollY-410)<3")
    def visit(route):
        p.evaluate('(r)=>location.hash=r',route)
        p.wait_for_selector(f'article[data-route="{route}"]')
    for group in groups:
        for route in group.get('required',[]):
            visit(route)
            p.locator('article:visible nav a').last.click()
        if group.get('completion'):
            visit(group['completion'])
    p.evaluate("location.hash='student-dashboard'")
    p.wait_for_selector('#readingProgress')
    assert p.inner_text('.learning-hero [data-percent]')=='100%'
    assert p.inner_text('[data-lessons]')==f"{sum(bool(g.get('completion')) for g in groups)} / {sum(bool(g.get('completion')) for g in groups)}"
    assert p.locator('#recordLink').get_attribute('hidden') is not None
    assert p.locator('.learning-primary').get_attribute('href')=='#ground-module1-exam'
    visit('ground-module1-exam')
    for q in p.locator('#module1assessment fieldset').all():
        q.locator('input[value="'+q.get_attribute('data-correct')+'"]').check()
    p.click('#module1assessment button[type=submit]')
    p.evaluate("location.hash='student-dashboard'")
    if p.is_visible('#siteMenu') and not p.is_visible('header a[href="#student-records"]'):
        p.click('#siteMenu')
    p.click('header a[href="#student-records"]')
    p.wait_for_url('**/#student-records')
    p.wait_for_selector('#recordLink:visible')
    p.click('#recordLink')
    p.wait_for_selector('#localRecord button')
    ref=p.evaluate('stats(learner).records[0].id')
    p.evaluate("location.hash='team'")
    p.wait_for_selector('#edStats:visible')
    assert p.locator('#edStats dd:first-of-type').all_text_contents()==['1','1','0','0','0']
    p.click('#edNav [data-view=certs]')
    assert 'No course certificates' in p.inner_text('#edCertificates')
    p.click('#edNav [data-view=people]')
    p.click('#localRecords button')
    assert ref in p.inner_text('#edPaper')
    p.click('#edClose')
    assert p.evaluate("document.activeElement.matches('#localRecords button')")
    p.select_option('#edMode','demo')
    p.click('#edNav [data-view=overview]')
    assert p.locator('#edStats dd:first-of-type').all_text_contents()==['24','18','6','3']
    assert '25 days' in p.inner_text('#edRenewals')
    def panel(name):
        p.click(f'#edNav [data-view="{name}"]')
    panel('people')
    assert p.locator('#edContactRows tbody tr').count()==24
    p.click('#edAddContact')
    p.fill('#edDirectoryForm [name=first]','Ana María')
    p.fill('#edDirectoryForm [name=last]',"O'Neill")
    p.fill('#edDirectoryForm [name=department]','Test department')
    p.click('#edDirectoryForm button[type=submit], #edDirectoryForm button.ed-primary')
    p.select_option('#edDepartmentFilter','Test department')
    assert p.locator('#edContactRows tbody tr').count()==1
    p.fill('#edDepartmentName','Warehouse')
    p.click('#edRenameDepartment')
    assert 'cannot be merged' in p.inner_text('#edDirectoryStatus')
    p.fill('#edDepartmentName','Renamed department')
    p.once('dialog',lambda d:d.accept())
    p.click('#edRenameDepartment')
    assert p.input_value('#edDepartmentFilter')=='Renamed department'
    assert p.locator('#edContactRows tbody tr').count()==1
    p.once('dialog',lambda d:d.accept())
    p.click('#edRemoveDepartment')
    assert p.locator('#edContactRows tbody tr').count()==25
    p.fill('#edContactSearch','Ana María')
    assert 'Renamed department' not in p.inner_text('#edContactRows')
    assert p.is_enabled('#edImportContacts')
    p.click('#edContactRows button')
    p.fill('#edDirectoryForm [name=department]','')
    p.click('#edDirectoryForm button.ed-primary')
    p.fill('#edContactSearch','Ana María')
    p.check('#edSelectAll')
    assert p.inner_text('#edSelectionCount')=='1 selected'
    p.fill('#edContactSearch','Miller')
    assert not p.is_visible('#edDeleteContacts')
    p.check('#edSelectAll')
    p.once('dialog',lambda d:d.accept())
    p.click('#edDeleteContacts')
    assert p.locator('#edContactRows tbody tr').count()==0
    p.click('#edContactClear')
    assert p.locator('#edContactRows tbody tr').count()==24
    p.fill('#edSearch','miller')
    assert '72%' in p.inner_text('#edDirectory')
    p.select_option('#edStatus',label='Completed')
    assert 'No matching' in p.inner_text('#edDirectory')
    panel('assign')
    p.fill('#edAssign [name=first]','Mich')
    p.press('#edAssign [name=first]','ArrowDown')
    p.press('#edAssign [name=first]','Enter')
    assert p.input_value('#edAssign [name=last]')=='Rivera'
    p.fill('#edAssign [name=last]','')
    p.fill('#edAssign [name=first]','Demo')
    p.fill('#edAssign [name=last]','Worker')
    p.fill('#edAssign [name=email]','demo@example.com')
    p.click('#edReviewAssignment')
    p.check('#edSaveContactChoice [value=no]')
    p.click('#edConfirmAssignment')
    p.fill('#edAssign [name=first]','demo')
    p.fill('#edAssign [name=last]','worker')
    p.fill('#edAssign [name=email]','demo@example.com')
    p.click('#edReviewAssignment')
    assert 'already' in p.inner_text('#edMessage')
    panel('orders')
    p.click('#edOrders button')
    assert 'Demo Worker' in p.inner_text('#edPaper')
    p.click('#edClose')
    panel('certs')
    p.fill('#edFind','rivera')
    p.click('#edCertificates button')
    assert p.is_disabled('#edEndorse button')
    p.check('#edEndorse input')
    p.click('#edEndorse button')
    with p.expect_download() as cert:
        p.click('#edDownload')
    html=cert.value.path().read_text('utf8')
    assert 'Recorded for illustration' in html and 'NOT VALID FOR COMPLIANCE' in html
    p.emulate_media(media='print')
    assert p.is_visible('#edPaper') and not p.is_visible('#edNav')
    p.emulate_media(media='screen')
    p.click('#edClose')
    panel('settings')
    p.fill('#edSettings [name=company]','Demo Logistics')
    p.fill('#edSettings [name=fullName]','Sam Demo')
    p.fill('#edSettings [name=email]','sam@example.com')
    p.click('#edSettings button')
    p.reload(wait_until='domcontentloaded')
    p.wait_for_selector('#edStats:visible')
    assert p.inner_text('[data-company]')=='My employer'
    p.select_option('#edMode','demo')
    assert p.inner_text('[data-company]')=='Demo Logistics'
    assert p.input_value('#edSettings [name=email]')=='sam@example.com'
    assert p.locator('#edStats dd:first-of-type').all_text_contents()==['25','18','7','3']
    panel('certs')
    p.fill('#edFind','rivera')
    p.click('#edCertificates button')
    assert 'Recorded for illustration' in p.inner_text('#edPaper')
    p.click('#edClose')
    p.fill('#edFind','CHEN')
    assert p.locator('#edCertificates tbody tr').count()==2
    assert 'January 29, 2027' in p.inner_text('#edCertificates')
    p.select_option('#edMode','local')
    assert not p.locator('#lookup').count()
    panel('people')
    p.click('#contactEditor summary')
    p.fill('#edContact [name=student]','Dock 1')
    p.fill('#edContact [name=email]','dock@example.com')
    p.click('#edContact button')
    panel('assign')
    monitor=p.context.new_page()
    monitor.goto(base+'#team', wait_until='domcontentloaded')
    monitor.wait_for_selector('#edStats:visible')
    p.fill('#assignment [name=alias]','Dock 1')
    assert p.input_value('#assignment [name=email]')=='dock@example.com'
    assert p.locator('#localNames option[value="Dock 1"]').count()==1
    assert p.evaluate("""()=>{const controls=[...document.querySelectorAll('#assignment input,#assignment select,#assignment button')]
        const [name,email,course,submit]=controls.map(c=>c.getBoundingClientRect())
        return Math.abs(name.bottom-email.bottom)<1 && Math.abs(course.bottom-submit.bottom)<1 && course.top>=email.bottom}""")
    p.click('#assignment button')
    assert 'mailto:dock@example.com' in p.get_attribute('#inviteActions a','href')
    assert p.get_attribute('#inviteActions a:last-child','href').endswith('/#ground')
    assert p.locator('#roster section').count()==2
    monitor.wait_for_selector('#localSummary tbody tr:nth-child(2)')
    panel('overview')
    assert p.locator('#edStats dd:first-of-type').all_text_contents()==['2','1','0','1','0']
    panel('people')
    p.fill('#edSearch','dock')
    assert p.locator('#edDirectory tbody tr').count()==1
    panel('people')
    p.click('#edDirectory button')
    p.wait_for_selector('#student-dashboard:visible')
    assert p.inner_text('[data-learner]')=='Dock 1'
    assert p.inner_text('.learning-hero [data-percent]')=='0%'
    p.click('.learning-primary')
    p.wait_for_selector('#lesson-title')
    visit('ground-2')
    p.locator('article:visible nav a').last.click()
    p.evaluate("location.hash='team'")
    p.wait_for_selector('#edStats:visible')
    assert p.locator('#edStats dd:first-of-type').all_text_contents()==['2','1','1','0','0']
    monitor.wait_for_function("document.querySelectorAll('#edStats dd:first-of-type')[2].textContent==='1'")
    assert monitor.locator('#edStats dd:first-of-type').all_text_contents()==['2','1','1','0','0']
    monitor.close()
    panel('assign')
    assert p.locator('#localProgram option').count()==6
    for course in ['ground','air','sea','cdl-prep','cdl-practice','forklift']:
        p.fill('#assignment [name=alias]','Dock 1')
        p.select_option('#localProgram',course)
        p.click('#assignment button')
        if course=='ground':
            assert 'already assigned' in p.inner_text('#teamStatus')
    panel('people')
    p.fill('#edSearch','dock')
    assert p.locator('#edDirectory tbody tr').count()==6
    p.select_option('#edCourse',label='IMDG Dangerous Goods Vessel Shipper Training')
    assert p.locator('#edDirectory tbody tr').count()==1
    assert 'Awaiting release' in p.inner_text('#edDirectory')
    p.click('#edDirectory button')
    if p.is_visible('#siteMenu') and not p.is_visible('header a[href="#student-courses"]'):
        p.click('#siteMenu')
    p.click('header a[href="#student-courses"]')
    p.wait_for_url('**/#student-courses')
    p.wait_for_selector('#myAssignments:visible')
    assert p.locator('#myAssignments .course-list-row').count()==6
    p.click('.student-outline > summary')
    assert p.locator('.student-outline details').count()==sum('completion' not in g for g in groups)
    assert p.locator('.student-outline li a').evaluate_all('(links)=>links.map(a=>a.hash.slice(1))')==[g['pages'][0] for g in groups]
    p.evaluate("location.hash='team'")
    panel('assign')
    p.click('#studentList summary')
    p.locator('#roster button').first.click()
    p.wait_for_selector('#student-dashboard:visible')
    assert p.inner_text('.learning-hero [data-percent]')=='100%'
    visit('ground-module1-exam')
    p.click('#module1assessment button[type=reset]')
    assert not p.evaluate('stats(learner).records.length')
    p.evaluate("location.hash='student-signout'")
    p.wait_for_selector('#home:visible')
    p.click('header .student-link')
    p.click('#student-login button[type=submit]')
    p.wait_for_selector('#examNotice',state='attached')
    assert p.is_hidden('#finalStart') and p.is_hidden('#finalStats')
    assert p.is_disabled('#finalStart')
    assert p.locator('#finalStats dd').first.inner_text()=='0'
    # Simulate future content in this browser only.
    # Exercise fail, retry, and pass independently for every available module.
    for group in groups:
        if group.get('completion'):continue
        route=group['pages'][0]
        visit(route)
        form=p.locator('article:visible form')
        for success in (False,True):
            form.evaluate("""(form,success)=>{
              for(const q of form.querySelectorAll('fieldset')){
                const inputs=[...q.querySelectorAll('input')]
                inputs.find(i=>(i.value===q.dataset.correct)===success).click()
              }
              form.requestSubmit()
            }""",success)
            assert ('Passed' if success else 'Failed') in form.locator('[role=status]').last.inner_text()
            assert p.evaluate('r=>reviewed.has(r)',route)==success
            if not success:form.locator('button[type=reset]').click()
    p.goto(base+'#student-dashboard')
    if p.is_visible('#siteMenu') and not p.is_visible('header a[href="#student-progress"]'):
        p.click('#siteMenu')
    p.click('header a[href="#student-progress"]')
    p.wait_for_url('**/#student-progress')
    p.wait_for_selector('#previewComplete')
    assert p.evaluate('stats(learner).records.length===moduleExams.length')
    assert p.locator('#practiceHistory tbody tr').count()==sum(not g.get('completion') for g in groups)
    p.reload()
    p.wait_for_selector('#previewComplete')
    assert p.evaluate('stats(learner).exams.every(e=>e.history.length>=2&&e.passed)')
    fixture = """() => {
      const modules=[[...completionRoutes.keys()]]
      for(let i=1;i<16;i++){
        const route='fixture'+i
        completionRoutes.set(route,[requiredPages[0]])
        reviewed.add(route)
        modules.push([route])
      }
      curriculum.finalExam={modules,questions:Array.from({length:5},(_,i)=>({
        prompt:'Fixture '+i,choices:['A','B'],correct:'A',module:0,explanation:'Fixture explanation'
      }))}
      renderDashboard()
    }"""
    if p.is_visible('#siteMenu') and not p.is_visible('header a[href="#student-progress"]'):
        p.click('#siteMenu')
    p.click('header a[href="#student-progress"]')
    p.wait_for_url('**/#student-progress')
    p.wait_for_selector('#finalStart',state='attached')
    p.evaluate(fixture)
    p.click('#finalStart')
    for i,choice in enumerate('AAABB'):
        p.check(f'#finalPanel input[name=question{i}][value={choice}]')
    p.click('#finalPanel form button')
    assert p.locator('#finalStats dd').all_inner_texts()==['1','60%','60%']
    p.click('#finalPanel button:has-text("Retry missed")')
    assert p.locator('#finalPanel fieldset').count()==2
    p.check('#finalPanel input[name=question3][value=A]')
    p.check('#finalPanel input[name=question4][value=B]')
    p.click('#finalPanel form button')
    assert p.inner_text('#finalState')=='Passed'
    p.reload(wait_until='domcontentloaded')
    p.evaluate(fixture)
    assert p.locator('#finalStats dd').all_inner_texts()==['2','80%','80%']
    p.click('#finalStart')
    assert p.locator('#answerList section').count()==5
    assert not p.locator('#finalPanel button:has-text("Retry missed")').count()
    p.evaluate("location.hash='team'")
    panel('certs')
    assert p.locator('#edCertificates tbody tr').count()==1
    assert 'Not specified' in p.inner_text('#edCertificates')
    assert not errors, errors
    # The previous certificate check leaves the Certificates panel active.
    p.wait_for_selector('#edNav:visible')
    panel('overview')
    p.wait_for_selector('#edStats:visible')
    p.select_option('#edMode','demo')
    panel('assign')
    for email in ['same-one@example.com','same-two@example.com']:
        p.fill('#edAssign [name=first]','Same')
        p.fill('#edAssign [name=last]','Name')
        p.fill('#edAssign [name=email]',email)
        p.click('#edReviewAssignment')
        p.check('#edSaveContactChoice [value=yes]')
        p.click('#edConfirmAssignment')
        assert '1 simulated assignment' in p.inner_text('#edMessage')
    panel('people')
    p.fill('#edContactSearch','Same Name')
    assert p.locator('#edContactRows tbody tr').count()==2
    p.check('#edSelectAll')
    p.click('#edAssignSelected')
    assert p.locator('#edBulkPeople input').count()==2
    p.select_option('#edProgram',index=1)
    p.click('#edReviewAssignment')
    p.click('#edConfirmAssignment')
    assert '2 simulated assignment' in p.inner_text('#edMessage')
    assert 'same-one@example.com' not in p.evaluate("localStorage.getItem('employer-demo-v1')")
    panel('people')
    p.click('#edContactClear')
    p.click('#edImportContacts')
    p.fill('#edImportText','First name,Last name,Email,Department,Salary\n"Test, Jr.",Import,test-import@example.com,Import department,SECRET-SALARY\n"Test, Jr.",Import,test-import@example.com,Import department,SECRET-SALARY\n,Invalid,,,SECRET-SALARY')
    p.click('#edImportMap')
    p.click('#edImportPreview')
    assert '1 new contacts; 2 skipped' in p.inner_text('#edImportStatus')
    assert 'SECRET-SALARY' not in p.inner_text('#edImportReview')
    p.once('dialog',lambda d:d.accept())
    p.click('#edImportConfirm')
    p.fill('#edContactSearch','Test, Jr.')
    assert p.locator('#edContactRows tbody tr').count()==1
    assert 'SECRET-SALARY' not in p.inner_text('#edContactRows')
    assert 'test-import@example.com' not in p.evaluate("JSON.stringify(localStorage)")
    p.click('#edContactClear')
    p.click('#edImportContacts')
    p.fill('#edImportText','Full name,Email\nSame Name,same-three@example.com\nMaría de la Cruz,maria@example.com')
    p.click('#edImportMap')
    p.select_option('#edImportFullName','0')
    p.click('#edImportPreview')
    assert not p.is_checked('#edImportPreviewRows input[aria-label="Import row 2"]')
    assert p.input_value('#edImportPreviewRows input[aria-label="last name for row 3"]')=='de la Cruz'
    p.check('#edImportPreviewRows input[aria-label="Import row 2"]')
    p.once('dialog',lambda d:d.accept())
    p.click('#edImportConfirm')
    p.fill('#edContactSearch','Same Name')
    assert p.locator('#edContactRows tbody tr').count()==3
    p.click('#edImportContacts')
    p.fill('#edImportText','First name,Last name\n"Unclosed,Quote')
    p.click('#edImportMap')
    assert 'Unclosed quoted field' in p.inner_text('#edImportStatus')
    p.click('#edImportCancel')
    from io import BytesIO
    from zipfile import ZipFile, ZIP_DEFLATED
    def workbook_fixture(formula=False):
        buffer=BytesIO()
        with ZipFile(buffer,'w',ZIP_DEFLATED) as z:
            z.writestr('xl/workbook.xml','<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet r:id="rId1"/></sheets></workbook>')
            z.writestr('xl/_rels/workbook.xml.rels','<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
            value='<f>1+1</f><v>2</v>' if formula else '<is><t>Excel</t></is>'
            z.writestr('xl/worksheets/sheet1.xml','<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>First name</t></is></c><c r="B1" t="inlineStr"><is><t>Last name</t></is></c></row><row r="2"><c r="A2" t="inlineStr">'+value+'</c><c r="B2" t="inlineStr"><is><t>Fixture</t></is></c></row></sheetData></worksheet>')
        return buffer.getvalue()
    p.click('#edImportContacts')
    p.set_input_files('#edImportFile',{'name':'fixture.xlsx','mimeType':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','buffer':workbook_fixture()})
    p.click('#edImportMap')
    p.wait_for_selector('#edImportPreview:visible')
    p.click('#edImportPreview')
    assert p.input_value('#edImportPreviewRows input[aria-label="first name for row 2"]')=='Excel'
    p.once('dialog',lambda d:d.accept())
    p.click('#edImportConfirm')
    p.fill('#edContactSearch','Excel Fixture')
    assert p.locator('#edContactRows tbody tr').count()==1
    p.click('#edImportContacts')
    p.set_input_files('#edImportFile',{'name':'formula.xlsx','mimeType':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','buffer':workbook_fixture(True)})
    p.click('#edImportMap')
    p.wait_for_function("document.getElementById('edImportStatus').textContent.includes('Formula cells')")
    p.click('#edImportCancel')

    panel('overview')
    p.click('#edAttention button:has-text("View not started")')
    assert p.input_value('#edStatus')=='Not started'
    p.click('#edClear') if p.is_visible('#edClear') else p.select_option('#edStatus','')
    p.fill('#edSearch','Lisa Chen')
    p.click('#edDirectory button:has-text("View history")')
    assert p.locator('#edHistoryRows tbody tr').count()==2
    p.click('#edHistoryClose')
    p.fill('#edSearch','')
    p.select_option('#edTrainingDepartment','Warehouse')
    assert p.locator('#edDirectory tbody tr').count()>0
    assert 'Sarah Miller' not in p.inner_text('#edDirectory')
    panel('overview')
    assert 'Approaching' in p.inner_text('#edRenewals')
    assert 'Upcoming' in p.inner_text('#edRenewals')
    p.click('#edRenewals button:has-text("Assign renewal") >> nth=0')
    assert p.input_value('#edAssign [name=first]')=='Michael'
    p.fill('#edAssign [name=email]','renewal-fixture@example.com')
    p.click('#edReviewAssignment')
    p.check('#edSaveContactChoice [value=no]')
    p.click('#edConfirmAssignment')
    assert '1 simulated assignment' in p.inner_text('#edMessage')
    panel('overview')
    assert p.is_disabled('#edRenewals button:has-text("Renewal assigned")')
    panel('people')
    p.click('#edContactClear')
    with p.expect_download() as export:
        p.click('#edExportContacts')
    with open(export.value.path(),encoding='utf-8-sig') as f:
        exported=f.read()
    assert exported.startswith('"First name","Last name","Email","Department"')
    assert 'SECRET-SALARY' not in exported
    panel('settings')
    p.click('#edDeleteAll')
    p.fill('#edDeleteAllForm [name=confirmation]','delete')
    p.click('#edDeleteAllForm button[type=submit]')
    assert 'Type DELETE exactly' in p.inner_text('#edDeleteAllStatus')
    p.fill('#edDeleteAllForm [name=confirmation]','DELETE')
    before=p.evaluate("localStorage.getItem('employer-demo-v1')")
    p.once('dialog',lambda d:d.accept())
    p.click('#edDeleteAllForm button[type=submit]')
    assert 'Training records retained' in p.inner_text('#edDeleteAllStatus')
    assert before==p.evaluate("localStorage.getItem('employer-demo-v1')")
    panel('people')
    assert '0 contacts' in p.inner_text('#edContactCount')
    assert p.locator('#edDirectory tbody tr').count()>0
    panel('certs')
    p.fill('#edFind','Michael Rivera')
    p.click('#edCertificates button:has-text("View certificate")')
    assert '49 CFR 172.704(d)' in p.inner_text('#edPaper')
    assert 'Not recorded' in p.inner_text('#edPaper')
    assert 'not an inspection-ready regulatory record' in p.inner_text('#edPaper')
    p.click('#edClose')
    assert not errors, errors
    browser.close()
    print('Student, contact, assignment, practice record and profile separation checks passed.')
