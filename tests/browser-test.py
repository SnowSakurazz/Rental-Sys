from pathlib import Path
s=Path('build/UNIT-Browser.html').read_text()
test=Path('tests/ui.js').read_text().replace('await call({result:\'PASS\'})',"""apply(await call({}))
 check(db.cash.length===2,'reload')
 document.body.innerHTML='UNIT_TEST_PASS'""").replace('await call({result:String(e)+\' \'+e.stack})','document.body.innerText="FAIL "+e.message+" "+e.stack')
Path('build/check.html').write_text(s.replace('</html>','<script>'+test+'</script></html>').replace('unit.browser.test.01','unit.flow.check'))
