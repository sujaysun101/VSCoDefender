
import unittest,sys; sys.path.insert(0,"tools")
from findings import order_findings, counts
F=[{"id":1,"severity":"low"},{"id":2,"severity":"critical"},{"id":3,"severity":"high"}]
class T(unittest.TestCase):
 def test_order(self): self.assertEqual([f["id"] for f in order_findings(F)],[2,3,1])
 def test_counts(self): self.assertEqual(counts(F),{"low":1,"critical":1,"high":1})
 def test_bad(self):
  with self.assertRaises(ValueError): order_findings([{"id":9,"severity":"severe"}])
if __name__=="__main__": unittest.main()
