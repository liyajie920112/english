import asyncio
import json

from edge_tts import list_voices


async def main() -> None:
    voices = await list_voices()
    print(json.dumps(voices, ensure_ascii=False))


if __name__ == "__main__":
    asyncio.run(main())
