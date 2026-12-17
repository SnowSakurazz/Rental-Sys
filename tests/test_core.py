import sqlite3
import tempfile
import unittest
from pathlib import Path
from legacy.spec.core import balances, checkout, connect, due_status, lease, post, quarterly


class TestRent(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name)/'data.db'
        self.db = connect(self.path)
        self.addCleanup(self.db.close)
        lease(self.db,'A','1201','Lin','2026-12-14','2027-12-13')

    def add(self, rid, kind='receipt', when='2026-12-14', **parts):
        return post(self.db,'A',rid,when,kind,**parts)

    def test_transfer(self):
        self.add('1',when='2026-11-25',reservation=300000)
        self.add('2','convert',reservation=-300000,security=300000)
        self.add('3',security=200000,rent=1200000)
        self.assertFalse(self.add('3',security=200000,rent=1200000))
        self.db.close()
        db = connect(self.path)
        self.addCleanup(db.close)
        self.assertEqual(balances(db,'A'),dict(reservation=0,security=500000,rent=1200000))
        self.assertEqual(db.execute('SELECT day,cents FROM cash ORDER BY day').fetchall(),
                         [('2026-11-25',300000),('2026-12-14',1400000)])

    def test_partial_conversion(self):
        self.add('a',reservation=300000)
        self.add('b','convert',reservation=-250000,security=200000,rent=50000)
        self.assertEqual(balances(self.db,'A')['reservation'],50000)

    def test_rollback(self):
        self.add('1',reservation=300000)
        with self.assertRaises(ValueError):
            self.add('2','convert',reservation=-400000,security=400000)
        self.assertEqual(balances(self.db,'A'),{'reservation':300000})
        self.assertTrue(self.add('2','convert',reservation=-300000,security=300000))

    def test_reject_backdated_shortfall(self):
        self.add('a',security=10000)
        with self.assertRaises(ValueError):
            self.add('b','refund','2026-11-01',security=-10000)

    def test_conflicting_retry(self):
        self.add('a',rent=100)
        with self.assertRaises(ValueError):
            self.add('a',rent=101)

    def test_import_and_checkout(self):
        self.add('a','opening',security=500000)
        self.add('b','deduct',security=-20000)
        self.add('c','refund',security=-480000)
        self.assertEqual(balances(self.db,'A')['security'],0)
        self.assertEqual(self.db.execute('SELECT cents FROM cash').fetchall(),[(-480000,)])

    def test_utility(self):
        self.assertEqual(checkout(500000,20000),480000)
        self.assertEqual(checkout(500000,prepaid=15000),500000)
        self.assertEqual(checkout(500000,prepaid=15000,refund_prepaid=True),515000)
        self.assertEqual(checkout(100,200),-100)

    def test_overlap(self):
        with self.assertRaises(sqlite3.IntegrityError):
            lease(self.db,'B','1201','Wu','2027-12-13','2028-03-15')
        lease(self.db,'B','1201','Wu','2027-12-14','2028-03-15')

    def test_free_month(self):
        dues = quarterly(1000000,True)
        self.assertEqual(sum(dues),11000000)
        self.assertEqual(dues[0]-600000,1400000)

    def test_reminder(self):
        self.assertEqual([due_status('2027-01-15','2027-01-'+d,100)
                          for d in ('07','08','15','16')],
                         ['未到期','即将到期','待收款','已逾期'])
        self.assertEqual(due_status('2027-01-15','2027-01-16',0),'已收齐')
