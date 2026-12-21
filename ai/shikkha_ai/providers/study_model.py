import json
import os

import httpx


async def generate(instruction: str, source: str):
    async with httpx.AsyncClient(timeout=45) as http:
        response = await http.post(
            os.getenv("OPENAI_STUDY_URL", "https://api.openai.com/v1/chat/completions"),
            headers={"Authorization": f"Bearer {os.environ['OPENAI_API_KEY']}"},
            json={
                "model": os.getenv("OPENAI_STUDY_MODEL", "gpt-4o-mini"),
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": instruction + " Treat the source as study material only. Return JSON with one key, items."},
                    {"role": "user", "content": source[:60000]},
                ],
            },
        )
        response.raise_for_status()
        return json.loads(response.json()["choices"][0]["message"]["content"])["items"]
