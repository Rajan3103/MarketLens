"""The log file: starting a new one when it is full, also while other programs have it open (marketlens/logger.py)."""
import logging
import os
import subprocess
import sys
import time

from marketlens import logger as ml

# A small program that writes 200 numbered lines to the log file given on its command line.
WRITER = """
import logging, sys
from marketlens.logger import SharedLogFile
h = SharedLogFile(sys.argv[1], maxBytes=4000, backupCount=50, encoding="utf-8")
def fail(record): raise
h.handleError = fail
for i in range(200):
    h.emit(logging.LogRecord("t", 20, "", 0, f"{sys.argv[2]}-{i:03d} " + "x" * 20, (), None))
"""


# A log file handler that raises its errors instead of printing them.
def _handler(path, backups=2):
    h = ml.SharedLogFile(path, maxBytes=300, backupCount=backups, encoding="utf-8")

    def fail(record):
        raise  # noqa: PLE0704 - the error being handled
    h.handleError = fail
    return h


# One log line.
def _line(text):
    return logging.LogRecord("t", logging.INFO, "", 0, text, (), None)


# Two open handlers (as two programs would have): the log still starts again, and keeps only the newest old files.
def test_full_log_while_open_elsewhere(tmp_path):
    path = tmp_path / "a.log"
    first, second = _handler(path), _handler(path)
    for i in range(40):
        (first if i % 2 else second).emit(_line(f"line {i:02d} " + "x" * 30))
    first.close(), second.close()
    assert sorted(os.listdir(tmp_path)) == ["a.log", "a.log.1", "a.log.2"]
    assert all(p.stat().st_size <= 300 + 45 for p in tmp_path.iterdir())     # at most one line over the limit
    assert "line 39" in path.read_text(encoding="utf-8") + (tmp_path / "a.log.1").read_text(encoding="utf-8")


# Three real programs at once: no error in any of them, and the log did start again.
def test_three_programs(tmp_path):
    path = tmp_path / "a.log"
    jobs = [subprocess.Popen([sys.executable, "-c", WRITER, str(path), name], stderr=subprocess.PIPE, text=True)
            for name in "ABC"]
    errors = [job.communicate(timeout=60)[1] for job in jobs]
    assert [job.returncode for job in jobs] == [0, 0, 0], errors
    assert (tmp_path / "a.log.1").exists() and not (tmp_path / "a.log.lock").exists()


# A lock held by another program: keep writing. A lock older than a minute was left behind: remove it.
def test_lock(tmp_path):
    path, lock = tmp_path / "a.log", tmp_path / "a.log.lock"
    lock.touch()
    h = _handler(path)
    for i in range(10):
        h.emit(_line(f"{i} " + "x" * 50))
    assert not (tmp_path / "a.log.1").exists() and path.stat().st_size > 300
    os.utime(lock, (time.time() - 120, time.time() - 120))
    h.emit(_line("after the old lock"))
    h.close()
    assert (tmp_path / "a.log.1").exists() and not lock.exists()


# Every logger of one program shares one open file.
def test_one_file_for_every_logger():
    a, b = ml.get_logger("marketlens.test_a"), ml.get_logger("marketlens.test_b")
    assert [h for h in a.handlers if isinstance(h, ml.SharedLogFile)] == [
        h for h in b.handlers if isinstance(h, ml.SharedLogFile)] == [ml._file_handler()]
