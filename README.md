# Me at 2 AM — Digital Love Experience

A cinematic, minimal, late-night interactive web experience built with **Python (Flask)**, **HTML5 Canvas**, **CSS3**, and **JavaScript**.

## Project Structure

```text
me_at_2am/
├── app.py                  # Flask server & image/config endpoints
├── config.py               # Central configuration (portrait, visual settings, secret note)
├── requirements.txt        # Python dependencies
├── static/
│   ├── css/
│   │   └── style.css       # Dark cinematic styling & reveal transitions
│   ├── js/
│   │   ├── ascii.js        # Brightness-mapped ASCII canvas renderer
│   │   ├── particles.js    # Interactive particle portrait & reveal physics
│   │   └── main.js         # Orchestration, Pixel/Original modes, upload, secret note, audio
│   └── images/
│       └── portrait.jpg    # Default portrait image (replace with your own)
└── templates/
    └── index.html          # Single-page experience template
```

## Running Locally

1. Navigate to the project folder:
   ```bash
   cd me_at_2am
   ```

2. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

3. Start the Flask server:
   ```bash
   python app.py
   ```

4. Open your browser to:
   ```text
   http://127.0.0.1:5000
   ```

## Customizing

- **Replace the portrait**: Drop your photo into `static/images/portrait.jpg` (or update `PORTRAIT_FILENAME` in `config.py`), or drag-and-drop / upload an image directly in the browser.
- **Tune visuals**: Edit `BRIGHTNESS`, `CONTRAST`, `PARTICLE_DENSITY`, `ASCII_RESOLUTION`, `PIXEL_RESOLUTION`, `PARTICLE_COLOR_MODE`, and `ANIMATION_SPEED` in `config.py`.
- **Edit the secret note**: Update `SECRET_TITLE`, `SECRET_MESSAGE`, and `SECRET_SIGNATURE` in `config.py`. Click `02:00 AM`, click `♡`, or press `L` on your keyboard to reveal it.
