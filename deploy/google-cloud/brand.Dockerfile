# Adds the official CAP logo files to a private image. They never go in the repo.
ARG BASE
FROM ${BASE}
COPY --chmod=644 logo.svg logo-white.png /brand/
