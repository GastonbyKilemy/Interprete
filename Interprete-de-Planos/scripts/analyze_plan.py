#!/usr/bin/env python3
"""
Floor plan analyzer: reads image bytes from stdin, returns JSON to stdout.
Protocol: 4-byte big-endian mimetype length, then mimetype string, then image bytes.
"""
import sys
import io
import re
import struct
import json
import math

import cv2
import numpy as np

try:
    import pytesseract
    TESSERACT_OK = True
except ImportError:
    TESSERACT_OK = False

try:
    import pdf2image
    PDF_OK = True
except ImportError:
    PDF_OK = False


def _dist(p1, p2):
    return math.hypot(p1[0] - p2[0], p1[1] - p2[1])


def detect_openings(gray, scale_factor, img_width, img_height):
    """
    Detect doors (arc swings) and windows (thin parallel rectangles) in a floor plan.
    Returns a list of opening dicts.
    """
    openings = []

    # ── 1. Doors via HoughCircles ─────────────────────────────────────────────
    # In architectural plans doors are drawn as quarter-circle arcs.
    # We find small circles whose centres sit on or near wall lines.
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    # Radius range covers ~40–120 cm doors at 50–300 px/m resolutions
    min_r = max(8,  int(scale_factor * 0.35))
    max_r = max(60, int(scale_factor * 1.20))
    circles = cv2.HoughCircles(
        blurred,
        cv2.HOUGH_GRADIENT,
        dp=1,
        minDist=max(25, min_r * 2),
        param1=60,
        param2=18,
        minRadius=min_r,
        maxRadius=max_r,
    )
    door_centers = []
    if circles is not None:
        circles_int = np.round(circles[0, :]).astype("int")
        for (cx, cy, r) in circles_int:
            # Avoid border areas (likely plan border)
            margin = 30
            if cx < margin or cy < margin or cx > img_width - margin or cy > img_height - margin:
                continue
            # Deduplicate: skip if too close to already accepted door
            too_close = any(_dist((cx, cy), dc) < r * 1.5 for dc in door_centers)
            if too_close:
                continue
            door_centers.append((cx, cy))
            width_m = round((r * 2) / scale_factor, 2)
            openings.append({
                "type": "door",
                "center": {"x": int(cx), "y": int(cy)},
                "radius_px": int(r),
                "width_m": width_m,
                "width_px": int(r * 2),
                "angle_deg": 0.0,
                "label": f"Puerta ~{int(width_m * 100)} cm",
            })

    # ── 2. Windows via thin-rectangle contours ────────────────────────────────
    # Windows appear as narrow, elongated closed shapes (thin rectangles) in the
    # middle of a wall — typically 3–12× longer than wide, and very thin.
    _, thresh_win = cv2.threshold(gray, 210, 255, cv2.THRESH_BINARY_INV)
    # Dilate slightly to close small gaps
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
    thresh_win = cv2.dilate(thresh_win, kernel, iterations=1)
    contours, _ = cv2.findContours(thresh_win, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)

    seen_window_centers = []
    for cnt in contours:
        area = cv2.contourArea(cnt)
        # Windows are small and thin — filter by pixel area
        if area < 40 or area > 8000:
            continue
        rect = cv2.minAreaRect(cnt)
        (cx, cy), (bw, bh), angle = rect
        if bw == 0 or bh == 0:
            continue
        long_side  = max(bw, bh)
        short_side = min(bw, bh)
        aspect = long_side / short_side if short_side > 0 else 0
        # Window signature: thin (short_side < 18 px) and elongated (aspect 3–15)
        if not (3.0 <= aspect <= 15.0 and short_side <= 18):
            continue
        # Skip if this overlaps an already accepted door
        if any(_dist((cx, cy), (d["center"]["x"], d["center"]["y"])) < 40 for d in openings):
            continue
        # Deduplicate windows
        if any(_dist((cx, cy), wc) < long_side * 0.6 for wc in seen_window_centers):
            continue
        # Ignore border artifacts
        margin = 25
        if cx < margin or cy < margin or cx > img_width - margin or cy > img_height - margin:
            continue
        seen_window_centers.append((cx, cy))
        width_m = round(long_side / scale_factor, 2)
        openings.append({
            "type": "window",
            "center": {"x": int(cx), "y": int(cy)},
            "radius_px": 0,
            "width_m": width_m,
            "width_px": int(long_side),
            "angle_deg": float(angle if bw >= bh else angle + 90),
            "label": f"Ventana ~{int(width_m * 100)} cm",
        })

    return openings


def analyze_plan(image_bytes):
    nparr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if img is None:
        return {"error": "Could not read image"}

    height, width = img.shape[:2]
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    _, thresh = cv2.threshold(gray, 127, 255, cv2.THRESH_BINARY_INV)

    # ── 1. Detect contours (rooms) ────────────────────────────────────────────
    contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    rooms = []
    for cnt in contours:
        area_px = cv2.contourArea(cnt)
        if area_px < 500:
            continue
        peri = cv2.arcLength(cnt, True)
        approx = cv2.approxPolyDP(cnt, 0.02 * peri, True)
        if len(approx) >= 3:
            M = cv2.moments(cnt)
            cx = int(M["m10"] / M["m00"]) if M["m00"] != 0 else 0
            cy = int(M["m01"] / M["m00"]) if M["m00"] != 0 else 0
            name = "Room"
            if TESSERACT_OK:
                roi = gray[max(0, cy - 50):min(height, cy + 50), max(0, cx - 50):min(width, cx + 50)]
                try:
                    text = pytesseract.image_to_string(roi, lang="spa+eng").strip()
                    if text:
                        name = text
                except Exception:
                    pass
            points = [{"x": int(p[0][0]), "y": int(p[0][1])} for p in approx]
            rooms.append({
                "name": name,
                "points": points,
                "area_px": float(area_px),
                "perimeter_px": float(peri),
            })

    # ── 2. Detect lines (walls) ───────────────────────────────────────────────
    edges = cv2.Canny(gray, 50, 150)
    lines = cv2.HoughLinesP(edges, 1, np.pi / 180, threshold=100, minLineLength=30, maxLineGap=10)
    walls = []
    if lines is not None:
        for line in lines:
            x1, y1, x2, y2 = line[0]
            length_px = float(np.hypot(x2 - x1, y2 - y1))
            margin = 20
            is_exterior = (
                x1 < margin or x2 < margin or
                x1 > width - margin or x2 > width - margin or
                y1 < margin or y2 < margin or
                y1 > height - margin or y2 > height - margin
            )
            walls.append({
                "start": {"x": int(x1), "y": int(y1)},
                "end": {"x": int(x2), "y": int(y2)},
                "length_px": length_px,
                "type": "exterior" if is_exterior else "interior",
                "thickness_cm": 20 if is_exterior else 15,
            })

    # ── 3. Scale estimation ───────────────────────────────────────────────────
    scale_factor = 10.0
    if TESSERACT_OK:
        try:
            ocr_text = pytesseract.image_to_string(gray, lang="spa+eng")
            scale_match = re.search(r"(\d+)\s*:\s*(\d+)", ocr_text)
            if scale_match:
                ratio = int(scale_match.group(2)) / int(scale_match.group(1))
                sf = ratio * 0.2
                if sf >= 1:
                    scale_factor = sf
        except Exception:
            pass

    # ── 4. Convert px → meters ────────────────────────────────────────────────
    for room in rooms:
        room["area_m2"] = room["area_px"] / (scale_factor ** 2)
        room["perimeter_m"] = room["perimeter_px"] / scale_factor
        room["height_m"] = 2.5

    for wall in walls:
        wall["length_m"] = wall["length_px"] / scale_factor

    # ── 5. Detect openings (doors & windows) ─────────────────────────────────
    openings = detect_openings(gray, scale_factor, width, height)

    total_area_m2 = sum(r["area_m2"] for r in rooms)
    exterior_walls = [w for w in walls if w["type"] == "exterior"]
    interior_walls = [w for w in walls if w["type"] == "interior"]
    door_count    = sum(1 for o in openings if o["type"] == "door")
    window_count  = sum(1 for o in openings if o["type"] == "window")

    return {
        "rooms": rooms,
        "walls": walls,
        "openings": openings,
        "scale_px_per_meter": scale_factor,
        "units": "meters",
        "image_size": {"width": width, "height": height},
        "total_area_m2": total_area_m2,
        "exterior_wall_count": len(exterior_walls),
        "interior_wall_count": len(interior_walls),
        "door_count": door_count,
        "window_count": window_count,
    }


def main():
    raw = sys.stdin.buffer.read()
    if len(raw) < 4:
        print(json.dumps({"error": "No input received"}))
        return

    mt_len = struct.unpack(">I", raw[:4])[0]
    mimetype = raw[4:4 + mt_len].decode("utf-8")
    image_bytes = raw[4 + mt_len:]

    if mimetype == "application/pdf":
        if not PDF_OK:
            print(json.dumps({"error": "pdf2image not available"}))
            return
        try:
            images = pdf2image.convert_from_bytes(image_bytes, first_page=1, last_page=1, dpi=150)
            if not images:
                print(json.dumps({"error": "Could not convert PDF"}))
                return
            buf = io.BytesIO()
            images[0].save(buf, format="PNG")
            image_bytes = buf.getvalue()
        except Exception as e:
            print(json.dumps({"error": f"PDF conversion failed: {e}"}))
            return

    result = analyze_plan(image_bytes)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
