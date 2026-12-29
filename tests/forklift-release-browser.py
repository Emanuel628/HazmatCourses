"""Full forklift-page layout smoke. Existing photos only; no fake assets."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

base=os.environ.get("COURSE_URL","http://127.0.0.1:3000")
root=Path(__file__).resolve().parents[1]/"courses"/"forklift"
def key(p):
    return tuple(map(int,p.stem.replace("-",".").split(".")))
paths=sorted((p for p in root.glob("module-0[1-7]/*.html") if p.stem.replace(".","").replace("-","").isdigit()),key=key)
assert len(paths)==209
failures=[]
with sync_playwright() as w:
    browser=w.chromium.launch()
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    for i,p in enumerate(paths):
        path="/courses/forklift/learn/"+p.stem
        page.goto(base+path,wait_until="domcontentloaded")
        page.locator("#forkliftCourse article").wait_for(state="visible")
        issues=page.evaluate("""async()=>{
          const result=[];
          await document.fonts.ready;
          if(document.documentElement.scrollWidth>innerWidth+1)result.push('horizontal overflow '+document.documentElement.scrollWidth);
          if(document.querySelectorAll('#forkliftCourse article h1').length!==1)result.push('missing or duplicate lesson heading');
          for(const img of document.querySelectorAll('#forkliftCourse article img')){
            img.loading='eager';
            try{await img.decode();if(!img.naturalWidth||!img.alt.trim())result.push('invalid image or alt');}catch{result.push('broken image '+img.getAttribute('src'));}
          }
          return result;
        }""")
        if errors or issues:failures.append((p.stem,[*errors,*issues]))
        errors.clear()
        if (i+1)%35==0:print(f"Reviewed {i+1}/{len(paths)} forklift pages",flush=True)
    # At mobile and desktop, run axe on one representative page per module
    # and final exam; this is complementary to the existing detailed UI suite.
    examples=[next(p for p in paths if p.stem.startswith(str(module)+".")) for module in range(1,8)]
    examples.append(next(p for p in paths if p.stem=="7.2-01"))
    for width in (390,1360):
        page.set_viewport_size({"width":width,"height":844})
        for p in examples:
            page.goto(base+"/courses/forklift/learn/"+p.stem)
            page.add_script_tag(path="node_modules/axe-core/axe.min.js")
            violations=page.evaluate("async()=> (await axe.run()).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))")
            if violations:failures.append((f"{p.stem}@{width}",violations))
            if errors:failures.append((f"{p.stem}@{width}",list(errors)))
            errors.clear()
    browser.close()
print(f"Forklift browser coverage: {len(paths)} mobile pages; {len(examples)*2} axe snapshots; findings: {len(failures)}",flush=True)
for failure in failures: print(failure,flush=True)
assert not failures,failures
