"""
Configuration for "Me at 2 AM" — Digital Love Experience.

Edit any value below to customize the portrait, visual processing,
animation behavior, or the hidden secret message without touching
the application logic.
"""

import os

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
IMAGE_FOLDER = os.path.join(BASE_DIR, "static", "images")
AUDIO_FOLDER = os.path.join(BASE_DIR, "static", "audio")
SURPRISES_FOLDER = os.path.join(BASE_DIR, "static", "surprises")

# ---------------------------------------------------------------------------
# 1. Portrait Source & Dimensions
# ---------------------------------------------------------------------------
# Place your image in static/images/ and set its filename here.
PORTRAIT_FILENAME = "portrait.jpg"

# Maximum logical rendering dimensions (px) for the portrait canvas.
IMAGE_MAX_WIDTH = 540
IMAGE_MAX_HEIGHT = 660

# ---------------------------------------------------------------------------
# 2. Image Adjustments
# ---------------------------------------------------------------------------
# 1.0 is neutral. Values > 1.0 increase brightness/contrast.
BRIGHTNESS = 1.05
CONTRAST = 1.15

# ---------------------------------------------------------------------------
# 3. Rendering Modes & Density
# ---------------------------------------------------------------------------
# Initial mode on load: "particles", "ascii", "pixel", or "original"
DEFAULT_MODE = "particles"

# Particle Mode
# Sampling step in pixels (smaller = denser particles, higher CPU load).
# Recommended range: 3 to 7.
PARTICLE_DENSITY = 4
PARTICLE_SIZE = 2.1
# "image" (true photo colors) or "monochrome" or "rose"
PARTICLE_COLOR_MODE = "image"
PARTICLE_ACCENT_COLOR = "#f9a8d4"

# ASCII Mode
# Cell size in pixels (smaller = higher ASCII resolution).
# Recommended range: 5 to 10.
ASCII_RESOLUTION = 6
ASCII_CHARSET = "@#$%*+=-:. "

# Digital Pixel Mode
# Block size in pixels for the pixelated canvas.
PIXEL_RESOLUTION = 10

# ---------------------------------------------------------------------------
# 4. Animation & Interaction
# ---------------------------------------------------------------------------
# Global multiplier for particle drift, reveal speed, and cursor return.
ANIMATION_SPEED = 1.0
MOUSE_INFLUENCE_RADIUS = 95
MOUSE_INFLUENCE_STRENGTH = 18

# ---------------------------------------------------------------------------
# 5. Late-Night Code Whispers & Secret Interaction Message
# ---------------------------------------------------------------------------
# Subtle rotating monospace comments shown beneath the portrait.
CODE_WHISPERS = [
    "// compiled at 02:00:00",
    "// 0 errors, 1 feeling",
    "// still thinking of you",
    "// every pixel remembers",
]

# Revealed when clicking the subtle "02:00 AM" / heart trigger or pressing "L".
SECRET_TITLE = "for you, at 2:00 AM"
SECRET_MESSAGE = (
    "Every pixel here was placed while the world was asleep.\n"
    "You are my favorite bug I never want to fix,\n"
    "the quiet glow on my screen when everything else goes dark."
)
SECRET_SIGNATURE = "— always yours, in every frame"

# Optional default song in static/audio/ (e.g., "track.mp3"). Leave None for synthesized ambient pad.
DEFAULT_SONG_FILENAME = None

# Optional multi-memory chapters (leave empty to use only the primary portrait).
# Example: [{"image": "portrait.jpg", "whisper": "// first night we talked"}]
MEMORIES = []

# Special message unlocked if opened between 2:00 AM and 3:00 AM local time.
TWO_AM_EASTER_EGG = "Wait… you're actually awake at 2 AM too."

# Poetic code shown in the </> "Code Behind the Feeling" drawer.
POETIC_CODE = """# feelings.py — compiled at 02:00:00
from heart import memory, starlight

def render_her(pixels, song=None):
    for p in pixels:
        p.glow = memory.warmth(p)
        if song:
            p.breathe(song.frequency())
    return starlight.coalesce(pixels)

# 0 errors, 0 warnings, 1 feeling."""

# Upload constraints (in-browser / Flask upload)
ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}
ALLOWED_AUDIO_EXTENSIONS = {"mp3", "wav", "ogg", "m4a", "aac"}
MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16 MB (supports photo + song)
