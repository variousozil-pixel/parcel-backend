# Dockerfile - how the hosting platform (Railway) builds the whole app.
# The backend serves the website, so the build also downloads the
# parcel-frontend repo next to it (FRONTEND_DIR points there).

FROM node:22

WORKDIR /app

# Install only the packages the app needs to run
COPY package*.json ./
RUN npm ci --omit=dev

# The backend code
COPY . .

# The website (frontend repo)
RUN git clone --depth 1 https://github.com/variousozil-pixel/parcel-frontend.git /frontend \
    && rm -rf /frontend/.git

ENV NODE_ENV=production
ENV FRONTEND_DIR=/frontend

# Run as the non-root "node" user that comes with the image (least privilege)
USER node

CMD ["node", "server.js"]
