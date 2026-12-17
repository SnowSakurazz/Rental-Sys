"""Replay the shipping JS rules and exercise the compiled Mac repository twice."""
import json, subprocess, tempfile
from pathlib import Path

binary = 'build/legacy-check'
subprocess.run(['swiftc','-DLEGACY_TEST','-module-cache-path','build/modules','desktop/main.swift','desktop/LocalStore.swift','legacy/SQLite.swift','-o',binary],check=True)
with tempfile.TemporaryDirectory() as tmp:
    file=Path(tmp)/'test.sqlite'
    script=Path(tmp)/'run.js'
    def js(end):
        script.write_text('(function(){\n'+Path('desktop/rules.js').read_text()+'\n'+Path('tests/flow.js').read_text()+'\n'+end+'\n})()')
        return subprocess.check_output(['osascript','-l','JavaScript',str(script)],text=True)
    sample=js('return JSON.stringify(seq.map(x=>JSON.stringify(x)))')
    for i in range(2):
        actual=subprocess.check_output([binary,'--check',str(file)],text=True,input=sample if not i else '')
        assert json.loads(sample)==json.loads(actual)
        assert js('verify('+actual+'.map(x=>JSON.parse(x)));return "verified"').strip()=='verified'
    print('PASS: rules, persistence across processes, retries and stale-write protection')
    old=Path(tmp)/'unit.sqlite'
    old.write_bytes(file.read_bytes())
    before=old.read_bytes()
    def upgrade():
        return json.loads(subprocess.check_output([binary,'--check-upgrade',tmp],text=True))
    assert upgrade()==json.loads(sample)
    assert old.read_bytes()==before
    import sqlite3
    current=Path(tmp)/'unit-finance.sqlite'
    with sqlite3.connect(current) as db:
        db.execute('DELETE FROM events WHERE revision=6')
    assert upgrade()==json.loads(sample)[:-1]
    assert old.read_bytes()==before
    extra=js('return JSON.stringify(more.map(x=>JSON.stringify(x)))')
    checkfile=Path(tmp)/'third.sqlite'
    saved=subprocess.check_output([binary,'--check',str(checkfile)],input=extra,text=True)
    assert js('verify3('+saved+'.map(x=>JSON.parse(x)));return "verified"').strip()=='verified'
    print('PASS: dev.2 copy-once migration, isolation, expense, reversal, concession, agent commission')

    assert 'restore OK' in subprocess.check_output([binary,'--check-restore',str(current)],input=extra,text=True)
    assert upgrade()==json.loads(extra)
    print('PASS: database restore, failed transaction rollback and launch')

    review=Path(tmp)/'unit-review.sqlite'
    current.rename(review)
    snapshot=review.read_bytes()
    assert upgrade()==json.loads(extra) and review.read_bytes()==snapshot
    assert current.exists()
    print('PASS: dev.6 snapshot takes precedence, original unchanged')
