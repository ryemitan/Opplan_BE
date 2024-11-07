FROM node:20.11.1 AS builder

WORKDIR /app

COPY . .

RUN npm ci

RUN npm install -g @nestjs/cli

RUN npm run build


# Use the default Node.js image (Debian-based)
FROM node AS tooler

# Set the working directory in the container
WORKDIR /app

# Enable root access (if necessary)
USER root

# Install required libraries using apt-get (Debian/Ubuntu package manager)
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    libnss3 \
    libfreetype6 \
    libharfbuzz0b \
    ca-certificates \
    libx11-6 \
    libxcomposite1 \
    libxrandr2 \
    libxcursor1 \
    libxdamage1 \
    libxi6 \
    libxtst6 \
    alsa-utils \
    cups \
    dbus \
    fonts-dejavu \
    fontconfig && \
    apt-get clean && rm -rf /var/lib/apt/lists/*

# Copy application files from build image
COPY --from=builder /app .
COPY --from=builder /root/.cache /root/.cache

# Expose the port the app runs on
EXPOSE 8443

# Define the command to run the app
CMD ["node", "dist/main"]
