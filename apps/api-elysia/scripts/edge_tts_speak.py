import argparse
import asyncio
import random

import edge_tts


def is_retryable_error(error: BaseException) -> bool:
    message = str(error).lower()
    retry_markers = (
        "timeout",
        "temporarily unavailable",
        "connection reset",
        "server disconnected",
        "too many requests",
        "429",
    )
    return any(marker in message for marker in retry_markers)


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--text", required=True)
    parser.add_argument("--voice", required=True)
    parser.add_argument("--rate", default="+0%")
    parser.add_argument("--volume", default="+0%")
    parser.add_argument("--pitch", default="+0Hz")
    parser.add_argument("--output", required=True)
    parser.add_argument("--max-attempts", type=int, default=4)
    parser.add_argument("--timeout-seconds", type=int, default=60)
    parser.add_argument("--retry-base-delay-ms", type=int, default=900)
    args = parser.parse_args()

    max_attempts = max(1, int(args.max_attempts))
    timeout_seconds = max(15, int(args.timeout_seconds))
    retry_base_delay_ms = max(100, int(args.retry_base_delay_ms))

    attempt = 0
    while True:
        try:
            communicate = edge_tts.Communicate(
                args.text,
                args.voice,
                rate=args.rate,
                volume=args.volume,
                pitch=args.pitch,
            )
            await asyncio.wait_for(communicate.save(args.output), timeout=timeout_seconds)
            return
        except Exception as error:
            attempt += 1
            if attempt >= max_attempts or not is_retryable_error(error):
                raise
            backoff_ms = retry_base_delay_ms * (2 ** (attempt - 1))
            jitter_ms = random.randint(0, 300)
            await asyncio.sleep((backoff_ms + jitter_ms) / 1000)


if __name__ == "__main__":
    asyncio.run(main())
