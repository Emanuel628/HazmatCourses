from pathlib import Path
from pathlib import Path
import base64,json
def url(file,mime):
 return 'data:image/'+mime+';base64,'+base64.b64encode(Path(file).read_bytes()).decode()
s=Path('work/template.html').read_text(encoding='utf8').replace('IMAGES_HERE',json.dumps([url(f,'svg+xml') for f in sorted(Path('work').glob('*.svg'))])).replace('HERO_HERE',url('work/warehouse.png','png'))
Path('Course.html').write_text(s,encoding='utf8')
