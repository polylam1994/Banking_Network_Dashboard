import unittest
from scripts.acquire import parse,canonical
class ParseTests(unittest.TestCase):
    def test_labels_reordered(self):
        names,edges,q=parse(b"X,A,B\nB,5,0\nA,0,2\n")
        self.assertEqual(names,["A","B"])
        self.assertEqual(sorted(edges),[[0,1,2.0],[1,0,5.0]])
    def test_missing_and_negative(self):
        _,edges,q=parse(b"X,A,B,C\nA,0,,4\nB,-2,0,0\nC,0,0,0\n")
        self.assertEqual(edges,[[0,2,4.0]])
        self.assertEqual(q["missing"],1)
        self.assertEqual(q["negative_excluded"],1)
    def test_duplicate(self):
        with self.assertRaises(ValueError): parse(b"X,A,A\nA,0,1\n")
    def test_aggregate(self):
        names,edges,q=parse(b"X,A,B,Banks\nA,0,2,5\nB,0,0,0\nBanks,1,1,0\n")
        self.assertEqual(names,["A","B"])
        self.assertEqual(edges,[[0,1,2.0]])
    def test_duplicate_alias(self):
        names,edges,q=parse(b"X,Macau,Macau SAR,A\nMacau,0,0,3\nMacau SAR,0,0,3\nA,4,4,0\n")
        self.assertEqual(names,["Macau SAR","A"])
        self.assertEqual(edges,[[0,1,3.0],[1,0,4.0]])
        self.assertGreater(q["identical_alias_cells_collapsed"],0)
    def test_alias_conflict(self):
        _,edges,q=parse(b"X,Macau,Macau SAR,A\nMacau,0,0,3\nMacau SAR,0,0,9\nA,4,4,0\n")
        self.assertEqual(edges,[[1,0,4.0]])
        self.assertEqual(len(q["alias_conflicting_cells"]),1)
    def test_alias(self): self.assertEqual(canonical("South Korea"),"Korea")
if __name__=="__main__": unittest.main()
