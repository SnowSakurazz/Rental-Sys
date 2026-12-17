"""Offline checks for V0.1 theme contrast and packaging. Run after browser.py."""
from pathlib import Path
import re

css = Path('desktop/visual.css').read_text()
assert css.count('{') == css.count('}')
def lum(code):
    vals = [int(code[i:i+2],16)/255 for i in (0,2,4)]
    return sum(w*(v/12.92 if v<=0.04045 else ((v+.055)/1.055)**2.4)
               for v,w in zip(vals,(.2126,.7152,.0722)))

palette = {}
assert 'body.dark' not in css and '切换主题' not in Path('desktop/index.html').read_text()
for kind in ['body']:
    block = css.split(kind+'{',1)[1].split('}',1)[0]
    for name,value in re.findall(r'--([a-z-]+):#([a-f0-9]+)',block):
        palette[name] = lum(''.join(c*2 for c in value) if len(value)==3 else value)
    pairs = [(a,b) for a in ['ink','sub','warn','good'] for b in ['bg','rail','hl','hover']]
    pairs += [('head-ink',b) for b in ['sky','sun','pink','leaf']]+[('sel','inv'),('ink','leaf'),('ink','sun'),('ink','sky'),('spot','bg'),('ink','row-open'),('ink','detail-bg'),('sub','detail-bg')]
    ratios = {}
    for a,b in pairs:
        lo,hi = sorted((palette[a],palette[b]))
        ratio = (hi+.05)/(lo+.05)
        assert ratio>=4.5,(kind,a,b,ratio)
        ratios[(a,b)] = ratio
    print(kind,len(ratios),'pairs, minimum %.2f:1'%min(ratios.values()))
for suffix in ('Browser','Demo'):
    html=Path('build/UNIT-'+suffix+'.html').read_text()
    assert css in html and Path('desktop/motion.js').read_text() in html
    assert '<script src=' not in html and '<link rel="stylesheet"' not in html
    assert 'prefers-reduced-motion' in html
    assert 'V1.3.0' in html and 'filterTrigger' in html and 'archiveAction' in html
    assert ('localStorage' in html)==(suffix=='Browser')
    assert 'data:font/' not in html and 'Smiley Sans' not in html and 'MiSans VF' in html and 'WenYuan Rounded SC VF' in html
    assert 'inlineInspector' in html and 'rowPlus' in html
    print(suffix,'standalone OK')
