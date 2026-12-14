"""Replay the shipping JS rules and exercise the compiled Mac repository twice."""
import json, subprocess, tempfile
from pathlib import Path

binary = 'build/UNIT.app/Contents/MacOS/UNIT'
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
