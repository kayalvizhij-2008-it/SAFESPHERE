import asyncio, json
from fastapi import WebSocket

class Hub:
    def __init__(self):
        self.clients = set()
    async def connect(self, ws):
        await ws.accept()
        self.clients.add(ws)
    def disconnect(self, ws):
        self.clients.discard(ws)
    async def broadcast(self, msg):
        dead = []
        for c in list(self.clients):
            try:
                await c.send_json(msg)
            except Exception:
                dead.append(c)
        for d in dead:
            self.clients.discard(d)

hub = Hub()
