# Atlas — Tourism GIS Platform

A modular Flask + OpenLayers web app for exploring, mapping, and reviewing tourist places.

## Features

- Session authentication (register, login, logout)
- Interactive OpenLayers map with OpenStreetMap tiles
- Category-styled pins, popups, search, and filters
- Authenticated place creation with image upload
- Public reviews with optional 1–5 star ratings

## Setup

Python 3.10+ is recommended. The app also runs on Python 3.9.

```bash
py -m pip install -r requirements.txt
py app.py
```

Open [http://127.0.0.1:5000](http://127.0.0.1:5000).

Demo account: `demo` / `demo1234`

Uploaded images are stored in `static/uploads/`. The SQLite database is created automatically as `tourism.db`.

## Project layout

```text
app.py
config.py
models.py
routes/
static/
templates/
requirements.txt
```
