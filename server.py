from __future__ import annotations

import copy
import functools
import io
import json
import logging
import mimetypes
import os
import re
import shutil
import subprocess
import sys
import threading
import urllib.parse
from datetime import datetime
from email.parser import BytesParser
from email.policy import default as email_default_policy
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable
from uuid import uuid4


JSONValue = dict[str, Any]
Normalizer = Callable[[Any], Any]

DEFAULT_RESUME_TEMPLATE = "classic"
MODERN_RESUME_TEMPLATE = "modern"
COMPACT_RESUME_DENSITY = "compact"
STANDARD_RESUME_DENSITY = "standard"
RELAXED_RESUME_DENSITY = "relaxed"

RESUME_LAYOUT_PRESETS: dict[str, dict[str, Any]] = {
    COMPACT_RESUME_DENSITY: {
        "density": COMPACT_RESUME_DENSITY,
        "baseFontSize": 11,
        "lineHeight": 1.32,
        "pagePadding": 10,
        "sectionSpacing": 10,
        "itemSpacing": 6,
        "headerSpacing": 10,
        "photoSize": 82,
    },
    STANDARD_RESUME_DENSITY: {
        "density": STANDARD_RESUME_DENSITY,
        "baseFontSize": 12,
        "lineHeight": 1.45,
        "pagePadding": 14,
        "sectionSpacing": 14,
        "itemSpacing": 9,
        "headerSpacing": 14,
        "photoSize": 92,
    },
    RELAXED_RESUME_DENSITY: {
        "density": RELAXED_RESUME_DENSITY,
        "baseFontSize": 13,
        "lineHeight": 1.58,
        "pagePadding": 18,
        "sectionSpacing": 18,
        "itemSpacing": 12,
        "headerSpacing": 18,
        "photoSize": 102,
    },
}


def now_iso() -> str:
    return datetime.now().astimezone().isoformat()


def normalize_string(value: Any) -> str:
    return value if isinstance(value, str) else ""


def normalize_string_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [item for item in (normalize_string(entry).strip() for entry in value) if item]


def get_runtime_base_dir() -> Path:
    candidate = os.environ.get("CODEX_RUNTIME_DIR", "").strip()
    if candidate:
        return Path(candidate)
    home_dir = Path.home()
    return home_dir / ".codex" / "memories" / "todo-runtime"


def clamp_int(value: Any, minimum: int, maximum: int, fallback: int) -> int:
    if value is None or value == "":
        return fallback
    try:
        number = int(value)
    except (TypeError, ValueError):
        return fallback
    if number == 0:
        return fallback
    if number < minimum:
        return minimum
    if number > maximum:
        return maximum
    return number


def clamp_float(value: Any, minimum: float, maximum: float, fallback: float) -> float:
    if value is None or value == "":
        return fallback
    try:
        number = float(value)
    except (TypeError, ValueError):
        return fallback
    if number == 0:
        return fallback
    if number < minimum:
        return minimum
    if number > maximum:
        return maximum
    return number


def normalize_resume_template(template: Any) -> str:
    if template in {DEFAULT_RESUME_TEMPLATE, MODERN_RESUME_TEMPLATE}:
        return str(template)
    return DEFAULT_RESUME_TEMPLATE


def normalize_resume_density(density: Any) -> str:
    if density in {COMPACT_RESUME_DENSITY, STANDARD_RESUME_DENSITY, RELAXED_RESUME_DENSITY}:
        return str(density)
    return COMPACT_RESUME_DENSITY


def normalize_resume_layout(raw: Any) -> dict[str, Any]:
    source = raw if isinstance(raw, dict) else {}
    preset = RESUME_LAYOUT_PRESETS[normalize_resume_density(source.get("density"))]
    return {
        "density": preset["density"],
        "baseFontSize": clamp_int(source.get("baseFontSize"), 10, 16, preset["baseFontSize"]),
        "lineHeight": clamp_float(source.get("lineHeight"), 1.1, 1.9, preset["lineHeight"]),
        "pagePadding": clamp_int(source.get("pagePadding"), 6, 24, preset["pagePadding"]),
        "sectionSpacing": clamp_int(source.get("sectionSpacing"), 6, 24, preset["sectionSpacing"]),
        "itemSpacing": clamp_int(source.get("itemSpacing"), 4, 18, preset["itemSpacing"]),
        "headerSpacing": clamp_int(source.get("headerSpacing"), 6, 24, preset["headerSpacing"]),
        "photoSize": clamp_int(source.get("photoSize"), 60, 140, preset["photoSize"]),
    }


def normalize_resume(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise ValueError("resume payload must be an object")

    personal_info_source = raw.get("personalInfo")
    if not isinstance(personal_info_source, dict):
        personal_info_source = {}

    def map_collection(value: Any, mapper: Normalizer) -> list[Any]:
        if not isinstance(value, list):
            return []
        return [mapper(item) for item in value]

    return {
        "id": normalize_string(raw.get("id")),
        "name": normalize_string(raw.get("name")),
        "template": normalize_resume_template(raw.get("template")),
        "layout": normalize_resume_layout(raw.get("layout")),
        "personalInfo": {
            "name": normalize_string(personal_info_source.get("name")),
            "phone": normalize_string(personal_info_source.get("phone")),
            "email": normalize_string(personal_info_source.get("email")),
            "status": normalize_string(personal_info_source.get("status")),
            "jobTarget": normalize_string(personal_info_source.get("jobTarget")),
            "photoUrl": normalize_string(personal_info_source.get("photoUrl")),
            "github": normalize_string(personal_info_source.get("github")),
            "blog": normalize_string(personal_info_source.get("blog")),
            "college": normalize_string(personal_info_source.get("college")),
            "major": normalize_string(personal_info_source.get("major")),
            "degree": normalize_string(personal_info_source.get("degree")),
            "graduationYear": normalize_string(personal_info_source.get("graduationYear")),
        },
        "education": map_collection(
            raw.get("education"),
            lambda item: {
                "school": normalize_string((item or {}).get("school") if isinstance(item, dict) else ""),
                "major": normalize_string((item or {}).get("major") if isinstance(item, dict) else ""),
                "degree": normalize_string((item or {}).get("degree") if isinstance(item, dict) else ""),
                "startDate": normalize_string((item or {}).get("startDate") if isinstance(item, dict) else ""),
                "endDate": normalize_string((item or {}).get("endDate") if isinstance(item, dict) else ""),
                "description": normalize_string((item or {}).get("description") if isinstance(item, dict) else ""),
            },
        ),
        "experience": map_collection(
            raw.get("experience"),
            lambda item: {
                "company": normalize_string((item or {}).get("company") if isinstance(item, dict) else ""),
                "position": normalize_string((item or {}).get("position") if isinstance(item, dict) else ""),
                "startDate": normalize_string((item or {}).get("startDate") if isinstance(item, dict) else ""),
                "endDate": normalize_string((item or {}).get("endDate") if isinstance(item, dict) else ""),
                "description": normalize_string((item or {}).get("description") if isinstance(item, dict) else ""),
            },
        ),
        "projects": map_collection(
            raw.get("projects"),
            lambda item: {
                "name": normalize_string((item or {}).get("name") if isinstance(item, dict) else ""),
                "role": normalize_string((item or {}).get("role") if isinstance(item, dict) else ""),
                "techStack": normalize_string((item or {}).get("techStack") if isinstance(item, dict) else ""),
                "startDate": normalize_string((item or {}).get("startDate") if isinstance(item, dict) else ""),
                "endDate": normalize_string((item or {}).get("endDate") if isinstance(item, dict) else ""),
                "description": normalize_string((item or {}).get("description") if isinstance(item, dict) else ""),
            },
        ),
        "skills": map_collection(
            raw.get("skills"),
            lambda item: {
                "category": normalize_string((item or {}).get("category") if isinstance(item, dict) else ""),
                "items": normalize_string_list((item or {}).get("items") if isinstance(item, dict) else []),
            },
        ),
        "createdAt": normalize_string(raw.get("createdAt")),
        "updatedAt": normalize_string(raw.get("updatedAt")),
    }


def normalize_application(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise ValueError("application payload must be an object")

    interviews: list[dict[str, str]] = []
    if isinstance(raw.get("interviews"), list):
        for item in raw["interviews"]:
            source = item if isinstance(item, dict) else {}
            interviews.append(
                {
                    "round": normalize_string(source.get("round")),
                    "date": normalize_string(source.get("date")),
                    "note": normalize_string(source.get("note")),
                }
            )

    return {
        "id": normalize_string(raw.get("id")),
        "company": normalize_string(raw.get("company")),
        "position": normalize_string(raw.get("position")),
        "url": normalize_string(raw.get("url")),
        "salary": normalize_string(raw.get("salary")),
        "status": normalize_string(raw.get("status")),
        "applyDate": normalize_string(raw.get("applyDate")),
        "interviews": interviews,
        "note": normalize_string(raw.get("note")),
        "createdAt": normalize_string(raw.get("createdAt")),
        "updatedAt": normalize_string(raw.get("updatedAt")),
    }


def sanitize_filename(value: str) -> str:
    replacer = str.maketrans(
        {
            "/": "-",
            "\\": "-",
            ":": "-",
            "*": "",
            "?": "",
            '"': "",
            "<": "",
            ">": "",
            "|": "",
        }
    )
    return value.translate(replacer).strip()


def parse_json_body(raw_body: bytes) -> JSONValue:
    if not raw_body:
        raise ValueError("request body is empty")
    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError("invalid json payload") from exc
    if not isinstance(payload, dict):
        raise ValueError("json payload must be an object")
    return payload


def parse_multipart_form_data(content_type: str, body: bytes) -> tuple[dict[str, str], dict[str, dict[str, Any]]]:
    if "multipart/form-data" not in content_type.lower():
        raise ValueError("expected multipart/form-data")

    message = BytesParser(policy=email_default_policy).parsebytes(
        f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("utf-8") + body
    )
    if not message.is_multipart():
        raise ValueError("invalid multipart payload")

    fields: dict[str, str] = {}
    files: dict[str, dict[str, Any]] = {}
    for part in message.iter_parts():
        if part.get_content_disposition() != "form-data":
            continue
        name = part.get_param("name", header="content-disposition")
        if not name:
            continue

        filename = part.get_filename()
        payload = part.get_payload(decode=True) or b""
        if filename is None:
            charset = part.get_content_charset() or "utf-8"
            fields[name] = payload.decode(charset, errors="replace")
            continue

        files[name] = {
            "filename": filename,
            "content": payload,
            "content_type": part.get_content_type(),
        }
    return fields, files


def safe_resolve(base: Path, relative_path: str) -> Path | None:
    base_resolved = base.resolve(strict=False)
    target = (base_resolved / relative_path).resolve(strict=False)
    try:
        target.relative_to(base_resolved)
    except ValueError:
        return None
    return target


class JsonListStore:
    def __init__(self, path: Path, *, normalizer: Normalizer | None = None) -> None:
        self.path = path
        self.normalizer = normalizer
        self._lock = threading.RLock()
        self._items: list[dict[str, Any]] = []
        self._load()

    def _load(self) -> None:
        if not self.path.exists():
            self._items = []
            return

        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            logging.warning("failed to load %s: %s", self.path, exc)
            self._items = []
            return

        if not isinstance(raw, list):
            logging.warning("expected %s to contain a JSON list", self.path)
            self._items = []
            return

        items: list[dict[str, Any]] = []
        for item in raw:
            if not isinstance(item, dict):
                continue
            normalized = self.normalizer(item) if self.normalizer else item
            if isinstance(normalized, dict):
                items.append(normalized)
        self._items = items

    def _save_locked(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        temp_path = self.path.with_suffix(f"{self.path.suffix}.tmp")
        temp_path.write_text(
            json.dumps(self._items, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        temp_path.replace(self.path)

    def all(self) -> list[dict[str, Any]]:
        with self._lock:
            return copy.deepcopy(self._items)

    def get(self, item_id: str) -> dict[str, Any] | None:
        with self._lock:
            for item in self._items:
                if item.get("id") == item_id:
                    return copy.deepcopy(item)
        return None

    def append(self, item: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            self._items.append(copy.deepcopy(item))
            self._save_locked()
            return copy.deepcopy(item)

    def replace(self, item_id: str, item: dict[str, Any]) -> dict[str, Any] | None:
        with self._lock:
            for index, existing in enumerate(self._items):
                if existing.get("id") == item_id:
                    self._items[index] = copy.deepcopy(item)
                    self._save_locked()
                    return copy.deepcopy(item)
        return None

    def delete(self, item_id: str) -> bool:
        with self._lock:
            for index, existing in enumerate(self._items):
                if existing.get("id") == item_id:
                    del self._items[index]
                    self._save_locked()
                    return True
        return False


class BackendApp:
    def __init__(self, root_dir: Path) -> None:
        self.root_dir = root_dir
        self.data_dir = root_dir / "data"
        self.uploads_dir = self.data_dir / "uploads"
        self.resume_photo_dir = self.uploads_dir / "resume-photos"
        self.frontend_dist_dir = root_dir / "frontend" / "dist"
        self.runtime_dir = get_runtime_base_dir()
        self.applications = JsonListStore(self.data_dir / "applications.json", normalizer=normalize_application)
        self.resumes = JsonListStore(self.data_dir / "resumes.json", normalizer=normalize_resume)
        self.bound_host = "127.0.0.1"
        self.bound_port = 8080

        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.resume_photo_dir.mkdir(parents=True, exist_ok=True)
        self.runtime_dir.mkdir(parents=True, exist_ok=True)

    def handle(self, handler: BaseHTTPRequestHandler) -> None:
        method = handler.command.upper()
        parsed = urllib.parse.urlsplit(handler.path)
        path = urllib.parse.unquote(parsed.path)

        if method == "OPTIONS":
            self.send_empty(handler, HTTPStatus.NO_CONTENT)
            return

        if path.startswith("/api/"):
            self.handle_api(handler, method, path)
            return

        if path.startswith("/uploads/"):
            if method != "GET":
                self.send_json(handler, HTTPStatus.METHOD_NOT_ALLOWED, {"error": "method not allowed"})
                return
            self.serve_upload(handler, path)
            return

        if method != "GET":
            self.send_text(handler, HTTPStatus.METHOD_NOT_ALLOWED, "method not allowed")
            return

        self.serve_frontend(handler, path)

    def handle_api(self, handler: BaseHTTPRequestHandler, method: str, path: str) -> None:
        if path == "/api/applications":
            if method == "GET":
                self.send_json(handler, HTTPStatus.OK, self.applications.all())
                return
            if method == "POST":
                self.create_application(handler)
                return
            self.send_json(handler, HTTPStatus.METHOD_NOT_ALLOWED, {"error": "method not allowed"})
            return

        match = re.fullmatch(r"/api/applications/([^/]+)", path)
        if match:
            item_id = match.group(1)
            if method == "PUT":
                self.update_application(handler, item_id)
                return
            if method == "DELETE":
                self.delete_application(handler, item_id)
                return
            self.send_json(handler, HTTPStatus.METHOD_NOT_ALLOWED, {"error": "method not allowed"})
            return

        if path == "/api/resumes":
            if method == "GET":
                self.send_json(handler, HTTPStatus.OK, self.resumes.all())
                return
            if method == "POST":
                self.create_resume(handler)
                return
            self.send_json(handler, HTTPStatus.METHOD_NOT_ALLOWED, {"error": "method not allowed"})
            return

        match = re.fullmatch(r"/api/resumes/([^/]+)/pdf", path)
        if match:
            if method != "GET":
                self.send_json(handler, HTTPStatus.METHOD_NOT_ALLOWED, {"error": "method not allowed"})
                return
            self.export_resume_pdf(handler, match.group(1))
            return

        match = re.fullmatch(r"/api/resumes/([^/]+)", path)
        if match:
            item_id = match.group(1)
            if method == "GET":
                self.get_resume(handler, item_id)
                return
            if method == "PUT":
                self.update_resume(handler, item_id)
                return
            if method == "DELETE":
                self.delete_resume(handler, item_id)
                return
            self.send_json(handler, HTTPStatus.METHOD_NOT_ALLOWED, {"error": "method not allowed"})
            return

        if path == "/api/uploads/resume-photo":
            if method != "POST":
                self.send_json(handler, HTTPStatus.METHOD_NOT_ALLOWED, {"error": "method not allowed"})
                return
            self.upload_resume_photo(handler)
            return

        self.send_json(handler, HTTPStatus.NOT_FOUND, {"error": "not found"})

    def create_application(self, handler: BaseHTTPRequestHandler) -> None:
        try:
            payload = normalize_application(parse_json_body(self.read_body(handler)))
        except ValueError as exc:
            self.send_json(handler, HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            return

        timestamp = now_iso()
        payload["id"] = str(uuid4())
        payload["createdAt"] = timestamp
        payload["updatedAt"] = timestamp

        self.applications.append(payload)
        self.send_json(handler, HTTPStatus.CREATED, payload)

    def update_application(self, handler: BaseHTTPRequestHandler, item_id: str) -> None:
        existing = self.applications.get(item_id)
        if existing is None:
            self.send_json(handler, HTTPStatus.NOT_FOUND, {"error": "application not found"})
            return

        try:
            payload = normalize_application(parse_json_body(self.read_body(handler)))
        except ValueError as exc:
            self.send_json(handler, HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            return

        payload["id"] = item_id
        payload["createdAt"] = existing.get("createdAt", "")
        payload["updatedAt"] = now_iso()
        self.applications.replace(item_id, payload)
        self.send_json(handler, HTTPStatus.OK, payload)

    def delete_application(self, handler: BaseHTTPRequestHandler, item_id: str) -> None:
        if not self.applications.delete(item_id):
            self.send_json(handler, HTTPStatus.NOT_FOUND, {"error": "application not found"})
            return
        self.send_json(handler, HTTPStatus.OK, {"message": "deleted"})

    def get_resume(self, handler: BaseHTTPRequestHandler, item_id: str) -> None:
        resume = self.resumes.get(item_id)
        if resume is None:
            self.send_json(handler, HTTPStatus.NOT_FOUND, {"error": "resume not found"})
            return
        self.send_json(handler, HTTPStatus.OK, resume)

    def create_resume(self, handler: BaseHTTPRequestHandler) -> None:
        try:
            payload = normalize_resume(parse_json_body(self.read_body(handler)))
        except ValueError as exc:
            self.send_json(handler, HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            return

        timestamp = now_iso()
        payload["id"] = str(uuid4())
        payload["createdAt"] = timestamp
        payload["updatedAt"] = timestamp

        self.resumes.append(payload)
        self.send_json(handler, HTTPStatus.CREATED, payload)

    def update_resume(self, handler: BaseHTTPRequestHandler, item_id: str) -> None:
        existing = self.resumes.get(item_id)
        if existing is None:
            self.send_json(handler, HTTPStatus.NOT_FOUND, {"error": "resume not found"})
            return

        try:
            payload = normalize_resume(parse_json_body(self.read_body(handler)))
        except ValueError as exc:
            self.send_json(handler, HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            return

        payload["id"] = item_id
        payload["createdAt"] = existing.get("createdAt", "")
        payload["updatedAt"] = now_iso()

        self.resumes.replace(item_id, payload)
        self.send_json(handler, HTTPStatus.OK, payload)

    def delete_resume(self, handler: BaseHTTPRequestHandler, item_id: str) -> None:
        if not self.resumes.delete(item_id):
            self.send_json(handler, HTTPStatus.NOT_FOUND, {"error": "resume not found"})
            return
        self.send_json(handler, HTTPStatus.OK, {"message": "deleted"})

    def upload_resume_photo(self, handler: BaseHTTPRequestHandler) -> None:
        content_type = handler.headers.get("Content-Type", "")
        try:
            _, files = parse_multipart_form_data(content_type, self.read_body(handler))
        except ValueError as exc:
            self.send_json(handler, HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            return

        uploaded = files.get("file")
        if uploaded is None:
            self.send_json(handler, HTTPStatus.BAD_REQUEST, {"error": "file is required"})
            return

        filename = normalize_string(uploaded.get("filename"))
        extension = Path(filename).suffix.lower()
        if extension not in {".jpg", ".jpeg", ".png"}:
            self.send_json(handler, HTTPStatus.BAD_REQUEST, {"error": "unsupported file type"})
            return

        content = uploaded.get("content") or b""
        if len(content) > 5 << 20:
            self.send_json(handler, HTTPStatus.BAD_REQUEST, {"error": "file is too large"})
            return

        saved_name = f"{uuid4()}{extension}"
        destination = self.resume_photo_dir / saved_name
        destination.write_bytes(content)

        self.send_json(handler, HTTPStatus.CREATED, {"url": f"/uploads/resume-photos/{saved_name}"})

    def export_resume_pdf(self, handler: BaseHTTPRequestHandler, item_id: str) -> None:
        resume = self.resumes.get(item_id)
        if resume is None:
            self.send_json(handler, HTTPStatus.NOT_FOUND, {"error": "resume not found"})
            return

        try:
            pdf_bytes = self.generate_resume_pdf(handler, resume)
        except Exception:  # noqa: BLE001
            logging.exception("failed to export resume pdf")
            self.send_json(handler, HTTPStatus.INTERNAL_SERVER_ERROR, {"error": "failed to export pdf"})
            return

        filename = sanitize_filename(normalize_string(resume.get("name"))) or "resume"
        ascii_filename = re.sub(r"[^A-Za-z0-9._-]+", "_", filename).strip("._-") or "resume"
        disposition = f'attachment; filename="{ascii_filename}.pdf"; filename*=UTF-8\'\'{urllib.parse.quote(filename + ".pdf")}'
        self.send_bytes(
            handler,
            HTTPStatus.OK,
            pdf_bytes,
            "application/pdf",
            extra_headers={"Content-Disposition": disposition},
        )

    def generate_resume_pdf(self, handler: BaseHTTPRequestHandler, resume: dict[str, Any]) -> bytes:
        resume_id = normalize_string(resume.get("id"))
        if resume_id:
            try:
                return self.generate_resume_pdf_with_browser(handler, resume_id)
            except Exception as exc:  # noqa: BLE001
                logging.warning("browser pdf export failed, using Pillow fallback: %s", exc)

        return render_resume_pdf_with_pillow(resume, self.uploads_dir)

    def generate_resume_pdf_with_browser(self, handler: BaseHTTPRequestHandler, item_id: str) -> bytes:
        browser_path = find_headless_browser()
        export_url = self.build_resume_export_url(handler, item_id)

        job_dir = self.runtime_dir / f"pdf-export-{uuid4()}"
        user_data_dir = job_dir / "browser-profile"
        output_path = job_dir / "resume.pdf"
        user_data_dir.mkdir(parents=True, exist_ok=True)
        try:
            command = [
                browser_path,
                "--headless",
                "--disable-gpu",
                "--hide-scrollbars",
                "--run-all-compositor-stages-before-draw",
                "--virtual-time-budget=10000",
                f"--user-data-dir={user_data_dir}",
                f"--print-to-pdf={output_path}",
                "--print-to-pdf-no-header",
                export_url,
            ]
            creation_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
            completed = subprocess.run(
                command,
                capture_output=True,
                text=False,
                timeout=30,
                creationflags=creation_flags,
                check=False,
            )
            if completed.returncode != 0:
                output_bytes = completed.stderr or completed.stdout or b""
                output = output_bytes.decode("utf-8", errors="replace").strip()
                raise RuntimeError(f"headless browser failed: {output}")

            pdf_bytes = output_path.read_bytes()
            if not pdf_bytes:
                raise RuntimeError("generated pdf is empty")
            return pdf_bytes
        finally:
            shutil.rmtree(job_dir, ignore_errors=True)

    def build_resume_export_url(self, handler: BaseHTTPRequestHandler, item_id: str) -> str:
        scheme = handler.headers.get("X-Forwarded-Proto", "http").split(",", 1)[0].strip() or "http"
        host = handler.headers.get("Host", "").strip()
        if not host:
            fallback_host = self.bound_host
            if fallback_host in {"0.0.0.0", "::"}:
                fallback_host = "127.0.0.1"
            host = f"{fallback_host}:{self.bound_port}"
        quoted_id = urllib.parse.quote(item_id, safe="")
        return f"{scheme}://{host}/resume-export/{quoted_id}?pdf=1"

    def serve_upload(self, handler: BaseHTTPRequestHandler, path: str) -> None:
        relative = path[len("/uploads/") :]
        target = safe_resolve(self.uploads_dir, relative)
        if target is None or not target.is_file():
            self.send_text(handler, HTTPStatus.NOT_FOUND, "file not found")
            return
        self.send_file(handler, target)

    def serve_frontend(self, handler: BaseHTTPRequestHandler, path: str) -> None:
        index_path = self.frontend_dist_dir / "index.html"
        if not index_path.is_file():
            self.send_text(handler, HTTPStatus.NOT_FOUND, "frontend build not found; run `cd frontend && npm run build`")
            return

        relative = path.lstrip("/")
        if not relative:
            self.send_file(handler, index_path)
            return

        target = safe_resolve(self.frontend_dist_dir, relative)
        if target and target.is_file():
            self.send_file(handler, target)
            return

        self.send_file(handler, index_path)

    def send_json(self, handler: BaseHTTPRequestHandler, status: HTTPStatus, payload: Any) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_bytes(handler, status, body, "application/json; charset=utf-8")

    def send_text(self, handler: BaseHTTPRequestHandler, status: HTTPStatus, content: str) -> None:
        self.send_bytes(handler, status, content.encode("utf-8"), "text/plain; charset=utf-8")

    def send_empty(self, handler: BaseHTTPRequestHandler, status: HTTPStatus) -> None:
        handler.send_response(status)
        handler.send_header("Content-Length", "0")
        handler.end_headers()

    def send_file(self, handler: BaseHTTPRequestHandler, target: Path) -> None:
        content_type, _ = mimetypes.guess_type(str(target))
        self.send_bytes(handler, HTTPStatus.OK, target.read_bytes(), content_type or "application/octet-stream")

    def send_bytes(
        self,
        handler: BaseHTTPRequestHandler,
        status: HTTPStatus,
        body: bytes,
        content_type: str,
        *,
        extra_headers: dict[str, str] | None = None,
    ) -> None:
        handler.send_response(status)
        handler.send_header("Content-Type", content_type)
        handler.send_header("Content-Length", str(len(body)))
        if extra_headers:
            for key, value in extra_headers.items():
                handler.send_header(key, value)
        handler.end_headers()
        handler.wfile.write(body)

    @staticmethod
    def read_body(handler: BaseHTTPRequestHandler) -> bytes:
        try:
            length = int(handler.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0:
            return b""
        return handler.rfile.read(length)


def find_headless_browser() -> str:
    candidates: list[str] = []
    configured = os.environ.get("RESUME_PDF_BROWSER", "").strip()
    if configured:
        candidates.append(configured)

    if os.name == "nt":
        candidates.extend(
            [
                r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
                r"C:\Program Files\Google\Chrome\Application\chrome.exe",
                r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            ]
        )
        command_candidates = ["msedge", "chrome", "chromium"]
    elif sys.platform == "darwin":
        candidates.extend(
            [
                "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
                "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
                "/Applications/Chromium.app/Contents/MacOS/Chromium",
            ]
        )
        command_candidates = ["microsoft-edge", "google-chrome", "chromium"]
    else:
        candidates.extend(
            [
                "/usr/bin/microsoft-edge",
                "/usr/bin/microsoft-edge-stable",
                "/usr/bin/google-chrome",
                "/usr/bin/google-chrome-stable",
                "/usr/bin/chromium",
                "/usr/bin/chromium-browser",
            ]
        )
        command_candidates = ["microsoft-edge", "google-chrome", "chromium", "chromium-browser"]

    for name in command_candidates:
        resolved = shutil.which(name)
        if resolved:
            candidates.append(resolved)

    seen: set[str] = set()
    for candidate in candidates:
        if not candidate:
            continue
        resolved = shutil.which(candidate) or candidate
        if resolved in seen:
            continue
        seen.add(resolved)
        if Path(resolved).is_file():
            return resolved

    raise RuntimeError("no supported headless browser found")


@functools.lru_cache(maxsize=1)
def get_resume_font_candidates() -> tuple[str, str]:
    candidates = [
        (r"C:\Windows\Fonts\msyhbd.ttc", r"C:\Windows\Fonts\msyh.ttc"),
        (r"C:\Windows\Fonts\simhei.ttf", r"C:\Windows\Fonts\simsun.ttc"),
        (r"C:\Windows\Fonts\arialbd.ttf", r"C:\Windows\Fonts\arial.ttf"),
        ("/System/Library/Fonts/PingFang.ttc", "/System/Library/Fonts/PingFang.ttc"),
        ("/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"),
        ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
    ]

    for bold_path, regular_path in candidates:
        if Path(regular_path).is_file():
            return bold_path if Path(bold_path).is_file() else regular_path, regular_path

    return "", ""


def load_resume_font(size: int, *, bold: bool = False) -> Any:
    from PIL import ImageFont

    bold_path, regular_path = get_resume_font_candidates()
    preferred_path = bold_path if bold and bold_path else regular_path
    if preferred_path:
        try:
            return ImageFont.truetype(preferred_path, size=size)
        except OSError:
            pass
    return ImageFont.load_default()


def render_resume_pdf_with_pillow(resume: dict[str, Any], uploads_dir: Path) -> bytes:
    from PIL import Image, ImageDraw, ImageOps

    page_width = 1240
    page_height = 1754
    margin = 90
    content_width = page_width - margin * 2
    layout = resume.get("layout") if isinstance(resume.get("layout"), dict) else {}
    base_font_size = clamp_int(layout.get("baseFontSize"), 10, 16, 12)
    body_size = max(22, base_font_size * 2)
    small_size = max(18, body_size - 4)
    title_size = max(42, body_size * 2)
    heading_size = max(28, body_size + 6)
    line_gap = max(10, int(body_size * 0.35))
    section_gap = max(26, int(body_size * 0.95))

    title_font = load_resume_font(title_size, bold=True)
    heading_font = load_resume_font(heading_size, bold=True)
    body_font = load_resume_font(body_size)
    strong_font = load_resume_font(body_size, bold=True)
    small_font = load_resume_font(small_size)

    pages: list[Any] = []
    page = Image.new("RGB", (page_width, page_height), "white")
    draw = ImageDraw.Draw(page)
    current_y = margin

    def text_height(font: Any, sample: str = "Hg") -> int:
        box = draw.textbbox((0, 0), sample, font=font)
        return box[3] - box[1]

    def text_width(font: Any, text: str) -> int:
        box = draw.textbbox((0, 0), text or " ", font=font)
        return box[2] - box[0]

    def wrap_text(text: str, font: Any, max_width: int) -> list[str]:
        stripped = normalize_string(text)
        if not stripped:
            return []

        lines: list[str] = []
        for paragraph in stripped.splitlines():
            paragraph = paragraph.strip()
            if not paragraph:
                lines.append("")
                continue

            current = ""
            for char in paragraph:
                candidate = current + char
                if not current or text_width(font, candidate) <= max_width:
                    current = candidate
                    continue
                lines.append(current)
                current = char
            if current:
                lines.append(current)
        return lines

    def new_page() -> None:
        nonlocal page, draw, current_y
        pages.append(page)
        page = Image.new("RGB", (page_width, page_height), "white")
        draw = ImageDraw.Draw(page)
        current_y = margin

    def ensure_space(required_height: int) -> None:
        nonlocal current_y
        if current_y + required_height <= page_height - margin:
            return
        new_page()

    def draw_lines(lines: list[str], font: Any, x: int, max_width: int, *, fill: str = "#222222") -> None:
        nonlocal current_y
        if not lines:
            return

        line_height = text_height(font) + line_gap
        ensure_space(line_height * len(lines))
        for line in lines:
            wrapped = wrap_text(line, font, max_width) if line else [""]
            ensure_space(line_height * len(wrapped))
            for wrapped_line in wrapped:
                draw.text((x, current_y), wrapped_line, font=font, fill=fill)
                current_y += line_height

    def draw_rule() -> None:
        nonlocal current_y
        ensure_space(24)
        draw.line((margin, current_y, page_width - margin, current_y), fill="#d7dce3", width=3)
        current_y += 24

    def draw_section(title: str) -> None:
        nonlocal current_y
        ensure_space(text_height(heading_font) + section_gap)
        draw.text((margin, current_y), title, font=heading_font, fill="#13233a")
        current_y += text_height(heading_font) + 12
        draw.line((margin, current_y, margin + 120, current_y), fill="#315d9b", width=4)
        current_y += 18

    def render_entry(title: str, meta: str, description: str, *, title_color: str = "#1a1a1a") -> None:
        nonlocal current_y
        title_lines = wrap_text(title, strong_font, content_width)
        meta_lines = wrap_text(meta, small_font, content_width)
        body_lines = wrap_text(description, body_font, content_width)
        estimated_height = (
            max(1, len(title_lines)) * (text_height(strong_font) + line_gap)
            + len(meta_lines) * (text_height(small_font) + line_gap)
            + len(body_lines) * (text_height(body_font) + line_gap)
            + section_gap
        )
        ensure_space(estimated_height)
        draw_lines(title_lines, strong_font, margin, content_width, fill=title_color)
        draw_lines(meta_lines, small_font, margin, content_width, fill="#5c6773")
        draw_lines(body_lines, body_font, margin, content_width, fill="#222222")
        current_y += 12

    personal_info = resume.get("personalInfo") if isinstance(resume.get("personalInfo"), dict) else {}
    name = normalize_string(personal_info.get("name")) or normalize_string(resume.get("name")) or "Resume"
    status = normalize_string(personal_info.get("status"))
    job_target = normalize_string(personal_info.get("jobTarget"))

    photo_width = 0
    photo_url = normalize_string(personal_info.get("photoUrl"))
    if photo_url.startswith("/uploads/"):
        photo_relative_path = photo_url[len("/uploads/") :]
        photo_path = safe_resolve(uploads_dir, photo_relative_path)
        if photo_path and photo_path.is_file():
            try:
                with Image.open(photo_path) as source_image:
                    photo_size = clamp_int(layout.get("photoSize"), 60, 140, 92) * 3
                    prepared = ImageOps.fit(source_image.convert("RGB"), (photo_size, photo_size), method=Image.Resampling.LANCZOS)
                    prepared = ImageOps.expand(prepared, border=4, fill="#d8dee8")
                    photo_x = page_width - margin - prepared.width
                    page.paste(prepared, (photo_x, current_y))
                    photo_width = prepared.width + 36
            except OSError:
                photo_width = 0

    header_width = content_width - photo_width
    draw_lines(wrap_text(name, title_font, header_width), title_font, margin, header_width, fill="#10233e")
    summary_line = " / ".join(part for part in [status, job_target] if part)
    if summary_line:
        draw_lines(wrap_text(summary_line, body_font, header_width), body_font, margin, header_width, fill="#315d9b")

    contacts = [
        normalize_string(personal_info.get("phone")),
        normalize_string(personal_info.get("email")),
        normalize_string(personal_info.get("github")),
        normalize_string(personal_info.get("blog")),
    ]
    contact_line = " | ".join(part for part in contacts if part)
    if contact_line:
        draw_lines(wrap_text(contact_line, small_font, header_width), small_font, margin, header_width, fill="#4d5763")

    school_summary = " / ".join(
        part
        for part in [
            normalize_string(personal_info.get("college")),
            normalize_string(personal_info.get("major")),
            normalize_string(personal_info.get("degree")),
            normalize_string(personal_info.get("graduationYear")),
        ]
        if part
    )
    if school_summary:
        draw_lines(wrap_text(school_summary, small_font, header_width), small_font, margin, header_width, fill="#4d5763")

    draw_rule()

    education_items = resume.get("education") if isinstance(resume.get("education"), list) else []
    if education_items:
        draw_section("教育经历")
        for item in education_items:
            source = item if isinstance(item, dict) else {}
            title = normalize_string(source.get("school")) or "教育经历"
            meta = " / ".join(
                part
                for part in [
                    normalize_string(source.get("major")),
                    normalize_string(source.get("degree")),
                    format_date_range(normalize_string(source.get("startDate")), normalize_string(source.get("endDate"))),
                ]
                if part
            )
            render_entry(title, meta, normalize_string(source.get("description")))

    experience_items = resume.get("experience") if isinstance(resume.get("experience"), list) else []
    if experience_items:
        draw_section("实习经历")
        for item in experience_items:
            source = item if isinstance(item, dict) else {}
            title = " / ".join(part for part in [normalize_string(source.get("company")), normalize_string(source.get("position"))] if part)
            meta = format_date_range(normalize_string(source.get("startDate")), normalize_string(source.get("endDate")))
            render_entry(title or "实习经历", meta, normalize_string(source.get("description")))

    project_items = resume.get("projects") if isinstance(resume.get("projects"), list) else []
    if project_items:
        draw_section("项目经历")
        for item in project_items:
            source = item if isinstance(item, dict) else {}
            meta_parts = [
                normalize_string(source.get("role")),
                normalize_string(source.get("techStack")),
                format_date_range(normalize_string(source.get("startDate")), normalize_string(source.get("endDate"))),
            ]
            render_entry(
                normalize_string(source.get("name")) or "项目经历",
                " / ".join(part for part in meta_parts if part),
                normalize_string(source.get("description")),
            )

    skill_items = resume.get("skills") if isinstance(resume.get("skills"), list) else []
    if skill_items:
        draw_section("技能")
        for item in skill_items:
            source = item if isinstance(item, dict) else {}
            title = normalize_string(source.get("category")) or "技能"
            description = " / ".join(normalize_string_list(source.get("items")))
            render_entry(title, "", description)

    if current_y == margin:
        draw_lines(["No resume content"], body_font, margin, content_width)

    pages.append(page)
    output = io.BytesIO()
    pages[0].save(output, format="PDF", save_all=True, append_images=pages[1:], resolution=150.0)
    return output.getvalue()


def format_date_range(start_date: str, end_date: str) -> str:
    if start_date and end_date:
        return f"{start_date} - {end_date}"
    return start_date or end_date


def create_handler(app: BackendApp) -> type[BaseHTTPRequestHandler]:
    class RequestHandler(BaseHTTPRequestHandler):
        server_version = "InternTrackerPython/1.0"

        def do_GET(self) -> None:  # noqa: N802
            app.handle(self)

        def do_POST(self) -> None:  # noqa: N802
            app.handle(self)

        def do_PUT(self) -> None:  # noqa: N802
            app.handle(self)

        def do_DELETE(self) -> None:  # noqa: N802
            app.handle(self)

        def do_OPTIONS(self) -> None:  # noqa: N802
            app.handle(self)

        def end_headers(self) -> None:
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            super().end_headers()

        def log_message(self, format: str, *args: Any) -> None:
            logging.info("%s - %s", self.address_string(), format % args)

    return RequestHandler


def create_server(root_dir: Path, host: str = "127.0.0.1", port: int = 8080) -> ThreadingHTTPServer:
    app = BackendApp(root_dir)
    server = ThreadingHTTPServer((host, port), create_handler(app))
    server.daemon_threads = True
    app.bound_host = host
    app.bound_port = server.server_address[1]
    return server


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    root_dir = Path(__file__).resolve().parent
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8080"))
    server = create_server(root_dir, host=host, port=port)
    logging.info("Server starting at http://127.0.0.1:%s", server.server_address[1])
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        logging.info("Shutting down server")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
