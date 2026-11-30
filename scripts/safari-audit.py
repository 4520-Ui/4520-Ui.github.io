#!/usr/bin/env python3
"""Run a small real-browser audit through macOS Safari WebDriver.

Safari Settings must allow remote automation. The script only visits a local site,
checks route/overflow/privacy signals, and saves viewport screenshots.
"""
from __future__ import annotations

import argparse
import base64
import json
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen


def request(method: str, url: str, payload=None):
    data = None if payload is None else json.dumps(payload).encode()
    req = Request(url, data=data, headers={"Content-Type": "application/json"}, method=method)
    try:
        with urlopen(req, timeout=45) as response:
            raw = response.read()
    except HTTPError as error:
        raise RuntimeError(f"WebDriver {method} {url}: {error.code} {error.read().decode(errors='replace')}") from error
    return json.loads(raw.decode() or "{}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://127.0.0.1:4399")
    parser.add_argument("--driver-url", default="http://127.0.0.1:4444")
    parser.add_argument("--out-dir", default="docs/screenshots/content-audit")
    args = parser.parse_args()
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    session = request("POST", f"{args.driver_url}/session", {"capabilities": {"alwaysMatch": {"browserName": "safari"}}})
    session_id = session.get("value", {}).get("sessionId") or session.get("sessionId")
    if not session_id:
        raise RuntimeError(f"Safari WebDriver did not return a session id: {session}")

    routes = ["/", "/aboutme/", "/portfolio/", "/notes/", "/projects/cats-r4/"]
    viewports = [(1440, 900), (768, 1024), (390, 844)]
    report = []
    banned = ("吴鸿钰", "吉林大学", "东南大学", "FPT", "D:/Vitis", "FPT_WORKSPACE")
    try:
        for width, height in viewports:
            request("POST", f"{args.driver_url}/session/{session_id}/window/rect", {"width": width, "height": height})
            for route in routes:
                request("POST", f"{args.driver_url}/session/{session_id}/url", {"url": args.base_url.rstrip("/") + route})
                time.sleep(0.45)
                result = request("POST", f"{args.driver_url}/session/{session_id}/execute/sync", {"script": """
                    return {
                      title: document.title,
                      width: window.innerWidth,
                      height: window.innerHeight,
                      documentWidth: document.documentElement.scrollWidth,
                      bodyWidth: document.body.scrollWidth,
                      h1: document.querySelector('main h1')?.textContent?.trim() || '',
                      text: document.body.innerText,
                      images: Array.from(document.images).map(image => ({src: image.currentSrc || image.src, complete: image.complete, width: image.naturalWidth})),
                    };
                """, "args": []})
                value = result.get("value", {})
                text = value.get("text", "")
                screenshot = request("GET", f"{args.driver_url}/session/{session_id}/screenshot")
                screenshot_data = screenshot.get("value")
                if screenshot_data:
                    target = out_dir / f"{route.strip('/').replace('/', '-') or 'home'}-{width}.png"
                    target.write_bytes(base64.b64decode(screenshot_data))
                report.append({
                    "route": route,
                    "viewport": [width, height],
                    "title": value.get("title", ""),
                    "h1": value.get("h1", ""),
                    "documentWidth": value.get("documentWidth"),
                    "bodyWidth": value.get("bodyWidth"),
                    "overflow": value.get("documentWidth", width + 1) > width or value.get("bodyWidth", width + 1) > width,
                    "privacyTokens": [token for token in banned if token in text],
                    "brokenImages": [image for image in value.get("images", []) if not image.get("complete") or image.get("width", 0) <= 0],
                })
        (out_dir / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
        print(json.dumps({"routes": len(routes), "viewports": len(viewports), "checks": len(report), "output": str(out_dir)}, ensure_ascii=False))
        return 0
    finally:
        request("DELETE", f"{args.driver_url}/session/{session_id}")


if __name__ == "__main__":
    raise SystemExit(main())
