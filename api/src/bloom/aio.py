"""Start the async part of a command-line script (ingest, evals) on any system."""

import asyncio
import sys
from collections.abc import Coroutine
from typing import Any


def run[T](main: Coroutine[Any, Any, T]) -> T:
    """Like asyncio.run, but async psycopg needs the selector loop on Windows."""
    loop = asyncio.SelectorEventLoop if sys.platform == "win32" else None
    return asyncio.run(main, loop_factory=loop)
