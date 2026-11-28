"""Standalone, parse-only inference service for VaniVyappar.

The service loads the local ONNX artifact and emits clause intents plus raw
character spans. It never resolves tenant entities, normalizes quantities or
dates, checks stock, or writes data: all of that stays in the MERN backend.
"""
