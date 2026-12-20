"""One place to set up logging for every part of MarketLens.

Messages go to the terminal and to logs/marketlens.log.
When the log file reaches 5 MB its text moves to marketlens.log.1 and the log
starts again empty. Only the 5 newest old files are kept.
"""
import logging
import os
import shutil
import time
from logging.handlers import RotatingFileHandler
from pathlib import Path

# logs/ folder in the MarketLens folder (one level above this marketlens/ folder)
LOG_DIR = Path(__file__).resolve().parent.parent / "logs"
LOG_FILE = LOG_DIR / "marketlens.log"
MAX_BYTES = 5 * 1024 * 1024  # 5 MB
BACKUP_COUNT = 5

# How each line looks, e.g. 2026-10-22 10:15:00 | INFO | marketlens.data | Downloaded TCS.NS
LOG_FORMAT = "%(asctime)s | %(levelname)s | %(name)s | %(message)s"
DATE_FORMAT = "%Y-%m-%d %H:%M:%S"


# The log file, safe when several programs (API, live runner, scheduler, bot) write to it at the same time.
class SharedLogFile(RotatingFileHandler):
    """Windows does not let a file be renamed while another program has it open, so a full log is copied to
    marketlens.log.1 and then emptied, instead of renamed."""

    # Start a new log. A small .lock file makes sure that only one program does it at a time.
    def doRollover(self):
        lock = self.baseFilename + ".lock"
        try:
            if os.path.exists(lock) and time.time() - os.path.getmtime(lock) > 60:
                os.remove(lock)                  # left behind by a program that was stopped halfway
            os.close(os.open(lock, os.O_CREAT | os.O_EXCL))
        except OSError:
            return                               # another program is doing it now: just keep writing
        try:
            if os.path.getsize(self.baseFilename) >= self.maxBytes * 0.9:    # else another program just did it
                super().doRollover()
        finally:
            os.remove(lock)

    # Called by doRollover for the full log: copy it, then empty it.
    def rotate(self, source, dest):
        shutil.copyfile(source, dest)
        with open(source, "r+b") as file:
            file.truncate(0)


_log_file: SharedLogFile | None = None           # opened once and shared by every logger of this program


# The one file handler of this program (opened the first time it is needed).
def _file_handler() -> SharedLogFile:
    global _log_file
    if _log_file is None:
        LOG_DIR.mkdir(exist_ok=True)
        # encoding="utf-8" so rupee signs and emojis also work on Windows
        _log_file = SharedLogFile(LOG_FILE, maxBytes=MAX_BYTES, backupCount=BACKUP_COUNT, encoding="utf-8")
        _log_file.setFormatter(logging.Formatter(LOG_FORMAT, DATE_FORMAT))
    return _log_file


# Return a logger with the given name that writes to the terminal and the log file.
def get_logger(name: str) -> logging.Logger:
    """Get a ready-to-use logger.

    Usage:
        from marketlens.logger import get_logger
        log = get_logger(__name__)
        log.info("Hello")
    """
    logger = logging.getLogger(name)

    # The same name is asked for many times; only add the handlers the first time
    if logger.handlers:
        return logger

    terminal = logging.StreamHandler()
    terminal.setFormatter(logging.Formatter(LOG_FORMAT, DATE_FORMAT))

    logger.addHandler(terminal)
    logger.addHandler(_file_handler())
    logger.setLevel(logging.INFO)
    # Do not also pass messages to Python's main logger (avoids double lines)
    logger.propagate = False
    return logger


# Write an error to the log file AND the error_log table (the Bot Monitor shows them). Never raises.
def record_error(module: str, message: str, details: dict | None = None, url: str | None = None,
                 level: str = "ERROR"):
    """Example: record_error(__name__, "Dhan refused the order", {"signal_id": 12})"""
    logger = get_logger(module)
    logger.log(logging.WARNING if level == "WARNING" else logging.ERROR, message)
    try:
        from marketlens.db import get_session
        from marketlens.models import ErrorLog
        with get_session(url) as session:
            session.add(ErrorLog(level=level, module=module, message=message, details=details))
            session.commit()
    except Exception as err:                     # no database: the log file still has the error
        logger.warning("Could not save the error in error_log: %s", err)
    if level == "ERROR" and alert_due(module, message):
        try:
            from marketlens.alerts.telegram import notify
            notify(f"❗ Error in {module}: {message}"[:1000], source="error_log", event="error", url=url)
        except Exception as err:                 # never let an alert hide the real error
            logger.warning("Could not send the error alert: %s", err)


ALERT_EVERY_SECONDS = 1800                       # the same error is told at most once in 30 minutes
_last_alert: dict = {}


# True when this error was not told in the last ALERT_EVERY_SECONDS (and remember it now).
def alert_due(module: str, message: str, now: float | None = None) -> bool:
    import time
    now = time.monotonic() if now is None else now
    key = (module, message[:120])
    if now - _last_alert.get(key, -ALERT_EVERY_SECONDS) < ALERT_EVERY_SECONDS:
        return False
    _last_alert[key] = now
    return True
