import { readFileSync, writeFileSync } from 'node:fs';

function image(name, type) {
  const data = readFileSync('work/' + name, 'base64');
  return 'data:image/' + type + ';base64,' + data;
}

const labels = [411, 417, 419, 420, 426, 430, 436, 442, 446]
  .map(id => image(id + '.svg', 'svg+xml'));
const course = readFileSync('work/template.html', 'utf8')
  .replace('IMAGES_HERE', '[' + labels.map(src => JSON.stringify(src)).join(', ') + ']')
  .replace('HERO_HERE', image('warehouse.png', 'png'));
writeFileSync('Course.html', course);
