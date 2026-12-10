"""Accès à la base pour les routes."""

from collections.abc import Iterator

from fastapi import Request
from sqlmodel import Session


def session(requete: Request) -> Iterator[Session]:
    with Session(requete.app.state.moteur) as s:
        yield s
