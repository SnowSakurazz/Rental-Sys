from pathlib import Path
import re,hashlib,base64
def protected(html):
    hashes=["'sha256-"+base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()+"'" for script in re.findall('<script>(.*?)</script>',html,re.S)]
    return html.replace("script-src 'self';","script-src "+' '.join(hashes)+";")
html=Path('desktop/index.html').read_text()
html=html.replace('<link rel="stylesheet" href="visual.css">','<style>\n'+Path('desktop/visual.css').read_text()+'\n</style>')
js=Path('desktop/app.js').read_text().replace('const call=x=>window.webkit.messageHandlers.unit.postMessage(x)',Path('legacy/browser-adapter.txt').read_text()).replace('● 本地已保存','● 浏览器测试库').replace('请通过 UNIT.app 打开。','浏览器本地存储不可用。')
html=html.replace('Mac 本地版','浏览器测试版 · 与 Mac 应用数据独立').replace('这台 Mac 上','此浏览器的本地存储中')
for file,src in [(n,Path('desktop/'+n+'.js').read_text()) for n in ('ledger','security','controls','cashflow')]+[('rules',Path('desktop/rules.js').read_text()),('app',js),('features',Path('desktop/features.js').read_text()),('flow',Path('desktop/flow.js').read_text()),('motion',Path('desktop/motion.js').read_text()),('desk',Path('desktop/desk.js').read_text()),('utilities',Path('desktop/utilities.js').read_text()),('io',Path('desktop/io.js').read_text())]:
    html=html.replace('<script src="'+file+'.js"></script>','<script>\n'+src+'\n</script>')
Path('build').mkdir(exist_ok=True)
vaultTag='<script src="vault.js"></script>'
secure=html.replace(vaultTag,'<script>'+Path('desktop/vault.js').read_text()+'</script>').replace('● 浏览器测试库','● 账本已加密')
secure=secure.replace(Path('legacy/browser-adapter.txt').read_text(),"const call=async()=>{throw Error('请先解锁账本')}")
Path('build/UNIT-Secure.html').write_text(protected(secure))
html=html.replace(vaultTag,'<script>'+Path('legacy/browser.js').read_text()+'</script>').replace('return vaultSave([e])','return testCommit(e)').replace('// UNIT boot\nvaultGate()', '// UNIT boot\nstart()')
Path('build/UNIT-Browser.html').write_text(protected(html))
# A separate in-memory build for walkthroughs. It never reads the browser database.
demo=html.replace('localStorage','memoryStorage').replace('const call=async',Path('desktop/sample.txt').read_text()+'\nconst call=async')
demo=demo.replace('● 浏览器测试库','● 虚构示例 · 刷新重置').replace('浏览器测试版 · 与 Mac 应用数据独立','演示版 · 刷新恢复示例').replace('UNIT V1.3 · 租务总览','UNIT V1.3 · 示例体验')
demo=demo.replace('<span id=date>',r'''<button class="quiet" data-unit="blankDemo()">空白试用 ↗</button><span id=date>''')
Path('build/UNIT-Demo.html').write_text(protected(demo))
# Start a separate in-memory walkthrough in the tenant inspector.
example=demo.replace("go(0);onReady()", "go(2);selectRow(0);onReady()")
assert example != demo
Path('build/UNIT-Tenant-Demo.html').write_text(protected(example))

Path('build/UNIT-Ledger-Demo.html').write_text(protected(demo.replace('go(0);onReady()', 'go(5);sortBy(5);onReady()')))

# Design lab uses the demo adapter and switches presentation without reloading data.
controls="""<style>
#designChoice{display:flex;background:#e9eeef;border-radius:9px;padding:3px;gap:1px;margin:0 10px}
#designChoice button{font:600 12px var(--face);padding:6px 10px;color:#405058;min-height:28px;border:none;background:transparent;margin:0;border-radius:7px;white-space:nowrap}
#designChoice button[aria-pressed=true]{background:white;color:#121519;box-shadow:0 1px 4px #00192724}
@media(max-width:1200px){header #date,header #findAll small,header button.quiet{display:none}}
</style><div id=designChoice role=group aria-label="设计对比"><button onclick="chooseStyle(false)" aria-pressed=false>Classic</button><button onclick="chooseStyle(true)" aria-pressed=true>Style B</button></div>"""
lab=demo.replace('<aside>', '<style id="lookB">'+Path('lab/style-b.css').read_text()+'</style><aside>',1).replace('<button id=findAll',controls+'<button id=findAll',1).replace('go(0);onReady()', 'go(0);if(db.leases.length){unitDash(0);$("list").scrollTop=0}onReady()')
lab=lab.replace('</html>',"""<script>
function chooseStyle(b){
 document.getElementById('lookB').sheet.disabled=!b
 document.querySelectorAll('#designChoice button').forEach((el,i)=>el.setAttribute('aria-pressed',String(Boolean(i)===b)))
}
</script></html>""")
assert 'localStorage' not in lab and 'id="lookB"' in lab
Path('build/UNIT-Style-B.html').write_text(protected(lab))
