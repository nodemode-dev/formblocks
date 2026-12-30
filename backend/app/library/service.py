from __future__ import annotations

import threading
from collections.abc import Collection, Mapping, Sequence
from pathlib import Path

from .colours import ColourTable, read_colours
from .download import FetchError, probe
from .fetch import FetchConsent, StageProgress, fetch_library
from .index import PartEntry, PartIndex, Progress
from .indexstore import fingerprint, latest_saved, open_index
from .locate import LibraryCheck, LocateResult, add_own, check_folder_or_inner, locate
from .manifest import Manifest, read_manifest
from .notice import ATTRIBUTION, LIBRARY_URL, library_card
from .resolve import Quality, Resolved, Resolver
from .search import Hit, search


class NoLibrary(Exception):
    def __init__(self) -> None:
        super().__init__("no LDraw parts library is installed")


class LibraryService:
    def __init__(
        self,
        data_dir: Path,
        *,
        folder: Path | str | None = None,
        quality: Quality | str = Quality.STANDARD,
        environ: Mapping[str, str] | None = None,
        cache_dir: Path | str | None = None,
    ) -> None:
        self.data_dir = Path(data_dir)
        self.cache_dir = Path(cache_dir) if cache_dir is not None else self.data_dir
        self.folder_setting = folder
        self.quality = Quality(quality)
        self._environ = dict(environ) if environ is not None else None
        self._lock = threading.RLock()
        self._fetching = threading.Lock()
        self._building = threading.Lock()
        self._located: LocateResult | None = None
        self._resolver: Resolver | None = None
        self._index: PartIndex | None = None
        self._colours: ColourTable | None = None
        self._colours_stamp: tuple[int, int] | None = None

    def _forget(self) -> None:
        self._resolver = None
        self._index = None
        self._colours = None
        self._colours_stamp = None

    def locate(self, folder: Path | str | None = None) -> LocateResult:
        with self._lock:
            if folder is not None:
                check = check_folder_or_inner(folder)
                result = LocateResult(found=check if check.complete else None, source="setting" if check.complete else "")
                result.tried.append({"path": str(folder), "source": "setting", "missing": check.missing})
                if check.complete:
                    self.folder_setting = folder
            else:
                result = locate(self.data_dir, self.folder_setting, self._environ)
            self._located = result
            self._forget()
            return result

    def library(self) -> LibraryCheck | None:
        with self._lock:
            if self._located is None:
                self.locate()
            assert self._located is not None
            found = self._located.found
            if found is not None and not found.root.is_dir():
                self.locate()
                found = self._located.found
            return add_own(found, self.data_dir) if found is not None else None

    def own_changed(self) -> None:
        with self._lock:
            self._forget()
            self._located = None

    def require(self) -> LibraryCheck:
        found = self.library()
        if found is None:
            raise NoLibrary()
        return found

    def manifest(self) -> Manifest | None:
        return read_manifest(self.data_dir)

    def status(self) -> dict[str, object]:
        found = self.library()
        with self._lock:
            located = self._located
            index = self._index
        manifest = self.manifest()
        fetched = manifest is not None and found is not None and Path(manifest.folder) == found.root
        return {
            "installed": found is not None,
            "folder": str(found.root) if found else None,
            "source": located.source if located else "",
            "check": found.as_dict() if found else None,
            "tried": located.tried if located else [],
            "update": (index.release if index else (manifest.release if fetched and manifest else "")) or "unknown",
            "index_ready": index is not None,
            "parts": len(index.listed()) if index else None,
            "manifest": manifest.as_dict() if fetched and manifest else None,
            "quality": self.quality.value,
            "fetching": self._fetching.locked(),
            "indexing": self._building.locked(),
            "address": LIBRARY_URL,
            "attribution": ATTRIBUTION,
        }

    def card(self, ask_server: bool = True) -> dict[str, object]:
        size = None
        reported: dict[str, object] = {}
        if ask_server:
            try:
                answer = probe(LIBRARY_URL)
                size = answer.size
                reported = {"last_modified": answer.last_modified, "etag": answer.etag}
            except FetchError as error:
                reported = {"error": str(error)}
        card = library_card(size)
        card["server"] = reported
        return card

    def check_update(self) -> dict[str, object]:
        manifest = self.manifest()
        answer = probe(LIBRARY_URL)
        server = {"size": answer.size, "last_modified": answer.last_modified, "etag": answer.etag}
        if manifest is None:
            return {"available": True, "reason": "no library has been fetched", "server": server, "installed": None}
        same = (
            (answer.etag and answer.etag == manifest.etag)
            or (not answer.etag and answer.last_modified == manifest.last_modified and answer.size == manifest.bytes)
        )
        return {
            "available": not same,
            "reason": "the archive on the server is the one installed" if same else "the archive on the server has changed",
            "server": server,
            "installed": {"release": manifest.release, "last_modified": manifest.last_modified, "etag": manifest.etag, "size": manifest.bytes},
        }

    def fetch(
        self,
        consent: FetchConsent | None,
        *,
        progress: StageProgress | None = None,
        cancel: threading.Event | None = None,
    ) -> Manifest:
        if not self._fetching.acquire(blocking=False):
            raise FetchError("a fetch is already running")
        try:
            manifest = fetch_library(self.data_dir, consent, progress=progress, cancel=cancel)
        finally:
            self._fetching.release()
        with self._lock:
            self.folder_setting = None
            self._located = None
        self.library()
        return manifest

    def _build(self, check: LibraryCheck, progress: Progress | None, reuse: bool) -> PartIndex:
        with self._building:
            with self._lock:
                if reuse and self._index is not None and self._index.root == str(check.root):
                    return self._index
            built, _ = open_index(check, self.data_dir, progress=progress)
            built.made = check.made
            with self._lock:
                if self._located is not None and self._located.found is check:
                    self._index = built
            return built

    def index(self, progress: Progress | None = None) -> PartIndex:
        check = self.require()
        with self._lock:
            if self._index is not None:
                return self._index
        return self._build(check, progress, reuse=True)

    def index_stale(self) -> bool:
        check = self.require()
        with self._lock:
            current = self._index
        return current is None or current.fingerprint != fingerprint(check)

    def rebuild_index(self, progress: Progress | None = None) -> PartIndex:
        return self._build(self.require(), progress, reuse=False)

    def index_if_ready(self) -> PartIndex | None:
        check = self.library()
        with self._lock:
            if self._index is not None:
                return self._index
        saved = latest_saved(self.data_dir)
        if saved is None or check is None or saved.root != str(check.root):
            return None
        saved.made = check.made
        return saved

    def search(
        self,
        text: str,
        *,
        category: str = "",
        within: Collection[str] | None = None,
        exclude: Collection[str] | None = None,
        include_printed: bool = False,
        limit: int | None = 200,
    ) -> list[Hit]:
        return search(
            self.index(),
            text,
            category=category,
            within=within,
            exclude=exclude,
            include_printed=include_printed,
            limit=limit,
        )

    def categories(
        self,
        include_printed: bool = False,
        order: Sequence[str] = (),
        starred: Collection[str] = (),
    ) -> list[dict[str, object]]:
        return self.index().categories(include_printed, order, starred)

    def parts_in(self, category: str, include_printed: bool = False) -> list[PartEntry]:
        return self.index().in_category(category, include_printed)

    def lookup(self, numbers: Sequence[str]) -> list[dict[str, object]]:
        return self.index().lookup(numbers)

    def info(self, number: str) -> dict[str, object] | None:
        index = self.index()
        entry = index.get(number)
        if entry is None:
            return None
        shown = entry.as_dict()
        target = index.follow(number)
        if target is not None and target is not entry:
            shown["target_entry"] = target.as_dict()
        return shown

    def resolver(self) -> Resolver:
        check = self.require()
        with self._lock:
            if self._resolver is None or self._resolver.library is not check:
                self._resolver = Resolver(check, self.quality)
            return self._resolver

    def resolve(
        self,
        reference: str,
        *,
        document_blocks: Collection[str] | None = None,
        model_folder: Path | None = None,
        from_library: bool = False,
    ) -> Resolved | None:
        return self.resolver().resolve(
            reference,
            document_blocks=document_blocks,
            model_folder=model_folder,
            from_library=from_library,
        )

    def set_quality(self, quality: Quality | str) -> None:
        with self._lock:
            self.quality = Quality(quality)
            self._resolver = None

    def colours(self) -> ColourTable:
        check = self.require()
        assert check.config is not None
        stat = check.config.stat()
        stamp = (stat.st_size, stat.st_mtime_ns)
        with self._lock:
            if self._colours is None or self._colours_stamp != stamp:
                self._colours = read_colours(check.config)
                self._colours_stamp = stamp
            return self._colours
