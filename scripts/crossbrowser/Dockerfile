# The image `make crossbrowser` runs in, and nothing else: no part of `check`,
# `browser` or CI builds or pulls it.
#
# Microsoft's image carries Chromium, Firefox and WebKit, and the libraries each
# of them needs on Linux. The test runner goes on top at the same version - the
# browsers in the image are the builds that version drives, and a runner a
# release apart from them refuses to start.
FROM mcr.microsoft.com/playwright:v1.65.2-noble
WORKDIR /runner
RUN npm install --no-audit --no-fund --no-save @playwright/test@1.65.2
