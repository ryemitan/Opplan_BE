FROM node:20.11.1

WORKDIR /app

COPY package*.json ./

RUN npm install -g @nestjs/cli

RUN npm ci

COPY . .
COPY config.local.json ./app

EXPOSE 8443 

CMD [ "npm", "run", "start:debug" ]
