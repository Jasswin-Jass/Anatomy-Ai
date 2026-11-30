import logging
from dataclasses import dataclass
import httpx
from app.config import get_settings

logger = logging.getLogger(__name__)


class AIServiceError(Exception):
    """Safe, user-facing AI service error without leaking internal details."""


@dataclass
class OllamaReply:
    content: str
    model: str


class OllamaAIService:
    """Reusable AI service decoupled from FastAPI routes so models can be swapped or evaluated."""

    def __init__(self, base_url: str | None = None, model: str | None = None, timeout: int | None = None):
        settings = get_settings()
        self.base_url = (base_url or settings.ollama_base_url).rstrip("/")
        self.model = model or settings.ollama_model
        self.timeout = timeout or settings.ollama_timeout_seconds

    async def check_health(self) -> tuple[bool, str]:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(f"{self.base_url}/api/tags")
                resp.raise_for_status()
                data = resp.json()
                models = [m.get("name", "") for m in data.get("models", []) if isinstance(m, dict)]
                if self.model in models:
                    return True, f"connected ({self.model})"
                return True, f"connected (configured model '{self.model}' not in tags: {models})"
        except Exception as exc:
            logger.warning("Ollama health check failed: %s", exc)
            return False, "unavailable"

    async def chat(self, messages: list[dict[str, str]]) -> OllamaReply:
        payload = {
            "model": self.model,
            "messages": messages,
            "stream": False,
            "options": {
                "temperature": 0.3,
                "top_p": 0.9,
            },
        }
        try:
            async with httpx.AsyncClient(timeout=float(self.timeout)) as client:
                resp = await client.post(f"{self.base_url}/api/chat", json=payload)
                resp.raise_for_status()
                data = resp.json()
        except httpx.ConnectError as exc:
            logger.error("Cannot connect to Ollama at %s: %s", self.base_url, exc)
            raise AIServiceError(
                "The local AI service (Ollama) is currently unavailable. Please ensure Ollama is running."
            ) from exc
        except httpx.TimeoutException as exc:
            logger.error("Ollama request timed out after %ss: %s", self.timeout, exc)
            raise AIServiceError(
                "The local AI model took too long to respond (it may still be loading into memory). Please try again in a moment."
            ) from exc
        except httpx.HTTPStatusError as exc:
            logger.error("Ollama HTTP error %s: %s", exc.response.status_code, exc.response.text[:300])
            raise AIServiceError(
                "The local AI model returned an error. Please verify that the configured MedGemma model is installed."
            ) from exc
        except Exception as exc:
            logger.error("Unexpected Ollama error: %s", exc)
            raise AIServiceError("Unable to complete the AI request right now.") from exc

        if not isinstance(data, dict) or not isinstance(data.get("message"), dict):
            logger.error("Malformed Ollama response payload: %s", str(data)[:300])
            raise AIServiceError("The AI model returned an unexpected response format.")

        content = data["message"].get("content")
        if not isinstance(content, str) or not content.strip():
            raise AIServiceError("The AI model returned an empty response.")

        return OllamaReply(content=content.strip(), model=data.get("model", self.model))
