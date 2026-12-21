// Common policy for 49 CFR, IATA/ICAO and IMDG. Each course supplies its own key.
const examPolicy = {
  minimum: 80,
  required(total) {
    return Math.ceil(total * this.minimum / 100)
  },
  score(key, attempts) {
    const answers = new Map()
    for (const round of attempts) {
      for (const [index, value] of round) answers.set(index, value)
    }
    const questions = key.map((_, i) => i)
    const missed = questions.filter(i => answers.get(i) !== key[i])
    const total = key.length
    const correct = total - missed.length
    const complete = total > 0 && questions.every(i => answers.has(i))
    const passed = complete && correct >= this.required(total)
    const percent = total ? Number((correct * 100 / total).toFixed(2)) : 0
    return { total, correct, percent, complete, passed, missed, answers }
  },
  next(key, attempts) {
    if (!attempts.length) return key.map((_, i) => i)
    const result = this.score(key, attempts)
    return result.complete && !result.passed ? result.missed : []
  }
}

// The order of the first round defines the question numbers in the review.
function renderReview(container, questions, attempts, onStudy) {
  const key = questions.map(q => q.correct)
  const result = examPolicy.score(key, attempts)
  const controls = document.createElement('nav')
  const list = document.createElement('div')
  list.id = 'answerList'
  const status=document.createElement('p')
  status.setAttribute('role','status')
  controls.setAttribute('aria-label','Filter answers')
  container.append(controls, status, list)
  const filters = [
    ['All', result.total, () => true],
    ['Incorrect', result.missed.length, correct => !correct],
    ['Correct', result.correct, correct => correct]
  ]
  function show(filter) {
    status.textContent=filter[1] ? 'Showing '+filter[1]+' of '+result.total+' questions.' : 'No questions match this filter.'
    list.replaceChildren()
    for (const button of controls.children) {
      button.setAttribute('aria-pressed', String(button.dataset.filter === filter[0]))
    }
    attempts[0].forEach(([index], number) => {
      const q = questions[index]
      const correct = result.answers.get(index) === q.correct
      if (!filter[2](correct)) return
      const card = document.createElement('section')
      card.className = correct ? 'good' : 'bad'
      function line(tag, text) {
        const node = document.createElement(tag)
        node.textContent = text
        card.append(node)
        return node
      }
      line('small', 'Question ' + (number + 1) + ' • ' + (correct ? 'Correct' : 'Incorrect'))
      line('h3', q.prompt)
      const history = attempts.flatMap((round, i) =>
        round.filter(([id]) => id === index).map(([, choice]) => [i, choice]))
      for (const [round, answer] of history) {
        const label = history.length === 1 ? 'Your answer' : 'Attempt ' + (round + 1)
        line('p', label + ' · ' + (answer ?? 'Selection unavailable in older course version') +
          ' • ' + (answer === q.correct ? 'Correct' : 'Incorrect'))
      }
      if (!correct) line('b', 'Correct answer · ' + q.correct)
      if (q.explanation) line('p', q.explanation)
      const study = line('button', 'Review module ' + (q.module + 1))
      study.onclick = () => onStudy(q.module)
      list.append(card)
    })
  }
  for (const filter of filters) {
    const button = document.createElement('button')
    button.dataset.filter = filter[0]
    button.textContent = filter[0] + ' (' + filter[1] + ')'
    button.onclick = () => show(filter)
    controls.append(button)
  }
  show(filters[0])
}
