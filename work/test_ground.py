from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(channel='chrome')
 p=b.new_page(viewport={'width':390,'height':790})
 p.set_default_timeout(4000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 js=p.evaluate
 p.goto(Path('Course.html').resolve().as_uri()+'#ground')
 def scan():
  issues=js("async()=> (await axe.run()).violations.map(v=>[v.id,v.nodes[0].target])")
  if issues:errors.append(issues)
 p.add_script_tag(path='node_modules/axe-core/axe.min.js')
 scan()
 p.click('#ground section button[type=button]')
 scan()
 js('lesson(53,10)')
 assert not js('count49()')
 js('hub()')
 p.fill('#profile input','Sample')
 p.click('#profile button')
 p.click('#ground button.action')
 assert js('record.pos[1]')==1
 js('lesson(1,7)')
 p.fill('textarea','test note')
 p.reload()
 p.click('#profile button')
 assert p.input_value('textarea')=='test note'
 p.add_script_tag(path='node_modules/axe-core/axe.min.js')
 js('lesson(25,5)')
 p.select_option('#chemical','1')
 p.select_option('[aria-label="Visible table columns"]',index=1)
 p.locator('#cells button').nth(8).click()
 p.reload()
 p.click('#profile button')
 p.add_script_tag(path='node_modules/axe-core/axe.min.js')
 assert p.locator('#cells button').nth(8).get_attribute('aria-pressed')=='true'
 assert 'UN1219' in p.inner_text('#paperLine')
 scan()
 p.screenshot(path='work/lesson.png',full_page=True)
 js('lesson(0,11,0);check49(false);check49(true)')
 scan()
 for i in range(54):
  js(r"""i=>{
   const d=lessons[i]
   frames(d).forEach((size,s)=>{
    for(let n=0;n<size;n++){
     lesson(i,s,n)
     if(document.documentElement.scrollWidth>innerWidth)throw Error('overflow '+i+' '+s)
     if(/undefined|\[object Object\]/.test(ground.innerText))throw Error(d.id)
     if(s===5)reveal49(2)
     if(s===11){check49(false);check49(true)}
    }
   })
  }""",i)
 assert js("count49()===54 && !record.rounds.length")
 js('lesson(53,10)')
 scan()
 js('begin49()')
 scan()
 def answer(misses):
  js("""misses=>{const t=record.test;for(let j=0;j<t.ids.length;j++){choose49(Number(t.reverse[j] !== (j<misses)));move49(1)}}""",misses)
 answer(10)
 assert not p.locator('.cert').count()
 js('begin49()')
 assert js('record.test.ids.length')==10
 answer(8)
 assert '80%' in p.inner_text('.cert')
 scan()
 p.pdf(path='work/result.pdf')
 print(errors[:6])
 assert not errors
 print('54 lessons, 108 optional checks, 40 final questions, 10 missed-only retries and 80% certificate passed')
 b.close()
