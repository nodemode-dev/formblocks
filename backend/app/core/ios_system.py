"""The two things the engine asks of iOS itself: the Keychain, for provider keys, and keeping a folder out of backups.

Both go through ctypes to CoreFoundation and Security. install() gives the shared key store (form_secrets.py) a keyring
backend, so keys are kept in the Keychain on this device only and are never written to a file.
"""

import ctypes
import logging
import os
import threading
from pathlib import Path

import keyring
from keyring.backend import KeyringBackend
from keyring.errors import KeyringError, PasswordDeleteError, PasswordSetError

CORE = "/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation"
SECURITY = "/System/Library/Frameworks/Security.framework/Security"
OFF = ("The Keychain on this iPhone or iPad did not accept FormBlocks, so provider keys cannot be saved here. "
       "Providers that need no key still work.")
UTF8 = 0x08000100
NOT_FOUND = -25300
DUPLICATE = -25299

log = logging.getLogger("formblocks.ios")
_lock = threading.Lock()
_held: dict = {}


class _Apple:
    def __init__(self) -> None:
        ref, size, status = ctypes.c_void_p, ctypes.c_long, ctypes.c_int32
        cf, sec = ctypes.CDLL(CORE), ctypes.CDLL(SECURITY)
        shapes = (
            (cf, "CFRelease", None, [ref]),
            (cf, "CFStringCreateWithBytes", ref, [ref, ctypes.c_char_p, size, ctypes.c_uint32, ctypes.c_ubyte]),
            (cf, "CFDataCreate", ref, [ref, ctypes.c_char_p, size]),
            (cf, "CFDataGetLength", size, [ref]),
            (cf, "CFDataGetBytePtr", ref, [ref]),
            (cf, "CFDictionaryCreateMutable", ref, [ref, size, ref, ref]),
            (cf, "CFDictionarySetValue", None, [ref, ref, ref]),
            (cf, "CFURLCreateFromFileSystemRepresentation", ref, [ref, ctypes.c_char_p, size, ctypes.c_ubyte]),
            (cf, "CFURLSetResourcePropertyForKey", ctypes.c_ubyte, [ref, ref, ref, ref]),
            (sec, "SecItemAdd", status, [ref, ref]),
            (sec, "SecItemUpdate", status, [ref, ref]),
            (sec, "SecItemDelete", status, [ref]),
            (sec, "SecItemCopyMatching", status, [ref, ctypes.POINTER(ref)]),
        )
        for library, name, answer, takes in shapes:
            call = getattr(library, name)
            call.restype, call.argtypes = answer, takes
            setattr(self, name, call)
        self.cf, self.sec = cf, sec
        self.keys = ctypes.addressof(ctypes.c_char.in_dll(cf, "kCFTypeDictionaryKeyCallBacks"))
        self.values = ctypes.addressof(ctypes.c_char.in_dll(cf, "kCFTypeDictionaryValueCallBacks"))

    def constant(self, name: str) -> int:
        return ctypes.c_void_p.in_dll(self.sec if name.startswith("kSec") else self.cf, name).value

    def text(self, value: str) -> int:
        raw = value.encode("utf-8")
        return self._made(self.CFStringCreateWithBytes(None, raw, len(raw), UTF8, 0))

    def data(self, value: bytes) -> int:
        return self._made(self.CFDataCreate(None, value, len(value)))

    @staticmethod
    def _made(ref) -> int:
        if not ref:
            raise MemoryError("CoreFoundation gave no object")
        return ref

    def dictionary(self, pairs: dict) -> int:
        """Keys are system constants; a string or bytes value becomes an object the dictionary owns."""
        out = self._made(self.CFDictionaryCreateMutable(None, 0, self.keys, self.values))
        for key, value in pairs.items():
            if isinstance(value, _Constant):
                self.CFDictionarySetValue(out, self.constant(key), self.constant(value))
                continue
            made = self.data(value) if isinstance(value, bytes) else self.text(value)
            self.CFDictionarySetValue(out, self.constant(key), made)
            self.CFRelease(made)
        return out


class _Constant(str):
    pass


def _apple() -> _Apple:
    with _lock:
        if "apple" not in _held:
            _held["apple"] = _Apple()
        return _held["apple"]


class Keychain(KeyringBackend):
    """Generic passwords readable only while this device is unlocked, and never copied to another one or to a backup."""

    priority = 9

    @staticmethod
    def _item(service: str, name: str) -> dict:
        return {"kSecClass": _Constant("kSecClassGenericPassword"), "kSecAttrService": service, "kSecAttrAccount": name}

    def get_password(self, service, username):
        apple = _apple()
        query = apple.dictionary({**self._item(service, username), "kSecReturnData": _Constant("kCFBooleanTrue"),
                                  "kSecMatchLimit": _Constant("kSecMatchLimitOne")})
        found = ctypes.c_void_p()
        try:
            status = apple.SecItemCopyMatching(query, ctypes.byref(found))
        finally:
            apple.CFRelease(query)
        if status == NOT_FOUND:
            return None
        if status != 0:
            raise KeyringError(f"the Keychain answered {status}")
        if not found.value:
            return None
        try:
            size = apple.CFDataGetLength(found)
            return ctypes.string_at(apple.CFDataGetBytePtr(found), size).decode("utf-8") if size else ""
        finally:
            apple.CFRelease(found)

    def set_password(self, service, username, password):
        apple = _apple()
        held = {"kSecValueData": password.encode("utf-8"),
                "kSecAttrAccessible": _Constant("kSecAttrAccessibleWhenUnlockedThisDeviceOnly")}
        status = self._update(apple, service, username, held)
        if status == NOT_FOUND:
            whole = apple.dictionary({**self._item(service, username), **held})
            try:
                status = apple.SecItemAdd(whole, None)
            finally:
                apple.CFRelease(whole)
            if status == DUPLICATE:
                status = self._update(apple, service, username, held)
        if status != 0:
            raise PasswordSetError(f"the Keychain answered {status}")

    def _update(self, apple: _Apple, service: str, username: str, held: dict) -> int:
        query = apple.dictionary(self._item(service, username))
        change = apple.dictionary(held)
        try:
            return apple.SecItemUpdate(query, change)
        finally:
            apple.CFRelease(change)
            apple.CFRelease(query)

    def delete_password(self, service, username):
        apple = _apple()
        query = apple.dictionary(self._item(service, username))
        try:
            status = apple.SecItemDelete(query)
        finally:
            apple.CFRelease(query)
        if status == NOT_FOUND:
            raise PasswordDeleteError("no such key")
        if status != 0:
            raise KeyringError(f"the Keychain answered {status}")


def install() -> None:
    keyring.set_keyring(Keychain())


def keep_out_of_backup(folder: Path) -> bool:
    """Marks a folder that can be fetched or made again, so iCloud and computer backups leave it out."""
    try:
        apple = _apple()
        raw = os.fsencode(str(folder))
        url = apple._made(apple.CFURLCreateFromFileSystemRepresentation(None, raw, len(raw), 1))
        try:
            return bool(apple.CFURLSetResourcePropertyForKey(url, apple.constant("kCFURLIsExcludedFromBackupKey"),
                                                             apple.constant("kCFBooleanTrue"), None))
        finally:
            apple.CFRelease(url)
    except (OSError, ValueError, AttributeError, MemoryError) as err:
        log.warning("%s could not be left out of backups: %s", folder, err)
        return False
