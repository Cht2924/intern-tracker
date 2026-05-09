from __future__ import annotations

import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

import server


class NormalizeResumeTests(unittest.TestCase):
    def test_normalize_resume_defaults_template_and_collections(self) -> None:
        resume = server.normalize_resume({})

        self.assertEqual(resume["template"], server.DEFAULT_RESUME_TEMPLATE)
        self.assertEqual(resume["education"], [])
        self.assertEqual(resume["experience"], [])
        self.assertEqual(resume["projects"], [])
        self.assertEqual(resume["skills"], [])
        self.assertEqual(resume["layout"]["density"], server.COMPACT_RESUME_DENSITY)
        self.assertTrue(resume["layout"]["baseFontSize"] > 0)
        self.assertTrue(resume["layout"]["photoSize"] > 0)

    def test_normalize_resume_preserves_supported_template(self) -> None:
        resume = server.normalize_resume({"template": server.MODERN_RESUME_TEMPLATE})
        self.assertEqual(resume["template"], server.MODERN_RESUME_TEMPLATE)

    def test_normalize_resume_layout_clamps_values(self) -> None:
        layout = server.normalize_resume_layout(
            {
                "density": server.STANDARD_RESUME_DENSITY,
                "baseFontSize": 99,
                "lineHeight": 0.5,
                "pagePadding": -1,
                "sectionSpacing": 99,
                "itemSpacing": 99,
                "headerSpacing": 99,
                "photoSize": 999,
            }
        )

        self.assertEqual(layout["baseFontSize"], 16)
        self.assertEqual(layout["lineHeight"], 1.1)
        self.assertEqual(layout["pagePadding"], 6)
        self.assertEqual(layout["photoSize"], 140)


class BackendServerTests(unittest.TestCase):
    def setUp(self) -> None:
        self.workspace = tempfile.TemporaryDirectory()
        self.root_dir = Path(self.workspace.name)
        self.runtime_dir = Path(self.workspace.name) / "runtime"
        self.runtime_dir.mkdir(parents=True, exist_ok=True)
        self.previous_runtime_dir = server.os.environ.get("CODEX_RUNTIME_DIR")
        server.os.environ["CODEX_RUNTIME_DIR"] = str(self.runtime_dir)
        (self.root_dir / "frontend" / "dist" / "assets").mkdir(parents=True, exist_ok=True)
        (self.root_dir / "frontend" / "dist" / "index.html").write_text(
            "<!doctype html><html><body>frontend</body></html>",
            encoding="utf-8",
        )
        (self.root_dir / "frontend" / "dist" / "assets" / "app.js").write_text(
            "console.log('ok')",
            encoding="utf-8",
        )

        self.httpd = server.create_server(self.root_dir, host="127.0.0.1", port=0)
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()
        self.base_url = f"http://127.0.0.1:{self.httpd.server_address[1]}"

    def tearDown(self) -> None:
        if self.previous_runtime_dir is None:
            server.os.environ.pop("CODEX_RUNTIME_DIR", None)
        else:
            server.os.environ["CODEX_RUNTIME_DIR"] = self.previous_runtime_dir
        self.httpd.shutdown()
        self.httpd.server_close()
        self.thread.join(timeout=2)
        self.workspace.cleanup()

    def request(
        self,
        method: str,
        path: str,
        *,
        body: bytes | None = None,
        headers: dict[str, str] | None = None,
    ) -> tuple[int, dict[str, str], bytes]:
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=body,
            method=method,
            headers=headers or {},
        )
        try:
            with urllib.request.urlopen(req, timeout=5) as response:
                return response.status, dict(response.headers.items()), response.read()
        except urllib.error.HTTPError as exc:
            return exc.code, dict(exc.headers.items()), exc.read()

    def test_applications_crud(self) -> None:
        status, _, body = self.request("GET", "/api/applications")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body), [])

        created_payload = {
            "company": "OpenAI",
            "position": "Backend Intern",
            "status": "已投递",
            "applyDate": "2026-05-08",
            "interviews": [{"round": "一面", "date": "2026-05-10"}],
        }
        status, _, body = self.request(
            "POST",
            "/api/applications",
            body=json.dumps(created_payload, ensure_ascii=False).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(status, 201)
        created = json.loads(body)
        self.assertTrue(created["id"])
        self.assertTrue(created["createdAt"])
        self.assertEqual(created["company"], "OpenAI")

        application_id = created["id"]
        updated_payload = {
            "company": "OpenAI",
            "position": "Backend Engineer Intern",
            "status": "面试中",
            "applyDate": "2026-05-08",
            "interviews": [{"round": "一面", "date": "2026-05-11", "note": "online"}],
            "note": "follow up",
        }
        status, _, body = self.request(
            "PUT",
            f"/api/applications/{application_id}",
            body=json.dumps(updated_payload, ensure_ascii=False).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(status, 200)
        updated = json.loads(body)
        self.assertEqual(updated["position"], "Backend Engineer Intern")
        self.assertEqual(updated["createdAt"], created["createdAt"])

        status, _, body = self.request("GET", "/api/applications")
        self.assertEqual(status, 200)
        applications = json.loads(body)
        self.assertEqual(len(applications), 1)
        self.assertEqual(applications[0]["status"], "面试中")

        status, _, body = self.request("DELETE", f"/api/applications/{application_id}")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["message"], "deleted")

        status, _, body = self.request("GET", "/api/applications")
        self.assertEqual(json.loads(body), [])

    def test_resume_routes_and_static_fallback(self) -> None:
        create_payload = {
            "name": "Python Resume",
            "template": "unknown-template",
            "layout": {"density": "invalid", "baseFontSize": 99},
            "personalInfo": {"name": "Alice"},
        }
        status, _, body = self.request(
            "POST",
            "/api/resumes",
            body=json.dumps(create_payload, ensure_ascii=False).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(status, 201)
        created = json.loads(body)
        self.assertEqual(created["template"], "classic")
        self.assertEqual(created["layout"]["density"], "compact")
        self.assertEqual(created["layout"]["baseFontSize"], 16)
        self.assertEqual(created["education"], [])

        resume_id = created["id"]
        status, _, body = self.request("GET", f"/api/resumes/{resume_id}")
        self.assertEqual(status, 200)
        fetched = json.loads(body)
        self.assertEqual(fetched["personalInfo"]["name"], "Alice")

        status, headers, body = self.request("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn("text/html", headers.get("Content-Type", ""))
        self.assertIn("frontend", body.decode("utf-8"))

        status, _, body = self.request("GET", f"/resume-export/{resume_id}")
        self.assertEqual(status, 200)
        self.assertIn("frontend", body.decode("utf-8"))

    def test_resume_photo_upload_and_static_access(self) -> None:
        boundary = "----CodexBoundary"
        image_bytes = b"\xff\xd8\xff\xe0test-image"
        body = (
            f"--{boundary}\r\n"
            'Content-Disposition: form-data; name="file"; filename="photo.jpg"\r\n'
            "Content-Type: image/jpeg\r\n\r\n"
        ).encode("utf-8") + image_bytes + f"\r\n--{boundary}--\r\n".encode("utf-8")

        status, _, payload = self.request(
            "POST",
            "/api/uploads/resume-photo",
            body=body,
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        )
        self.assertEqual(status, 201)
        uploaded = json.loads(payload)
        self.assertTrue(uploaded["url"].startswith("/uploads/resume-photos/"))

        status, headers, file_body = self.request("GET", uploaded["url"])
        self.assertEqual(status, 200)
        self.assertIn("image/jpeg", headers.get("Content-Type", ""))
        self.assertEqual(file_body, image_bytes)

    def test_resume_pdf_route(self) -> None:
        status, _, body = self.request(
            "POST",
            "/api/resumes",
            body=json.dumps(
                {
                    "name": "PDF Resume",
                    "personalInfo": {"name": "Alice", "email": "alice@example.com"},
                    "education": [{"school": "Test University", "degree": "本科", "startDate": "2022-09", "endDate": "2026-06"}],
                },
                ensure_ascii=False,
            ).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(status, 201)
        created = json.loads(body)

        status, headers, pdf_body = self.request("GET", f"/api/resumes/{created['id']}/pdf")
        self.assertEqual(status, 200)
        self.assertIn("application/pdf", headers.get("Content-Type", ""))
        self.assertTrue(pdf_body.startswith(b"%PDF"))


if __name__ == "__main__":
    unittest.main()
