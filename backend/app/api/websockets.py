from fastapi import WebSocket, WebSocketDisconnect
from typing import Dict, List
import json
import logging

logger = logging.getLogger(__name__)

class ConnectionManager:
    def __init__(self):
        # team_id -> list of active WebSockets
        self.active_connections: Dict[str, List[WebSocket]] = {}

    async def connect(self, team_id: str, websocket: WebSocket):
        await websocket.accept()
        if team_id not in self.active_connections:
            self.active_connections[team_id] = []
        self.active_connections[team_id].append(websocket)
        logger.info(f"Client connected to team {team_id}. Total: {len(self.active_connections[team_id])}")

    def disconnect(self, team_id: str, websocket: WebSocket):
        if team_id in self.active_connections:
            if websocket in self.active_connections[team_id]:
                self.active_connections[team_id].remove(websocket)
            if not self.active_connections[team_id]:
                del self.active_connections[team_id]
        logger.info(f"Client disconnected from team {team_id}")

    async def broadcast(self, team_id: str, message: dict):
        if team_id in self.active_connections:
            payload = json.dumps(message)
            dead_connections = []
            for connection in self.active_connections[team_id]:
                try:
                    await connection.send_text(payload)
                except Exception as e:
                    logger.warning(f"Error sending to connection: {e}")
                    dead_connections.append(connection)
            for dead in dead_connections:
                self.disconnect(team_id, dead)

ws_manager = ConnectionManager()
