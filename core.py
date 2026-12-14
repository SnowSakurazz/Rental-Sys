"""Executable reference for UNIT's first storage and billing rules. Amounts are fen."""
import json
import sqlite3
from datetime import date
from pathlib import Path


def connect(path):
    db = sqlite3.connect(path)
    if db.execute('PRAGMA user_version').fetchone()[0] > 1:
        db.close()
        raise ValueError('newer database')
    db.executescript(Path(__file__).with_name('schema.sql').read_text(encoding='utf8'))
    return db


def day(value):
    return date.fromisoformat(value).isoformat()


def lease(db, key, unit, tenant, start, end):
    with db:
        db.execute('INSERT INTO tenancy VALUES(?,?,?,?,?)',
                   (key, unit, tenant, day(start), day(end)))


def balances(db, key):
    return dict(db.execute('''SELECT bucket,sum(cents) FROM allocation a
        JOIN movement m ON m.id=a.movement WHERE lease=? GROUP BY bucket''', (key,)))


def post(db, key, request_id, when, kind, **parts):
    """Caller reuses the request ID for retries. A duplicate returns False."""
    if not request_id or not parts or any(type(x) is not int or not x for x in parts.values()):
        raise ValueError('nonzero integer fen required')
    if set(parts) - {'reservation','security','rent'}:
        raise ValueError('unknown bucket')
    if kind == 'convert':
        if (parts.get('reservation', 0) >= 0 or sum(parts.values()) or
                any(v < 0 for k,v in parts.items() if k != 'reservation')):
            raise ValueError('conversion must allocate existing reservation')
    elif kind in ('refund','deduct'):
        if max(parts.values()) >= 0 or (kind == 'deduct' and set(parts) != {'security'}):
            raise ValueError('invalid reduction')
    elif kind not in ('opening','receipt') or min(parts.values()) <= 0:
        raise ValueError('invalid receipt')
    payload = json.dumps([key, day(when), kind, parts], sort_keys=True)
    with db:
        db.execute('BEGIN IMMEDIATE')
        old = db.execute('SELECT request FROM movement WHERE id=?',(request_id,)).fetchone()
        if old:
            if old[0] != payload:
                raise ValueError('conflicting retry')
            return False
        db.execute('INSERT INTO movement(id,lease,day,kind,request) VALUES(?,?,?,?,?)',
                   (request_id,key,when,kind,payload))
        db.executemany('INSERT INTO allocation VALUES(?,?,?)',
                       [(request_id,k,v) for k,v in parts.items()])
        invalid = db.execute('''SELECT 1 FROM (
          SELECT sum(a.cents) OVER (PARTITION BY bucket ORDER BY day,m.rowid) AS running
          FROM movement m JOIN allocation a ON m.id=a.movement WHERE lease=?
        ) WHERE running<0 LIMIT 1''',(key,)).fetchone()
        if invalid:
            raise ValueError('insufficient balance')
    return True


def quarterly(monthly, free_first=False):
    if type(monthly) is not int or monthly <= 0:
        raise ValueError('monthly rent required')
    return [monthly*(2 if free_first else 3)] + [monthly*3]*3


def due_status(due, today, remaining, lead=7):
    if not remaining:
        return '已收齐'
    days = (date.fromisoformat(due)-date.fromisoformat(today)).days
    if days < 0:
        return '已逾期'
    if days == 0:
        return '待收款'
    return '即将到期' if days <= lead else '未到期'


def checkout(held, owed=0, prepaid=0, refund_prepaid=False):
    """Positive means return to tenant, negative means collect the shortfall."""
    if any(type(n) is not int or n<0 for n in (held,owed,prepaid)):
        raise ValueError('invalid settlement')
    return held - owed + (prepaid if refund_prepaid else 0)
