"""
Flask backend for "Me at 2 AM" — Digital Love Experience.
Serves the single-page experience, configuration, surprise creator,
custom audio/image uploads, and scannable QR code generation.
"""

import base64
import io
import json
import os
import tempfile
import uuid
from urllib.parse import urlencode

import qrcode
from flask import (
    Flask,
    abort,
    jsonify,
    render_template,
    request,
    send_file,
    send_from_directory,
    url_for,
)
from PIL import Image, ImageDraw, ImageOps
from werkzeug.utils import secure_filename

import config

app = Flask(
    __name__,
    template_folder=os.path.join(config.BASE_DIR, "templates"),
    static_folder=os.path.join(config.BASE_DIR, "static"),
)
app.config["MAX_CONTENT_LENGTH"] = config.MAX_CONTENT_LENGTH
app.config["IMAGE_FOLDER"] = config.IMAGE_FOLDER


def _is_serverless_readonly() -> bool:
    """Detect read-only serverless environments (e.g., Vercel) where only /tmp is writable."""
    if os.environ.get("VERCEL") or os.environ.get("AWS_LAMBDA_FUNCTION_NAME"):
        return True
    try:
        test_path = os.path.join(config.BASE_DIR, ".write_test")
        with open(test_path, "w", encoding="utf-8") as f:
            f.write("")
        os.remove(test_path)
        return False
    except OSError:
        return True


def _get_writable_dir(subpath: str) -> str:
    """Return a writable directory for runtime uploads (static/ locally, /tmp on serverless)."""
    if not _is_serverless_readonly():
        target = os.path.join(config.BASE_DIR, "static", subpath)
    else:
        target = os.path.join(tempfile.gettempdir(), "me_at_2am", subpath)
    os.makedirs(target, exist_ok=True)
    return target


def _allowed_file(filename: str, allowed: set[str]) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in allowed


def _sanitize_name(raw: str | None) -> str | None:
    if not raw:
        return None
    clean = "".join(
        ch for ch in raw.strip()[:32] if ch.isalnum() or ch in " -_."
    ).strip()
    return clean or None


def get_client_config(
    recipient_name: str | None = None,
    surprise_data: dict | None = None,
) -> dict:
    """Return the subset of configuration safe and needed for the frontend."""
    portrait_path = os.path.join(config.IMAGE_FOLDER, config.PORTRAIT_FILENAME)
    if os.path.exists(portrait_path):
        portrait_url = url_for("static", filename=f"images/{config.PORTRAIT_FILENAME}")
    else:
        portrait_url = url_for("static", filename="images/portrait.jpg")

    song_url = None
    if config.DEFAULT_SONG_FILENAME:
        song_path = os.path.join(config.AUDIO_FOLDER, config.DEFAULT_SONG_FILENAME)
        if os.path.exists(song_path):
            song_url = url_for("static", filename=f"audio/{config.DEFAULT_SONG_FILENAME}")

    clean_name = _sanitize_name(recipient_name)
    secret_title = f"for {clean_name}, at 2:00 AM" if clean_name else config.SECRET_TITLE
    secret_message = config.SECRET_MESSAGE
    default_mode = config.DEFAULT_MODE
    is_surprise = False

    if surprise_data:
        is_surprise = True
        if surprise_data.get("portraitUrl"):
            portrait_url = surprise_data["portraitUrl"]
        if surprise_data.get("songUrl"):
            song_url = surprise_data["songUrl"]
        if surprise_data.get("name"):
            clean_name = _sanitize_name(surprise_data["name"])
            if clean_name:
                secret_title = f"for {clean_name}, at 2:00 AM"
        if surprise_data.get("message"):
            secret_message = surprise_data["message"]
        if surprise_data.get("mode") in {"particles", "constellation", "ascii", "pixel", "original"}:
            default_mode = surprise_data["mode"]

    memories = []
    if not is_surprise and config.MEMORIES:
        for item in config.MEMORIES:
            img_name = item.get("image")
            if img_name and os.path.exists(os.path.join(config.IMAGE_FOLDER, img_name)):
                memories.append({
                    "url": url_for("static", filename=f"images/{img_name}"),
                    "whisper": item.get("whisper", ""),
                })
    if not memories:
        memories = [{"url": portrait_url, "whisper": ""}]

    return {
        "portraitUrl": portrait_url,
        "songUrl": song_url,
        "recipientName": clean_name,
        "isSurprise": is_surprise,
        "memories": memories,
        "maxWidth": config.IMAGE_MAX_WIDTH,
        "maxHeight": config.IMAGE_MAX_HEIGHT,
        "brightness": config.BRIGHTNESS,
        "contrast": config.CONTRAST,
        "defaultMode": default_mode,
        "particleDensity": config.PARTICLE_DENSITY,
        "particleSize": config.PARTICLE_SIZE,
        "particleColorMode": config.PARTICLE_COLOR_MODE,
        "particleAccentColor": config.PARTICLE_ACCENT_COLOR,
        "asciiResolution": config.ASCII_RESOLUTION,
        "asciiCharset": config.ASCII_CHARSET,
        "pixelResolution": config.PIXEL_RESOLUTION,
        "animationSpeed": config.ANIMATION_SPEED,
        "mouseRadius": config.MOUSE_INFLUENCE_RADIUS,
        "mouseStrength": config.MOUSE_INFLUENCE_STRENGTH,
        "whispers": config.CODE_WHISPERS,
        "twoAmEgg": config.TWO_AM_EASTER_EGG,
        "poeticCode": config.POETIC_CODE,
        "secret": {
            "title": secret_title,
            "message": secret_message,
            "signature": config.SECRET_SIGNATURE,
        },
    }


@app.route("/")
def index():
    """Serve the main single-page digital love experience."""
    name = request.args.get("name")
    cfg = get_client_config(recipient_name=name)
    return render_template("index.html", app_config=cfg)


@app.route("/for/<name>")
def personalized(name):
    """Serve a personalized experience addressed to <name>."""
    cfg = get_client_config(recipient_name=name)
    return render_template("index.html", app_config=cfg)


def _encode_stateless_photo(img_path: str) -> str:
    """Create a compact URL-safe JPEG base64 thumbnail for stateless QR fallback."""
    with Image.open(img_path) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        im.thumbnail((110, 140), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=38, optimize=True)
    return base64.urlsafe_b64encode(buf.getvalue()).decode("ascii").rstrip("=")


def _decode_stateless_photo(b64url: str) -> str | None:
    """Convert a URL-safe base64 JPEG string back to a data URI."""
    clean = "".join(c for c in b64url if c.isalnum() or c in "-_")
    if not clean:
        return None
    pad = "=" * (-len(clean) % 4)
    try:
        raw = base64.urlsafe_b64decode(clean + pad)
        std_b64 = base64.b64encode(raw).decode("ascii")
        return f"data:image/jpeg;base64,{std_b64}"
    except Exception:
        return None


@app.route("/s/<surprise_id>")
def view_surprise(surprise_id):
    """Serve a saved surprise with its custom photo, song, name, and message."""
    safe_id = secure_filename(surprise_id)
    candidates = [
        os.path.join(config.SURPRISES_FOLDER, f"{safe_id}.json"),
        os.path.join(tempfile.gettempdir(), "me_at_2am", "surprises", f"{safe_id}.json"),
    ]
    meta_path = next((p for p in candidates if os.path.exists(p)), None)
    if meta_path:
        with open(meta_path, "r", encoding="utf-8") as f:
            data = json.load(f)
    else:
        # Stateless fallback when serverless /tmp is cold or on another instance
        photo_data_uri = _decode_stateless_photo(request.args.get("p", ""))
        if not photo_data_uri:
            abort(404)
        data = {
            "id": safe_id,
            "portraitUrl": photo_data_uri,
            "songUrl": None,
            "name": request.args.get("n"),
            "mode": request.args.get("m", "particles"),
            "message": request.args.get("t", ""),
        }
    cfg = get_client_config(surprise_data=data)
    return render_template("index.html", app_config=cfg)


@app.route("/media/<kind>/<path:filename>")
def serve_media(kind, filename):
    """Serve runtime-uploaded images or audio from static/ or /tmp fallback."""
    if kind not in {"images", "audio"}:
        abort(404)
    safe_name = secure_filename(filename)
    tmp_dir = os.path.join(tempfile.gettempdir(), "me_at_2am", kind)
    if os.path.exists(os.path.join(tmp_dir, safe_name)):
        return send_from_directory(tmp_dir, safe_name, conditional=True)
    static_dir = os.path.join(config.BASE_DIR, "static", kind)
    if os.path.exists(os.path.join(static_dir, safe_name)):
        return send_from_directory(static_dir, safe_name, conditional=True)
    abort(404)


@app.route("/api/config")
def api_config():
    """Return active portrait and rendering configuration as JSON."""
    return jsonify(get_client_config())


@app.route("/api/upload", methods=["POST"])
def upload_portrait():
    """Allow replacing the active portrait via an uploaded image file."""
    if "portrait" not in request.files:
        return jsonify({"error": "No image file provided."}), 400
    file = request.files["portrait"]
    if not file or file.filename == "":
        return jsonify({"error": "Empty filename."}), 400
    if not _allowed_file(file.filename, config.ALLOWED_EXTENSIONS):
        return jsonify({"error": "Unsupported format. Use PNG, JPG, or WEBP."}), 400

    ext = secure_filename(file.filename).rsplit(".", 1)[1].lower()
    target_name = f"uploaded_portrait.{ext}"
    img_dir = _get_writable_dir("images")
    file.save(os.path.join(img_dir, target_name))
    return jsonify({
        "portraitUrl": url_for("serve_media", kind="images", filename=target_name),
        "filename": target_name,
    })


@app.route("/api/surprise", methods=["POST"])
def create_surprise():
    """
    Create a shareable surprise bundle (photo + optional song + name + note + mode)
    and return its share URL and QR code image URL.
    """
    if "portrait" not in request.files:
        return jsonify({"error": "Please select a photo for the surprise."}), 400

    photo = request.files["portrait"]
    if not photo or photo.filename == "":
        return jsonify({"error": "Please select a valid photo."}), 400
    if not _allowed_file(photo.filename, config.ALLOWED_EXTENSIONS):
        return jsonify({"error": "Photo must be PNG, JPG, or WEBP."}), 400

    surprise_id = uuid.uuid4().hex[:8]
    photo_ext = secure_filename(photo.filename).rsplit(".", 1)[1].lower()
    photo_name = f"surprise_{surprise_id}.{photo_ext}"
    img_dir = _get_writable_dir("images")
    saved_photo_path = os.path.join(img_dir, photo_name)
    photo.save(saved_photo_path)
    portrait_url = url_for("serve_media", kind="images", filename=photo_name)

    try:
        stateless_photo = _encode_stateless_photo(saved_photo_path)
    except Exception:
        stateless_photo = ""

    song_url = None
    if "song" in request.files:
        song = request.files["song"]
        if song and song.filename:
            if not _allowed_file(song.filename, config.ALLOWED_AUDIO_EXTENSIONS):
                return jsonify({"error": "Song must be MP3, WAV, OGG, M4A, or AAC."}), 400
            song_ext = secure_filename(song.filename).rsplit(".", 1)[1].lower()
            song_name = f"surprise_{surprise_id}.{song_ext}"
            audio_dir = _get_writable_dir("audio")
            song.save(os.path.join(audio_dir, song_name))
            song_url = url_for("serve_media", kind="audio", filename=song_name)

    name = _sanitize_name(request.form.get("name"))
    message = (request.form.get("message") or "").strip()[:800]
    mode = (request.form.get("mode") or "particles").strip().lower()
    if mode not in {"particles", "constellation", "ascii", "pixel", "original"}:
        mode = "particles"

    payload = {
        "id": surprise_id,
        "portraitUrl": portrait_url,
        "songUrl": song_url,
        "name": name,
        "message": message,
        "mode": mode,
    }
    surprises_dir = _get_writable_dir("surprises")
    meta_path = os.path.join(surprises_dir, f"{surprise_id}.json")
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    base_share_url = url_for("view_surprise", surprise_id=surprise_id, _external=True)
    qr_params = {}
    if stateless_photo:
        qr_params["p"] = stateless_photo
    if name:
        qr_params["n"] = name
    if mode != "particles":
        qr_params["m"] = mode
    if message:
        qr_params["t"] = message[:180]
    share_url = f"{base_share_url}?{urlencode(qr_params)}" if qr_params else base_share_url

    qr_url = url_for("generate_qr", url=share_url)
    return jsonify({
        "id": surprise_id,
        "shareUrl": share_url,
        "qrUrl": qr_url,
        "songUrl": song_url,
        "portraitUrl": portrait_url,
    })


@app.route("/api/qr")
def generate_qr():
    """Generate a high-contrast dark-aesthetic scannable QR code PNG for a URL."""
    target_url = request.args.get("url", "").strip()
    if not target_url or len(target_url) > 3800:
        return jsonify({"error": "Missing or invalid url parameter."}), 400

    ec = (
        qrcode.constants.ERROR_CORRECT_L
        if len(target_url) > 900
        else qrcode.constants.ERROR_CORRECT_M
    )
    qr = qrcode.QRCode(
        version=None,
        error_correction=ec,
        box_size=8,
        border=3,
    )
    qr.add_data(target_url)
    qr.make(fit=True)

    # Dark charcoal background with warm soft-rose/white modules for readability
    img = qr.make_image(fill_color="#fce7f3", back_color="#09090d").convert("RGB")

    # Add a subtle rounded rose border
    w, h = img.size
    draw = ImageDraw.Draw(img)
    draw.rectangle([2, 2, w - 3, h - 3], outline="#f472b6", width=2)

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return send_file(buf, mimetype="image/png", download_name="me-at-2am-qr.png")


@app.route("/images/<path:filename>")
def serve_image(filename):
    """Serve configured or uploaded portrait images directly."""
    return send_from_directory(config.IMAGE_FOLDER, filename)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
