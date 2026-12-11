import tempfile
import unittest
import zipfile
from pathlib import Path
from craft_pack import extract, validate, APPS

class PackTests(unittest.TestCase):
    def check_archive(self, entries, fail=False):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp)
            z = p / "release.zip"
            with zipfile.ZipFile(z, "w") as archive:
                for name, value in entries.items():
                    archive.writestr(name, value)
            target = p / "site"
            target.mkdir()
            if fail:
                with self.assertRaises(ValueError):
                    extract(z, target)
            else:
                extract(z, target)
                self.assertEqual((target/"index.html").read_text(), "full editor")
                self.assertEqual((target/"app"/"engine.wasm").read_bytes(), b"\0asm")
                self.assertTrue((target/"LICENSE").exists())

    def test_distribution(self):
        self.check_archive({"release/index.html":"full editor","release/app/engine.wasm":b"\0asm","release/LICENSE":"test license"})

    def test_traversal(self):
        self.check_archive({"release/index.html":"full editor","release/app/engine.wasm":b"\0asm","../escape":"x"}, True)

    def test_fake_editor(self):
        self.check_archive({"release/index.html":"full editor"}, True)

    def test_wrong_root(self):
        self.check_archive({"release/index.html":"full editor","release/app/engine.wasm":b"\0asm","outside.txt":"x"}, True)

    def test_lock(self):
        self.assertEqual(len(APPS),11)
        row={"app":"photocraft","repository":"storytold/photocraft","tag":"v1.2.3","name":"photocraft-web-1.2.3.zip","sha256":"a"*64,"size":100}
        self.assertEqual(validate(row),row)
        for invalid in [{"sha256":"bad"},{"repository":"other/photocraft"},{"name":"../../x.zip"},{"tag":"../main"},{"size":0}]:
            with self.assertRaises(ValueError):
                validate({**row,**invalid})

if __name__ == "__main__":
    unittest.main()
