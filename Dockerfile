FROM node:20.11.1 AS builder

WORKDIR /app

COPY . .

RUN npm ci

RUN npm install -g @nestjs/cli

RUN npm run build


# Use an afrexim hardened node image as a runtime image
FROM 378457291432.dkr.ecr.eu-west-1.amazonaws.com/afxm-node-20-hardened:prod AS tooler

# Set the working directory in the container
WORKDIR /app

# enable root access so libraries can write to system directories
USER root

RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    harfbuzz \
    ca-certificates \
    libx11 \
    libxcomposite \
    libxrandr \
    libxcursor \
    libxdamage \
    libxi \
    libxtst \
    alsa-lib \
    cups-libs \
    dbus-libs \
    ttf-dejavu \
    fontconfig

# Copy application files from build image
COPY --from=builder /app .
COPY --from=builder /app/scripts/entrypoint.sh ./entrypoint.sh
COPY --from=builder /root/.cache /root/.cache

RUN chmod +x ./entrypoint.sh

# Expose the port the app runs on
EXPOSE 8443

# Set the entrypoint to the script that runs migrations and starts the app
ENTRYPOINT ["/app/entrypoint.sh"]

# Define the command to run the app
CMD ["node", "dist/main"]