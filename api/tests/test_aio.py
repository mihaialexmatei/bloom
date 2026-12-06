import asyncio

import pytest

from bloom import aio


async def loop_type() -> type[asyncio.AbstractEventLoop]:
    return type(asyncio.get_running_loop())


def test_run_returns_the_result() -> None:
    async def answer() -> int:
        return 42

    assert aio.run(answer()) == 42


def test_run_uses_the_selector_loop_on_windows(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("sys.platform", "win32")
    assert issubclass(aio.run(loop_type()), asyncio.SelectorEventLoop)


def test_run_keeps_the_default_loop_elsewhere(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("sys.platform", "linux")
    seen: list[object] = []
    real_run = asyncio.run

    def spy(main: object, **kwargs: object) -> object:
        seen.append(kwargs.get("loop_factory"))
        return real_run(main, **kwargs)  # type: ignore[arg-type]

    monkeypatch.setattr("asyncio.run", spy)
    aio.run(loop_type())
    assert seen == [None]
