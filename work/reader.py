from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf
with sync_playwright() as w:
    browser=w.chromium.launch(channel="chrome")
    p=browser.new_page()
    p.goto(Path('Course.html').resolve().as_uri())
    p.evaluate("""() => {
      const hero=document.querySelector('.hero').src
      const paper=(head,body,num)=>'<div class="sheet"><div class="band">WAREHOUSE HAZMAT &nbsp; / &nbsp; 49 CFR <span>WH-49 &nbsp; • &nbsp; 0.4</span></div><main>'+head+body+'</main><div class="foot">Domestic highway &nbsp; • &nbsp; Non-bulk warehouse training &nbsp; / &nbsp; Pilot<span>'+num+' &nbsp; / &nbsp; 101</span></div></div>'
      let num=1,toc='',pages=''
      units.forEach((u,i)=>{
        toc+='<a class="toc" href="#p'+(num+1)+'">'+u.title+'<span>'+(num+1)+'</span></a>'
        u.pages.forEach(({heading,text,refs:r,check,demo:d,index},j)=>{
          num++
          const h='<small id="p'+num+'">Module '+(i+1)+' &nbsp; / &nbsp; Lesson '+(j+1)+' of '+u.pages.length+'</small><h1>'+heading+'</h1>'
          let body=text.map(t=>t.startsWith('> ')?'<aside><small>Worked example</small><p>'+t.slice(2)+'</p></aside>':'<p>'+t+'</p>').join('')
          const fig=visual(i,j).split('<section')[0]
          body+=fig+'<div class="test"><small>Apply the rule</small><h3>'+check[0]+'</h3><p>'+check[1].replace(/[.]$/,'')+'. '+check[4]+'</p></div><footer>49 CFR &nbsp; '+refs(r)+'</footer>'
          pages+=paper(h,body,num)
          num++
          const [s,par,quote]=d.source
          const steps=d.steps.map(([title,reason],n)=>'<h3>'+(n+1)+' · '+title+'</h3><p>'+reason+'</p>').join('')
          const row=index>=22&&index<=26?hmtRows[[0,1,2,0,0][index-22]]:null
          const other=index===22?hmtRows[1]:index===25?hmtRows[3]:null
          const example=row?'<table>'+[0,7].map(k=>'<tr>'+hmtHeaders.slice(k,k+7).map(t=>'<th>'+t+'</th>').join('')+'</tr><tr>'+[row,other].filter(Boolean).map(r=>r.slice(k,k+7).map(t=>'<td>'+t+'</td>').join('')).join('</tr><tr>')+'</tr>').join('')+'</table>':exhibit(index)
          pages+=paper('<small>Module '+(i+1)+' · Lesson '+(j+1)+' · Demonstration</small><h1>'+d.title+'</h1>',
          '<p>'+d.term+'</p>'+example+steps+'<aside>'+link(liveRule(s),'49 CFR § '+s+par)+'<p>“'+quote+'”</p></aside><div class="test"><small>Try a new case</small><p>'+d.task.replace('Switch the table to','Read the second row for')+'</p></div><footer><b>Answer · '+d.answer+'</b> &nbsp; '+d.hint+'</footer>',num)
        })
      })
      document.body.innerHTML=paper('<img class="cover" src="'+hero+'"><footer>'+photoCredit()+'</footer><h1>From order to outbound truck</h1><small>Study guide • 50 lessons</small>','<p>Read each example, cover the answer and explain your decision. Use the interactive course for activities and testing. Site-specific instruction and employer certification are separate.</p>'+toc+'<footer>Rule links open the current eCFR. Review basis • December 17, 2026.</footer>',1)+pages
      document.querySelectorAll('style').forEach(e=>e.remove())
    }""")
    p.add_style_tag(content="""
    @page {size:Letter;margin:0}*{box-sizing:border-box;print-color-adjust:exact}
    body{margin:0;color:#17353a;font:15px/1.48 Arial}
    .sheet{position:relative;width:816px;height:1055px;break-after:page;padding:48px 65px 78px}
    .sheet:last-child{break-after:auto}.band,.foot{letter-spacing:1.1px;font:bold 12px Arial;padding:14px 0;border-top:4px solid #14675f}
    span{float:right}.foot{position:absolute;bottom:25px;width:686px;border-top:1px solid #b6cec8;color:#42716f;font-weight:400}
    h1{font-size:2.05em;line-height:1.11;letter-spacing:-.03em;margin:.35em 0 .55em}h3{margin:.4em 0;font-size:1.07em}
    small{color:#11625d;letter-spacing:1px;font-weight:bold;text-transform:uppercase}
    p{margin:.82em 0}aside,.test{background:#fdf2d9;border-left:5px solid #f3b038;padding:.78em 1em;margin:1em 0}.test{background:#e7f2ef;border-color:#186761}
    aside p,.test p{margin:.32em 0}footer,figcaption{font-size:.86em;color:#406b67}a{color:#14675f}
    .toc{display:block;text-decoration:none;border-bottom:1px solid #b7cec8;padding:5px 0;font-weight:600}
    .cover{width:100%;height:250px;object-fit:contain;margin:6px 0 8px}
    .boardGrid{display:flex;flex-wrap:wrap;justify-content:center}.boardGrid div{width:32%;font-size:13px}.boardGrid figcaption{width:100%}
    .exhibit img{max-width:100%;max-height:195px}.diamond,.diamonds img{clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);height:85px;display:block;margin:auto}
    table{border-collapse:collapse;width:100%;font-size:.93em}caption{background:#163d41;color:white;font-weight:bold;padding:6px}th,td{border-bottom:1px solid #c2d8d2;text-align:left;padding:4px 7px}
    .diamonds{display:flex;justify-content:center;gap:15px;text-align:center;font-size:.86em}.diamonds img{display:block;width:90px;margin:auto}figure{text-align:center;margin:6px}
    """)
    p.evaluate("Promise.all(Array.from(document.images).map(i=>i.decode()))")
    print('Minimum font size',p.evaluate("""()=>Math.min(...[...document.querySelectorAll('main')].map(m=>{
      let size=16
      m.style.fontSize=size+'px'
      while(m.offsetHeight>885&&size>11){size-=0.25;m.style.fontSize=size+'px'}
      if(m.offsetHeight>885)throw Error(m.innerText.slice(0,80))
      return size
    }))"""))
    p.pdf(path='49 CFR Study Guide.pdf',prefer_css_page_size=True,print_background=True)
    browser.close()
doc=pymupdf.open('49 CFR Study Guide.pdf')
assert len(doc)==101
for i in (0,1,2,16,18,46,50,86,100):
    doc[i].get_pixmap(matrix=pymupdf.Matrix(.65,.65)).save('work/Guide'+str(i)+'.png')
