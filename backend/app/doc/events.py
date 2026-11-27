import threading

_subscribers: list = []
_lock = threading.Lock()


def subscribe(fn) -> None:
    with _lock:
        if fn not in _subscribers:
            _subscribers.append(fn)


def unsubscribe(fn) -> None:
    with _lock:
        if fn in _subscribers:
            _subscribers.remove(fn)


def publish(message: dict) -> None:
    with _lock:
        targets = list(_subscribers)
    for fn in targets:
        try:
            fn(message)
        except Exception:
            pass
    try:
        from app.routers.live import hub
    except Exception:
        return
    try:
        hub.publish(message)
    except Exception:
        pass


def _hub():
    try:
        from app.routers.live import hub
    except Exception:
        return None
    return hub


def windows() -> int:
    hub = _hub()
    if hub is None or hub.loop is None or hub.loop.is_closed():
        return 0
    return len(hub.clients)


def to_windows(message: dict) -> None:
    hub = _hub()
    if hub is not None:
        hub.publish(message)
