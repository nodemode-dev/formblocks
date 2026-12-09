import os
import tempfile
from pathlib import Path

os.environ["FORMBLOCKS_DATA_DIR"] = tempfile.mkdtemp(prefix="fb-tests-")
os.environ["FORMBLOCKS_WINDOW_CLAIM"] = "launcher-secret-" + "a" * 32
os.environ.pop("FORMBLOCKS_TOKEN", None)
os.environ.pop("FORMBLOCKS_WINDOW_KEY_STDOUT", None)
_dist = Path(tempfile.mkdtemp(prefix="fb-tests-dist-"))
(_dist / "index.html").write_text("<html><head><title>t</title></head><body></body></html>", encoding="utf-8")
os.environ["FORMBLOCKS_DIST"] = str(_dist)
