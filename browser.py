from pathlib import Path
html=Path('desktop/index.html').read_text()
html=html.replace('<link rel="stylesheet" href="visual.css">','<style>\n'+Path('desktop/visual.css').read_text()+'\n</style>')
js=Path('desktop/app.js').read_text().replace('const call=x=>window.webkit.messageHandlers.unit.postMessage(x)',Path('desktop/browser-adapter.txt').read_text()).replace('● 本地已保存','● 浏览器测试库').replace('请通过 UNIT.app 打开。','浏览器本地存储不可用。')
html=html.replace('正式测试版','浏览器测试版 · 与 Mac 应用数据独立').replace('这台 Mac 上','此浏览器的本地存储中')
for file,src in [('rules',Path('desktop/rules.js').read_text()),('app',js),('features',Path('desktop/features.js').read_text()),('flow',Path('desktop/flow.js').read_text()),('motion',Path('desktop/motion.js').read_text()),('io',Path('desktop/io.js').read_text())]:
    html=html.replace('<script src="'+file+'.js"></script>','<script>\n'+src+'\n</script>')
Path('build').mkdir(exist_ok=True)
Path('build/UNIT-Browser.html').write_text(html)
# A separate in-memory build for walkthroughs. It never reads the browser database.
demo=html.replace('localStorage','memoryStorage').replace('const call=async',Path('desktop/sample.txt').read_text()+'\nconst call=async')
demo=demo.replace('● 浏览器测试库','● 虚构示例 · 刷新重置').replace('浏览器测试版 · 与 Mac 应用数据独立','演示版 · 刷新恢复示例').replace('UNIT V0.2 · 租务总览','UNIT V0.2 · 示例体验')
demo=demo.replace('<span id=date>',r'''<button class="quiet" onclick="window.open(location.href.split('#')[0]+'#empty','_blank','noopener')">空白试用 ↗</button><span id=date>''')
Path('build/UNIT-Demo.html').write_text(demo)
# Start a separate in-memory walkthrough in the tenant inspector.
example=demo.replace("go(0);onReady()", "go(2);selectRow(0);onReady()")
assert example != demo
Path('build/UNIT-Tenant-Demo.html').write_text(example)

Path('build/UNIT-Ledger-Demo.html').write_text(demo.replace('go(0);onReady()', 'go(5);sortBy(5);onReady()'))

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
Path('build/UNIT-Style-B.html').write_text(lab)
