---
title: Themis Judge
sdk: gradio
sdk_version: 6.33.0
app_file: app.py
python_version: 3.12
models:
  - snowsadh/themis-judge-3b
---

A private ZeroGPU service for the Themis moot court. The check endpoint counts prompt tokens on CPU. The judge endpoint runs the merged judge on its original completion prompt.
