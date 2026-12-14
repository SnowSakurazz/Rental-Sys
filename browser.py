from pathlib import Path
html=Path('desktop/index.html').read_text()
js=Path('desktop/app.js').read_text().replace('const call=x=>window.webkit.messageHandlers.unit.postMessage(x)',Path('desktop/browser-adapter.txt').read_text()).replace('● 本地已保存','● 浏览器测试库').replace('请通过 UNIT.app 打开。','浏览器本地存储不可用。')
html=html.replace('开发测试版','浏览器测试版 · 与 Mac 应用数据独立').replace('这台 Mac 上','此浏览器的本地存储中')
for file,src in [('rules',Path('desktop/rules.js').read_text()),('app',js)]:
    html=html.replace('<script src="'+file+'.js"></script>','<script>\n'+src+'\n</script>')
Path('build').mkdir(exist_ok=True)
Path('build/UNIT-Browser.html').write_text(html)
