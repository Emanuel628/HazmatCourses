from playwright.sync_api import sync_playwright
from pathlib import Path
from pypdf import PdfReader
import io
with sync_playwright() as w:
 b=w.chromium.launch(channel="chrome",headless=True)
 p=b.new_page(viewport={"width":390,"height":800})
 p.on('pageerror',lambda e:print(e))
 p.set_default_timeout(2000)
 def pdf(name=None):
  data=p.pdf(format="Letter",margin=dict.fromkeys(["top","bottom","left","right"],"0.6in"),print_background=True)
  pages=PdfReader(io.BytesIO(data)).pages
  if name!='Lesson Plan and Employer Forms.pdf': assert len(pages)==1
  for a in pages: print(len(a.extract_text()),ascii(a.extract_text()[:35]))
  if name: Path(name).write_bytes(data)
 p.goto(Path("Instructor.html").resolve().as_uri())
 pdf("Lesson Plan and Employer Forms.pdf")
 p.add_init_script("window.printRequests=0; window.print=()=>window.printRequests++")
 p.context.set_offline(True)
 p.goto(Path("Course.html").resolve().as_uri())
 p.evaluate("results()")
 assert not p.locator(".certificate").count()
 p.locator("input").first.fill("Sample Learner")
 p.locator("input").last.fill("Training Site")
 p.locator("button").click()
 for i in range(11):
  assert p.evaluate('document.documentElement.scrollWidth<=390')
  assert p.evaluate("Array.from(document.images).every(x=>x.naturalWidth>0)")
  keys=p.evaluate("labs["+str(i)+"].at(-1)")
  if i==8:
   p.select_option("select","5")
   p.fill(".math input","20")
   p.click(".math button")
   assert "Correct" in p.inner_text(".response")
  else:
   if i==1:keys=list(range(9))
   elif type(keys)==int:keys=[(keys+1)%3,keys]
   for idx in keys:p.locator(".tiles button").nth(idx).click()
   assert i==1 or 'Correct' in p.inner_text('.response') or 'Sequence complete' in p.inner_text('.response')
   if i==7:p.locator("#studio").screenshot(path='work/mobile.png')
  k=p.evaluate('lessons['+str(i)+'][5]')
  p.locator('.choice').nth(1-k).click()
  assert p.locator("nav .primary").count()==0
  p.locator('.choice').nth(k).click()
  p.locator("nav .primary").click()
 for attempt in range(2):
  for j in range(20):
   p.get_by_text(p.evaluate('exam[step]['+str(3 if j==0 and attempt==0 else 2)+']'),exact=True).click()
  if not attempt:
   assert '19 of 20' in p.inner_text('main')
   assert p.evaluate("printRequests")==0 and not p.locator(".certificate").count()
   p.get_by_text("Review lesson 1",exact=True).click()
   p.get_by_text("Back to results").click()
   p.get_by_text("Retake exam").click()
 assert 'Sample Learner' in p.inner_text('.certificate')
 assert p.evaluate("printRequests")==1
 p.get_by_text("Print certificate or save PDF").click()
 assert p.evaluate("printRequests")==2
 pdf('Sample Certificate.pdf')
 p.evaluate("student='W'.repeat(70);company='W'.repeat(70);results()")
 pdf()
 b.close()
import pymupdf
for f in ['Sample Certificate.pdf','Lesson Plan and Employer Forms.pdf']:
 d=pymupdf.open(f)
 assert len(d)==(1 if 'Sample' in f else 6)
 for i,page in enumerate(d):page.get_pixmap(matrix=pymupdf.Matrix(.65,.65)).save('work/'+f[0]+str(i)+'.png')