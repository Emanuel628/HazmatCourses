from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf

with sync_playwright() as w:
 b=w.chromium.launch(channel="chrome",headless=True)
 p=b.new_page(viewport={"width":390,"height":840})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.set_default_timeout(5000)
 p.set_default_navigation_timeout(30000)
 def pdf(name,count):
  data=p.pdf(format='Letter',print_background=True,prefer_css_page_size=True,margin={k:'0.6in' for k in ['top','bottom','left','right']})
  with pymupdf.open(stream=data,filetype='pdf') as doc:
   print(name,len(doc),[len(x.get_text()) for x in doc])
   for i,page in enumerate(doc):
    page.get_pixmap(matrix=pymupdf.Matrix(.55,.55)).save('work/'+name[:3]+str(i)+'.png')
   assert len(doc)==count
  if name!='Test':Path(name).write_bytes(data)
 p.goto(Path("Instructor.html").resolve().as_uri())
 pdf("Lesson Plan and Employer Forms.pdf",10)
 p.add_init_script("window.printRequests=0;window.print=()=>window.printRequests++")
 p.context.set_offline(True)
 p.goto(Path("Course.html").resolve().as_uri())
 def click(title):p.get_by_role('button',name=title,exact=True).click()
 def width():assert p.evaluate('document.documentElement.scrollWidth<=390'),p.inner_text('h1')
 assert not errors,errors
 width()
 click("Review entire course")
 assert p.locator('main li button').count()==50
 p.locator('main li button').last.click()
 assert p.is_visible('#assessment') and p.is_visible('#entry')
 click('Open practice →')
 click('Open workbook case →')
 assert p.is_visible('#rubric section')
 click('Course plan')
 click('Review final exam')
 assert p.locator('main section').count()==40
 assert not p.evaluate('ready()')
 p.locator('main button').first.click()
 click('Exit review')
 click("Print workbook")
 pdf('Learner Workbook.pdf',11)
 p.evaluate("document.querySelector('#book')?.remove();window.printRequests=0;results()")
 assert not p.locator('.certificate').count()
 p.fill('input[name=person]','Sample Learner')
 p.fill('input[name=org]','Training Site')
 p.check('input[name=remember]')
 click('Start course →')
 for i in range(11):
  if i:click('Continue')
  n=p.evaluate('units['+str(i)+'].pages.length')
  for j in range(n):
   width()
   assert p.inner_text('h1')==p.evaluate(f'units[{i}].pages[{j}].heading')
   if p.locator('#experiment').count():
    before=p.inner_text('#experiment .response')
    p.locator('#experiment input').first.press('Home')
    if before==p.inner_text('#experiment .response'):p.locator('#experiment input').first.press('End')
    assert before!=p.inner_text('#experiment .response')
   assert not p.is_visible('#assessment')
   p.click('#walkNext')
   p.click('#walkNext')
   d=p.evaluate(f'units[{i}].pages[{j}].demo')
   if i==5 and j==0:
    assert p.locator('#cells button:visible').count()==6
    p.click('#columns')
    assert p.locator('#cells button:visible').count()==14
    p.select_option('#chemical','1')
    p.locator('#cells button').nth(3).click()
    assert 'UN1219' in p.inner_text('#paperLine')
   p.locator('#guided button').nth(d['pick']).click()
   for val in ['incorrect',d['answer'].split('|')[0]]:
    p.fill('#entry',val)
    p.click('#transfer .primary')
    assert p.is_visible('#assessment')==(val!='incorrect')
   answers=p.evaluate(f'units[{i}].pages[{j}].check')
   p.locator('#options').get_by_role('button',name=answers[2],exact=True).click()
   assert p.locator('#move .primary').is_enabled()
   assert not p.evaluate(f'state.passed.includes(id({i},{j}))')
   p.locator('#options').get_by_role('button',name=answers[1],exact=True).click()
   p.locator('#move .primary').click()
  assert p.locator('#work').is_enabled()
  keys=p.evaluate(f'labs[{i}].at(-1)')
  if i==8:
   p.select_option(".math select","5")
   p.fill(".math input","20")
   p.click(".math button")
  else:
   if i==1:keys=list(range(9))
   elif type(keys)==int:keys=[(keys+1)%3,keys]
   for idx in keys:p.locator(".tiles button").nth(idx).click()
  width()
  assert p.evaluate("Array.from(document.images).every(x=>x.naturalWidth>0)")
  p.click('#work')
  width()
  p.locator('textarea').first.fill('Test note')
  click('Compare my work')
  assert not p.locator('#rubric button').count()
  for k,answer in enumerate(p.evaluate(f'gates[{i}].map(x=>x[1])')):
   p.locator('#caseChecks input').nth(k).fill(answer)
  click('Compare my work')
  click('I reviewed my work →')
  if i==1:
   p.reload()
   click('Resume course')
   assert p.evaluate("state.notes['1-0']==='Test note' && state.passed.length===9")
  print('Passed module',i+1,flush=True)
 initial=p.evaluate("JSON.stringify(state)")
 def answer_round(count,wrong):
  assert p.evaluate("order.length")==count
  assert p.evaluate("new Set(order).size===order.length")
  if count<40:
   assert p.evaluate("JSON.stringify([...order].sort())===JSON.stringify(examPolicy.score(answerKey,state.attempts).missed.sort())")
  for j in range(count):
   answer=p.evaluate('exam[order[step]]['+str(3 if j<wrong else 2)+']')
   click(answer)
  width()
  assert p.locator("#answerList section").count()==40
  assert p.locator("#answerList .bad").count()==wrong
  assert p.locator("#answerList .good").count()==40-wrong
  assert str(40-wrong)+' of 40 correct' in p.inner_text("main")
  assert p.locator(".certificate").count()==int(wrong<=8)
  assert p.locator("button",has_text="Retest missed").count()==(0 if wrong<=8 else 2)
  print("Round verified",count,"items,",wrong,"missed",flush=True)
 click('Start final exam')
 answer_round(40,10)
 click('Review answers')
 click('Incorrect (10)')
 assert p.locator('#answerList section').count()==10
 assert p.evaluate("state.attempts[0].slice(0,10).every(([id,v],i)=>{const t=document.querySelectorAll('#answerList section')[i].innerText;return t.includes(v)&&t.includes(exam[id][2])})")
 click('Correct (30)')
 assert p.locator('#answerList section').count()==30
 p.locator('#answerList button').first.click()
 click('Back to results')
 p.locator("button",has_text="Retest missed").first.click()
 answer_round(10,9)
 assert p.evaluate("printRequests")==0
 p.reload()
 click('Resume course')
 assert '77.5%' in p.inner_text('h1')
 p.locator("button",has_text="Retest missed").first.click()
 answer_round(9,8)
 assert '32 / 40 correct (80%)' in p.inner_text('.certificate')
 assert 'Attempt 3' in p.inner_text('#answerList')
 assert p.evaluate("printRequests")==1
 p.reload()
 click('Resume course')
 assert '32 / 40 correct (80%)' in p.inner_text('.certificate')
 assert p.evaluate("printRequests")==0
 p.evaluate("test()")
 assert p.locator('.certificate').count()==1
 for misses in [1,8]:
  p.evaluate("(s)=>{state=JSON.parse(s);menu()}",initial)
  click('Start final exam')
  answer_round(40,misses)
 assert not errors,errors
 assert 'Sample Learner' in p.inner_text('.certificate')
 assert p.evaluate("printRequests")==2
 click("Print certificate or save PDF")
 assert p.evaluate("printRequests")==3
 pdf('Sample Certificate.pdf',1)
 with pymupdf.open('Sample Certificate.pdf') as cert:
  text=cert[0].get_text()
  assert '80%' in text and 'Answer review' not in text
 p.evaluate("state.student='W'.repeat(70);state.company='W'.repeat(70);results()")
 pdf('Test',1)
 b.close()
