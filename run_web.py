"""Launcher script for Make Playlist FastAPI MVC Web Studio."""

import uvicorn


def main() -> None:
    uvicorn.run(
        "app.main:app",
        host="127.0.0.1",
        port=8005,
        reload=True,
    )


if __name__ == "__main__":
    main()