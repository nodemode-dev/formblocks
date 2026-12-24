"""Model provider keys through the family's shared store (app/core/form_secrets.py, CONTRACTS.md C5).

start() runs once when the engine starts, before any key is read. FormBlocks kept no keys before 0.25.0, so there is
nothing earlier to move into the store.
"""

from app.core import config, form_secrets, key_index

SecretsError = form_secrets.SecretsError
_started: dict = {"done": False}


def start(android_key=None) -> None:
    if config.is_ios():
        from app.core import ios_system

        ios_system.install()
    form_secrets.configure(config.APP_ID, config.data_dir(), android_key=android_key)
    _started["done"] = True


def _ios_ready() -> None:
    from app.core import ios_system

    if _started["done"] and form_secrets.store().mode() == "keychain":
        return
    start()
    if form_secrets.store().mode() != "keychain":
        raise SecretsError(ios_system.OFF)


def ready() -> None:
    if config.is_ios():
        _ios_ready()
        return
    if _started["done"]:
        return
    if config.is_mobile():
        store = "Android Keystore" if config.is_android() else "device's keychain"
        raise SecretsError(f"the app gave the engine no data key from the {store}, so keys cannot be kept")
    start()


def get(name: str) -> str | None:
    ready()
    return key_index.get(name)


def put(name: str, value: str) -> None:
    ready()
    if value:
        key_index.put(name, value)
    else:
        key_index.delete(name)


def adopt() -> None:
    ready()
    key_index.adopt()


def summary(name: str) -> tuple[bool, str]:
    ready()
    return key_index.summary(name)


def kept() -> str:
    ready()
    return "keychain" if key_index.store() == "system" else "file"
