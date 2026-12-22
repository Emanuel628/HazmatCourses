"""Run after npm run build:offline. No network or pre-existing student data."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as w:
    browser=w.chromium.launch(channel=os.environ.get('PLAYWRIGHT_CHANNEL'))
    page=browser.new_page(offline=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(Path('Course.offline.html').resolve().as_uri()+'#ground')
    print(page.evaluate("""async()=>{
      let images=0, exams=0, checks=0
      for(const route of courseRoutes){
        history.replaceState(null,'','#'+route)
        await showRoute()
        const article=pagesByRoute.get(route)
        for(const image of article.querySelectorAll('img')){
          image.loading='eager'
          await image.decode()
          if(!image.src.startsWith('data:image/')||!image.naturalWidth||!image.alt)throw Error(route+' image')
          images++
        }
        const form=article.querySelector('.knowledge-assessment,#module1assessment')
        const task=article.querySelector('.work-case')
        if(task){
          const answer=task.querySelector('fieldset').dataset.solution
          for(const input of task.querySelectorAll('input')){
            input.click()
            const message=task.querySelector('[role=status]').textContent
            if(!message.startsWith(input.value===answer?'Correct.':'Try again.') ||
               readRecord(revisionKey('work-case:'+route),null)!==input.value ||
               location.hash!=='#'+route)throw Error(route+' practice')
          }
        }
        if(!form)continue
        const exam=assessmentRoutes.includes(route)
        if(exam)exams++
        else checks++
        const questions=[...form.querySelectorAll('fieldset')]
        const minimum=examPolicy.required(questions.length)
        for(const score of exam?[minimum-1,minimum]:[0,questions.length]){
          form.reset()
          questions.forEach((q,i)=>{
            const choice=[...q.querySelectorAll('input')].find(a=>(a.value===q.dataset.correct)===(i<score))
            choice.click()
          })
          form.requestSubmit()
          if(form.querySelectorAll('fieldset[data-result=Correct]').length!==score ||
             form.querySelectorAll('.exam-feedback:not([hidden])').length!==questions.length)throw Error(route+' feedback')
          const outcome=form.querySelector('[role=status]').dataset.outcome
          if(exam?outcome!==(score>=minimum?'Passed':'Failed'):!!outcome)throw Error(route+' result')
        }
      }
      const state=stats(learner)
      if(exams!==moduleExams.length||checks!==lessonGroups.length||state.attempts.length!==2*exams||
         state.lessons||state.records.length||state.exams.some(e=>!e.passed))throw Error('Incorrect assessment isolation')
      return {pages:courseRoutes.length,images,checks,exams}
    }"""))
    assert not errors,errors
    browser.close()
